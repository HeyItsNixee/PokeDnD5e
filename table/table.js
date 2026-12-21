/* ================= игровой стол: карта, фишки, инициатива, журнал ================= */
/* Правда о столе лежит на сервере (pokednd-table.js), там же проверяются права.
   Здесь — только показ и отправка действий. Всё пришедшее с сервера при выводе экранируется. */
const TABLE_STORE = "poke5e-table", TABLE_HERE = "poke5e-table-here", TABLE_BASE = "poke5e-table-base";
const CELL_FT = 5;
const TOKEN_CELLS = {tiny:.5, small:1, medium:1, varies:1, large:2, huge:3, gargantuan:4};
/* временные состояния (стойкие — это STATUS из правил) */
const CONDS = {flinched:"Вздрогнул", confused:"Сбит с толку", prone:"Ничком", grappled:"Схваченный", restrained:"Опутанный", frightened:"Испуганный", blinded:"Ослеплённый", incapacitated:"Недееспособный", stunned:"Оглушён"};
const SHEET_CONDS = ["flinched", "confused"];          /* эти два есть и в листе покемона */
const SHAPE_RU = {radius:"радиус", cone:"конус", line:"линия", square:"квадрат"};
/* сравнение без оглядки на порядок ключей: иначе лист и стол спорили бы вечно */
const canon = v => JSON.stringify(v, (_, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);
const tableStore = () => {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(TABLE_STORE)); } catch {}
  return {name:typeof s?.name === "string" ? s.name : "", seat:KEY_RE.test(s?.seat) ? s.seat : "",
    list:Array.isArray(s?.list) ? s.list.filter(x => x && /^[A-Z0-9]{6}$/.test(x.code) && KEY_RE.test(x.key)) : []};
};
const writeStore = s => { try { localStorage.setItem(TABLE_STORE, JSON.stringify(s)); } catch {} };
function remember(code, role, key, name) {
  const s = tableStore();
  s.list = [{code, role, key, name, at:Date.now()}, ...s.list.filter(x => !(x.code === code && x.role === role))].slice(0, 12);
  writeStore(s);
}
const forget = (code, role) => { const s = tableStore(); s.list = s.list.filter(x => !(x.code === code && (!role || x.role === role))); writeStore(s); };

/* tb — подключённый стол. Живёт, пока открыта вкладка, даже если смотришь свой лист */
let tb = null, tbError = "", tbRun = 0, tbGate = "", tbPickSid = "";
const board = {zoom:1, x:20, y:20, fitted:"", drag:null, pan:null, pinch:null, pointers:new Map(), trails:[]};
const tableApi = (method, path, body, key) => api(method, path, body, key, TABLE_API);
const tableOp = (op, body = {}) => tb ? tableApi("POST", `/tables/${tb.code}/op`, {op, ...body}, tb.key).catch(e => { tableToast(tableProblem(e)); throw e; }) : Promise.reject(new Error("no table"));
const act = (op, body) => tableOp(op, body).catch(() => {});
const pushEdit = body => { if (!tb) return; const room = tb; room.pend = (room.pend || 0) + 1; act("edit", body).finally(() => { room.pend = Math.max(0, (room.pend || 1) - 1); if (!room.pend && tb === room) tableRefresh(); }); };
const tableProblem = e => ({"no-table":"Такого стола нет. Проверьте код.", "not-yours":"Это не ваша фишка.", "gm-only":"Это может только мастер.", "too-many-tokens":"Слишком много фишек на столе.",
  "table-full":"За столом нет мест.", "too-many-tables":"У вас уже 5 столов: удалите лишний.", "nobody":"Сначала добавьте кого-нибудь в инициативу.", "no-token":"Этой фишки уже нет.", "no-attack":"Атака уже забыта: бросьте приём ещё раз.", "spent-a":"Действие в этот ход уже потрачено.", "spent-b":"Бонусное действие в этот ход уже потрачено.", "spent-r":"Реакция уже потрачена: она вернётся в начале вашего хода.", "not-turn":"Сейчас не ход этой фишки: действие и бонусное действие тратятся только в свой ход.", "owned":"Это покемон другого тренера.", "uncatchable":"Этого покемона сейчас не поймать.", "fainted":"Потерявшего сознание не поймать.", "too-strong":"Он выше уровнем, чем тренер.", "too-far":"Далеко: покебол летит до 60 фт. от тренера.", "no-check":"Проверка уже закрыта.", "no-trainer":"У этого игрока на столе нет тренера со своим листом.", "no-seat":"Такого игрока за столом нет.",
  "too-big":"Картинка слишком большая.", "not-an-image":"Это не картинка.", "server-full":"На сервере кончилось место."}[e.code] || "Не получилось: " + apiProblem(e) + ".");
let tbToastTimer = 0;
function tableToast(text) {
  let el = $("#tbtoast");
  if (!el) { el = document.createElement("div"); el.id = "tbtoast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = text; el.hidden = false;
  clearTimeout(tbToastTimer);
  tbToastTimer = setTimeout(() => el.hidden = true, 3500);
}

/* ---------- подключение ---------- */
async function tableConnect(code, role) {
  const run = ++tbRun;
  const store = tableStore();
  let key = store.list.find(x => x.code === code && x.role === role)?.key;
  if (!key) {
    if (role === "gm") role = "player";
    if (!store.seat) { store.seat = newKey(); writeStore(store); }
    key = store.seat;
  }
  clearPops();
  tb = {code, role, key, view:null, seen:0, logWho:"", sel:"", hero:"", tab:"fight", map:"", mapRev:0, offline:false, aim:null, info:""};
  board.fitted = "";
  tbError = "";
  try {
    const view = await tableApi("POST", `/tables/${code}/join`, {name:store.name}, key);
    if (run !== tbRun) return;
    remember(code, view.gm ? "gm" : "player", key, view.name);
    try { sessionStorage.setItem(TABLE_HERE, `${code}|${view.gm ? "gm" : "player"}`); } catch {}
    tb.role = view.gm ? "gm" : "player";
    tableApply(view);
    /* выбранного на входе персонажа сразу выставляем на стол, если его там ещё нет */
    if (tbPickSid) { const sid = tbPickSid; tbPickSid = ""; if (!view.tokens.some(k => k.owner === view.you && k.kind === "trainer" && k.ref?.sid === sid)) addFromSheet(sid, ""); }
    if (ui.section === "table") render();
    tableLoop(run);
  } catch (e) {
    if (run !== tbRun) return;
    tb = null;
    tbError = tableProblem(e);
    if (e.status === 404) forget(code);
    if (ui.section === "table") render();
  }
}
function tableLeave() {
  tbRun++; tb = null;
  sheetEars?.abort();                       // вышли из партии: броски листа пусть ждут в ящике
  clearPops();
  try { sessionStorage.removeItem(TABLE_HERE); } catch {}
  syncTableMusic();                          // ушли со стола — его музыка замолкает
}
async function tableLoop(run) {
  while (run === tbRun && tb) {
    try {
      const view = await tableApi("GET", `/tables/${tb.code}?rev=${tb.view.rev}`, null, tb.key);
      if (run !== tbRun) return;
      const was = tb.offline;
      tb.offline = false;
      if (!view.same) tableApply(view);
      else { if (was) tableDraw(); tableMerge(); }
    } catch (e) {
      if (run !== tbRun) return;
      if (e.status === 404 || e.status === 403) {
        forget(tb.code); tableLeave(); tbError = "Мастер закрыл стол.";
        if (ui.section === "table") render(); else tableToast(tbError);
        return;
      }
      tb.offline = true;
      tableDraw();
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}
function tableApply(view) {
  if (!tb || (tb.view && view.rev < tb.view.rev)) return;
  /* пока наши правки фишек из листа едут на сервер, промежуточный снимок их не содержит: он затёр бы их и вернул старое в лист */
  if (tb.pend && tb.view) return;
  const before = tb.view;
  tb.view = view;
  const newest = view.log.reduce((top, l) => Math.max(top, l.n), 0);
  if (before) for (const l of view.log) if (l.n > tb.seen && worthPop(l)) popRoll(l);
  tb.seen = Math.max(before ? tb.seen : 0, newest);
  if (tb.sel && !view.tokens.some(k => k.id === tb.sel)) tb.sel = "";
  if (before) for (const k of view.tokens) {
    const old = before.tokens.find(x => x.id === k.id);
    if (old && old.jump !== k.jump) { board.trails = board.trails.filter(t => t.id !== k.id); continue; }
    if (old && k.on && old.on === k.on) continue;          // едет с тренером: своего следа нет
    if (old && (old.x !== k.x || old.y !== k.y)) addTrail(old, k);
  }
  /* начался мой ход — сразу выбираем того, кто ходит, и показываем его приёмы */
  const now = view.tokens.find(k => k.id === view.combat.turn);
  if (now && now.owner === view.you && before?.combat.turn !== view.combat.turn) { tb.sel = tb.hero = now.id; tb.info = ""; tb.menu = {id:now.id, screen:"main"}; }
  if (before && ui.section !== "table") {
    const turn = view.tokens.find(k => k.id === view.combat.turn);
    if (turn && turn.owner === view.you && before.combat.turn !== view.combat.turn) tableToast(`Ваш ход: ${turn.name}`);
  }
  tableLoadMap();
  applyGrants();                            // раньше сверки: новые уровни и лечение должны дойти до фишек
  countCatches();
  tableMerge();
  tableDraw();
  backfillViews();
  popShow();
  popWhispers();
  syncTableMusic();
}
async function tableLoadMap() {
  const m = tb.view.map;
  if (!m) { tb.map = ""; tb.mapRev = 0; return; }
  if (tb.mapRev === m.rev) return;
  const rev = m.rev, code = tb.code;
  tb.mapRev = rev;
  try {
    const r = await tableApi("GET", `/tables/${code}/map`, null, tb.key);
    if (tb?.code !== code || tb.mapRev !== rev) return;
    tb.map = safeImg(r.data);
    tableDraw();
  } catch { if (tb?.code === code) tb.mapRev = 0; }
}

/* ---------- связь фишек со своими листами ----------
 * Трёхстороннее сравнение: base — то, на чём лист и фишка сошлись в прошлый раз.
 * Изменилась фишка (мастер нанёс урон) — правим лист; изменился лист — правим фишку. */
function sheetOf(ref) {
  const t = ref && state.chars.find(c => c.id === ref.sid);
  if (!t) return null;
  if (!ref.pid) return {t, p:null};
  const p = t.team.find(x => x.id === ref.pid);
  return p ? {t, p} : null;
}
/* обводка фишки: цвет карточки тренера (у карточки без своего цвета — зелёный, как раздел «Тренеры»),
   у дикого покемона — цвет его первого типа */
const CARD_DEFAULT = "#8cc63f", NPC_COLOR = "#b9b4cc";
const cardColor = t => isColor(t.color) ? t.color : CARD_DEFAULT;
const ringOf = k => isColor(k.color) ? k.color : k.kind === "wild" && k.types?.[0] && TYPES[k.types[0]] ? TYPES[k.types[0]][1] : NPC_COLOR;
const defMap = (t, p) => { const d = defenses(t, p); return Object.fromEntries([...d.weak.map(x => [x, 2]), ...d.resist.map(x => [x, .5]), ...d.immune.map(x => [x, 0])]); };
function tokenStats(t, p) {
  if (!p) {
    const max = trainerMaxHp(t), pb = prof(t.level);
    const proficient = a => a === "cha" || t.saves.includes(a) || (t.level >= 10 && t.resolve === a);
    return {name:t.name.slice(0, 60), hp:clamp(max - t.lost, 0, max), max, temp:t.tempHp, ac:dndAc(t),
      speed:dndSpeed(t), initMod:initCalc(t, null).bonus, size:1, sp:"", shiny:false, types:[], def:{}, pb, color:cardColor(t),
      saves:Object.fromEntries(AB.map(a => [a, tmod(t, a) + (proficient(a) ? pb : 0)]))};
  }
  const s = sp(p), walk = (s.spd.find(x => x[0] === "walking") || s.spd[0] || ["", 30])[1];
  return {name:monName(p).slice(0, 60), hp:clamp(curHp(t, p), 0, maxHp(t, p)), max:maxHp(t, p), temp:p.tempHp, ac:monAc(p), speed:num(walk, 30),
    initMod:initCalc(t, p).bonus, size:TOKEN_CELLS[p.size || s.size] || 1, sp:p.sp, shiny:!!p.shiny, status:has(STATUS, p.status) ? p.status : "",
    types:typesOf(p), def:defMap(t, p), pb:prof(p.level), color:cardColor(t), mega:megaForm(p)?.k || "", dyn:p.dyn || "", dynT:p.dyn ? num(p.dynT, 0) : 0,
    saves:Object.fromEntries(AB.map(a => [a, battleMod(t, p, a) + (p.saves.includes(a) || (a === "wis" && pathAt(t, "guru", 5)) ? prof(p.level) : 0)]))};
}
const readBase = () => { try { return JSON.parse(localStorage.getItem(TABLE_BASE)) || {}; } catch { return {}; } };
const writeBase = b => { try { localStorage.setItem(TABLE_BASE, JSON.stringify(b)); } catch {} };
function tableMerge() {
  if (!tb?.view || viewMode) return;
  const base = readBase(), next = {};
  let sheets = false;
  for (const [key, value] of Object.entries(base)) if (!key.startsWith(tb.code + ":")) next[key] = value;
  /* Dynamax кончается с боем; без временных хитов и без сознания его снимает settleMegas */
  const forms = () => state.chars.map(t => t.team.map(p => (p.dyn || "") + "|" + (p.mega || "")).join()).join(";");
  const before = forms();
  if (tb.wasFight && !tb.view.combat.on) {
    tb.tf = null;
    for (const k of tb.view.tokens) { const f = k.owner === tb.view.you && k.ref ? sheetOf(k.ref) : null; if (f?.p?.dyn) f.p.dyn = ""; }
  }
  tb.wasFight = !!tb.view.combat.on;
  settleMegas();
  if (forms() !== before) sheets = true;
  for (const k of tb.view.tokens) {
    if (k.owner !== tb.view.you || !k.ref) continue;
    const found = sheetOf(k.ref);
    if (!found) continue;
    const {t, p} = found, key = `${tb.code}:${k.id}`, was = base[key];
    let mine = tokenStats(t, p);
    const sheetConds = () => p ? SHEET_CONDS.filter(c => p.fx.includes(c)) : [];
    const tokenConds = SHEET_CONDS.filter(c => k.cond.includes(c));
    /* изменения стола переносим в лист */
    if (was) {
      const owner = p || t;
      if (k.hp !== was.hp && k.hp !== mine.hp) { owner.lost = Math.max(0, mine.max - k.hp); sheets = true; }
      if (k.temp !== was.temp && k.temp !== mine.temp) { owner.tempHp = k.temp; sheets = true; }
      if (p && k.status !== was.status && k.status !== (mine.status || "")) { p.status = has(STATUS, k.status) ? k.status : ""; sheets = true; }
      if (p && canon(tokenConds) !== canon(was.conds) && canon(tokenConds) !== canon(sheetConds())) { p.fx = [...p.fx.filter(c => !SHEET_CONDS.includes(c)), ...tokenConds]; sheets = true; }
      /* мастер (или конец срока на сервере) снял Dynamax или поменял число ходов у фишки — лист следует за столом */
      if (p && was.sent) {
        if ((k.dyn || "") !== (was.sent.dyn || "") && (k.dyn || "") !== (mine.dyn || "")) { p.dyn = k.dyn === "d" || k.dyn === "g" ? k.dyn : ""; if (!p.dyn) p.dynT = 0; sheets = true; }
        if (p.dyn && num(k.dynT, 0) !== num(was.sent.dynT, 0) && num(k.dynT, 0) !== num(mine.dynT, 0)) { p.dynT = num(k.dynT, 0); sheets = true; }
      }
      mine = tokenStats(t, p);
    } else if (k.hp !== mine.hp || k.temp !== mine.temp) {
      (p || t).lost = Math.max(0, mine.max - k.hp); (p || t).tempHp = k.temp; sheets = true;
      mine = tokenStats(t, p);
    }
    /* изменился лист — отправляем на стол (размер можно менять прямо за столом).
       Сравниваем с тем, что отправляли в прошлый раз: так лист и сервер не спорят по кругу */
    const sent = {...mine};
    delete sent.size;
    /* Dynamax делает фишку Gargantuan (4×4), по окончании размер возвращается */
    const dynNow = !!p?.dyn;
    const resize = p && dynNow !== !!was?.dyn && (was || dynNow) ? (dynNow ? 4 : mine.size) : 0;
    if (p) sent.cond = [...k.cond.filter(c => !SHEET_CONDS.includes(c)), ...sheetConds()];
    const patch = {}, before = was?.sent || {};
    for (const [f, value] of Object.entries(sent)) {
      const old = was ? before[f] : k[f];
      if (canon(value) !== canon(old)) patch[f] = value;
    }
    if (resize) patch.size = resize;
    if (Object.keys(patch).length) { Object.assign(k, patch); pushEdit({id:k.id, patch}); }
    next[key] = {hp:mine.hp, temp:mine.temp, status:mine.status || "", conds:sheetConds(), sent, dyn:dynNow};
  }
  writeBase(next);
  publishRoster();
  if (sheets) { save(); if (ui.section !== "table" && !uiBusy()) render(); }
}
let mergeTimer = 0;
onTableSave = () => { if (!tb) return; clearTimeout(mergeTimer); mergeTimer = setTimeout(() => { tableMerge(); tableDraw(); }, 200); };

/* ---------- все свои броски попадают в журнал стола ---------- */
const plainNote = html => {
  const box = document.createElement("template");
  box.innerHTML = String(html || "");
  return [...box.content.childNodes].map(n => n.textContent.trim()).filter(Boolean).join(" · ");
};
onDiceResult = (title, sum, info) => {
  if (viewMode) return;
  const roll = {title:String(title || "Бросок").slice(0, 120), total:sum.total, chips:sum.chips, note:plainNote(sum.note).slice(0, 300), init:info?.init || null};
  if (TABLE_SITE) return void relayRoll(roll);          /* лист и стол на разных адресах */
  if (tb?.view) deliverRoll(roll);
};
/* записать бросок в журнал стола; инициатива с листа сразу встаёт своей фишке */
function deliverRoll(roll, fromSheet = false) {
  const k = roll.init && tb.view.tokens.find(k => k.owner === tb.view.you && k.ref?.sid === roll.init.sid && (k.ref.pid || "") === (roll.init.pid || ""));
  act("roll", {title:roll.title, total:roll.total, chips:roll.chips, note:roll.note, ...(k ? {token:k.id} : {}), ...(fromSheet ? {sheet:true} : {})});
  if (k) act("init", {id:k.id, value:roll.total});
}
/* страница листа кладёт бросок в ящик своего ключа на сервере листов */
async function relayRoll(roll) {
  const s = readSync();
  if (!s || !Object.keys(s.sheets).length) return;
  try { if ((await api("POST", "/me/rolls", roll, s.key)).table) notify("Бросок ушёл на стол"); } catch {}
}
/* страница стола забирает оттуда броски, сделанные на листе (хоть на другом устройстве) */
let sheetEars = null;
async function listenSheet() {
  const nap = ms => new Promise(done => setTimeout(done, ms));
  for (;;) {
    const s = readSync();
    if (!tb?.view || !s) { await nap(2000); continue; }
    try {
      sheetEars = new AbortController();
      const res = await api("GET", "/me/rolls", null, s.key, API, sheetEars.signal);
      for (const roll of res.rolls || []) if (tb?.view) deliverRoll(roll, true);
      if (res.busy) await nap(15000);
    } catch (e) { await nap(sheetEars.signal.aborted ? 500 : e.status === 429 ? 30000 : 8000); }
  }
}

/* ---------- всплывающие броски ---------- */
const clock = at => new Date(at).toLocaleTimeString("ru-RU", {hour:"2-digit", minute:"2-digit"});
/* цвет участника — цвет его первой фишки */
const seatColor = no => { const k = tb.view.tokens.find(k => k.owner === no); return no === 0 ? NPC_COLOR : k ? ringOf(k) : CARD_DEFAULT; };
const diceChips = l => l.chips?.length ? `<span class="chips">${l.chips.map(([n, off]) => `<i class="${off ? "off" : ""}">${n}</i>`).join("")}${l.note ? `<small>${esc(l.note)}</small>` : ""}</span>` : "";
const outLines = l => l.lines?.length ? `<ul class="out">${l.lines.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
/* свои обычные броски здесь уже показали кубики, поэтому всплывают только чужие, итоги приёмов и броски с листа */
const worthPop = l => l.kind === "shiny" ? tb.view.gm || l.shiny : l.by >= 0 && (l.by !== tb.view.you || l.sheet || l.lines?.length > 0);
function popRoll(l) {
  const box = $("#tbpops") || document.body.appendChild(Object.assign(document.createElement("div"), {id:"tbpops"}));
  box.setAttribute("aria-live", "polite");
  const el = document.createElement("button");
  el.type = "button";
  el.className = `pop${l.shiny ? " shiny" : ""}`;
  el.style.setProperty("--ring", l.by < 0 ? "#ffd54a" : seatColor(l.by));
  el.innerHTML = `<span class="who">${esc(l.by < 0 ? "Встреча" : l.who)}</span><span class="what">${esc(l.title)}</span>${l.total === null || l.total === undefined ? "" : `<b>${l.total}</b>`}${diceChips(l)}${outLines(l)}`;
  el.addEventListener("click", () => el.remove());
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.remove(), l.shiny ? 14000 : 8000);
}
const clearPops = () => $("#tbpops")?.remove();

/* ---------- фишки: добавление ---------- */
function smallImage(src, side = 112) {
  return new Promise(resolve => {
    if (!safeImg(src)) return resolve("");
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"), k = Math.max(img.width, img.height), s = Math.min(img.width, img.height);
      if (!k) return resolve("");
      c.width = c.height = Math.min(side, s);
      const pixel = isPixelArt(img), g = c.getContext("2d");
      g.imageSmoothingEnabled = !pixel;
      g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, c.width, c.height);
      const exact = pixel ? c.toDataURL("image/png") : "";
      const out = exact && exact.length < 48000 ? exact : lossy(c, .8);
      resolve(out.length < 48000 ? out : "");
    };
    img.onerror = () => resolve("");
    img.src = src;
  });
}
/* свободная клетка поближе к середине того, что сейчас видно */
function freeCell(size = 1) {
  const v = tb.view, el = $("#board"), g = v.grid;
  const cx = el ? (el.clientWidth / 2 - board.x) / board.zoom : 5 * g.size, cy = el ? (el.clientHeight / 2 - board.y) / board.zoom : 5 * g.size;
  const sx = Math.floor((cx - g.ox) / g.size), sy = Math.floor((cy - g.oy) / g.size);
  const side = Math.max(1, size), busy = (x, y) => v.tokens.some(k => x < k.x + cellsOf(k) && x + side > k.x && y < k.y + cellsOf(k) && y + side > k.y);
  for (let r = 0; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) === r && !busy(sx + dx, sy + dy)) return {x:sx + dx, y:sy + dy};
  }
  return {x:sx, y:sy};
}
/* ссылка «только просмотр» на лист игрока: по ней мастер открывает лист за столом. Берём готовую или заводим */
const sheetViews = {};
async function sheetViewId(sid) {
  const s = readSync(), m = s && metaOf(s, sid);
  if (!m || m.gone) return "";
  if (m.view) return m.view;
  if (sheetViews[sid] !== undefined) return sheetViews[sid];
  sheetViews[sid] = "";
  try { const r = await api("POST", `/me/sheets/${sid}/view`, null, s.key); setMeta(s.key, sid, {view:r.view}); sheetViews[sid] = r.view; } catch {}
  return sheetViews[sid];
}
/* Игрок сам сообщает мастеру, кто за него играет: тренер (текущий и те, чьи фишки уже на столе), ссылка «только просмотр» и состав.
   Так мастер открывает листы из вкладки «Игроки», даже если фишек этого игрока ещё нет на карте. Отправляем, когда что-то изменилось */
let rosterSent = {at:0, hash:"", busy:false, code:""};
async function publishRoster() {
  if (!tb?.view || tb.view.gm || rosterSent.busy) return;
  const ids = new Set(tb.view.tokens.filter(k => k.owner === tb.view.you && k.ref?.sid).map(k => k.ref.sid));
  if (state.cur) ids.add(state.cur);
  const chars = [...ids].map(id => state.chars.find(c => c.id === id)).filter(c => c && !isBlank(c)).slice(0, 6);
  if (!chars.length) return;
  const s = readSync();
  const sheets = chars.map(t => ({sid:t.id, name:t.name, level:t.level, team:t.team.map(p => ({pid:p.id, sp:p.sp, name:monName(p), level:p.level,
    hp:clamp(curHp(t, p), 0, maxHp(t, p)), max:maxHp(t, p), shiny:!!p.shiny, status:p.status || "", mega:megaForm(p)?.k || "", dyn:p.dyn || ""}))}));
  const hash = JSON.stringify(sheets) + (s && chars.map(t => metaOf(s, t.id)?.view || "").join());
  const code = tb.code;
  if (rosterSent.code === code && hash === rosterSent.hash) return;
  if (rosterSent.code === code && Date.now() - rosterSent.at < 8000) {            // HP меняется часто: не чаще раза в 8 секунд, но отправить потом не забываем
    clearTimeout(rosterSent.timer);
    rosterSent.timer = setTimeout(publishRoster, 8200 - (Date.now() - rosterSent.at));
    return;
  }
  rosterSent.busy = true;
  try {
    for (const x of sheets) x.view = await sheetViewId(x.sid);
    await tableOp("roster", {sheets});
    Object.assign(rosterSent, {at:Date.now(), hash, code});
  } catch {} finally { rosterSent.busy = false; }
}
/* свои фишки без ссылки получают её сами, один раз за заход */
let viewBackfill = 0;
function backfillViews() {
  if (!tb?.view || Date.now() - viewBackfill < 20000) return;
  const todo = tb.view.tokens.filter(k => k.owner === tb.view.you && k.ref?.sid && !k.view && k.kind !== "wild");
  if (!todo.length) return;
  viewBackfill = Date.now();
  (async () => { for (const k of todo) { const v = await sheetViewId(k.ref.sid); if (v) await act("edit", {id:k.id, patch:{view:v}}); } })();
}
async function addFromSheet(sid, pid) {
  const found = sheetOf({sid, pid});
  if (!found || !tb?.view) return;
  const {t, p} = found, stats = tokenStats(t, p);
  const avatar = await smallImage((p || t).avatar);
  const view = await sheetViewId(sid);
  await act("add", {token:{kind:p ? "mon" : "trainer", ...stats, avatar, ref:{sid, pid}, view, ...freeCell(stats.size)}});
}
/* «нейтральный тренер»: дикий покемон считается без бонусов тренера */
const wildOwner = level => ({...newTrainer(), level:Math.max(1, Math.min(20, level))});
const winXp = p => Math.round(200 * p.level * sp(p).sr);
function makeWild(spId, level) {
  const s = DATA.species[spId], p = newMon(spId, Math.max(level, s.ml));
  const learned = [...s.mv.start, ...[2, 6, 10, 14, 18].filter(l => l <= p.level).flatMap(l => s.mv["level" + l] || [])].filter(id => has(DATA.moves, id));
  p.moves = [...new Set(learned)].slice(-4).map(id => ({id, used:0}));
  const natures = Object.keys(NATURES);
  p.nature = natures[Math.floor(secureRandom() * natures.length)];
  const [m, f] = String(s.gr).split(":").map(Number);
  p.gender = m + f ? (secureRandom() * (m + f) < m ? "male" : "female") : "none";
  return p;
}
async function addWild(spId, level, count, hidden, mega = "") {
  const form = (MEGAS[spId] || []).find(f => f.k === mega);
  for (let i = 0; i < count; i++) {
    const p = makeWild(spId, level);
    if (form) p.mega = form.k;                       // дикая мега-форма: КД +2, модификаторы ×2, типы и картинка формы
    const t = wildOwner(p.level), stats = tokenStats(t, p);
    const base = form ? form.n : sp(p).n;
    const same = tb.view.tokens.filter(k => k.kind === "wild" && k.sp === spId && (k.mega || "") === (form ? form.k : "")).length;
    const name = `${base}${same || count > 1 ? " " + (same + 1) : ""}`;
    const r = await tableOp("add", {token:{kind:"wild", ...stats, mega:form ? form.k : "", color:TYPES[typesOf(p)[0]]?.[1] || "", name, hp:stats.max, xp:winXp(p), mon:p, hidden, ...freeCell(stats.size)}});
    /* ответ сервера придёт и в общем обновлении; здесь только занимаем клетку для следующего */
    await tableRefresh();
    if (!r) break;
  }
}
async function tableRefresh() {
  if (!tb) return;
  const code = tb.code, view = await tableApi("GET", `/tables/${code}`, null, tb.key).catch(() => null);
  if (view && tb?.code === code) tableApply(view);
}
const wildMon = k => {
  const p = k.mon ? cleanTrainer({id:"wild", team:[k.mon]}).team[0] : null;
  if (p) Object.assign(p, {status:has(STATUS, k.status) ? k.status : "", fx:SHEET_CONDS.filter(c => (k.cond || []).includes(c)), lost:Math.max(0, k.max - k.hp)});
  return p;
};

/* ---------- экран ---------- */
const myTurnToken = () => tb.view.tokens.find(k => k.id === tb.view.combat.turn);
const canMove = k => tb.view.gm || k.owner === tb.view.you;
const seatName = no => tb.view.seats.find(s => s.no === no)?.name || "";
/* пиксель-арт: совсем маленькая картинка или в ней мало цветов (у фото и рисунков их тысячи) */
function isPixelArt(img) {
  if (Math.max(img.width, img.height) < 96) return true;
  if (img.width * img.height > 2e6) return false;
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const g = c.getContext("2d", {willReadFrequently:true});
  g.drawImage(img, 0, 0);
  const px = new Uint32Array(g.getImageData(0, 0, c.width, c.height).data.buffer), seen = new Set();
  for (let i = 0; i < px.length; i++) { seen.add(px[i]); if (seen.size > 256) return false; }
  return true;
}
/* фото и рисунки: WebP, а где браузер его не умеет (Safari) — JPEG. PNG на столе значит «пиксель-арт» */
function lossy(canvas, quality) {
  const data = canvas.toDataURL("image/webp", quality);
  return data.startsWith("data:image/webp") ? data : canvas.toDataURL("image/jpeg", quality);
}
const pixelClass = src => src.startsWith("data:image/png") ? " pixel" : "";
function tokenPicture(k) {
  const photo = safeImg(k.avatar);
  if (photo) return `<img class="photo${pixelClass(photo)}" src="${photo}" alt="" draggable="false">`;
  if (has(DATA.species, k.sp)) {
    /* мега-форма: её картинка, если она есть на сервере; иначе обычная с подсветкой фишки */
    const gpic = k.dyn === "g" && gmaxPic(gmaxFileOf(k.sp));
    if (gpic) return `<img class="art" src="${gpic}" alt="" draggable="false">`;
    const mf = k.mega && (MEGAS[k.sp] || []).find(f => f.k === k.mega), mpic = mf && megaPic(mf.f);
    if (mpic) return `<img class="art" src="${mpic}" alt="" draggable="false">`;
    /* крупный арт, а пока его пачка грузится — пиксельный значок */
    const a = artOf(k.sp), pic = a && (k.shiny && a[1] || a[0]);
    if (pic) return `<img class="art" src="data:image/webp;base64,${pic}" alt="" draggable="false">`;
    if (spriteSrc(k.sp)) return `<img class="pix" src="${spriteSrc(k.sp)}" alt="" draggable="false">`;
  }
  if (k.kind === "npc") {
    const face = has(OAK.faces, k.name) && FACE_ART[OAK.faces[k.name]];
    return face ? `<img class="photo pixel" src="${face}" alt="" draggable="false">` : roleIcon(k.name);
  }
  return `<b>${esc(k.name.slice(0, 2))}</b>`;
}
/* значок персонажа без своей картинки: простой силуэт по роли, угаданной из имени */
const ROLE_ICONS = [
  [/оак|профессор|уч[её]н/i, "M9 2h6v2h-1v5.5l5.600 9A2.300 2.300 0 0 1 17.600 22H6.400a2.300 2.300 0 0 1-2-3.500l5.600-9V4H9z"],
  [/джованни|босс|главар|лидер/i, "M2.500 7l5 4.500L12 4l4.500 7.500 5-4.500-2 12h-15zM4.500 20.500h15V22h-15z"],
  [/rocket|рядов|напарни|бандит|вор/i, "M2 9c3.500-2.500 7-2.200 10 0 3-2.200 6.500-2.500 10 0 0 5.500-2.500 8-5.500 8-2.200 0-3.200-2.500-4.500-2.500S9.700 17 7.500 17C4.500 17 2 14.500 2 9zm3.500 2.500a2.500 1.600 0 1 0 5 0 2.500 1.600 0 1 0-5 0zm8 0a2.500 1.600 0 1 0 5 0 2.500 1.600 0 1 0-5 0z"],
  [/joy|сестра|доктор|врач/i, "M12 21S3 15.500 3 9.200A4.700 4.700 0 0 1 12 7a4.700 4.700 0 0 1 9 2.200C21 15.500 12 21 12 21z"],
  [/продавец|торгов|клерк|лавочн/i, "M4.500 8h15l-1.200 13H5.700zm4-1a3.500 3.500 0 0 1 7 0v1h-1.800V7a1.700 1.700 0 0 0-3.400 0v1H8.500z"],
];
const ROLE_PERSON = "M12 3a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM3.500 21c0-4.500 4.300-7 8.500-7s8.500 2.500 8.500 7z";
const roleIcon = name => `<svg class="role" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${(ROLE_ICONS.find(([re]) => re.test(name))?.[1]) || ROLE_PERSON}"/></svg>`;
/* крошечный рисуется в полклетки, но по правилам стоит в целой */
const cellsOf = k => Math.max(1, k.size);
/* где рисовать маленькую фишку внутри клетки: одна — по центру; рядом с кем-то — в углу, чтобы никого не закрывать */
const RIDE_SPOTS = [[.64, -.14], [-.14, -.14], [.64, .64], [-.14, .64]];
function nudge(k) {
  if (k.size >= 1) return [0, 0];
  const same = tb.view.tokens.filter(x => x.size < 1 && x.x === k.x && x.y === k.y);
  const under = tb.view.tokens.some(x => x.size >= 1 && k.x >= x.x && k.x < x.x + x.size && k.y >= x.y && k.y < x.y + x.size);
  if (!k.on && !under && same.length < 2) return [(1 - k.size) / 2, (1 - k.size) / 2];
  return RIDE_SPOTS[Math.max(0, same.indexOf(k)) % RIDE_SPOTS.length];
}
const ridersOf = id => tb.view.tokens.filter(x => x.on === id);
const hpRatio = k => k.part !== undefined ? k.part : k.max ? clamp(k.hp / k.max, 0, 1) : 0;
const hpClass = r => r > .5 ? "" : r > .2 ? "mid" : "low";
function tokenHtml(k) {
  const g = tb.view.grid, r = hpRatio(k), down = r === 0 && (k.max || k.part !== undefined), [ux, uy] = nudge(k);
  return `<div class="tok${isFoe(k) ? " foe" : ""}${k.id === tb.sel ? " sel" : ""}${k.id === tb.view.combat.turn ? " turn" : ""}${k.hidden ? " hid" : ""}${down ? " down" : ""}${canMove(k) ? " mine" : ""}${k.size < 1 ? " small" : ""}${k.on ? " rider" : ""}${k.mega ? " megatok" : ""}${k.dyn ? " dynatok" : ""}${tb.fx?.id === k.id ? " tfx " + tb.fx.kind : ""}" data-token="${esc(k.id)}"
    style="--ring:${ringOf(k)};left:${g.ox + (k.x + ux) * g.size}px;top:${g.oy + (k.y + uy) * g.size}px;width:${k.size * g.size}px;height:${k.size * g.size}px;font-size:${Math.max(11, g.size * .17)}px" title="${esc(k.name)}">
    <span class="face">${tokenPicture(k)}</span>
    ${k.shiny ? '<span class="mark spark" aria-label="шайни">✨</span>' : ""}${k.dyn && k.dynT ? `<span class="dynt" title="Осталось ходов Dynamax">${k.dynT}</span>` : ""}<span class="marks">${has(STATUS, k.status) ? `<span class="mark" style="background:${STATUS_COLOR[k.status]}">${STATUS[k.status][0]}</span>` : ""}${(k.cond || []).filter(c => has(CONDS, c)).map(c => `<span class="mark">${CONDS[c]}</span>`).join("")}</span>
    <span class="hpbar"><i class="${hpClass(r)}" style="width:${r * 100}%"></i></span><span class="label">${esc(k.name)}</span></div>`;
}
function worldSize() {
  const v = tb.view, g = v.grid;
  return v.map ? [v.map.w, v.map.h] : [g.cols * g.size, g.rows * g.size];
}
const placeWorld = () => { const w = $("#world"); if (w) w.style.transform = `translate(${board.x}px,${board.y}px) scale(${board.zoom})`; };
function fitBoard() {
  const el = $("#board");
  if (!el || !tb?.view) return;
  const [w, h] = worldSize();
  /* оставляем место под строку хода сверху и приёмы снизу */
  const top = 48, bottom = Math.max($("#tbhot")?.offsetHeight || 0, 60), free = Math.max(120, el.clientHeight - top - bottom);
  const left = 56, wide = Math.max(120, el.clientWidth - left);
  board.zoom = clamp(Math.min(wide / w, free / h) * .98, .08, 2.5);
  board.x = left + (wide - w * board.zoom) / 2;
  board.y = top + (free - h * board.zoom) / 2;
  placeWorld();
}
/* на длинной карте (Route 1) целиком всё выходит слишком мелким: показываем во всю ширину то место, где фишки */
function focusBoard() {
  fitBoard();
  const el = $("#board"), v = tb?.view;
  if (!el || !v || v.grid.rows <= 24 || v.grid.size * board.zoom >= 28) return;
  const [w, h] = worldSize(), wide = Math.max(120, el.clientWidth - 56);
  const at = v.tokens.length ? v.tokens.reduce((sum, k) => sum + k.y, 0) / v.tokens.length : v.grid.rows / 2;
  board.zoom = clamp(wide / w * .98, .08, 2.5);
  board.x = 56 + (wide - w * board.zoom) / 2;
  board.y = clamp(el.clientHeight / 2 - (v.grid.oy + at * v.grid.size) * board.zoom, el.clientHeight - h * board.zoom - 60, 48);
  placeWorld();
}
function zoomAt(factor, cx, cy) {
  const next = clamp(board.zoom * factor, .08, 4);
  board.x = cx - (cx - board.x) * next / board.zoom;
  board.y = cy - (cy - board.y) * next / board.zoom;
  board.zoom = next;
  placeWorld();
}
function turnBanner() {
  const c = tb.view.combat;
  if (tb.offline) return '<div class="vtt-banner warnb">Нет связи с сервером, пробую снова…</div>';
  if (!c.on) return "";
  const k = myTurnToken(), you = k && !tb.view.gm && k.owner === tb.view.you;
  return `<div class="vtt-banner${you ? " you" : ""}">Раунд ${c.round} · ${k ? (you ? "ваш ход: " : "ходит ") + esc(k.name) : c.unseen ? "ходит кто-то невидимый" : "—"}
    ${tb.view.gm ? '<button class="btn mini success" data-act="tbnext">Следующий ход</button>' : ""}</div>`;
}

/* ---------- боковая панель ---------- */
const dice20 = mod_ => 1 + Math.floor(secureRandom() * 20) + mod_;
/* у части приёмов область есть только в тексте дальности («на себя (конус 15 фт.)»): достаём её оттуда, иначе приём ушёл бы в самого себя */
const SHAPE_TEXT = {"конус":"cone", "линия":"line", "эманация":"radius", "радиус":"radius", "сфера":"radius", "куб":"square", "квадрат":"square"};
function autoOf(id) {
  const base = has(DATA.auto || {}, id) ? DATA.auto[id] : {};
  if (!has(DATA.moves, id)) return base;
  /* «или половина при успехе» написано только в описании: без этого успешный спасбросок давал 0 урона */
  const text = String(DATA.moves[id].d || "");
  const half = !base.h && DATA.moves[id].sv && /half as much|half damage|half the damage|вдвое меньше|половин/i.test(text) ? {...base, h:"half"} : base;
  if (half.a) return half;
  const hit = /(конус|линия|эманация|радиус|сфера|куб|квадрат)\s*(\d+)/i.exec(String(DATA.moves[id].r));
  return hit ? {...half, a:[SHAPE_TEXT[hit[1].toLowerCase()], num(hit[2])]} : half;
}
const moveMode = m => m.kind === "healing" ? "heal" : m.atk ? "attack" : m.sv ? "save" : m.dice ? "auto" : "none";
const moveRange = m => { const text = String(m.r); return /ближний бой|касание/.test(text) ? 5 : num(/(\d+)\s*фт/.exec(text)?.[1], 0); };
const selfMove = m => /^на себя/.test(String(m.r));
/* чьи приёмы я могу применять: своих покемонов, а мастер — ещё и диких */
function movesOf(k) {
  if (!k) return null;
  const found = k.owner === tb.view.you ? sheetOf(k.ref) : null;
  if (found?.p) return {t:found.t, p:found.p, own:true};
  const p = tb.view.gm ? wildMon(k) : null;
  return p ? {t:wildOwner(p.level), p, own:false} : null;
}
/* тот, чьи приёмы сейчас внизу карты: последний выбранный, иначе тот, чей ход, иначе единственный свой */
function heroToken() {
  const byId = id => tb.view.tokens.find(k => k.id === id);
  const picked = byId(tb.hero);
  if (menuOf(picked)) return picked;
  const turn = byId(tb.view.combat.turn);
  if (menuOf(turn)) return turn;
  return tb.view.tokens.find(k => k.owner === tb.view.you && !isFoe(k) && menuOf(k)) || null;
}
function pickToken(id) {
  tb.sel = id;
  const pick = tb.view.tokens.find(k => k.id === id);
  if (menuOf(pick) && (tb.hero !== id || tb.menu?.screen === "closed")) { tb.hero = id; tb.info = ""; tb.menu = {id, screen:"main"}; }
}
/* одна строка «что делать дальше» */
function nextStep() {
  const v = tb.view, go = (act_, label, arg = "") => `<button class="btn mini success" data-act="${act_}" data-arg="${arg}">${label}</button>`;
  const mine = v.tokens.filter(k => k.owner === v.you), turn = v.tokens.find(k => k.id === v.combat.turn);
  if (v.gm) {
    if (!v.tokens.length) return ["Начните с покемонов. Карту можно загрузить на вкладке «Стол».", go("tbtab", "Добавить покемонов", "add")];
    if (!v.combat.on) return v.order.length ? ["Инициатива есть.", go("tbstart", "Начать бой")] : ["Можно расставлять фишки. Когда все готовы:", go("tbinitall", "Кинуть инициативу всем")];
    if (!turn || !isFoe(turn)) return [`Ходит ${turn ? turn.name : "кто-то из игроков"}. Ждём.`, ""];
    return movesOf(turn) ? [`Ход ${turn.name}: перетащите фишку, нажмите приём, щёлкните по цели.`, ""] : [`Ход ${turn.name}: перетащите фишку, урон ставится в панели справа.`, ""];
  }
  if (!mine.length) return state.chars.some(c => !isBlank(c)) ? ["Выставьте на стол своего тренера и покемона.", go("tbtab", "Добавить", "add")]
    : ["Здесь пока нет ваших тренеров.", go("connectopen", "Подключить свои листы")];
  if ((v.combat.on || v.order.length) && mine.some(k => k.init === null)) return ["Киньте инициативу за своих.", go("tbinitall", "Инициатива")];
  if (!v.combat.on) return ["Можно двигаться и пробовать приёмы. Бой начнёт мастер.", ""];
  if (turn?.owner === v.you) return ["Ваш ход: перетащите фишку, нажмите приём, щёлкните по цели.", ""];
  return [`Ходит ${turn ? turn.name : "противник"}. Ждём.`, ""];
}
/* ресурсы хода: во что обходится приём (по времени накладывания) и можно ли его сейчас */
const COST_OF = {"1 действие":"a", "бонусное действие":"b", "реакция":"r"};
const COST_RU = {a:"Действие", b:"Бонусное действие", r:"Реакция"};
const costOf = id => COST_OF[DATA.moves[id]?.tm] || "a";
const NUM_WORD = {two:2, three:3, four:4, five:5};
/* серии ударов по описанию: chain — «брось d4, на 3–4 бей ещё», fixed — «сделай N атак», burst — число снарядов бросается d4 */
function multiOf(id) {
  const d = DATA.moves[id]?.d || "";
  if (/roll a d4\. On a result of 3 or 4, you immediately strike again/i.test(d))
    return {kind:"chain", cap:/one last time/i.test(d) ? 3 : NUM_WORD[(/up to a total of (\w+) times/i.exec(d) || [])[1]] || 4};
  if (/rolling 1d4 on a hit[^.]*number of|number shown/i.test(d)) return {kind:"burst"};
  const m = /\bmake (two|three|four|five)\b[^.]{0,25}\b(attacks?|attack rolls?)\b/i.exec(d);
  if (m && id !== "rollout") return {kind:"fixed", n:NUM_WORD[m[1].toLowerCase()], stop:/as soon as one attack misses/i.test(d)};
  return null;
}
/* то же правило, что у стола: учёт идёт только в бою и у фишек в очереди; стол всё равно перепроверяет */
function whyNot(k, key) {
  const v = tb.view;
  if (!v.combat.on || k.init === null || k.init === undefined) return "";
  if (k.spent?.[key]) return `${COST_RU[key]} уже потрачено`;
  if (key !== "r" && !v.gm && v.combat.turn && v.combat.turn !== k.id) return "Не ход этой фишки";
  return "";
}
/* полоска ресурсов хода в боевом окне; мастер может вернуть потраченный щелчком */
function resStrip(k) {
  const v = tb.view;
  if (!v.combat.on || k.init === null || k.init === undefined) return "";
  return `<div class="cmdres" aria-label="Ресурсы хода">${["a", "b", "r"].map(key => {
    const off = !!k.spent?.[key], label = {a:"Действие", b:"Бонус", r:"Реакция"}[key];
    return v.gm ? `<button class="rp${off ? " off" : ""}" data-act="tbres" data-arg="${esc(k.id)}|${key}" title="${off ? "Вернуть" : "Потратить"}: ${COST_RU[key]}"><i></i>${label}</button>`
      : `<span class="rp${off ? " off" : ""}" title="${COST_RU[key]}${off ? ": потрачено" : ""}"><i></i>${label}</span>`;
  }).join("")}</div>`;
}
/* ---------- превращения: круглый переключатель слева от приёмов ----------
   Мега и Dynamax включаются заранее и срабатывают на первом приёме (сначала анимация, потом действие).
   Z-Move оставляет доступным только приём типа Z-Crystal и заменяет его Z-версией, а после удара гаснет.
   Включённый Dynamax уже не выключить: он кончается со сменой покемона, потерей сознания, концом боя или временных хитов. */
const TF_LABEL = {mega:"МЕГА", z:"Z-MOVE", dyn:"MAX"};
const TF_GLYPH = {mega:"M", z:"Z", dyn:"D"};
const tfOf = k => (tb?.tf && tb.tf.id === k.id ? tb.tf : null);
function tfVar(k, p, move) {
  const tf = tfOf(k)?.kind || "";
  if (isDyn(p) || tf === "dyn") return "max";
  if (tf === "z") return heldZTypes(p).includes(DATA.moves[move].t) ? "z" : "blocked";
  return "";
}
const firstBad = list => (list.find(x => !x[1]) || [""])[0];
function tfList(c) {
  const {t, p} = c, out = [];
  /* переключатель виден, только если есть и браслет тренера, и предмет у покемона: без них его нет вовсе */
  if (p.items.includes("megalite-stone") && hasKeyStone(t)) { const bad = firstBad(megaChecks(t, p)); out.push({kind:"mega", ok:!bad, why:bad}); }
  if (heldZTypes(p).length && hasGear(t, "z-ring")) {
    const mv = p.moves.find(x => DATA.moves[x.id] && heldZTypes(p).includes(DATA.moves[x.id].t));
    const bad = mv ? zWhy(t, p, mv.id) : "среди приёмов нет приёма типа Z-Crystal";
    out.push({kind:"z", ok:!bad, why:bad});
  }
  if (hasGear(t, "dynamax-band") && p.level >= 10) { const bad = firstBad(dynChecks(t, p)); out.push({kind:"dyn", ok:!bad, why:bad}); }
  return out;
}
const tfLabel = (kind, p) => kind === "dyn" ? (dynKind(p) === "g" ? "G-MAX" : "MAX") : TF_LABEL[kind];
function tfButton(c, k) {
  if (!c.own) return "";
  const p = c.p, fixed = isDyn(p) ? "dyn" : isMega(p) ? "mega" : "";
  if (fixed) return `<div class="tfwrap"><span class="tfbtn on ${fixed} fixed" title="${fixed === "dyn" ? (p.dyn === "g" ? "Gigantamax" : "Dynamax") + ": закончится со сменой покемона, потерей сознания или концом боя" : "Мега-форма"}">${TF_GLYPH[fixed]}</span><small>${tfLabel(fixed, p)}</small></div>`;
  const list = tfList(c);
  if (!list.length) return "";
  /* по кнопке на каждое доступное превращение; повторный щелчок отжимает: форма в этот ход не используется */
  const cur = tfOf(k);
  const forms = cur?.kind === "mega" && !cur.form ? MEGAS[p.sp] || [] : [];
  const pick = forms.length ? `<div class="tfpick" role="menu">${forms.map(f => `<button role="menuitem" data-act="tbtfform" data-arg="${esc(k.id)}|${esc(f.k)}">${esc(f.n)}</button>`).join("")}</div>` : "";
  return `<div class="tfwrap">${pick}${list.map(x => {
    const on = cur?.kind === x.kind, title = on ? `${tfLabel(x.kind, p)} включён: нажмите, чтобы не использовать форму в этот ход` : x.ok ? `Включить: ${tfLabel(x.kind, p)}` : `Недоступно: ${x.why}`;
    return `<div class="tfone"><button class="tfbtn ${x.kind}${on ? " on" : ""}" data-act="tbtf" data-arg="${esc(k.id)}|${x.kind}" aria-pressed="${on}"${!on && !x.ok ? " disabled" : ""} title="${esc(title)}">${TF_GLYPH[x.kind]}</button><small>${tfLabel(x.kind, p)}</small></div>`;
  }).join("")}</div>`;
}
function hotCard(c, k, x) {
  const v = c.own ? tfVar(k, c.p, x.id) : "", dynamax = v === "max", zmove = v === "z", blocked = v === "blocked";
  const calc = moveCalc(c.t, c.p, x.id, dynamax ? "max" : zmove ? "z" : ""), m = calc.m, shape = autoOf(x.id).a, left = m.pp ? Math.max(0, m.pp - x.used) : null;
  const guard = dynamax && !maxDamaging(m);
  const line = guard ? "до своего хода: атаки по вам с помехой" : [calc.atk !== null && !dynamax && !zmove ? `атака ${sign(calc.atk)}` : calc.atk !== null || dynamax ? "не промахивается" : "", calc.dc && !guard ? `Сл ${calc.dc} ${m.sv.map(a => ABRU[a] || a).join("/")}` : "",
    calc.dmg ? (m.kind === "healing" ? "лечит " : "") + esc(calc.dmg) : "", shape ? `${SHAPE_RU[shape[0]]} ${shape[1]} фт.` : m.r ? esc(m.r) : "",
    costOf(x.id) === "b" ? "бонусное" : costOf(x.id) === "r" ? "реакция" : "",
    (mu => mu && !v ? (mu.kind === "fixed" ? `${mu.n} атаки` : mu.kind === "chain" ? `серия до ${mu.cap}` : "серия") : "")(multiOf(x.id))].filter(Boolean).join(" · ");
  const why = whyNot(k, costOf(x.id)) || (blocked ? "Включён Z-Move: доступен только приём типа Z-Crystal" : "");
  const active_ = tb.aim?.actor === k.id && tb.aim.move === x.id;
  const name = dynamax ? maxName(m, c.p) : zmove ? zName(m) : m.n;
  return `<div class="hotmove${active_ ? " on" : ""}${dynamax ? " max" : ""}${zmove ? " zmv" : ""}${blocked ? " blocked" : ""}${m.t === "normal" && !v ? " plain" : ""}" style="--c:var(--${esc(m.t)})">
    <button class="use" data-act="tbaim" data-arg="${esc(k.id)}|${x.id}"${(left === 0 && !dynamax) || k.hp <= 0 || why ? " disabled" : ""}${why ? ` title="${esc(why)}"` : ""}><i class="ring" title="${esc(TYPES[m.t]?.[0] || m.t)}"></i><span class="mn"><b>${esc(name)}</b><small>${line}</small></span><span class="pp${dynamax ? " maxtag" : zmove ? " ztag" : ""}">${dynamax ? "MAX" : zmove ? "Z" : left === null ? "—" : `${left}/${m.pp}`}</span></button>
    <button class="what" data-act="tbinfo" data-arg="${x.id}" aria-label="Описание ${esc(name)}" aria-expanded="${tb.info === x.id}">?</button></div>`;
}
function tfBar(c, k) {
  if (!c.own) return "";
  const tf = tfOf(k)?.kind || "", name = c.p.dyn === "g" || (tf === "dyn" && dynKind(c.p) === "g") ? "Gigantamax" : "Dynamax";
  if (isDyn(c.p)) return `<p class="dynbar"><b>${name}</b>${c.p.dynT ? `: осталось ${dynLeft(c.p.dynT)}` : ""}. Урон дважды (лучший), приёмы не промахиваются, PP не тратятся
    <button class="btn mini subtle dynoff" data-act="tbdynend" data-arg="${esc(k.id)}">Закончить</button></p>`;
  if (tf === "dyn") return `<p class="dynbar"><b>${name}</b> включится на первом приёме: приёмы станут Max, урон дважды, временные хиты</p>`;
  if (tf === "z") return `<p class="zbar"><b>Z-Move</b>: доступен только приём типа Z-Crystal, не промахивается, Сл +5, кости и MOVE ×2</p>`;
  if (tf === "mega") { const f = (MEGAS[c.p.sp] || []).find(x => x.k === tfOf(k).form); return `<p class="megabar"><b>${f ? esc(f.n) : "Мега-форма"}</b>: включится на первом приёме</p>`; }
  return "";
}
/* что фишка умеет в бою: у покемона — его приёмы, у своего тренера — окно без приёмов (атаки листа подключаются ниже) */
function menuOf(k) {
  if (!k || k.kind === "trainer" || k.kind === "npc") return null;
  const c = movesOf(k);
  return c && c.p ? c : null;
}
const menuState = k => { const m = tb.menu ||= {id:"", screen:"main"}; if (m.id !== k.id) { m.id = k.id; m.screen = "main"; } return m; };
const spriteOf = k => has(DATA.species, k.sp) ? sprite(k.sp, k.shiny, null) : `<span class="sprite"><b>${esc((k.name || "?").slice(0, 2))}</b></span>`;
const trainerAttacks = (t) => (typeof dndAttacks === "function" ? dndAttacks(t) : []);
const inPlay = (t, p) => tb.view.tokens.find(x => x.owner === tb.view.you && x.ref?.sid === t.id && (x.ref.pid || "") === (p?.id || ""));
const SWS_ICON = {mon: icoImg("mon"), bag: icoImg("bag"), run: icoImg("run"), fight: icoImg("battle")};
const swsBtn = (arg, label, cls, icon, off) => `<button class="swsbtn ${cls}" data-act="tbmenu" data-arg="${arg}"${off ? " disabled" : ""} aria-label="${label}"><span>${label}</span><i>${icon}</i></button>`;
/* карточка хитов как в игре: имя, уровень, полоса и числа */
function hpCard(k, cls, lv, known) {
  const ratio = known ? hpRatio(k) : k.part;
  return `<div class="swscard ${cls}" style="--ring:${ringOf(k)}"><b class="nm">${esc(k.name)}</b>${lv ? `<span class="lv">Ур. <b>${lv}</b></span>` : ""}
    <div class="swsbar"><i class="${hpClass(ratio)}" style="width:${Math.max(0, Math.min(1, ratio)) * 100}%"></i></div>${known ? `<span class="hpn">${k.hp}/${k.max}</span>` : ""}${k.status ? `<em class="st">${esc(STATUS[k.status]?.[0] || "")}</em>` : ""}</div>`;
}
function cardsHtml() {
  const v = tb.view, hero = heroToken(), c = hero && menuOf(hero), sel = v.tokens.find(x => x.id === tb.sel), turn = v.tokens.find(x => x.id === v.combat.turn);
  const foe = [sel, turn].find(x => x && isFoe(x) && x.id !== hero?.id);
  const lvOf = (k, cc) => cc ? (cc.p ? cc.p.level : cc.t.level) : (k.mon?.level || k.lv || "");
  return `${hero && c ? hpCard(hero, "ally", lvOf(hero, c), hero.hp !== undefined) : ""}${foe ? hpCard(foe, "foe", lvOf(foe, null), foe.hp !== undefined) : ""}`;
}
function commandWindow(k, c) {
  const m = menuState(k), foe = isFoe(k), key = k.id + "|" + m.screen, fresh = m.anim !== key, back = "";
  m.anim = key;
  const down = k.hp <= 0;
  if (m.screen === "closed") return `<button class="cmdopen" data-act="tbmenu" data-arg="main" style="--ring:${ringOf(k)}">Меню боя</button>`;
  const close = `<button class="cmdback" data-act="tbmenu" data-arg="${m.screen === "main" ? "closed" : "main"}" aria-label="${m.screen === "main" ? "Скрыть меню" : "Назад"}" title="Назад (B)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
  if (m.screen === "main") return `<div class="cmd sws${fresh ? " fresh" : ""}" style="--ring:${ringOf(k)}">${close}<div class="swslist">
    ${tb.view.combat.on && tb.view.combat.turn === k.id ? '<button class="swsend" data-act="tbnext"><span>Закончить ход</span></button>' : ""}
    <button class="swsbtn cmdfight sel" data-act="tbmenu" data-arg="fight" aria-label="Приёмы"><span>Fight</span><i>${SWS_ICON.fight}</i></button>
    ${swsBtn("mon", "Pokémon", "cmdmon", SWS_ICON.mon, foe)}${swsBtn("bag", "Bag", "cmdbag", SWS_ICON.bag, foe)}${swsBtn("run", "Run", "cmdrun", SWS_ICON.run)}</div>${resStrip(k)}</div>`;
  if (m.screen === "fight") {
    if (!c.p) {
      const list = trainerAttacks(c.t);
      return `<div class="cmd sws wide${fresh ? " fresh" : ""}" style="--ring:${ringOf(k)}">${close}<div class="hotmoves">${list.length ? list.map(x => `<div class="hotmove plain"><button class="use" data-act="tbdnd" data-arg="${esc(k.id)}|${esc(x.id)}"><i class="ring"></i><span class="mn"><b>${esc(x.name)}</b><small>${esc(x.kind)} · ${esc(x.line)}</small></span></button></div>`).join("")
        : '<p class="swsnote">У тренера нет атак: добавьте их на странице «Лист DnD» его карточки.</p>'}</div>${back}</div>`;
    }
    /* подсказка к приёму меняется вместе с приёмом: у Max и Z-версии — своё имя, правила и добавка, под ними исходный приём */
    const info = tb.info && c.p.moves.some(x => x.id === tb.info) ? (() => {
      const base = DATA.moves[tb.info], v = c.own ? tfVar(k, c.p, tb.info) : "";
      const head = v === "max" ? maxName(base, c.p) : v === "z" ? zName(base) : base.n;
      const rule = v === "max" ? `<p class="tfrule max">${esc(maxNote(base, c.p))}</p>` : v === "z" ? `<p class="tfrule z">${esc(zNote(tb.info))}</p>` : "";
      return `<div class="hotinfo"><b>${esc(head)}</b><button class="btn mini subtle" data-act="tbinfo" data-arg="${tb.info}">✕</button>${rule}${v ? `<p class="tiny soft">Исходный приём: ${esc(base.n)}</p>` : ""}<div class="pre">${desc("moves", tb.info, base.d)}</div></div>`;
    })() : "";
    return `${info}<div class="cmd sws wide${fresh ? " fresh" : ""}" style="--ring:${ringOf(k)}">${close}
      <div class="hotrow">${tfButton(c, k)}<div class="hotmoves">${tfBar(c, k)}${c.p.moves.length ? c.p.moves.map(x => hotCard(c, k, x)).join("") : '<p class="swsnote">Приёмы не выбраны: добавьте их в листе.</p>'}</div></div>${resStrip(k)}${back}</div>`;
  }
  if (m.screen === "bag" || m.screen === "mon") return "";
  if (m.screen === "run") {
    return `<div class="cmd sws wide${fresh ? " fresh" : ""}" style="--ring:${ringOf(k)}">${close}<ul class="cmdlist runs">
      <li><button data-act="tbrun" data-arg="dash"${whyNot(k, "a") ? " disabled" : ""}><b>Рывок (Dash)</b><small>скорость удваивается до конца хода</small></button></li>
      <li><button data-act="tbrun" data-arg="disengage"${whyNot(k, "a") ? " disabled" : ""}><b>Отход (Disengage)</b><small>ход не провоцирует атак по возможности</small></button></li>
      <li><button data-act="tbrun" data-arg="dodge"${whyNot(k, "a") ? " disabled" : ""}><b>Уклонение (Dodge)</b><small>атаки по вам с помехой</small></button></li>
      ${tb.view.combat.on && k.init !== null ? '<li><button class="warn" data-act="tbrun" data-arg="flee"><b>Выйти из боя</b><small>фишка уходит из очереди инициативы</small></button></li>' : ""}</ul>${resStrip(k)}${back}</div>`;
  }
  return "";
}
/* боевое окно не должно закрывать выбранную фишку: один раз на фишку поднимаем карту выше окна */
function keepClear(hot) {
  const k = heroToken(), win = hot.querySelector(".cmd, .cmdopen"), el = k && $(`.tok[data-token="${CSS.escape(k.id)}"]`);
  if (!win || !el || board.drag || board.pointers.size) { if (!k) tb.cleared = ""; return; }
  if (tb.cleared === k.id + win.className) return;
  const f = el.getBoundingClientRect(), w = win.getBoundingClientRect(), box = $("#board").getBoundingClientRect();
  tb.cleared = k.id + win.className;
  if (f.bottom <= w.top - 6 || f.top >= w.bottom || f.right < w.left || f.left > w.right) return;
  const up = Math.min(f.bottom - w.top + 14, Math.max(0, f.top - box.top - 10));
  if (up > 0) { board.y -= up; placeWorld(); }
}
function hotbar() {
  const v = tb.view, k = heroToken(), c = menuOf(k), turn = v.tokens.find(x => x.id === v.combat.turn);
  const mineTurn = v.combat.on && turn?.owner === v.you && !isFoe(turn);
  const [text, button] = tb.aim || tb.throw ? ["", ""] : nextStep();
  tb.step = text ? `<div class="hotstep"><span>${esc(text)}</span>${button}${mineTurn ? '<button class="btn mini turnend" data-act="tbnext">Конец хода</button>' : ""}</div>` : "";
  if (!c || tb.aim || tb.throw) return "";
  return commandWindow(k, c);
}
function selectedPanel() {
  const k = tb.view.tokens.find(x => x.id === tb.sel);
  if (!k) return "";
  const mine = canMove(k), found = k.owner === tb.view.you ? sheetOf(k.ref) : null;
  const wild = tb.view.gm && k.kind === "wild" ? wildMon(k) : null;
  const owner = k.owner === 0 ? (k.kind === "wild" ? (k.owned ? "Покемон тренера" : k.mega ? "Дикий покемон · Rogue Mega" : "Дикий покемон") : k.kind === "npc" ? "Персонаж мастера (NPC)" : "Игрок: " + esc(seatName(0))) : `Игрок: ${esc(seatName(k.owner))}`;
  const known = k.hp !== undefined;
  const hp = known ? `<div class="meter"><i class="${hpClass(hpRatio(k))}" style="width:${hpRatio(k) * 100}%"></i></div><p class="tbhp"><b>${k.hp}</b> / ${k.max} HP${k.temp ? ` · +${k.temp} врем.` : ""}</p>`
    : `<div class="meter"><i class="${hpClass(k.part)}" style="width:${k.part * 100}%"></i></div><p class="small soft">${k.part === 0 ? "Без сознания" : k.part > .5 ? "Держится бодро" : k.part > .2 ? "Заметно ранен" : "Еле стоит"}</p>`;
  const s = has(DATA.species, k.sp) ? DATA.species[k.sp] : null;
  return `<section class="tbsel" data-id="${esc(k.id)}" style="--ring:${ringOf(k)}"><div class="row"><span class="tbpic">${tokenPicture(k)}</span><span class="grow"><b>${esc(k.name)}</b>${k.shiny ? " ✨" : ""}<br><span class="small soft">${owner}${wild ? ` · ур. ${wild.level}` : ""}</span>${s ? types(wild ? typesOf(wild) : found?.p ? typesOf(found.p) : s.t) : ""}</span>
      <button class="btn mini subtle" data-act="tbunsel" aria-label="Снять выделение">✕</button></div>
    ${hp}
    ${mine && known ? `<div class="row"><input class="num" type="number" id="tbamt" min="0" placeholder="0" aria-label="Сколько хитов"><button class="btn mini danger" data-act="tbhit">Урон</button><button class="btn mini success" data-act="tbheal">Лечить</button></div>
    <p class="small">КД <b>${k.ac}</b> · скорость <b>${k.speed}</b> фт. · инициатива ${sign(k.initMod)}</p>`
    : `${has(STATUS, k.status) ? `<p>${statusTag(k.status)}</p>` : ""}${k.cond.length ? `<p class="small">${k.cond.map(c => CONDS[c]).filter(Boolean).join(", ")}</p>` : ""}`}
    ${mine && known ? `<div class="row"><label class="small">Статус <select id="tbstatus">${opts([["","нет"], ...Object.entries(STATUS).map(([id, v]) => [id, v[0]])], k.status)}</select></label>
      <button class="btn mini" data-act="tbinit" data-arg="${esc(k.id)}">${k.init === null ? "Инициатива" : `Инициатива: ${k.init}`}</button>${k.init !== null ? `<button class="btn mini subtle" data-act="tbnoinit" data-arg="${esc(k.id)}">Убрать из боя</button>` : ""}</div>
    <div class="tbconds">${Object.entries(CONDS).map(([id, name]) => `<button class="${k.cond.includes(id) ? "on" : ""}" aria-pressed="${k.cond.includes(id)}" data-act="tbcond" data-arg="${id}">${name}</button>`).join("")}</div>
    ${k.cond.includes("confused") ? confusedHelp(confusedHitOf(k)) : ""}${k.cond.includes("flinched") ? FLINCHED_HELP : ""}
    ${has(STATUS, k.status) ? `<p class="small soft">${STATUS[k.status][1]}</p>` : ""}` : ""}
    ${dynBlock(k)}${rogueBlock(k)}${bindBlock(k)}${catchBlock(k)}${giveBlock(k)}
    ${tb.view.gm && (k.mon || k.kind === "npc") ? `<div class="row"><button class="btn mini" data-act="tbstats" data-arg="${esc(k.id)}">Стат-блок</button></div>` : ""}
    ${tb.view.gm && k.owner === 0 ? `<div class="row"><button class="btn mini subtle" data-act="tbface" data-arg="${esc(k.id)}">Своя картинка</button>${k.avatar ? `<button class="btn mini subtle" data-act="tbnoface" data-arg="${esc(k.id)}">Убрать картинку</button>` : ""}</div>` : ""}
    <div class="row">${found ? '<button class="btn mini subtle" data-act="tbsheet">Открыть лист</button>' : ""}${tb.view.gm && k.view && !found ? '<button class="btn mini" data-act="tbsheet">Лист игрока</button>' : ""}${tb.view.gm ? `<button class="btn mini subtle" data-act="tbhide">${k.hidden ? "Показать игрокам" : "Скрыть"}</button><label class="small">Размер <select id="tbsize">${opts([[.5,"½"],[1,"1×1"],[2,"2×2"],[3,"3×3"],[4,"4×4"]], k.size)}</select></label>` : ""}
      ${mine ? `<button class="btn mini danger" data-act="tbremove" data-arg="${esc(k.id)}">Убрать со стола</button>` : ""}</div></section>`;
}
/* урон самоудара сбитого с толку: считает лист; для своей фишки, а у мастера ещё и для дикого, у чужого листа числа нет */
function confusedHitOf(k) {
  const own = k.owner === tb.view.you && sheetOf(k.ref);
  if (own?.p) return confusedHit(own.t, own.p);
  const wild = tb.view.gm && k.kind === "wild" && wildMon(k);
  return wild ? confusedHit(wildOwner(wild.level), wild) : null;
}
/* Dynamax/Gigantamax на фишке: сколько ходов осталось и как закончить раньше. Заканчивать может владелец и мастер */
function dynBlock(k) {
  if (!k.dyn) return "";
  const gm = tb.view.gm, owner = k.owner === tb.view.you;
  if (!gm && !owner) return `<p class="small dynbar"><b>${k.dyn === "g" ? "Gigantamax" : "Dynamax"}</b>${k.dynT ? `: осталось ${dynLeft(k.dynT)}` : ""}</p>`;
  return `<div class="dynbar"><b>${k.dyn === "g" ? "Gigantamax" : "Dynamax"}</b>${k.dynT ? `: осталось ${dynLeft(k.dynT)}` : ": до конца боя"}
    <div class="row">${gm ? `<button class="btn mini subtle" data-act="tbdynturn" data-arg="${esc(k.id)}|-1" aria-label="Минус ход">−1</button><button class="btn mini subtle" data-act="tbdynturn" data-arg="${esc(k.id)}|1" aria-label="Плюс ход">+1</button>` : ""}
    <button class="btn mini danger" data-act="tbdynend" data-arg="${esc(k.id)}">Закончить</button></div></div>`;
}
/* привязка: у покемона — к кому, у тренера — кто с ним */
const isPokemon = k => k.kind === "mon" || k.kind === "wild";
function bindBlock(k) {
  const v = tb.view;
  const pick = (list, label, arg) => list.length ? `<div class="row bind">${list.length > 1 ? `<select id="tbbind" aria-label="${label}">${opts(list.map(x => [x.id, x.name]), list[0].id)}</select>` : ""}
    <button class="btn mini" data-act="tbbind" data-arg="${esc(arg)}|${list.length > 1 ? "" : esc(list[0].id)}">${list.length > 1 ? label : `${label}: ${esc(list[0].name)}`}</button></div>` : "";
  if (isPokemon(k)) {
    const carrier = k.on && v.tokens.find(x => x.id === k.on);
    if (carrier) return `<div class="row bind"><span class="small grow">Привязан к: <b>${esc(carrier.name)}</b></span>${canMove(k) || canMove(carrier) ? `<button class="btn mini subtle" data-act="tbunbind" data-arg="${esc(k.id)}">Отвязать</button>` : ""}</div>`;
    return canMove(k) ? pick(v.tokens.filter(x => x.kind === "trainer" && canMove(x)), "Привязать к", `mon:${k.id}`) : "";
  }
  if (k.kind !== "trainer") return "";
  const with_ = ridersOf(k.id).map(r => `<div class="row bind"><span class="small grow">С ним: <b>${esc(r.name)}</b></span>${canMove(r) || canMove(k) ? `<button class="btn mini subtle" data-act="tbunbind" data-arg="${esc(r.id)}">Отвязать</button>` : ""}</div>`).join("");
  return with_ + (canMove(k) ? pick(v.tokens.filter(x => isPokemon(x) && canMove(x) && x.on !== k.id), "Привязать", `trainer:${k.id}`) : "");
}
function fightPanel() {
  const v = tb.view, byId = new Map(v.tokens.map(k => [k.id, k]));
  const rows = v.order.map(id => byId.get(id)).filter(Boolean)
    .map(k => `<li class="${k.id === v.combat.turn ? "on" : ""}" style="--ring:${ringOf(k)}"><button data-act="tbpick" data-arg="${esc(k.id)}"><b>${k.init}</b><span class="tbpic">${tokenPicture(k)}</span><span class="grow">${esc(k.name)}${k.hidden ? " (скрыт)" : ""}</span><span class="hpbar"><i class="${hpClass(hpRatio(k))}" style="width:${hpRatio(k) * 100}%"></i></span></button></li>`).join("");
  const waiting = v.tokens.filter(k => canMove(k) && k.init === null);
  return `<section>${rows ? `<ol class="tborder">${rows}</ol>` : '<p class="small soft">Инициативу ещё никто не кидал.</p>'}
    ${waiting.length ? `<div class="row"><button class="btn mini" data-act="tbinitall">${v.gm ? "Инициатива всем остальным" : "Кинуть инициативу за своих"}</button></div>` : ""}
    ${v.gm ? `<div class="row">${v.combat.on ? '<button class="btn mini subtle" data-act="tbprev">Назад</button><button class="btn mini success" data-act="tbnext">Следующий ход</button>' : rows ? '<button class="btn success" data-act="tbstart">Начать бой</button>' : ""}${rows || v.combat.on ? '<button class="btn mini danger" data-act="tbend">Закончить бой</button>' : ""}</div><div class="row">${fightButton()}</div>` : ""}</section>${v.gm ? xpPanel() : ""}`;
}
/* опыт: сам начисляется за побеждённых диких покемонов; здесь — настройки и награда вручную (например, за бой с тренером) */
function xpPanel() {
  const v = tb.view, names = v.tokens.filter(k => (v.acted || []).includes(k.id)).map(k => k.name);
  return `<section class="tbxp"><h4>Опыт</h4>
    <p class="small">Враг без сознания приносит <b>200 × уровень × SR</b>. Получают выжившие покемоны, которые применяли приёмы в бою${v.xpFull ? ", каждый по полной награде" : ", награда делится поровну"}. Поимка даёт участникам 1/5.</p>
    <p class="small soft">Сейчас участвуют: ${names.length ? names.map(esc).join(", ") : "пока никто"}.</p>
    <label class="small"><input type="checkbox" data-act="tbxpmode"${v.xpFull ? " checked" : ""}> Не делить: каждому участнику полная награда</label>
    <div class="row"><input class="num" id="tbxpamt" type="number" min="1" placeholder="Опыт" aria-label="Сколько опыта"><button class="btn mini success" data-act="tbaward">Раздать${names.length ? " участникам" : " всем на столе"}</button></div>
    <p class="tiny soft">Например, за победу над тренером. Потерявшие сознание тоже получат, если участвовали.</p></section>`;
}
/* кто говорит в журнале: персонаж с картинкой и цветом, а не имя игрока */
function logActor(l) {
  const v = tb.view, k = l.ch ? v.tokens.find(x => x.id === l.ch) : null, no = l.by;
  const name = k?.name || l.chn || (no === 0 ? "Мастер" : l.who);
  const color = k ? ringOf(k) : no === 0 ? NPC_COLOR : seatColor(no);
  const pic = k ? `<span class="tbpic">${tokenPicture(k)}</span>` : `<span class="tbpic init">${esc([...String(name)][0] || "?")}</span>`;
  return {name, color, pic};
}
/* оповещения: значок и цвет по смыслу записи */
function logNote(title) {
  const t = String(title);
  const [cls, icon] = /^Опыт|опыт/.test(t) ? ["xp", "★"] : /награда|Награда/.test(t) ? ["gift", "+"] : /Пойман|пойман/.test(t) ? ["catch", "●"] : /теряет сознание/.test(t) ? ["faint", "✕"]
    : /Бой окончен|в бой|Бой/.test(t) ? ["fight", "⚔"] : ["info", "i"];
  return {cls, icon};
}
function logPanel() {
  const v = tb.view, who = tb.logWho;
  const list = v.log.filter(l => who === "" || l.by === who).reverse();      // свежее наверху
  const lines = list.map(l => {
    if (l.kind === "shiny") return `<li class="sys shinyroll${l.shiny ? " hit" : ""}">${esc(l.title)}${l.total === null ? "" : `: <b>${l.total}</b>`}</li>`;
    if (l.by < 0) { const n = logNote(l.title); return `<li class="sys note ${n.cls}"><i aria-hidden="true">${n.icon}</i><span>${esc(l.title)}</span></li>`; }
    const a = logActor(l);
    return `<li class="roll${l.by === v.you ? " me" : ""}${l.by > 0 ? " pc" : " gmroll"}" style="--ring:${a.color}">${a.pic}<div class="lc"><span class="who"><b class="nm">${esc(a.name)}</b> <time>${clock(l.at)}</time></span><div class="rr"><span class="what">${esc(l.title)}</span>${l.total === null ? "" : `<b class="tot">${l.total}</b>`}</div>${diceChips(l)}${outLines(l)}</div></li>`;
  }).join("");
  const seatLabel = s => { const k = v.tokens.find(x => x.kind === "trainer" && x.owner === s.no); return k?.name || s.name; };
  const filter = [["", "Все", ""], ...v.seats.map(s => [s.no, seatLabel(s), seatColor(s.no)])].map(([no, name, c]) => `<button class="btn mini ${who === no ? "" : "subtle"}" data-act="tbwho" data-arg="${no}" aria-pressed="${who === no}"${c ? ` style="--ring:${c}"` : ""}>${c ? '<i class="dot"></i>' : ""}${esc(name)}</button>`).join("");
  return `<div class="row logfilter">${filter}</div><ul class="tblog" id="tblog">${lines || '<li class="sys">Здесь будет история бросков за столом.</li>'}</ul>`;
}

/* мастер превращает выбранного дикого в мега-форму (Rogue Mega Evolution) и обратно, прямо посреди боя */
function rogueBlock(k) {
  if (!tb.view.gm || k.kind !== "wild" || k.owned || !k.mon || !MEGAS[k.sp]) return "";
  const forms = MEGAS[k.sp];
  return `<div class="row rogue"><span class="small">Rogue Mega:</span>${forms.map(f => `<button class="btn mini ${k.mega === f.k ? "success" : "subtle"}" data-act="tbrogue" data-arg="${esc(k.id)}|${f.k}" aria-pressed="${k.mega === f.k}">${esc(f.n)}</button>`).join("")}${k.mega ? `<button class="btn mini subtle" data-act="tbrogue" data-arg="${esc(k.id)}|">Снять</button>` : ""}</div>`;
}
async function rogueSet(id, key) {
  const k = tb.view.tokens.find(x => x.id === id);
  if (!k?.mon || (k.mega || "") === key) return;
  const raw = {...k.mon, mega:key};
  const p = cleanTrainer({id:"wild", team:[raw]}).team[0], st = tokenStats(wildOwner(p.level), p);
  const form = (MEGAS[k.sp] || []).find(f => f.k === key), was = (MEGAS[k.sp] || []).find(f => f.k === k.mega);
  const base = was ? was.n : sp(p).n, name = k.name.startsWith(base) ? (form ? form.n : sp(p).n) + k.name.slice(base.length) : k.name;
  /* КД считаем сдвигом: свой КД, заданный мастером, не теряется */
  const ac = clamp(k.ac + (form ? 2 : 0) - (was ? 2 : 0), 0, 99);
  await act("edit", {id, patch:{mega:key, types:st.types, def:st.def, color:TYPES[typesOf(p)[0]]?.[1] || k.color, ac, name, mon:raw}});
  tableToast(form ? `${name}: Rogue Mega Evolution, КД +2, модификаторы ×2` : `${name}: мега-форма снята`);
  await tableRefresh();
}

/* ---------- вкладка «Добавить»: поиск вида, форма, уровень, число ---------- */
const WILD_RECENT = "poke5e-table-recent-wild";
const wildState = () => (tb.wild ||= {q:"", mega:""});
const plain = x => String(x).toLowerCase().replace(/é/g, "e");
function wildFind(q) {
  const raw = plain(q.trim());
  return raw ? Object.entries(DATA.species).find(([id, s]) => plain(s.n) === raw || id === raw) || null : null;
}
function wildSuggest(q) {
  const raw = plain(q.trim());
  if (!raw) return [];
  const all = Object.entries(DATA.species), starts = all.filter(([id, s]) => plain(s.n).startsWith(raw)), inside = all.filter(([id, s]) => !plain(s.n).startsWith(raw) && plain(s.n).includes(raw));
  return [...starts, ...inside].slice(0, 7);
}
const recentWild = () => { try { return (JSON.parse(localStorage.getItem(WILD_RECENT)) || []).filter(r => r && has(DATA.species, r.id)).slice(0, 6); } catch { return []; } };
function rememberWild(id, mega) {
  try { localStorage.setItem(WILD_RECENT, JSON.stringify([{id, mega:mega || ""}, ...recentWild().filter(r => !(r.id === id && (r.mega || "") === (mega || "")))].slice(0, 6))); } catch {}
}
const wildChip = (id, mega) => {
  const s = DATA.species[id], f = (MEGAS[id] || []).find(x => x.k === mega);
  return `<button class="tbadd wchip" data-act="tbwpick" data-arg="${esc(id)}|${esc(mega || "")}"><span class="tbpic">${tokenPicture({name:s.n, sp:id, mega:mega || ""})}</span>${esc(f ? f.n : s.n)}</button>`;
};
const typeDots = ts => (ts || []).map(t => `<span class="tdot" style="background:${TYPES[t]?.[1] || "#888"}" title="${esc(TYPES[t]?.[0] || t)}"></span>`).join("");
function wildDyn() {
  const st = wildState(), q = st.q.trim(), hit = wildFind(q);
  if (!q) {
    const rec = recentWild();
    return rec.length ? `<p class="tiny soft">Недавние:</p><div class="tbadds">${rec.map(r => wildChip(r.id, r.mega)).join("")}</div>` : `<p class="tiny soft">Введите имя вида на английском. Например: Zubat, Lucario, Darkrai.</p>`;
  }
  if (!hit) {
    const list = wildSuggest(q);
    return list.length ? `<ul class="wsug" role="listbox" aria-label="Подходящие виды">${list.map(([id, s]) => `<li><button role="option" data-act="tbwpick" data-arg="${esc(id)}|"><span class="tbpic">${tokenPicture({name:s.n, sp:id})}</span><b>${esc(s.n)}</b><span class="wtypes">${typeDots(s.t)}</span><span class="tiny soft">от ур. ${s.ml}</span></button></li>`).join("")}</ul>`
      : '<p class="tiny soft">Такого вида нет. Проверьте написание.</p>';
  }
  const [id, s] = hit, forms = MEGAS[id] || [], form = forms.find(f => f.k === st.mega);
  if (st.mega && !form) st.mega = "";
  const types = form ? form.t : s.t;
  return `<div class="wcard${form ? " mega" : ""}"><span class="tbpic big">${tokenPicture({name:s.n, sp:id, mega:form ? form.k : ""})}</span>
      <div class="grow"><b>${esc(form ? form.n : s.n)}</b><div class="wtypes">${typeDots(types)}<span class="tiny soft">${types.map(t => esc(TYPES[t]?.[0] || t)).join(" / ")}</span></div>
      <span class="tiny soft">с ур. ${s.ml} · SR ${s.sr} · КД ${s.ac + (form ? 2 : 0)}</span></div></div>
    ${forms.length ? `<div class="wform" role="group" aria-label="Форма"><button class="${form ? "" : "on"}" data-act="tbwform" data-arg="" aria-pressed="${!form}">Обычная</button>${forms.map(f => `<button class="${form === f ? "on" : ""}" data-act="tbwform" data-arg="${f.k}" aria-pressed="${form === f}">${esc(f.n)}</button>`).join("")}</div>
      <p class="tiny soft">${form ? "Rogue Mega Evolution: мега-форма без тренера. КД +2, модификаторы характеристик ×2. На столе она не спадает сама, мастер снимет её кнопкой у выбранной фишки." : "Мега-форма без тренера (Rogue Mega Evolution) выбирается здесь."}</p>` : ""}`;
}
function wildGoLabel() {
  const hit = wildFind(wildState().q), n = clamp(num($("#tbcount")?.value, 1), 1, 8);
  if (!hit) return "Выпустить";
  const f = (MEGAS[hit[0]] || []).find(x => x.k === wildState().mega);
  return `Выпустить: ${f ? f.n : hit[1].n}${n > 1 ? ` ×${n}` : ""}`;
}
function paintWild() {
  const dyn = $("#tbwilddyn"), go = $("#tbwildgo");
  if (dyn) dyn.innerHTML = wildDyn();
  if (go) { go.textContent = wildGoLabel(); go.disabled = !wildFind(wildState().q); }
}
const stepper = (id, label, min, max, value) => `<div class="step"><span class="small">${label}</span><button class="btn mini subtle" data-act="tbstep" data-arg="${id}|-1" aria-label="${label}: меньше">−</button><input id="${id}" class="num" type="number" min="${min}" max="${max}" value="${value}" aria-label="${label}"><button class="btn mini subtle" data-act="tbstep" data-arg="${id}|1" aria-label="${label}: больше">+</button></div>`;
function addPanel() {
  const v = tb.view, on = new Set(v.tokens.filter(k => k.ref).map(k => `${k.ref.sid}|${k.ref.pid}`));
  const trainers = state.chars.filter(c => !isBlank(c));
  const cur = trainers.find(c => c.id === state.cur) || trainers[0];
  const chip = (t, p) => { const id = `${t.id}|${p?.id || ""}`; return `<button class="tbadd" data-act="tbadd" data-arg="${id}"${on.has(id) ? " disabled" : ""}><span class="tbpic">${tokenPicture({name:p ? monName(p) : t.name, avatar:(p || t).avatar, sp:p?.sp || "", shiny:p?.shiny})}</span>${esc(p ? monName(p) : t.name)}</button>`; };
  const own = cur ? `<div class="row"><select id="tbtrainer" class="grow" aria-label="Тренер">${opts(trainers.map(c => [c.id, c.name]), cur.id)}</select></div><div class="tbadds">${chip(cur)}${cur.team.filter(p => !p.boxed).map(p => chip(cur, p)).join("")}</div>`
    : TABLE_MODE ? `<p class="small">Ваших тренеров здесь пока нет.</p><div class="row"><button class="btn mini" data-act="connectopen">Подключить свои листы</button><a class="btn mini subtle" href="${esc(SHEET_SITE)}#/table" target="_blank" rel="noopener">Открыть PokéDnD</a></div>`
    : `<p class="small">В этом браузере ещё нет тренера. <a href="#/trainers">Создать</a></p>`;
  const wild = !v.gm ? "" : (st => `<div class="pcard wildcard"><h4>Дикий покемон</h4>
    <div class="row wsearch"><input id="tbwild" class="grow" type="search" value="${esc(st.q)}" placeholder="Найти вид: Zubat, Lucario, Darkrai…" aria-label="Вид покемона" autocomplete="off" spellcheck="false"></div>
    <div id="tbwilddyn" class="wdyn">${wildDyn()}</div>
    <div class="wctl">${stepper("tblevel", "Уровень", 1, 20, board.level || 3)}${stepper("tbcount", "Сколько", 1, 8, 1)}
      <label class="wswitch"><input type="checkbox" id="tbhidden"><span>Скрытно</span></label></div>
    <button id="tbwildgo" class="btn success wgo" data-act="tbwild"${wildFind(st.q) ? "" : " disabled"}>${esc(wildGoLabel())}</button>
    <details class="wmore" data-more="rnd"${tb.more?.rnd ? " open" : ""}><summary>🎲 Случайный дикий</summary><div class="row random"><label class="small">тип <select id="tbrtype">${opts([["","любой"], ...Object.entries(TYPES).map(([id, t]) => [id, t[0]])], "")}</select></label><button class="btn mini" data-act="tbrandom">Выпустить случайного</button></div><p class="tiny soft">Берёт уровень и число выше.</p></details>
    <details class="wmore" data-more="odds"${tb.more?.odds ? " open" : ""}><summary>Шайни-кость: d${v.odds}</summary><div class="row odds"><label class="small">d<input id="tbodds" class="num wide" type="number" min="0" max="100000" value="${v.odds}"></label>${[100, 1000, 4096].map(n => `<button class="btn mini ${v.odds === n ? "" : "subtle"}" data-act="tbshiny" data-arg="${n}" aria-pressed="${v.odds === n}">d${n}</button>`).join("")}</div>
      <p class="tiny soft">Стол сам бросает кость на каждого дикого: выпал максимум — шайни. 0 — не бывает.</p></details>
    <div class="row dynset"><label class="small">Dynamax и Gigantamax держатся <input id="tbdynturns" class="num wide" type="number" min="0" max="20" value="${num(v.dynTurns, 3)}"> ход. покемона</label></div>
      <p class="tiny soft">В играх это 3 хода. В книге правил срока нет: форма живёт до конца боя, пока есть временные хиты. 0 — как в книге. Закончить раньше можно кнопкой на фишке.</p>
    </div><div class="pcard"><h4>Персонаж мастера</h4>
    <div class="npcform"><input id="tbnpc" class="grow" placeholder="Имя" maxlength="60" aria-label="Имя персонажа"><label class="small">HP <input id="tbnpchp" class="num" type="number" min="1" value="10"></label><label class="wswitch"><input type="checkbox" id="tbnpchide"><span>Скрытно</span></label><button class="btn mini" data-act="tbnpcadd">Добавить</button></div></div>`)(wildState());
  return `<section class="padd"><div class="pcard"><h4>Мои фишки</h4>${own}</div>${wild}</section>`;
}
function setupPanel() {
  const v = tb.view, g = v.grid, width = v.map ? v.map.w : g.cols * g.size;
  const link = `${location.origin}${location.pathname}#/table/${v.code}`;
  const invite = `<div class="pcard"><h4>Приглашение</h4><p class="tbcode">${esc(v.code)}</p><p class="small">Игроки: ${v.seats.filter(s => s.no).map(s => esc(s.name)).join(", ") || "пока никого"}</p>
    <div class="row"><button class="btn mini" data-act="tbcopy" data-arg="${esc(link)}">Скопировать ссылку</button><a class="btn mini subtle" href="#/table/${esc(v.code)}/player" target="_blank">Открыть окно игрока</a></div></div>`;
  if (!v.gm) return `<section class="padd">${invite}<div class="row"><button class="btn mini subtle" data-act="tbleave">Выйти из-за стола</button></div></section>`;
  return `<section class="padd"><div class="pcard"><h4>Карта</h4><div class="row"><label class="btn mini">Загрузить картинку<input type="file" id="tbmapfile" accept="image/png,image/jpeg,image/webp" hidden></label>${v.map ? '<button class="btn mini subtle" data-act="tbnomap">Убрать карту</button>' : ""}</div>
    </div><div class="pcard"><h4>Сетка</h4><div class="form">${v.map ? "" : `<label class="small">Клеток в высоту <input id="tbrows" class="num" type="number" min="5" max="200" value="${g.rows}"></label>`}
      <label class="small">Клеток в ширину <input id="tbcols" class="num" type="number" min="5" max="200" step="0.5" value="${v.map ? Math.round(width / g.size * 2) / 2 : g.cols}"></label>
      <label class="small">Сдвиг по X <input id="tbox" class="num" type="number" value="${g.ox}"></label><label class="small">Сдвиг по Y <input id="tboy" class="num" type="number" value="${g.oy}"></label></div>
    <label class="small"><input type="checkbox" id="tbshow"${g.show ? " checked" : ""}> показывать сетку</label></div>
    ${invite}<div class="row"><button class="btn mini subtle" data-act="tbleave">Выйти</button></div></section>\n    <section class="tbclose"><h4>Игра закончена?</h4><p class="small">Закрытие стирает с сервера стол, карту, рисунки и журнал, чтобы не занимать память. Листы остаются.</p><button class="btn danger" data-act="tbdelete">Закрыть стол</button></section>`;
}
const TB_TABS = [["story","Сюжет"],["fight","Бой"],["players","Игроки"],["log","Броски"],["add","Добавить"],["setup","Стол"]];
const TB_ICONS = {
  story:'<path d="M5 4.500A1.500 1.500 0 0 1 6.500 3H19v15H6.500A1.500 1.500 0 0 0 5 19.500zM5 19.500A1.500 1.500 0 0 0 6.500 21H19v-3"/>',
  fight:'<path d="M5 19 17 7m0 0h-4.500M17 7v4.500M19 19 7 7m0 0h4.500M7 7v4.500"/>',
  log:'<rect x="4" y="4" width="16" height="16" rx="3.500"/><circle cx="9" cy="9" r="1.100" fill="currentColor"/><circle cx="15" cy="9" r="1.100" fill="currentColor"/><circle cx="9" cy="15" r="1.100" fill="currentColor"/><circle cx="15" cy="15" r="1.100" fill="currentColor"/>',
  add:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  players:'<circle cx="9" cy="8" r="3.200"/><path d="M3.500 19c.4-3.200 2.700-5 5.500-5s5.100 1.800 5.500 5"/><circle cx="17" cy="9" r="2.500"/><path d="M16 14.200c2.600-.4 4.500 1.200 4.800 4.300"/>',
  setup:'<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
/* вкладка мастера «Игроки»: кто за столом, чьи тренеры и покемоны; листы открываются по ссылке «только просмотр» */
const sheetUrl = id => (SHEET_SITE || pageUrl()) + "#/view/" + id;
function playersPanel() {
  const v = tb.view, seats = v.roster || [];
  if (!seats.length) return `<section class="padd"><div class="pcard"><h4>Игроки</h4><p class="small soft">Пока никто не присоединился. Код стола: <b>${esc(v.code)}</b>.</p></div></section>`;
  const card = s => {
    const toks = v.tokens.filter(k => k.owner === s.no && k.view);
    const sheets = s.sheets.length ? s.sheets.map(x => {
      const open = x.view ? `<a class="btn mini" href="${esc(sheetUrl(x.view))}" target="_blank" rel="noopener">Открыть лист</a>` : `<span class="tiny soft" title="Лист не подключён к синхронизации, ссылки на него нет">нет ссылки</span>`;
      const team = x.team.map(p => {
        const r = p.max ? clamp(p.hp / p.max, 0, 1) : 0, onTable = v.tokens.some(k => k.owner === s.no && k.kind === "mon" && k.name === p.name);
        return `<li class="prow"><span class="pn"><b>${esc(p.name)}</b>${p.name !== (DATA.species[p.sp]?.n || "") ? ` <small>${esc(DATA.species[p.sp]?.n || p.sp)}</small>` : ""}${p.shiny ? " ✨" : ""}${p.mega ? ' <span class="tiny">МЕГА</span>' : ""}${p.dyn ? ` <span class="tiny dynbadge">${p.dyn === "g" ? "G-MAX" : "DYNAMAX"}</span>` : ""}${onTable ? ' <span class="tiny soft">на столе</span>' : ""}</span>
          <span class="small">Ур. ${p.level}</span><span class="pbar"><i class="${hpClass(r)}" style="width:${r * 100}%"></i></span><span class="small">${p.hp}/${p.max}</span>${has(STATUS, p.status) ? `<span class="tiny">${STATUS[p.status][0]}</span>` : ""}</li>`;
      }).join("");
      return `<div class="psheet"><div class="row"><b class="grow">${esc(x.name || "Тренер")} <span class="small soft">Ур. ${x.level}</span></b>${open}</div>${team ? `<ul class="plist">${team}</ul>` : '<p class="tiny soft">Покемонов нет.</p>'}</div>`;
    }).join("") : `<p class="small soft">Игрок ещё не прислал свой лист. Пусть откроет стол на устройстве, где лежит его лист, и подключит синхронизацию.</p>`;
    const tokLinks = !s.sheets.length && toks.length ? `<div class="row">${toks.map(k => `<a class="btn mini subtle" href="${esc(sheetUrl(k.view))}" target="_blank" rel="noopener">Лист: ${esc(k.name)}</a>`).join("")}</div>` : "";
    return `<div class="pcard"><h4>${esc(s.name)}</h4>${sheets}${tokLinks}</div>`;
  };
  return `<section class="padd">${seats.map(card).join("")}<p class="tiny soft">Листы открываются только для просмотра, в новой вкладке. Ссылку игрок создаёт сам, когда подключает лист к синхронизации.</p></section>`;
}
function sidePanel() {
  const shown = TB_TABS.filter(([id]) => (id !== "story" && id !== "players") || tb.view.gm);       // сюжет и список игроков видит только мастер
  const tabs = `<div class="tbtabs" role="tablist">${shown.map(([id, name]) => `<button role="tab" aria-selected="${tb.tab === id}" class="${tb.tab === id ? "on" : ""}" data-act="tbtab" data-arg="${id}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TB_ICONS[id] || ""}</svg><span>${name}</span></button>`).join("")}</div>`;
  const body = tb.tab === "story" && tb.view.gm ? storyPanel() : tb.tab === "players" && tb.view.gm ? playersPanel() : tb.tab === "log" ? logPanel() : tb.tab === "add" ? addPanel() : tb.tab === "setup" ? setupPanel() : fightPanel();
  return `${selectedPanel()}${tabs}<div class="tbbody" id="tbbody">${body}</div>`;
}

function lobbyView() {
  const s = tableStore();
  const list = s.list.map(x => `<div class="entry"><a class="btn grow" href="#/table/${x.code}${x.role === "player" ? "/player" : ""}">${esc(x.name || "Стол")} · ${x.code} · ${x.role === "gm" ? "вы мастер" : "вы игрок"}</a><button class="btn mini subtle" data-act="tbforget" data-arg="${x.code}|${x.role}" aria-label="Убрать из списка">✕</button></div>`).join("");
  const mine = state.chars.filter(c => !isBlank(c));
  const sheets = !TABLE_MODE ? "" : `<h3>Мои тренеры</h3>${mine.length
    ? `<p>${mine.map(c => `<b>${esc(c.name)}</b>`).join(", ")}</p><p class="small soft">Берутся из PokéDnD. Урон и статусы за столом записываются в те же листы.</p>`
    : `<p class="small">Чтобы играть своими покемонами, откройте <a href="${esc(SHEET_SITE)}#/table" target="_blank" rel="noopener">PokéDnD → «Стол»</a> и нажмите «Открыть стол с моими тренерами». Мастеру листы не нужны.</p>`}
    <div class="row"><button class="btn mini subtle" data-act="connectopen">${mine.length ? "Подключить другие" : "Ввести код с другого устройства"}</button></div>`;
  return staticPage("Игровой стол", `<section>${tbError ? `<p class="warn">${esc(tbError)}</p>` : ""}
    <h3>Я мастер</h3><div class="row"><input id="tbname" maxlength="60" placeholder="Название стола" aria-label="Название стола"><button class="btn success" data-act="tbcreate">Создать стол</button></div>
    <h3>Я игрок</h3><div class="row"><input id="tbme" maxlength="30" placeholder="Ваше имя" value="${esc(s.name)}" aria-label="Ваше имя"><input id="tbcodein" maxlength="6" placeholder="Код стола" aria-label="Код стола" autocomplete="off" style="text-transform:uppercase"><button class="btn" data-act="tbjoin">Войти</button></div>
    ${list ? `<h3>Мои столы</h3>${list}` : ""}${sheets}<p><button class="linkish" data-act="tbhelp">Как играть за столом</button></p></section>`);
}
/* вход по ссылке: сначала ник и персонаж, и только потом подключение */
function joinGate(code) {
  const s = tableStore(), mine = state.chars.filter(c => !isBlank(c));
  return staticPage("Игровой стол", `<section><h3>Вход за стол ${esc(code)}</h3>
    <p class="small">Как вас называть за столом и кем вы играете. Это можно будет поменять позже.</p>
    <label class="small">Ваш ник<br><input id="tbgname" maxlength="30" value="${esc(s.name)}" placeholder="Например, Аня" aria-label="Ваш ник" autocomplete="nickname"></label>
    ${mine.length ? `<label class="small">Ваш персонаж<br><select id="tbgchar" aria-label="Ваш персонаж">${opts([["", "— пока без персонажа —"], ...mine.map(c => [c.id, c.name])], state.cur && mine.some(c => c.id === state.cur) ? state.cur : mine[0].id)}</select></label>`
      : `<p class="small soft">Листов персонажей на этом устройстве нет. Войдите так, мастер добавит вам фишку, или подключите свои листы с другого устройства в разделе «Мои тренеры» на странице стола.</p>`}
    <div class="row"><button class="btn success" data-act="tbgo">Войти за стол</button><a class="btn subtle" href="#/table">Назад</a></div>${tbError ? `<p class="warn">${esc(tbError)}</p>` : ""}</section>`);
}
function tableView() {
  if (!API) return staticPage("Игровой стол", "<section><p>Стол работает только на своём сервере или в локальном запуске (start.bat): без сервера двум окнам не о чем договариваться.</p></section>");
  if (viewMode) return staticPage("Игровой стол", "<section><p>Сначала выйдите из просмотра чужого листа.</p></section>");
  if (TABLE_SITE) return launchView();
  const code = ui.entry.toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return lobbyView();
  const role = ui.sub === "player" ? "player" : "gm";
  const known = tableStore().list;
  const wanted = role === "gm" && !known.some(x => x.code === code && x.role === "gm") ? "player" : role;
  if (wanted === "player" && tbGate !== code && !known.some(x => x.code === code && x.role === "player") && !(tb && tb.code === code)) return joinGate(code);
  if (!tb || tb.code !== code || tb.role !== wanted) {
    if (!tbError) setTimeout(() => { if (ui.section === "table" && ui.entry.toUpperCase() === code && (!tb || tb.code !== code || tb.role !== wanted)) tableConnect(code, wanted); });
    return tbError ? lobbyView() : staticPage("Игровой стол", `<section><p>Подключаюсь к столу ${esc(code)}…</p></section>`);
  }
  if (!tb.view) return staticPage("Игровой стол", `<section><p>Подключаюсь к столу ${esc(code)}…</p></section>`);
  setTimeout(tableDraw);
  return `<div class="vtt"><div class="vtt-board" id="board"><div id="world"><img id="tbmap" alt="Карта" draggable="false" hidden><div id="tbgrid"></div><svg id="tbtrail" aria-hidden="true"><g class="past"></g><g class="live"></g><g class="now"></g></svg><svg id="tbink" aria-hidden="true"></svg><div id="tbtokens"></div><div id="tbghost"></div></div>
      <div id="tbbanner"></div><div id="tbruler" hidden></div><div id="tbcards"></div><div id="tbpow"></div><div id="tbhot"></div>
      <div class="vtt-zoom"><button data-act="tbzoom" data-arg="1" aria-label="Приблизить">+</button><button data-act="tbzoom" data-arg="-1" aria-label="Отдалить">−</button><button data-act="tbfit" aria-label="Вся карта">⤢</button><button data-act="tbpen" id="tbpenbtn" aria-label="Рисовать на карте" aria-pressed="false" title="Рисовать на карте">✎</button></div><div id="tbpen" hidden></div></div>
    <aside class="vtt-side" id="tbside"></aside><div id="tbovl"></div></div>`;
}
/* обновить только то, что на столе, не перерисовывая страницу */
function tableDraw() {
  const world = $("#world");
  if (!world || !tb?.view || ui.section !== "table") return;
  const v = tb.view, g = v.grid, [w, h] = worldSize();
  world.style.width = w + "px";
  world.style.height = h + "px";
  const img = $("#tbmap");
  if (tb.map && v.map) { if (img.getAttribute("src") !== tb.map) img.src = tb.map; img.classList.toggle("pixel", !!pixelClass(tb.map)); img.hidden = false; img.width = v.map.w; img.height = v.map.h; }
  else { img.hidden = true; img.removeAttribute("src"); }
  const grid = $("#tbgrid");
  grid.hidden = !g.show;
  grid.style.backgroundSize = `${g.size}px ${g.size}px`;
  grid.style.backgroundPosition = `${g.ox}px ${g.oy}px`;
  if (!board.drag) $("#tbtokens").innerHTML = v.tokens.map(tokenHtml).join("");
  const hot = $("#tbhot"), rail = hot.querySelector(".hotmoves")?.scrollLeft || 0;
  hot.innerHTML = hotbar();
  drawPower();
  $("#tbcards").innerHTML = cardsHtml();
  if (rail && hot.querySelector(".hotmoves")) hot.querySelector(".hotmoves").scrollLeft = rail;
  keepClear(hot);
  drawOverlay();
  drawTrails();
  drawInk();
  const banner = tb.aim ? aimBanner() : tb.throw ? throwBanner() : "";
  $("#tbbanner").innerHTML = (banner || storyPrompts() + turnBanner()) + (tb.step || "");
  $("#board").classList.toggle("aiming", !!tb.aim);
  if (tb.aim) drawAim(); else $("#tbghost").innerHTML = "";
  /* на длинной карте переставляем вид и тогда, когда мастер перенёс отряд */
  const fit = `${v.code}|${w}x${h}|${v.grid.rows > 24 ? v.tokens.reduce((n, k) => n + (k.kind === "trainer" && k.jump || 0), 0) : ""}`;
  if (board.fitted !== fit) { board.fitted = fit; focusBoard(); } else placeWorld();
  const side = $("#tbside"), focus = document.activeElement;
  /* пока человек печатает в панели, не выдёргиваем поле из-под рук */
  if (side.contains(focus) && (focus.tagName === "INPUT" && focus.type !== "checkbox" && focus.type !== "file" || focus.tagName === "SELECT")) return;
  const body = $("#tbbody"), wasLog = !!$("#tblog"), top = body?.scrollTop || 0, height = body?.scrollHeight || 0;
  const selTop = $(".tbsel")?.scrollTop || 0, selWas = $(".tbsel")?.dataset.id;
  const keep = ["tblevel","tbcount","tbrtype","tbnpc","tbnpchp","tbamt","tbball","tbbind"].map(id => [id, $("#" + id)?.value]), hid = $("#tbhidden")?.checked, hidNpc = $("#tbnpchide")?.checked;
  const opened = [...side.querySelectorAll("details.read")].map(d => [d.dataset.key, d.open]);
  side.innerHTML = sidePanel();
  for (const [key, open] of opened) { const d = side.querySelector(`details.read[data-key="${key}"]`); if (d) d.open = open; }
  for (const [id, value] of keep) if (value !== undefined && value !== "" && $("#" + id)) $("#" + id).value = value;
  if (hid && $("#tbhidden")) $("#tbhidden").checked = true;
  paintWild();
  if (hidNpc && $("#tbnpchide")) $("#tbnpchide").checked = true;
  /* в журнале новое появляется сверху: кто читает старое, у того страница не уезжает */
  if ($("#tbbody")) $("#tbbody").scrollTop = tb.tab !== "log" ? top : !wasLog || top < 30 ? 0 : top + $("#tbbody").scrollHeight - height;
  if ($(".tbsel") && $(".tbsel").dataset.id === selWas) $(".tbsel").scrollTop = selTop;
}

/* ---------- прицеливание и области ---------- */
function moveContext(arg) {
  const [id, move] = String(arg).split("|"), k = tb?.view?.tokens.find(x => x.id === id);
  if (!k || !has(DATA.moves, move)) return null;
  const found = k.owner === tb.view.you ? sheetOf(k.ref) : null;
  /* var: "z" — Z-Move, "max" — Max-приём, "blocked" — приём закрыт включённым Z-Move; только у своих покемонов с листом */
  if (found?.p) return {k, t:found.t, p:found.p, own:true, move, var:tfVar(k, found.p, move)};
  const p = tb.view.gm ? wildMon(k) : null;
  return p ? {k, t:wildOwner(p.level), p, own:false, move, var:""} : null;
}
/* клетки, накрытые областью. point — клетка под курсором (в клетках, с дробями) */
function areaCells(actor, shape, ft, self, point) {
  const r = ft / CELL_FT, wide = cellsOf(actor), ax = actor.x + wide / 2, ay = actor.y + wide / 2;
  const atSelf = self && (shape === "radius" || shape === "square");
  const px = atSelf ? ax : Math.floor(point[0]) + .5, py = atSelf ? ay : Math.floor(point[1]) + .5;
  const from = shape === "cone" || shape === "line";
  const len = Math.hypot(point[0] - ax, point[1] - ay) || 1, ux = (point[0] - ax) / len, uy = (point[1] - ay) / len;
  const [cx, cy] = from ? [ax, ay] : [px, py], reach = Math.ceil(r) + (atSelf || from ? Math.ceil(wide / 2) : 0) + 1, out = [];
  for (let i = Math.floor(cx - reach); i <= cx + reach; i++) for (let j = Math.floor(cy - reach); j <= cy + reach; j++) {
    const dx = i + .5 - cx, dy = j + .5 - cy;
    const inside = shape === "radius" ? Math.max(0, Math.hypot(dx, dy) - (atSelf ? (wide - 1) / 2 : 0)) <= r + (atSelf ? .5 : .01)
      : shape === "square" ? Math.max(Math.abs(dx), Math.abs(dy)) <= (r - 1) / 2 + .01
      : shape === "line" ? dx * ux + dy * uy > wide / 2 - .4 && dx * ux + dy * uy <= r + wide / 2 && Math.abs(dx * uy - dy * ux) <= .55
      /* конус: ширина равна длине, то есть угол около 53° */
      : Math.hypot(dx, dy) > wide / 2 - .4 && Math.hypot(dx, dy) <= r + wide / 2 && (dx * ux + dy * uy) / Math.hypot(dx, dy) >= .88;
    if (inside) out.push([i, j]);
  }
  return out;
}
const covered = (k, cells) => cells.some(([i, j]) => i + .5 > k.x && i + .5 < k.x + cellsOf(k) && j + .5 > k.y && j + .5 < k.y + cellsOf(k));
const gapFt = (a, b) => CELL_FT * Math.max(0, Math.max(b.x - (a.x + cellsOf(a) - 1), a.x - (b.x + cellsOf(b) - 1)), Math.max(b.y - (a.y + cellsOf(a) - 1), a.y - (b.y + cellsOf(b) - 1)));
function aimInfo() {
  const aim = tb?.aim, c = aim && moveContext(`${aim.actor}|${aim.move}`);
  if (!c) return null;
  const m = DATA.moves[aim.move], shape = autoOf(aim.move).a || null;
  return {...c, m, shape, mode:moveMode(m), self:selfMove(m), range:moveRange(m)};
}
function startAim(arg) {
  const c = moveContext(arg);
  if (!c) return;
  const m = DATA.moves[c.move], x = c.p.moves.find(y => y.id === c.move);
  if (c.var === "blocked") return tableToast("Включён Z-Move: доступен только приём типа Z-Crystal. Выключите переключатель слева, чтобы бить обычными приёмами.");
  if (c.var === "z") { const bad = zWhy(c.t, c.p, c.move); if (bad) return tableToast("Z-Move недоступен: " + bad.toLowerCase() + "."); }
  if (m.pp && x && x.used >= m.pp && c.var !== "max") return tableToast("PP этого приёма закончились.");
  if (c.k.status === "Asleep" || c.k.status === "Frozen" || c.k.cond.includes("incapacitated")) tableToast(`${c.k.name} недееспособен и по правилам не может действовать.`);
  /* приёмы на себя без области и бросков просто применяются */
  if (c.var === "max" && !maxDamaging(m)) return fire(c, []);            // Max Guard: ни целей, ни бросков
  if (!autoOf(c.move).a && (moveMode(m) === "none" || (selfMove(m) && moveMode(m) !== "attack"))) {
    return fire(c, moveMode(m) === "none" ? [] : [c.k.id]);
  }
  tb.aim = {actor:c.k.id, move:c.move, picked:new Set(), point:null, locked:false};
  tableDraw();
}
function stopAim() { if (tb) { tb.aim = null; tb.throw = null; } if ($("#tbghost")) $("#tbghost").innerHTML = ""; tableDraw(); }
function drawAim() {
  const info = aimInfo(), ghost = $("#tbghost");
  if (!info || !ghost) return;
  const g = tb.view.grid, aim = tb.aim;
  if (info.shape && aim.point) {
    const cells = areaCells(info.k, info.shape[0], info.shape[1], info.self, aim.point);
    if (!aim.locked) aim.picked = new Set(tb.view.tokens.filter(k => covered(k, cells) && !(k.id === info.k.id && (info.self || info.mode !== "heal"))).map(k => k.id));
    ghost.innerHTML = cells.map(([i, j]) => `<i class="area" style="left:${g.ox + i * g.size}px;top:${g.oy + j * g.size}px;width:${g.size}px;height:${g.size}px"></i>`).join("");
  }
  document.querySelectorAll("#tbtokens .tok").forEach(el => {
    const other = tb.view.tokens.find(k => k.id === el.dataset.token);
    const reach = !info.shape && other && other.id !== info.k.id && (!info.range || gapFt(info.k, other) <= info.range);
    el.classList.toggle("inrange", !!reach);
    el.classList.toggle("far", !info.shape && !reach && other?.id !== info.k.id);
    el.classList.toggle("aimed", aim.picked.has(el.dataset.token));
    el.classList.toggle("actor", el.dataset.token === aim.actor);
  });
}
function aimBanner() {
  const info = aimInfo();
  if (!info) { tb.aim = null; return ""; }
  const n = tb.aim.picked.size, area = info.shape ? `${SHAPE_RU[info.shape[0]]} ${info.shape[1]} фт.` : "";
  const hint = info.shape ? (tb.aim.locked ? `целей: ${n}. Щелчком по фишке можно убрать или добавить` : "наведите область и щёлкните")
    : n ? `целей: ${n} (Shift+щелчок добавляет ещё)` : `щёлкните по цели${info.range ? `: до ${info.range} фт., подсвечены доступные` : ""}`;
  return `<div class="vtt-banner aim"><b>${esc(info.var === "max" ? maxName(info.m, info.p) : info.var === "z" ? zName(info.m) : info.m.n)}</b>${area ? ` · ${area}` : ""} · ${hint}
    ${n ? '<button class="btn mini success" data-act="tbfire">Бросить</button>' : ""}
    ${!info.shape && info.mode === "heal" ? '<button class="btn mini" data-act="tbfireself">На себя</button>' : ""}
    <button class="btn mini subtle" data-act="tbcancel">Отмена</button></div>`;
}
function throwBanner() {
  const it = DATA.items[tb.throw.ball];
  return `<div class="vtt-banner aim"><b>${esc(it ? it[0] : "Покебол")}</b> · щёлкните по дикому покемону <button class="btn mini subtle" data-act="tbcancel">Отмена</button></div>`;
}
/* щелчок по карте во время прицеливания */
function aimClick(token, point, many) {
  const info = aimInfo(), aim = tb.aim;
  if (!info) return stopAim();
  if (info.shape) {
    if (aim.locked && token) { aim.picked.has(token.id) ? aim.picked.delete(token.id) : aim.picked.add(token.id); }
    else { aim.point = point; aim.locked = false; drawAim(); aim.locked = true; }
    return tableDraw();
  }
  if (!token) return;
  if (info.range && gapFt(info.k, token) > info.range) tableToast(`Дальше дистанции приёма: ${gapFt(info.k, token)} из ${info.range} фт.`);
  if (many) { aim.picked.has(token.id) ? aim.picked.delete(token.id) : aim.picked.add(token.id); return tableDraw(); }
  aim.picked.add(token.id);
  fireAim();
}
function fireAim(targets) {
  const info = aimInfo();
  if (!info) return;
  const ids = targets || [...tb.aim.picked];
  if (!ids.length) return tableToast("В области нет целей: наведите её на врага или щёлкните по фишке.");
  tb.aim = null;
  if ($("#tbghost")) $("#tbghost").innerHTML = "";
  tableDraw();
  fire(info, ids);
}
/* преимущество и помеха: свои эффекты из листа плюс состояния фишек */
function attackMode(c, target) {
  const mode = rollMode(c.t, c.p, "atk:" + c.move), melee = mode.r.melee;
  const note = (side, why) => mode[side].push(why);
  for (const id of ["prone", "restrained", "blinded", "frightened"]) if (c.k.cond.includes(id)) note("dis", CONDS[id]);
  if (target) {
    if (target.status === "Asleep" || target.status === "Frozen") note("adv", `цель: ${STATUS[target.status][0]}`);
    for (const id of ["restrained", "blinded"]) if (target.cond.includes(id)) note("adv", `цель: ${CONDS[id]}`);
    if (target.cond.includes("prone")) note(melee ? "adv" : "dis", "цель: Ничком");
  }
  mode.side = mode.adv.length && !mode.dis.length ? "adv" : mode.dis.length && !mode.adv.length ? "dis" : "";
  return mode;
}
/* второй бросок после атаки: «попал» — кидаем урон (крит удваивает кости), «мимо» — не кидаем */
async function damageStep(c, outcome, {code, key, spec, flat, times, dmg, name, multi}) {
  await tableRefresh();
  if (!outcome.hit) return tableToast("Промах — урона нет");
  tableToast(outcome.crit ? "Критическое попадание! Кости урона вдвое" : "Попадание! Бросаем урон");
  await new Promise(done => setTimeout(done, 1100));      // дать увидеть d20 и вердикт
  /* залп: на попадании d4 говорит, сколько снарядов, и каждый бросает свой d4 урона */
  if (multi?.kind === "burst") {
    const [n] = await rollDice([4], {title:`${c.k.name}: ${name} — сколько снарядов (d4)`, hue:210, silent:true, summary:v => ({total:v[0], chips:[[v[0], false]]})});
    spec = Array(n).fill(spec[0] || 4);
  }
  const once = outcome.crit ? [...spec, ...spec] : spec, twice = !!dmg?.side;
  const sum = list => list.reduce((x, y) => x + y, 0);
  const choose = values => {
    const first = values.slice(0, once.length), second = values.slice(once.length);
    return !twice ? first : (dmg.side === "adv" ? sum(second) > sum(first) : sum(second) < sum(first)) ? second : first;
  };
  const values = await rollDice(twice ? [...once, ...once] : once, {title:`${c.k.name}: ${name} — урон`, hue:355, silent:true, summary:v => {
    const used = choose(v);
    return {total:(sum(used) + flat) * times, chips:v.map(x => [x, false]), note:`${flat ? `<span>${sign(flat)}</span>` : ""}${outcome.crit ? "<em>крит!</em>" : ""}${whyHtml(dmg)}`};
  }});
  if (c.own && dmg) { spendOnce(c.t, c.p, dmg); commit(); }
  await tableApi("POST", `/tables/${code}/op`, {op:"dmg", id:c.k.id, dice:choose(values).map((v, i) => [once[i], v])}, key);
  /* серия: после каждого удара d4, на 3–4 бьём ещё без нового броска атаки, пока не дойдём до предела */
  if (multi?.kind === "chain") {
    for (let left = multi.cap - 1; left > 0; left--) {
      const [d4] = await rollDice([4], {title:`${c.k.name}: ${name} — ударить ещё? (d4)`, hue:210, silent:true, summary:v => ({total:v[0], chips:[[v[0], false]], note:v[0] >= 3 ? "<em>бьёт ещё раз</em>" : "серия закончена"})});
      if (d4 < 3) return tableApi("POST", `/tables/${code}/op`, {op:"dmg", id:c.k.id, end:true, d4}, key);
      const more = await rollDice(spec, {title:`${c.k.name}: ${name} — ещё удар`, hue:355, silent:true, summary:v => ({total:sum(v), chips:v.map(x => [x, false])})});
      await tableApi("POST", `/tables/${code}/op`, {op:"dmg", id:c.k.id, more:true, d4, dice:more.map((v, i) => [spec[i], v])}, key);
    }
  }
}
let firing = false;
const sleep = ms => new Promise(done => setTimeout(done, ms));
/* Включённое превращение (мега, Dynamax) происходит перед самим действием: сначала анимация, потом приём уже в новой форме.
   Z-Move ничего заранее не меняет: переключатель лишь заменяет приём и сам гаснет после удара */
async function fire(c, targets) {
  if (firing) return;
  const tf = c.own ? tfOf(c.k) : null;
  if (tf && (tf.kind === "mega" || tf.kind === "dyn")) {
    const why = whyNot(c.k, costOf(c.move));
    if (why) return tableToast(why + ".");
    if (tf.kind === "mega" && !tf.form) return tableToast("Сначала выберите мега-форму.");
    firing = true;
    try {
      const ok = tf.kind === "mega"
        ? megaApply(c.t, c.p, tf.form, tf.form === "own" ? typesOf(c.p) : [])
        : dynApply(c.t, c.p, dynKind(c.p));
      if (ok && tf.kind === "dyn") c.p.dynT = num(tb.view.dynTurns, 3);
      if (!ok) { tb.tf = null; tableDraw(); return tableToast("Превращение сейчас недоступно: " + ((tf.kind === "mega" ? megaChecks(c.t, c.p) : dynChecks(c.t, c.p)).find(x => !x[1]) || [""])[0].toLowerCase() + "."); }
      commit();
      tb.tf = null;
      tb.fx = {id:c.k.id, kind:tf.kind};
      tableToast(tf.kind === "mega" ? `${monName(c.p)} эволюционирует в мега-форму!` : `${monName(c.p)}: ${c.p.dyn === "g" ? "Gigantamax" : "Dynamax"}!`);
      tableDraw();
      await sleep(1500);
      tb.fx = null;
    } finally { firing = false; }
    c = moveContext(`${c.k.id}|${c.move}`) || c;           // форма уже в листе: пересчитать приём
  }
  return fireNow(c, targets);
}
async function fireNow(c, targets) {
  if (firing) return;
  /* v: "z" — Z-Move, "max" — Max-приём (при Dynamax); Max Guard — Max-приём без урона, ни целей, ни бросков */
  const v = c.own ? c.var || "" : "", base = DATA.moves[c.move], guard = v === "max" && !maxDamaging(base);
  const m = v === "max" ? {...base, n:maxName(base, c.p)} : v === "z" ? {...base, n:zName(base)} : base;
  const calc = guard ? {m, atk:null, dc:null, dmg:null} : moveCalc(c.t, c.p, c.move, v), mode = guard ? "none" : moveMode(m), auto = guard || v === "max" ? {} : autoOf(c.move);
  const nomiss = !!v && mode === "attack";                 // Z-Move и Max-приёмы не промахиваются: d20 не кидается
  const note = v === "z" ? zNote(c.move) : v === "max" ? maxNote(base, c.p) : "";
  if (v === "z") { const bad = zWhy(c.t, c.p, c.move); if (bad) return tableToast("Z-Move недоступен: " + bad.toLowerCase() + "."); }
  const tokens = targets.map(id => tb.view.tokens.find(k => k.id === id)).filter(Boolean);
  const code = tb.code, key = tb.key;
  const atk = mode === "attack" && !nomiss ? attackMode(c, tokens[0]) : null;
  const dmg = calc.dmg ? rollMode(c.t, c.p, "dmg:" + c.move) : null;
  const parsed = calc.dmg ? parseDice(calc.dmg) : {spec:[], flat:0}, spec = parsed.spec;
  /* бонусы союзникам до чьего-то хода: Группа поддержки, Дух */
  const buffs = c.k.buffs || [], buffAtk = buffs.reduce((n, x) => n + x.atk, 0), buffDmg = buffs.reduce((n, x) => n + x.dmg, 0);
  const flat = parsed.flat + (spec.length ? buffDmg : 0), atkBonus = (calc.atk ?? 0) + (calc.atk !== null ? buffAtk : 0) + (calc.atk !== null && c.own && pathAt(c.t, "ranger", 9) && c.t.partner === c.p.id && tokens[0]?.kind === "wild" ? Math.max(0, tmod(c.t, "wis")) : 0);
  const times = mode !== "heal" && hasAb(c.p, "berserk") && lowHp(c.t, c.p) ? 2 : 1;
  const heads = atk ? (atk.side ? 2 : 1) : 0;
  const twice = dmg?.side && spec.length;
  /* атака с уроном: сперва только d20; урон бросается потом и только если стол сказал «попал» */
  const waits = mode === "attack" && spec.length > 0 && targets.length > 0;
  const pool = [...Array(heads).fill(20), ...(waits ? [] : [...spec, ...(twice ? spec : [])])];
  const pick = values => {
    const d20s = values.slice(0, heads);
    const natural = heads ? (atk.side === "dis" ? Math.min(...d20s) : atk.side === "adv" ? Math.max(...d20s) : d20s[0]) : 0;
    const first = values.slice(heads, heads + spec.length), second = values.slice(heads + spec.length);
    const sum = list => list.reduce((x, y) => x + y, 0);
    const used = !twice ? first : (dmg.side === "adv" ? sum(second) > sum(first) : sum(second) < sum(first)) ? second : first;
    return {natural, used, damage:(sum(used) + flat) * times};
  };
  const cost = costOf(c.move), multi = waits && !v ? multiOf(c.move) : null, parts = multi?.kind === "fixed" ? multi.n : 1;
  const why = whyNot(c.k, cost);
  if (why) return tableToast(why + ".");
  firing = true;
  try {
    for (let part = 1; part <= parts; part++) {
    let result = {natural:0, used:[], damage:flat * times}, thrown = [], outcome = null;
    const aimed = parts > 1 && targets.length > 1 ? [targets[(part - 1) % targets.length]] : targets;
    if (pool.length) {
      const values = await rollDice(pool, {title:`${c.k.name}: ${m.n}${parts > 1 ? ` (${part}/${parts})` : ""}`, hue:heads ? 210 : mode === "heal" ? 100 : 355, silent:true, summary:v => {
        const r = pick(v);
        return {total:heads ? r.natural + atkBonus : r.damage, chips:v.map((x, i) => [x, i < heads && heads > 1 && i !== v.indexOf(r.natural)]),
          note:`${heads ? `<span>атака ${sign(atkBonus)}</span>${spec.length && !waits ? `<em>урон ${r.damage}</em>` : ""}` : flat ? `<span>${sign(flat)}</span>` : ""}${r.natural === 20 ? "<em>крит!</em>" : ""}${whyHtml(atk)}`};
      }});
      thrown = values;
      result = pick(values);
    }
    if (c.own && part === 1) {
      if (atk) spendOnce(c.t, c.p, atk);
      if (dmg && !waits) spendOnce(c.t, c.p, dmg);
      const x = c.p.moves.find(y => y.id === c.move);
      if (x && base.pp && v !== "max") x.used++;              // Max-приёмы PP не тратят
      if (v === "z") { c.t.used.ringz = 1; c.t.used["z-" + c.p.id] = 1; }      // заряды Z-Ring и Z-Crystal
      commit();
    }
    if (!targets.length || mode === "none") {
      if (tb.view.combat.on && c.k.init !== null && c.k.init !== undefined) await tableApi("POST", `/tables/${code}/op`, {op:"spend", id:c.k.id, key:cost}, key);
      await tableApi("POST", `/tables/${code}/op`, {op:"roll", title:`${c.k.name} применяет ${m.n}`, note, ...(result.used.length ? {total:result.damage, chips:result.used.map(x => [x, false])} : {})}, key);
    } else {
      const other = waits && heads > 1 ? thrown[thrown[0] === result.natural ? 1 : 0] : 0;
      outcome = await tableApi("POST", `/tables/${code}/op`, {op:"use", id:c.k.id, targets:aimed, move:{
        id:c.move, name:m.n, type:m.t, mode, atk:atkBonus, dc:calc.dc ?? 0, saveAb:Array.isArray(m.sv) ? m.sv : [], d20:nomiss ? 1 : result.natural, nomiss, note,
        dice:result.used.map((v, i) => [spec[i], v]), flat, times, onSave:auto.h || "none", fx:auto.fx || [],
        side:atk?.side === "adv" ? "преимущество" : atk?.side === "dis" ? "помеха" : "", wait:waits, other,
        cost, part, n:parts, chain:multi?.kind === "chain" ? multi.cap : 0}}, key);
      (tp.moveOf ||= {})[c.k.id] = {move:c.move};
      if (waits) await damageStep(c, outcome, {code, key, spec, flat, times, dmg, name:m.n, multi});
      if (c.own && waits) tpNoteFire(c, outcome, outcome.hit > 0);
    }
    if (multi?.kind === "fixed" && multi.stop && outcome && !outcome.hit) break;      // «как только атака промахнулась, приём окончен»
    }
    if (v === "z" && tb) tb.tf = null;                       // Z-Move израсходован: переключатель гаснет
    await tableRefresh();
    if (tb) { tb.tab = "log"; if (tb.menu) tb.menu.screen = "main"; tableDraw(); }
  } catch (e) {
    if (e.status !== undefined) tableToast(tableProblem(e)); else throw e;
  } finally { firing = false; }
}

/* ---------- след движения ---------- */
const TRAIL_MS = 6000, TRACE_MS = 2500;
/* клетки пути: сначала по диагонали, потом прямо — так считаются футы по правилам */
function pathCells(from, to) {
  let x = Math.round(from.x), y = Math.round(from.y);
  const out = [[x, y]];
  for (let i = 0; i < 200 && (x !== to.x || y !== to.y); i++) { x += Math.sign(to.x - x); y += Math.sign(to.y - y); out.push([x, y]); }
  return out;
}
function trailSvg(t) {
  const g = tb.view.grid, cells = pathCells(t.from, t.to), side = Math.max(1, t.size) * g.size, colour = isColor(t.color) ? t.color : "#fff";
  const pt = ([x, y]) => [g.ox + x * g.size + side / 2, g.oy + y * g.size + side / 2];
  const points = cells.map(pt);
  if (points.length < 2) return "";
  /* то, что дальше скорости, — красным */
  const steps = cells.length - 1, far = t.speed !== undefined && steps * CELL_FT > t.speed, edge = far ? Math.floor(t.speed / CELL_FT) : steps;
  const str = list => list.map(p => p.join(",")).join(" "), w = Math.max(3, g.size * .16);
  const line = (list, cls, stroke, width) => list.length < 2 ? "" : `<polyline class="${cls}" points="${str(list)}" stroke="${stroke}" stroke-width="${width}"/>`;
  const [ex, ey] = points[points.length - 1], [px, py] = points[points.length - 2], ang = Math.atan2(ey - py, ex - px), r = g.size * .3;
  const head = [[0, 0], [-1.1, -.55], [-1.1, .55]].map(([u, v]) => `${ex + (u * Math.cos(ang) - v * Math.sin(ang)) * r},${ey + (u * Math.sin(ang) + v * Math.cos(ang)) * r}`).join(" ");
  const tip = far ? "#ff6b60" : colour, label = `${steps} кл. · ${steps * CELL_FT} фт`, fs = Math.max(10, g.size * .3), lw = label.length * fs * .56 + fs * .8;
  const [sx, sy] = points[0], ly = ey - side / 2 - fs * 1.2;
  return `<g class="path${t.live ? " live" : ""}">${line(points, "shade", "rgba(0,0,0,.55)", w + 4)}${line(points.slice(0, edge + 1), "in", colour, w)}${line(points.slice(edge), "out", "#ff6b60", w)}
    <circle class="dot" cx="${sx}" cy="${sy}" r="${w * .9}" fill="${colour}"/><polygon class="tip" points="${head}" fill="${tip}"/>
    <rect class="tag" x="${ex - lw / 2}" y="${ly - fs * .95}" width="${lw}" height="${fs * 1.4}" rx="${fs * .35}"${far ? ' data-far="1"' : ""}/><text x="${ex}" y="${ly}" font-size="${fs}" text-anchor="middle">${label}</text></g>`;
}
function drawTrails() {
  const layer = $("#tbtrail");
  if (!layer || !tb?.view) return;
  const [w, h] = worldSize();
  layer.setAttribute("width", w);
  layer.setAttribute("height", h);
  const now = Date.now();
  board.trails = board.trails.filter(t => t.until > now);
  layer.querySelector(".past").innerHTML = board.trails.filter(t => t.code === tb.code).map(trailSvg).join("");
  /* пока чужую фишку тащат, её след виден всем сразу */
  const seen = tb.traceSeen ||= new Map(), live = (tb.view.trace || []).filter(x => {
    const key = `${x.id}:${x.at}`;
    if (!seen.has(key)) { seen.set(key, now); setTimeout(drawTrails, TRACE_MS + 60); }
    return now - seen.get(key) < TRACE_MS && !(board.drag?.moved && board.drag.k.id === x.id);
  });
  for (const key of [...seen.keys()]) if (now - seen.get(key) > TRACE_MS * 3) seen.delete(key);
  layer.querySelector(".live").innerHTML = live.map(x => { const k = tb.view.tokens.find(y => y.id === x.id); return k ? trailSvg({from:{x:x.fx, y:x.fy}, to:{x:x.x, y:x.y}, size:k.size, color:ringOf(k), speed:k.speed, live:true}) : ""; }).join("");
}
/* след существует только пока фишку тащат; после отпускания его не оставляем, чтобы не засорять карту */
function addTrail(old, k) {
  board.trails = board.trails.filter(t => t.id !== k.id);
  drawTrails();
}
const clearPath = () => { const g = $("#tbtrail .now"); if (g) g.innerHTML = ""; };

/* ---------- рисование на карте ----------
 * Штрихи хранятся в клетках карты, поэтому не зависят от приближения. Рисовать могут все, стирает мастер любые, игрок — свои. */
const PEN_COLORS = ["#ff3b30", "#ff9f0a", "#ffd60a", "#34c759", "#0a84ff", "#bf5af2", "#ffffff", "#111111"];
const PEN_TOOLS = [["pen", "Карандаш", "✎"], ["line", "Линия", "／"], ["arrow", "Стрелка", "➚"], ["circle", "Круг", "◯"], ["rect", "Квадрат", "▭"], ["erase", "Ластик", "⌫"]];
const penState = () => tb.pen ||= {on:false, tool:"pen", color:PEN_COLORS[0], w:2};
function inkSvg(s, g, draft) {
  const px = ([x, y]) => [g.ox + x * g.size, g.oy + y * g.size], p = s.pts.map(px), width = [0, g.size * .07, g.size * .12, g.size * .2][s.w] || g.size * .12;
  const common = `fill="none" stroke="${s.color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`, shade = `fill="none" stroke="rgba(0,0,0,.45)" stroke-width="${width + 3}" stroke-linecap="round" stroke-linejoin="round"`;
  const both = shape => `<g class="ink${draft ? " draft" : ""}" data-ink="${s.id || ""}">${shape(shade)}${shape(common)}</g>`;
  if (s.kind === "pen") return both(a => p.length < 2 ? `<circle cx="${p[0][0]}" cy="${p[0][1]}" r="${width / 2}" ${a.replace('fill="none"', `fill="${a.includes("rgba") ? "rgba(0,0,0,.45)" : s.color}"`)}/>` : `<polyline points="${p.map(q => q.join(",")).join(" ")}" ${a}/>`);
  if (p.length < 2) return "";
  const [a, b] = p;
  if (s.kind === "line") return both(c => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${c}/>`);
  if (s.kind === "arrow") {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), r = g.size * .45, wing = d => `${b[0] - Math.cos(ang + d) * r},${b[1] - Math.sin(ang + d) * r}`;
    return both(c => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${c}/><polyline points="${wing(.45)} ${b.join(",")} ${wing(-.45)}" ${c}/>`);
  }
  if (s.kind === "circle") return both(c => `<ellipse cx="${a[0]}" cy="${a[1]}" rx="${Math.hypot(b[0] - a[0], b[1] - a[1])}" ry="${Math.hypot(b[0] - a[0], b[1] - a[1])}" ${c}/>`);
  return both(c => `<rect x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${Math.abs(b[0] - a[0])}" height="${Math.abs(b[1] - a[1])}" ${c}/>`);
}
function drawInk() {
  const layer = $("#tbink");
  if (!layer || !tb?.view) return;
  const g = tb.view.grid, [w, h] = worldSize();
  layer.setAttribute("width", w); layer.setAttribute("height", h);
  layer.innerHTML = (tb.view.ink || []).map(s => inkSvg(s, g)).join("") + (board.pen ? inkSvg({...board.pen.s, pts:board.pen.pts}, g, true) : "");
  penPanel();
}
function penPanel() {
  const box = $("#tbpen"), st = penState(), v = tb.view;
  $("#tbpenbtn")?.setAttribute("aria-pressed", String(st.on));
  $("#tbpenbtn")?.classList.toggle("on", st.on);
  $("#board")?.classList.toggle("inking", st.on);
  if (!box) return;
  box.hidden = !st.on;
  if (!st.on) return;
  const mine = (v.ink || []).some(s => s.seat === v.you);
  box.innerHTML = `<div class="tools">${PEN_TOOLS.map(([id, name, icon]) => `<button class="${st.tool === id ? "on" : ""}" data-act="tbpentool" data-arg="${id}" title="${name}" aria-label="${name}" aria-pressed="${st.tool === id}">${icon}</button>`).join("")}</div>
    <div class="colors">${PEN_COLORS.map(c => `<button class="${st.color === c ? "on" : ""}" style="background:${c}" data-act="tbpencolor" data-arg="${c}" aria-label="Цвет ${c}" aria-pressed="${st.color === c}"></button>`).join("")}</div>
    <div class="tools">${[[1, "тонко"], [2, "средне"], [3, "толсто"]].map(([w, name]) => `<button class="${st.w === w ? "on" : ""}" data-act="tbpenwidth" data-arg="${w}" aria-pressed="${st.w === w}">${name}</button>`).join("")}</div>
    <div class="tools"><button data-act="tbpenundo"${mine ? "" : " disabled"}>Отменить</button><button data-act="tbpenclear"${mine ? "" : " disabled"}>Мои — убрать</button>${v.gm ? `<button data-act="tbpenclearall"${(v.ink || []).length ? "" : " disabled"}>Всё — убрать</button>` : ""}</div>`;
}
/* упрощение ломаной (Рамер — Дуглас — Пекер), чтобы штрих на столе весил мало */
function simplify(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / len;
    if (d > far) { far = d; at = i; }
  }
  return far > eps ? [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)] : [a, b];
}
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
};
/* какой штрих под точкой (в клетках); ластик берёт тот, что нарисован позже */
function inkAt(p) {
  const hit = [...(tb.view.ink || [])].reverse().find(s => {
    if (!tb.view.gm && s.seat !== tb.view.you) return false;
    const q = s.pts;
    if (s.kind === "pen") return q.length < 2 ? Math.hypot(p[0] - q[0][0], p[1] - q[0][1]) < .4 : q.some((x, i) => i && segDist(p, q[i - 1], x) < .35);
    if (s.kind === "line" || s.kind === "arrow") return segDist(p, q[0], q[1]) < .35;
    if (s.kind === "circle") return Math.abs(Math.hypot(p[0] - q[0][0], p[1] - q[0][1]) - Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1])) < .35;
    const [x0, x1, y0, y1] = [Math.min(q[0][0], q[1][0]), Math.max(q[0][0], q[1][0]), Math.min(q[0][1], q[1][1]), Math.max(q[0][1], q[1][1])];
    return p[0] > x0 - .35 && p[0] < x1 + .35 && p[1] > y0 - .35 && p[1] < y1 + .35 && !(p[0] > x0 + .35 && p[0] < x1 - .35 && p[1] > y0 + .35 && p[1] < y1 - .35);
  });
  return hit?.id || null;
}
async function finishInk() {
  const pen = board.pen;
  board.pen = null;
  if (!pen) return drawInk();
  let pts = pen.pts.map(([x, y]) => [Math.round(x * 20) / 20, Math.round(y * 20) / 20]);
  if (pen.s.kind === "pen") { pts = simplify(pts, .06).slice(0, 80); if (pts.length === 1) pts = [pts[0]]; }
  else pts = [pts[0], pts[pts.length - 1]];
  const flat = pen.s.kind !== "pen" && Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) < .2;
  drawInk();
  if (flat) return;
  const stroke = {kind:pen.s.kind, color:pen.s.color, w:pen.s.w, pts};
  /* сразу видно у себя, сервер подтвердит настоящим номером */
  (tb.view.ink ||= []).push({...stroke, id:0, seat:tb.view.you});
  drawInk();
  await act("draw", {stroke}).then(tableRefresh);
}

/* ---------- мышь и пальцы ---------- */
const boardPoint = e => { const r = $("#board").getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
/* по правилам D&D диагональ стоит как прямая клетка */
const feet = (dx, dy) => Math.max(Math.abs(Math.round(dx)), Math.abs(Math.round(dy))) * CELL_FT;
document.addEventListener("pointerdown", e => {
  const el = e.target.closest?.("#board");
  if (!el || !tb?.view || e.target.closest(".vtt-zoom, .vtt-banner, .hotstep, #tbhot, #tbpow, #tbpen") || e.button > 1) return;
  e.preventDefault();
  document.activeElement?.blur?.();
  el.setPointerCapture?.(e.pointerId);
  board.pointers.set(e.pointerId, boardPoint(e));
  if (board.pointers.size === 2) {
    const [a, b] = [...board.pointers.values()];
    board.drag = null; board.pan = null; clearPath(); $("#tbruler").hidden = true;
    board.pinch = {dist:Math.hypot(a[0] - b[0], a[1] - b[1]) || 1};
    return;
  }
  const hit = e.target.closest(".tok"), k = hit && tb.view.tokens.find(x => x.id === hit.dataset.token);
  const [px, py] = boardPoint(e);
  if (penState().on && e.button === 0 && !tb.aim) {
    const st = penState(), at = cellPoint(px, py);
    if (st.tool === "erase") { board.erase = true; const id = inkAt(at); if (id) act("erase", {id}).then(tableRefresh); return; }
    board.pen = {s:{kind:st.tool, color:st.color, w:st.w}, pts:[at]};
    drawInk();
    return;
  }
  if ((tb.aim || tb.throw) && e.button === 0) board.pan = {px, py, x:board.x, y:board.y, moved:false, aim:{token:k || null, many:e.shiftKey}};
  else if (k && e.button === 0) board.drag = {k, el:hit, px, py, moved:false, x:k.x, y:k.y, movable:canMove(k)};
  else board.pan = {px, py, x:board.x, y:board.y, moved:false};
});
const cellPoint = (px, py) => { const g = tb.view.grid; return [((px - board.x) / board.zoom - g.ox) / g.size, ((py - board.y) / board.zoom - g.oy) / g.size]; };
document.addEventListener("pointermove", e => {
  if (!$("#board") || !tb?.view) return;
  if (tb.aim && !tb.aim.locked && e.target.closest?.("#board") && !board.pan?.moved && aimInfo()?.shape) {
    tb.aim.point = cellPoint(...boardPoint(e));
    drawAim();
  }
  if (!board.pointers.has(e.pointerId)) return;
  const [px, py] = boardPoint(e);
  board.pointers.set(e.pointerId, [px, py]);
  if (board.pen) {
    const at = cellPoint(px, py), pts = board.pen.pts;
    if (board.pen.s.kind === "pen") { const last = pts[pts.length - 1]; if (Math.hypot(at[0] - last[0], at[1] - last[1]) > .06) pts.push(at); }
    else pts[1] = at;
    return drawInk();
  }
  if (board.erase) { const id = inkAt(cellPoint(px, py)); if (id) act("erase", {id}).then(tableRefresh); return; }
  if (board.pinch && board.pointers.size === 2) {
    const [a, b] = [...board.pointers.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    zoomAt(dist / board.pinch.dist, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    board.pinch.dist = dist;
    return;
  }
  if (board.pan) {
    if (Math.hypot(px - board.pan.px, py - board.pan.py) > 4) board.pan.moved = true;
    board.x = board.pan.x + px - board.pan.px; board.y = board.pan.y + py - board.pan.py;
    return placeWorld();
  }
  const d = board.drag;
  if (!d) return;
  if (!d.moved && Math.hypot(px - d.px, py - d.py) < 5) return;
  d.moved = true;
  if (!d.movable) return;
  const g = tb.view.grid, dx = (px - d.px) / board.zoom / g.size, dy = (py - d.py) / board.zoom / g.size;
  d.x = Math.round(d.k.x + dx); d.y = Math.round(d.k.y + dy);
  const [ux, uy] = nudge(d.k);
  d.el.style.left = g.ox + (d.k.x + ux + dx) * g.size + "px";
  d.el.style.top = g.oy + (d.k.y + uy + dy) * g.size + "px";
  d.el.classList.add("lifted");
  sendTrace(d);
  $("#tbtrail .now").innerHTML = trailSvg({from:d.k, to:{x:d.x, y:d.y}, size:d.k.size, color:ringOf(d.k), speed:d.k.speed});
  const ruler = $("#tbruler"), ft = feet(d.x - d.k.x, d.y - d.k.y);
  ruler.hidden = false;
  ruler.textContent = d.k.speed !== undefined ? `${ft} из ${d.k.speed} фт.` : `${ft} фт.`;
  ruler.className = d.k.speed !== undefined && ft > d.k.speed ? "far" : "";
  ruler.style.left = px + 14 + "px";
  ruler.style.top = py + 14 + "px";
});
/* остальные видят, куда тащат фишку: не чаще четырёх раз в секунду и только при смене клетки */
let traceAt = 0, traceLast = "";
function sendTrace(d, done) {
  if (!tb || !d.movable) return;
  const cell = done ? "done" : `${d.x},${d.y}`;
  if (cell === traceLast || (!done && Date.now() - traceAt < 250)) return;
  traceLast = cell; traceAt = Date.now();
  tableApi("POST", `/tables/${tb.code}/trace`, done ? {id:d.k.id, done:true} : {id:d.k.id, fx:Math.round(d.k.x), fy:Math.round(d.k.y), x:d.x, y:d.y}, tb.key).catch(() => {});
}
function pointerEnd(e) {
  if (!board.pointers.delete(e.pointerId)) return;
  if (board.pointers.size < 2) board.pinch = null;
  const d = board.drag, pan = board.pan;
  board.drag = null; board.pan = null; board.erase = false;
  if (board.pen) { if (e.type === "pointercancel") { board.pen = null; drawInk(); } else finishInk(); return; }
  if (d?.moved) { sendTrace(d, true); traceLast = ""; }
  clearPath();
  if ($("#tbruler")) $("#tbruler").hidden = true;
  if (!tb?.view) return;
  if (d) {
    if (!d.moved) pickToken(d.k.id);
    else if (d.movable && e.type !== "pointercancel" && (d.x !== d.k.x || d.y !== d.k.y)) {
      const old = {x:d.k.x, y:d.k.y};
      shiftToken(d.k, d.x, d.y);                      /* сразу на месте, сервер подтвердит */
      addTrail(old, d.k);
      act("move", {id:d.k.id, x:d.x, y:d.y}).then(tableRefresh);
    }
    tableDraw();
  } else if (pan && !pan.moved) {
    if (pan.aim && tb.throw && !tb.aim) {
      if (e.type !== "pointercancel" && pan.aim.token) {
        if (pan.aim.token.kind !== "wild" || pan.aim.token.owned) tableToast("Ловить можно только диких покемонов без хозяина.");
        else { const th = tb.throw; tb.throw = null; tableDraw(); throwAt(pan.aim.token.id, th.ball, th.trainer); }
      }
    }
    else if (pan.aim && tb.aim) { if (e.type !== "pointercancel") aimClick(pan.aim.token, cellPoint(pan.px, pan.py), pan.aim.many); }
    else if (tb.sel) { tb.sel = ""; tableDraw(); }
  }
}
/* то же, что сделает сервер: спутники едут с тренером, сам пошедший покемон отвязывается */
function shiftToken(k, x, y) {
  for (const r of ridersOf(k.id)) { r.x += x - k.x; r.y += y - k.y; }
  if (k.on) { tableToast(`${k.name} теперь сам по себе: отвязан`); delete k.on; }
  k.x = x; k.y = y;
}
document.addEventListener("pointerup", pointerEnd);
document.addEventListener("pointercancel", pointerEnd);
document.addEventListener("wheel", e => {
  if (!e.target.closest?.("#board") || e.target.closest("#tbhot, #tbpow, .hotstep")) return;
  e.preventDefault();
  zoomAt(Math.exp(-clamp(e.deltaY, -200, 200) / 600), ...boardPoint(e));
}, {passive:false});
document.addEventListener("keydown", e => {
  if (ui.section !== "table" || !tb?.view || !(tb.sel || tb.aim || tb.throw) || dlg.open || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  if (e.key === "Escape" && (tb.aim || tb.throw)) return stopAim();
  const k = tb.view.tokens.find(x => x.id === tb.sel);
  if (!k) return;
  if (e.key === "Escape") { tb.sel = ""; return tableDraw(); }
  if ((e.key === "b" || e.key === "B" || e.key === "и" || e.key === "И") && tb.menu && menuOf(k) && tb.menu.id === k.id && tb.menu.screen !== "closed") { tb.menu.screen = tb.menu.screen === "main" ? "closed" : "main"; tb.info = ""; return tableDraw(); }
  const step = {ArrowLeft:[-1, 0], ArrowRight:[1, 0], ArrowUp:[0, -1], ArrowDown:[0, 1]}[e.key];
  if (!canMove(k)) return;
  if (step) { e.preventDefault(); const old = {x:k.x, y:k.y}; shiftToken(k, Math.round(k.x) + step[0], Math.round(k.y) + step[1]); tableDraw(); addTrail(old, k); act("move", {id:k.id, x:k.x, y:k.y}); }
  if (e.key === "Delete") tableActions.tbremove(k.id);
});

/* ---------- поиск дикого: подсказки и Enter ---------- */
/* «toggle» не всплывает, поэтому слушаем в фазе перехвата: раскрытый блок остаётся раскрытым после перерисовки панели */
document.addEventListener("toggle", e => {
  const d = e.target;
  if (tb && d.matches?.("details[data-more]")) (tb.more ||= {})[d.dataset.more] = d.open;
}, true);
document.addEventListener("input", e => {
  const id = e.target.id;
  if (!tb?.view || !id) return;
  if (id === "tbwild") { const st = wildState(); st.q = e.target.value; if (!wildFind(st.q)) st.mega = ""; paintWild(); }
  else if (id === "tbcount" || id === "tblevel") paintWild();
});
document.addEventListener("keydown", e => {
  if (e.key !== "Enter" || e.target.id !== "tbwild" || !tb?.view) return;
  e.preventDefault();
  const st = wildState();
  if (wildFind(st.q)) return tableActions.tbwild();
  const first = wildSuggest(st.q)[0];
  if (first) tableActions.tbwpick(first[0] + "|");
});
/* ---------- поля панели и файл карты ---------- */
document.addEventListener("change", e => {
  const el = e.target;
  if (!tb?.view || !el.id?.startsWith("tb")) return;
  const g = tb.view.grid, sel = tb.view.tokens.find(k => k.id === tb.sel);
  if (el.id === "tbtrainer") { state.cur = el.value; save(); el.blur(); tableDraw(); }
  else if (el.id === "tbstatus" && sel) { el.blur(); act("edit", {id:sel.id, patch:{status:el.value}}); }
  else if (el.id === "tbsize" && sel) { el.blur(); act("edit", {id:sel.id, patch:{size:Number(el.value) || 1}}); }
  else if (el.id === "tbbind") el.blur();
  else if (el.id === "tbshow") act("grid", {show:el.checked});
  else if (el.id === "tbox") act("grid", {ox:num(el.value)});
  else if (el.id === "tboy") act("grid", {oy:num(el.value)});
  else if (el.id === "tbrows") act("grid", {rows:num(el.value, g.rows)});
  else if (el.id === "tbcols") {
    const n = Number(el.value);
    if (n >= 5 && n <= 200) act("grid", tb.view.map ? {size:tb.view.map.w / n} : {cols:Math.round(n)});
  }
  else if (el.id === "tbodds") act("odds", {odds:num(el.value, 100)});
  else if (el.id === "tbdynturns") act("dynturns", {turns:clamp(num(el.value, 3), 0, 20)});
  else if (el.id === "tblevel") board.level = clamp(num(el.value, 3), 1, 20);
  else if (el.id === "tbmapfile" && el.files[0]) { uploadMap(el.files[0]); el.value = ""; }
});
/* карту сжимаем до разумного размера: она уходит всем игрокам */
function uploadMap(file) {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = async () => {
    URL.revokeObjectURL(url);
    let side = 3200, quality = .85, data = "", w = 0, h = 0;
    const pixel = isPixelArt(img);
    for (let i = 0; i < 8; i++) {
      const k = Math.min(1, side / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = w = Math.max(1, Math.round(img.width * k)); c.height = h = Math.max(1, Math.round(img.height * k));
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = !pixel;
      g.drawImage(img, 0, 0, w, h);
      data = pixel ? c.toDataURL("image/png") : "";
      if (!data || data.length >= 2.8e6) data = lossy(c, quality);
      if (data.length < 2.8e6) break;
      side = Math.round(side * .82); quality = Math.max(.6, quality - .05);
    }
    tableToast("Загружаю карту…");
    try { await tableApi("PUT", `/tables/${tb.code}/map`, {data, w, h}, tb.key); tableToast("Карта на столе. Подгоните сетку в разделе «Стол»."); }
    catch (e) { tableToast(tableProblem(e)); }
  };
  img.onerror = () => { URL.revokeObjectURL(url); tableToast("Не получилось прочитать этот файл как картинку."); };
  img.src = url;
}

/* ---------- кнопки ---------- */
const hitToken = sign_ => {
  const k = tb?.view?.tokens.find(x => x.id === tb.sel), n = Math.abs(num($("#tbamt")?.value));
  if (!k || !n) return;
  let temp = k.temp, hp = k.hp;
  if (sign_ < 0) { const soak = Math.min(temp, n); temp -= soak; hp = Math.max(0, hp - (n - soak)); }
  else hp = Math.min(k.max, hp + n);
  $("#tbamt").value = ""; $("#tbamt").blur(); document.activeElement?.blur?.();
  act("edit", {id:k.id, patch:{hp, temp}}).then(tableRefresh);
};
/* чей лист стоит за фишкой: свой — из браузера, дикий — у мастера из самой фишки */
function initFor(k) {
  const own = k.owner === tb.view.you && k.ref ? sheetOf(k.ref) : null;
  if (own) return {t:own.t, p:own.p || null};
  const wild = tb.view.gm ? wildMon(k) : null;
  return wild ? {t:wildOwner(wild.level), p:wild} : null;
}
async function rollInitiative(id) {
  const k = tb?.view?.tokens.find(x => x.id === id);
  if (!k || !canMove(k)) return;
  const src = initFor(k), bonus = k.initMod || 0;
  let total;
  if (src) total = await rollInit(src.t, src.p, k.name);
  else total = (await rollDice([20], {title:`${k.name}: инициатива`, hue:45, summary:([n]) => ({total:n + bonus, chips:[[n, false]], note:`<span>${sign(bonus)}</span>`})}))[0] + bonus;
  act("init", {id, value:total});
}
const tableActions = {
  tbcreate:async () => {
    const key = newKey();
    try {
      const view = await tableApi("POST", "/tables", {name:$("#tbname").value.trim()}, key);
      remember(view.code, "gm", key, view.name);
      tbError = "";
      navigate(`#/table/${view.code}`);
    } catch (e) { tbError = tableProblem(e); render(); }
  },
  tbjoin:() => {
    const code = $("#tbcodein").value.trim().toUpperCase(), s = tableStore();
    s.name = $("#tbme").value.trim().slice(0, 30); writeStore(s);
    if (!/^[A-Z0-9]{6}$/.test(code)) { tbError = "Код стола — 6 букв и цифр."; return render(); }
    tbError = ""; tbGate = code;
    navigate(`#/table/${code}/player`);
  },
  tbgo:() => {
    const code = ui.entry.toUpperCase(), s = tableStore(), sid = $("#tbgchar")?.value || "";
    const chosen = state.chars.find(c => c.id === sid);
    const nick = ($("#tbgname")?.value || "").trim().slice(0, 30) || chosen?.name?.slice(0, 30) || "Игрок";
    s.name = nick; writeStore(s);
    tbGate = code; tbPickSid = chosen ? sid : ""; tbError = "";
    render();
  },
  tbforget:arg => { const [code, role] = arg.split("|"); forget(code, role); tbError = ""; render(); },
  tbleave:() => { tableLeave(); tbError = ""; navigate("#/table"); },
  tbdelete:() => ask("Игра закончена? Стол закроется: карта, фишки, рисунки и журнал будут стёрты с сервера насовсем, у игроков появится «Мастер закрыл стол». Листы тренеров и покемонов останутся у вас и у игроков.", async () => {
    const {code, key} = tb;
    tableLeave(); forget(code);
    await tableApi("DELETE", `/tables/${code}`, null, key).catch(() => {});
    tbError = `Стол ${code} закрыт, его данные стёрты с сервера.`;
    navigate("#/table");
  }, "Закрыть стол"),
  tbtab:id => { tb.tab = id; tableDraw(); },
  tbpick:id => { pickToken(id); tableDraw(); },
  tbhelp:() => tableHelp(),
  tbwho:no => { tb.logWho = no === "" ? "" : num(no); tableDraw(); },
  tbshiny:n => act("odds", {odds:num(n, 100)}),
  tbrandom:() => {
    const level = clamp(num($("#tblevel").value, 3), 1, 20), count = clamp(num($("#tbcount").value, 1), 1, 8), hidden = $("#tbhidden").checked, type = $("#tbrtype").value;
    /* только те, кто может быть такого уровня; сильнее уровня и совсем слабых не берём */
    const fits = Object.entries(DATA.species).filter(([, x]) => x.ml <= level && x.sr <= Math.max(1, level) && (!type || x.t.includes(type)));
    const near = fits.filter(([, x]) => x.sr >= level / 4), pool = near.length >= 5 ? near : fits;
    if (!pool.length) return tableToast("Никого такого типа на этом уровне нет: поднимите уровень.");
    const picked = Array.from({length:count}, () => pool[Math.floor(secureRandom() * pool.length)][0]);
    board.level = level;
    document.activeElement?.blur?.();
    tableToast(`${hidden ? "Скрытно появились" : "Появились"}: ${picked.map(id => DATA.species[id].n).join(", ")}`);
    (async () => { for (const id of picked) await addWild(id, level, 1, hidden); })().catch(() => {});
  },
  tbunsel:() => { tb.sel = ""; tableDraw(); },
  /* arg: кто выбран и, если второй участник один, сразу он; иначе берём из списка */
  tbbind:arg => {
    const [from, other] = arg.split("|"), [side, id] = from.split(":"), pick = other || $("#tbbind")?.value;
    if (pick) act("attach", side === "mon" ? {id, to:pick} : {id:pick, to:id}).then(tableRefresh);
  },
  tbunbind:id => act("attach", {id, to:""}).then(tableRefresh),
  tbpen:() => { const st = penState(); st.on = !st.on; tb.aim = st.on ? null : tb.aim; tableDraw(); },
  tbpentool:id => { penState().tool = id; penPanel(); },
  tbpencolor:c => { const st = penState(); st.color = c; if (st.tool === "erase") st.tool = "pen"; penPanel(); },
  tbpenwidth:w => { penState().w = num(w); penPanel(); },
  tbpenundo:() => act("undraw").then(tableRefresh),
  tbpenclear:() => act("clearink").then(tableRefresh),
  tbpenclearall:() => ask("Стереть все рисунки на карте, свои и чужие?", () => act("clearink", {all:true}).then(tableRefresh), "Стереть"),
  tbzoom:dir => { const el = $("#board"); zoomAt(+dir > 0 ? 1.25 : .8, el.clientWidth / 2, el.clientHeight / 2); },
  tbfit:() => fitBoard(),
  tbadd:arg => { const [sid, pid] = arg.split("|"); addFromSheet(sid, pid); },
  tbwild:() => {
    const hit = wildFind($("#tbwild").value);
    if (!hit) return tableToast("Нет такого вида: выберите из списка.");
    const level = clamp(num($("#tblevel").value, 3), 1, 20), count = clamp(num($("#tbcount").value, 1), 1, 8), hidden = $("#tbhidden").checked;
    const mega = (MEGAS[hit[0]] || []).some(f => f.k === wildState().mega) ? wildState().mega : "";
    board.level = level;
    rememberWild(hit[0], mega);
    document.activeElement?.blur?.();
    addWild(hit[0], level, count, hidden, mega).catch(() => {});
  },
  tbwpick:arg => {
    const [id, mega] = arg.split("|");
    if (!has(DATA.species, id)) return;
    const st = wildState();
    st.q = DATA.species[id].n; st.mega = mega || "";
    if ($("#tbwild")) $("#tbwild").value = st.q;
    paintWild();
  },
  tbwform:key => { wildState().mega = key; paintWild(); },
  tbstep:arg => {
    const [id, d] = arg.split("|"), el = $("#" + id);
    if (!el) return;
    el.value = clamp(num(el.value, 1) + num(d), num(el.min, 1), num(el.max, 99));
    paintWild();
  },
  tbrogue:arg => { const [id, key] = arg.split("|"); rogueSet(id, key).catch(() => {}); },
  tbnpcadd:() => {
    const name = $("#tbnpc").value.trim(), max = clamp(num($("#tbnpchp").value, 10), 1, 99999);
    if (!name) return tableToast("Дайте персонажу имя.");
    const hidden = $("#tbnpchide").checked;
    $("#tbnpc").value = ""; document.activeElement?.blur?.();
    act("add", {token:{kind:"npc", name, color:NPC_COLOR, avatar:faces()[name] || "", hp:max, max, ac:10, speed:30, initMod:0, size:1, hidden, ...freeCell()}});
  },
  tbhit:() => hitToken(-1),
  tbheal:() => hitToken(1),
  tbhide:() => { const k = tb.view.tokens.find(x => x.id === tb.sel); if (k) act("edit", {id:k.id, patch:{hidden:!k.hidden}}); },
  tbremove:id => { const k = tb.view.tokens.find(x => x.id === id); if (k) ask(`Убрать «${esc(k.name)}» со стола?`, () => { tb.sel = ""; act("remove", {id}); }, "Убрать"); },
  tbsheet:() => {
    const who = tb.view.tokens.find(x => x.id === tb.sel);
    /* лист чужого игрока: только просмотр, по ссылке, которую фишка принесла сама */
    if (who?.view && !(who.owner === tb.view.you && sheetOf(who.ref))) return void window.open((SHEET_SITE || pageUrl()) + "#/view/" + who.view, "_blank", "noopener");
    if (TABLE_MODE) return void window.open(SHEET_SITE, "_blank", "noopener");
    const k = who, found = k && sheetOf(k.ref);
    if (!found) return;
    state.cur = found.t.id; save();
    ui.mon = found.p?.id || null; ui.screen = found.p ? "mon" : "trainer"; ui.edit = false; ui.section = "trainers"; ui.entry = "";
    try { history.pushState(null, "", "#/"); } catch {}
    render();
  },
  tbdynend:id => {
    const k = tb.view.tokens.find(x => x.id === (id || tb.sel));
    if (!k || !k.dyn) return;
    ask(`Закончить ${k.dyn === "g" ? "Gigantamax" : "Dynamax"} у «${esc(k.name)}»? Временные хиты останутся как есть, а снова включить форму можно только после долгого отдыха.`, () => {
      const mine = k.owner === tb.view.you && sheetOf(k.ref);
      if (mine?.p) { mine.p.dyn = ""; mine.p.dynT = 0; commit(); tableMerge(); }
      else if (tb.view.gm) act("edit", {id:k.id, patch:{dyn:"", dynT:0}}).then(tableRefresh);
      tableToast(`${k.name}: форма закончилась.`);
    }, "Закончить");
  },
  tbdynturn:arg => {
    const [id, d] = String(arg).split("|"), k = tb.view.tokens.find(x => x.id === id);
    if (!k || !k.dyn || !tb.view.gm) return;
    const left = clamp(num(k.dynT, 0) + num(d, 0), 1, 99);
    act("edit", {id, patch:{dynT:left}}).then(tableRefresh);
  },
  tbinit:id => rollInitiative(id),
  tbnoinit:id => act("init", {id, value:null}),
  tbinitall:async () => {
    const left = tb.view.tokens.filter(k => canMove(k) && k.init === null);
    for (const k of left) {
      const src = initFor(k), c = src ? initCalc(src.t, src.p) : {bonus:k.initMod || 0, mode:{side:""}};
      const dice = c.mode.side ? [dice20(0), dice20(0)] : [dice20(0)];
      const used = c.mode.side === "dis" ? Math.min(...dice) : Math.max(...dice);
      const total = used + c.bonus, side = c.mode.side === "adv" ? " · преимущество" : c.mode.side === "dis" ? " · помеха" : "";
      await act("init", {id:k.id, value:total});
      await act("roll", {title:`${k.name}: инициатива`, total, chips:dice.map(n => [n, dice.length > 1 && n !== used]), note:sign(c.bonus) + side, token:k.id});
    }
  },
  tbxpmode:() => act("xpmode", {full:!tb.view.xpFull}),
  tbaward:() => {
    const n = num($("#tbxpamt")?.value);
    if (n <= 0) return $("#tbxpamt")?.focus();
    act("award", {amount:n, mode:tb.view.xpFull ? "full" : "split", title:"награда мастера"});
  },
  tbstart:() => act("combat", {step:"start"}),
  tbnext:() => act("combat", {step:"next"}),
  tbprev:() => act("combat", {step:"prev"}),
  tbend:() => act("combat", {step:"end"}),
  tbaim:arg => { tb.info = ""; startAim(arg); },
  tbfire:() => fireAim(),
  tbfireself:() => { const info = aimInfo(); if (info) fireAim([info.k.id]); },
  tbcancel:() => stopAim(),
  /* атака, заклинание или действие тренера из его листа DnD */
  tbdnd:arg => {
    const [tid, key] = String(arg).split("|"), k = tb.view.tokens.find(x => x.id === tid), c = menuOf(k);
    if (!k || !c || c.p) return;
    const t = c.t, d = t.dnd, [kind, id] = key.split(":"), title = `${k.name}`;
    const after = () => { save(); if (tb.menu) tb.menu.screen = "main"; tableDraw(); };
    if (kind === "a") {
      const x = d.attacks.find(y => y.id === id);
      if (!x) return;
      const h = dndHit(t, x), name = `${title}: ${x.name || "Атака"}`;
      after();
      d20(`${name}: атака`, h.hit).then(() => h.dmg && setTimeout(() => rollDamage(h.dmg, `${name}: урон (если попал)`), 900));
    } else if (kind === "s") {
      const x = d.spells.find(y => y.id === id);
      if (!x) return;
      if (x.level && dndSpend(t, x.level) === -1) return tableToast("Нет свободных ячеек подходящего круга.");
      const pb = prof(t.level), sm = dndSpellMod(t), name = `${title}: ${x.name || "Заклинание"}`;
      after();
      if (x.atk) d20(`${name}: атака`, pb + sm).then(() => x.dmg && setTimeout(() => rollDamage(x.dmg.replace(/\s+/g, ""), `${name}: урон (если попал)`), 900));
      else if (x.dmg) rollDamage(x.dmg.replace(/\s+/g, ""), `${name}: урон`);
      else act("roll", {title:`${name}`, note:x.save ? `Сл ${8 + pb + sm} ${ABRU[x.save]}` : ""});
    } else {
      const x = d.actions.find(y => y.id === id);
      if (!x) return;
      if (x.max && x.used >= x.max) return tableToast("Использования закончились.");
      if (x.max) x.used++;
      after();
      act("roll", {title:`${title}: ${x.name || DND_KINDS[x.kind]}`, note:`${DND_KINDS[x.kind]}${x.max ? ` · осталось ${x.max - x.used}` : ""}`});
    }
  },
  tbmenu:screen => { if (!tb.menu) return; tb.menu.screen = screen; tb.info = ""; tableDraw(); },
  tbthrow:ball => {
    const k = tb.view.tokens.find(x => x.id === tb.menu?.id), c = menuOf(k);
    if (!k || !c) return;
    if (!tb.view.tokens.some(x => x.kind === "wild" && !x.owned && x.hp !== 0 && x.part !== 0)) return tableToast("На карте нет диких покемонов, которых можно ловить.");
    const tk = trainerToken(c.t);
    if (!tk) return tableToast("Чтобы ловить, выставьте на стол тренера.");
    tb.menu.screen = "main"; tb.throw = {ball, trainer:c.t.id}; tableDraw();
  },
  tbuse:key => {
    const k = tb.view.tokens.find(x => x.id === tb.menu?.id), c = menuOf(k);
    const stock = c && c.t.inv.find(i => (i.id || i.name) === key && i.q > 0);
    if (!stock) return;
    stock.q--;
    if (!stock.q) c.t.inv = c.t.inv.filter(i => i !== stock);
    save();
    act("roll", {title:`${k.name}: использует ${itemTitle(stock)}`, note:`у ${c.t.name} осталось ${stock.q || 0}`});
    tableToast(`${itemTitle(stock)} потрачен. Эффект примените в листе или панели справа.`);
    tableDraw();
  },
  tbrun:what => {
    const k = tb.view.tokens.find(x => x.id === tb.menu?.id);
    if (!k) return;
    if (what === "flee") { act("init", {id:k.id, value:null}).then(tableRefresh); act("roll", {title:`${k.name} выходит из боя`}); return; }
    const t = {dash:"бросается вперёд (Dash): скорость удвоена", disengage:"отходит (Disengage): ход без атак по возможности", dodge:"уклоняется (Dodge): атаки по нему с помехой"}[what];
    if (!t) return;
    const say = () => act("roll", {title:`${k.name} ${t}`}).then(tableRefresh);
    if (whyNot(k, "a")) return tableToast(whyNot(k, "a") + ".");
    /* Dash, Disengage и Dodge занимают действие */
    if (k.init !== null && k.init !== undefined && tb.view.combat.on) tableOp("spend", {id:k.id, key:"a"}).then(say, () => {});
    else say();
    tb.menu.screen = "main"; tableDraw();
  },
  tbres:arg => {
    const [id, key] = String(arg).split("|"), k = tb.view.tokens.find(x => x.id === id);
    if (k) act("spend", {id, key, value:!!k.spent?.[key] ? false : true}).then(tableRefresh);
  },
  tbinfo:id => { tb.info = tb.info === id ? "" : id; tableDraw(); },
  tbcond:id => {
    const k = tb.view.tokens.find(x => x.id === tb.sel);
    if (k && has(CONDS, id)) act("edit", {id:k.id, patch:{cond:k.cond.includes(id) ? k.cond.filter(c => c !== id) : [...k.cond, id]}}).then(tableRefresh);
  },
  tbcopy:text => navigator.clipboard?.writeText(text).then(() => tableToast("Ссылка скопирована."), () => tableToast(text)),
};
/* на телефоне при прокрутке прячется адресная строка и меняется только высота: карту при этом не трогаем */
let lastSize = [innerWidth, innerHeight];
addEventListener("resize", () => {
  const [w, h] = lastSize; lastSize = [innerWidth, innerHeight];
  if (Math.abs(innerWidth - w) < 3 && (matchMedia("(pointer:coarse)").matches || Math.abs(innerHeight - h) < 150)) return;
  if (ui.section === "table" && $("#board")) fitBoard();
});
addEventListener("storage", e => { if (e.key === KEY && tb) setTimeout(() => { tableMerge(); tableDraw(); }); });
/* после перезагрузки вкладки возвращаемся за стол, даже если открыт лист */
function tableResume() {
  if (TABLE_MODE) { listenSheet(); return tableWelcome(); }
  if (!API || viewMode || TABLE_SITE || ui.section === "table") return;
  let here = "";
  try { here = sessionStorage.getItem(TABLE_HERE) || ""; } catch {}
  const [code, role] = here.split("|");
  if (/^[A-Z0-9]{6}$/.test(code)) tableConnect(code, role === "gm" ? "gm" : "player");
}
const tableBadge = () => tb?.view && ui.section !== "table" ? `<a class="tbbadge" href="#/table/${tb.code}${tb.role === "player" ? "/player" : ""}">● За столом</a>` : "";

/* ---------- отдельный адрес стола ---------- */
function tableHeader() {
  const code = tb?.view?.code;
  return `<header class="topbar"><a class="site-title" href="#/table">Poké<span>DnD</span></a><b class="tbtitle">Стол${code ? ` ${esc(code)}` : ""}</b>
    <nav class="nav-bar tbnav" aria-label="Стол">${code ? '<a class="navlink theme-forest tballs" href="#/table"><span>Столы</span></a>' : ""}<button class="navlink" data-act="tbhelp"><span>Как играть</span></button>
      <a class="navlink theme-green sheetsite" href="${esc(SHEET_SITE)}" target="_blank" rel="noopener"><span><span class="tbmy">Мои </span>листы ↗</span></a></nav>
    <button class="themebtn" data-act="theme" aria-label="День или ночь">◐</button></header>${syncStrip()}`;
}
function tableHelp() {
  dialog("Как играть за столом", `<h4>Мастер</h4><ol class="mdl"><li>Создайте стол и дайте игрокам код (вкладка «Стол»).</li><li>Там же загрузите картинку карты и подгоните сетку. Можно играть и на пустом поле.</li>
      <li>Вкладка «Добавить»: найдите вид, выберите форму (у многих есть Rogue Mega — дикая мега без тренера), уровень, число и нажмите «Выпустить». Случайный дикий спрятан в «🎲 Случайный дикий».</li><li>Вкладка «Бой»: «⚔ Раскрыть и в бой» открывает скрытых покемонов, кидает инициативу всем и начинает бой одной кнопкой.</li>
      <li><b>Скрытые фишки</b>: игроки их не видят. «Показать» и «Скрыть» — в карточке фишки и в списке «Кто на карте» на вкладке «Сюжет».</li>
      <li><b>Музыка стола</b>: кнопка ♫ слева. Включаете вы, играет сразу у всех; пауза и пуск (кнопкой или на самом видео) тоже общие. Громкость у каждого своя.</li>
      <li><b>Готовое приключение «Посылка Оака»</b>: вкладка «Сюжет». Выберите главу и нажмите «Поставить сцену»: карта и противники появятся сами, покемоны противников — скрытыми. Там же тексты, проверки, случайные встречи, награды и свои картинки локаций и персонажей.</li></ol>
    <h4>Игрок</h4><ol class="mdl"><li>Подключите своих тренеров: в PokéDnD раздел «Стол».</li><li>Войдите по коду, вкладка «Добавить»: выставьте тренера и покемона.</li><li>Киньте инициативу.</li><li><b>Привязать покемона</b> к тренеру: щёлкните по покемону (или по тренеру) и нажмите «Привязать». Он ходит вместе с тренером; «Отвязать» там же. Если покемона передвинуть отдельно, он отвязывается.</li><li><b>Поймать</b> дикого: щёлкните по нему, выберите покебол и нажмите «Поймать». Пойманный сам появится в вашем листе.</li></ol>
    <h4>Ход</h4><ol class="mdl"><li><b>Двигаться</b>: перетащите фишку. След показывает путь и футы, красным — то, что дальше скорости.</li>
      <li><b>Атаковать</b>: щёлкните по своей фишке, внизу карты появятся приёмы. Нажмите приём, затем щёлкните по цели. Для конуса, линии или радиуса: наведите область, щёлкните, нажмите «Бросить».</li>
      <li>Сначала летит d20 на атаку. Стол сравнивает его с КД цели: попали — сами полетят кости урона, промахнулись — урона нет.</li>
      <li>Спасброски, сопротивления и статусы стол считает сам. Результат всплывает на экране, а история — во вкладке «Броски», свежее сверху.</li><li><b>Превращения</b>: слева от приёмов круглая кнопка (M — мега, Z — Z-Move, D — Dynamax/Gigantamax; видна, если выполнены условия листа). Нажмите её и примените приём: форма включится сама. Нажали по ошибке — нажмите ещё раз, и в этот ход форма не используется. Мега: приёмы те же, покемон сперва превращается. Z-Move: остаётся приём типа Z-Crystal, он не промахивается, Сл +5, кости и MOVE ×2, кнопка гаснет после удара. Dynamax: приёмы красные и становятся Max-приёмами (не промахиваются, PP не тратятся, урон дважды), фишка вырастает до 4×4; он кончается со сменой покемона, потерей сознания, концом боя или без временных хитов.</li><li>Нажмите «Конец хода».</li></ol>
    <p class="small soft">Броски с листа (проверки, урон, инициатива) тоже приходят за стол, пока открыта страница стола с вашими тренерами. Шайни у диких бросает сам стол.</p>
    <p class="small soft">Карту двигают за пустое место, масштаб — колесом или двумя пальцами.</p>
    <div class="addrow dlgfoot">${btn("close","Понятно","","btn success")}</div>`);
}
/* при первом заходе показываем памятку один раз */
function tableWelcome() {
  try {
    if (localStorage.getItem("poke5e-table-help") || location.hash.startsWith("#/link/")) return;
    localStorage.setItem("poke5e-table-help", "1");
  } catch { return; }
  if (!dlg.open) tableHelp();
}

/* страница листа: пропуск за стол. Тренеров стол берёт с сервера листов по одноразовому коду */
const launch = {code:"", until:0, busy:false, error:""};
function launchView() {
  const mine = state.chars.filter(c => !isBlank(c)), site = TABLE_SITE.replace(/^https?:\/\/|\/$/g, "");
  const ready = launch.code && Date.now() < launch.until;
  const rows = mine.map(c => `<label class="check"><input type="checkbox" class="tbtake" value="${esc(c.id)}" checked> ${esc(c.name)}</label>`).join("");
  return staticPage("Игровой стол", `<section><p>Стол открывается на отдельном адресе: <b>${esc(site)}</b>.</p>
    <h3>Играю своими тренерами</h3>${mine.length ? `${rows}<p class="small soft">Отмеченные сохранятся на сервер: так стол их увидит, а урон и статусы вернутся в эти же листы. Тех, кто сохранён на сервер раньше, стол тоже увидит.</p>
      <div class="row"><button class="btn" data-act="tblaunch"${launch.busy ? " disabled" : ""}>${launch.busy ? "Готовлю…" : "Подготовить вход"}</button>
      ${ready ? `<a class="btn success" id="tbgo" href="${esc(TABLE_SITE)}#/link/${esc(launch.code)}" target="_blank" rel="noopener">Открыть стол с моими тренерами ↗</a>` : ""}</div>
      ${ready ? `<p class="small">Или на другом устройстве откройте ${esc(site)} и введите код <b class="paircode">${esc(launch.code.slice(0, 4))}-${esc(launch.code.slice(4))}</b>. Код одноразовый и живёт 10 минут.</p>` : ""}`
      : '<p class="small">Здесь пока нет тренеров. <a href="#/trainers">Создать тренера</a></p>'}
    ${launch.error ? `<p class="warn" role="alert">${esc(launch.error)}</p>` : ""}
    <h3>Я мастер</h3><div class="row"><a class="btn subtle" href="${esc(TABLE_SITE)}" target="_blank" rel="noopener">Открыть стол без листов ↗</a></div></section>`);
}
async function prepareLaunch() {
  const ids = [...document.querySelectorAll(".tbtake:checked")].map(x => x.value);
  if (launch.busy) return;
  Object.assign(launch, {code:"", error:""});
  if (!ids.length) { launch.error = "Отметьте хотя бы одного тренера."; return render(); }
  launch.busy = true;
  render();
  try {
    for (const id of ids) {
      const m = metaOf(readSync(), id);
      if (!m?.rev || m.gone) { if (!await uploadSheet(id)) throw Object.assign(new Error("conflict"), {conflict:true}); }
    }
    await syncNow();
    const res = await api("POST", "/pair", null, readSync().key);
    Object.assign(launch, {code:res.code, until:Date.now() + res.ttl * 1000});
  } catch (e) {
    launch.error = e.conflict ? "У одного из листов есть две разные версии: выберите нужную значком вверху и повторите." : "Не получилось: " + apiProblem(e) + ".";
  }
  launch.busy = false;
  render();
}
tableActions.tblaunch = prepareLaunch;

/* ---------- боевые оверлеи: команда, сумка, выбор цели ----------
   Окно закрывает весь экран, поэтому мимо него на карте ничего не нажмётся. */
function effectOf(type, targetTypes) {
  if (!type || !CHART[type] || !targetTypes?.length) return null;
  const [two, half, zero] = CHART[type].map(s => s.split(" "));
  return targetTypes.reduce((x, d) => x * (zero.includes(d) ? 0 : two.includes(d) ? 2 : half.includes(d) ? .5 : 1), 1);
}
const effectText = x => x === 0 ? ["none", "Не действует"] : x >= 4 ? ["x4", "Крайне эффективно"] : x > 1 ? ["x2", "Очень эффективно"] : x <= .25 ? ["q", "Едва действует"] : x < 1 ? ["half", "Не очень эффективно"] : ["even", "Эффективно"];
function overlayKind() {
  if (!tb?.view || ui.section !== "table") return "";
  if (tb.throw && !tb.aim) return "throw";
  if (tb.aim) { const info = aimInfo(); return info && !info.shape ? "target" : ""; }
  const k = heroToken(), c = k && menuOf(k);
  if (!c || !tb.menu || tb.menu.id !== k.id) return "";
  return tb.menu.screen === "mon" || tb.menu.screen === "bag" ? tb.menu.screen : "";
}
function bpRow(c, p, i, sel, ctx) {
  const max = maxHp(c.t, p), cur = curHp(c.t, p), r = max ? cur / max : 0;
  return `<li style="--i:${i}"><button class="pm${sel ? " sel" : ""}${cur <= 0 ? " ko" : ""}" data-act="tbovpm" data-arg="${esc(p.id)}" data-pid="${esc(p.id)}">
    <span class="pmsp">${sprite(p.sp, p.shiny, p.items[0], formShot(p))}</span><span class="pmn"><span><b>${esc(monName(p))}</b>${megaBadge(p)}${dynBadge(p)}${statusTag(p.status)}</span>${genderMark(p.gender)}</span>
    <span class="pmbar"><i class="${hpClass(r)}" style="width:${Math.max(0, Math.min(1, r)) * 100}%"></i></span>
    <span class="pmhp">${cur}/${max}</span><span class="pmlv">Ур. <b>${p.level}</b></span></button>${ctx ? bpCtx(c, p) : ""}</li>`;
}
function bpDetail(c, p) {
  if (!p) return '<p class="ovcap">В команде пока никого.</p>';
  const ab = DATA.abilities?.[p.abil], tk = inPlay(c.t, p);
  const moves = p.moves.slice(0, 4).map(x => {
    const m = DATA.moves[x.id]; if (!m) return "";
    const left = m.pp ? Math.max(0, m.pp - x.used) : null;
    return `<li class="bmv" style="--c:var(--${esc(m.t)})"><span class="bty">${esc(TYPES[m.t]?.[0] || m.t)}</span><b>${esc(m.n)}</b><span class="bpp">PP ${left === null ? "—" : `${left}/${m.pp}`}</span></li>`;
  }).join("");
  return `<div class="bart"><div class="ovpic" key="${esc(p.id)}">${portrait(p)}</div></div>
    <div class="binfo"><p class="bhead"><b>${esc(monName(p))}</b> ${genderMark(p.gender)} <span>Ур. ${p.level}</span> ${types(typesOf(p))}${tk ? '<em class="bnow">в бою</em>' : ""}</p>
    <ul class="bmoves">${moves || "<li>Приёмы не выбраны.</li>"}</ul>
    <p class="babil"><b>${esc(ab ? ab[0] : p.abil || "—")}</b>${ab ? `<span>${desc("abilities", p.abil, ab[1])}</span>` : ""}</p></div>`;
}
function bpCtx(c, p) {
  const tk = inPlay(c.t, p), down = curHp(c.t, p) <= 0;
  return `<div class="bctx" role="menu" aria-label="${esc(monName(p))}">
    ${tk ? `<button role="menuitem" data-act="tbovgo" data-arg="${esc(p.id)}|out">Убрать</button>` : `<button role="menuitem" data-act="tbovgo" data-arg="${esc(p.id)}|in"${down ? " disabled" : ""}>Выпустить</button>`}
    <button role="menuitem" data-act="tbovsheet" data-arg="${esc(p.id)}">Открыть лист</button>
    <button role="menuitem" data-act="tbovctx" data-arg="">Отмена</button></div>`;
}
function monOverlayHtml(c) {
  const team = c.t.team.filter(p => !p.boxed);
  const live = p => curHp(c.t, p) > 0, inB = team.filter(p => inPlay(c.t, p)), ready = team.filter(p => !inPlay(c.t, p) && live(p)), out = team.filter(p => !inPlay(c.t, p) && !live(p));
  const sel = team.find(p => p.id === tb.ovSel) || inB[0] || team[0] || null;
  let i = 0;
  const part = (label, list) => list.length ? `<li class="ovsep">${label}</li>${list.map(p => bpRow(c, p, i++, sel?.id === p.id, tb.ovCtx === p.id)).join("")}` : "";
  return `<header class="ovhead"><button class="ovback" data-act="tbmenu" data-arg="main" aria-label="Назад (B)">${SWS_BACK}</button><h1>Pokémon</h1></header>
    <ul class="ovlist">${part("В бою", inB)}${part("Могут сражаться", ready)}${part("Без сил", out)}${team.length ? "" : '<li class="ovnone">В команде никого.</li>'}</ul>
    <section class="bdetail" id="bdetail">${bpDetail(c, sel)}</section>`;
}
const SWS_BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function bagOverlayHtml(c, k) {
  const items = c.t.inv.filter(i => i.q > 0), key = i => i.id || i.name;
  const sel = items.find(i => key(i) === tb.bagSel) || items[0] || null, d = sel && DATA.items[sel.id], down = k.hp <= 0, ball = sel && BALL_IDS.includes(sel.id);
  const rows = items.map((i, n) => { const it = DATA.items[i.id]; return `<li style="--i:${n}"><button class="bagitem${sel && key(i) === key(sel) ? " sel" : ""}" data-act="tbovitem" data-arg="${esc(key(i))}">${itemImg(i.id, i.name, it?.[4])}<span class="bin">${esc(it ? it[0] : i.name)}</span><span class="biq">×</span><b>${i.q}</b></button></li>`; }).join("");
  return `<header class="ovhead"><button class="ovback" data-act="tbmenu" data-arg="main" aria-label="Назад (B)">${SWS_BACK}</button><h1>Bag</h1></header>
    <section class="bagpane bbag" style="grid-column:1/-1"><ul class="baglist">${rows || '<li class="ovnone">Сумка пуста.</li>'}</ul>
      <div class="bagdesc"><b>${sel ? esc(d ? d[0] : sel.name) : ""}</b><p>${sel ? (d ? desc("items", sel.id, d[3]) : "Свой предмет.") : ""}</p>
      ${sel ? (ball ? `<button class="btn success" data-act="tbthrow" data-arg="${esc(key(sel))}"${down ? " disabled" : ""}>Бросить</button>` : `<button class="btn" data-act="tbuse" data-arg="${esc(key(sel))}">Использовать</button>`) : ""}</div></section>`;
}
function targetOverlayHtml(kind) {
  const v = tb.view;
  let title, cards;
  if (kind === "throw") {
    const it = DATA.items[tb.throw.ball]; title = it ? it[0] : "Покебол";
    cards = v.tokens.filter(k => k.kind === "wild").map(k => ({k, ok:!k.owned && k.hp !== 0 && k.part !== 0, why:k.owned ? "Есть хозяин" : "Без сил", eff:null}));
  } else {
    const info = aimInfo(), m = info.m, harm = m.kind !== "healing" && (m.atk || m.sv || m.dice) && m.t;
    title = info.var === "max" ? maxName(m, info.p) : info.var === "z" ? zName(m) : m.n;
    cards = v.tokens.filter(k => k.id !== info.k.id || info.mode === "heal").map(k => {
      const far = info.range && k.id !== info.k.id && gapFt(info.k, k) > info.range, down = k.hp === 0 || k.part === 0;
      return {k, ok:!far && !down, why:down ? "Без сил" : `Далеко: ${gapFt(info.k, k)} фт.`, eff:harm ? effectOf(m.t, k.types) : null};
    });
  }
  const owner = k => isFoe(k) ? (k.kind === "wild" ? "Дикий покемон" : "NPC") : k.owner === v.you ? "Ваш" : seatName(k.owner) || "Мастер";
  const card = ({k, ok, why, eff}) => {
    const [cls, txt] = eff === null ? ["", ""] : effectText(eff), ratio = k.hp !== undefined ? hpRatio(k) : k.part;
    return `<li><button class="tcard${ok ? "" : " off"}" data-act="tbovtarget" data-arg="${esc(k.id)}"${ok ? "" : " disabled"} style="--ring:${ringOf(k)}">
      <b class="tn"><i class="ticon">${tokenPicture(k)}</i><span>${esc(k.name)}</span></b><span class="te ${cls}">${ok ? esc(txt) : esc(why)}</span><span class="to">${esc(owner(k))}</span>
      ${ratio !== undefined && ratio !== null ? `<span class="swsbar mini"><i class="${hpClass(ratio)}" style="width:${Math.max(0, Math.min(1, ratio)) * 100}%"></i></span>` : ""}</button></li>`;
  };
  return `<button class="ovback" data-act="tbcancel" aria-label="Отмена (Esc)">${SWS_BACK}</button>
    <div class="bband"><h2>${esc(title)}</h2><ul class="btgt">${cards.map(card).join("") || '<li class="ovnone">Целей нет.</li>'}</ul></div>`;
}
function overlayBuild() {
  const kind = overlayKind();
  if (!kind) return {kind, html:""};
  const k = kind === "target" || kind === "throw" ? null : heroToken(), c = k && menuOf(k);
  const body = kind === "mon" ? monOverlayHtml(c) : kind === "bag" ? bagOverlayHtml(c, k) : targetOverlayHtml(kind);
  const cls = kind === "mon" ? "ov ov-party" : kind === "bag" ? "ov ov-bag" : "ov ov-target";
  return {kind, html:`<div class="bov ${cls}" role="dialog" aria-modal="true" aria-label="${kind === "mon" ? "Pokémon" : kind === "bag" ? "Bag" : "Выбор цели"}">${kind === "target" || kind === "throw" ? "" : '<div class="ovbg"></div>'}${body}</div>`};
}
function drawOverlay() {
  const host = $("#tbovl"); if (!host) return;
  const {kind, html} = overlayBuild();
  if (!kind) { if (host.innerHTML) host.innerHTML = ""; host.dataset.sig = ""; tb.ovKind = ""; return; }
  const fresh = tb.ovKind !== kind || !host.innerHTML;
  tb.ovKind = kind;
  if (!fresh && host.dataset.sig === html) return;           // ничего не изменилось: DOM не трогаем, иначе щелчок теряется
  const keep = host.querySelector(".ovlist, .baglist, .btgt")?.scrollTop || 0;
  host.dataset.sig = html;
  host.innerHTML = fresh ? html.replace('class="bov ', 'class="bov fresh ') : html;
  const list = host.querySelector(".ovlist, .baglist, .btgt"); if (list && !fresh) list.scrollTop = keep;
  if (fresh) (host.querySelector(".tcard:not(:disabled)") || host.querySelector(".pm.sel, .bagitem.sel"))?.focus({preventScroll:true});
}
/* наведение на покемона в команде: меняем только правую часть, без перерисовки списка */
document.addEventListener("pointerover", e => {
  if (e.pointerType === "touch" || tb?.ovKind !== "mon") return;
  const pm = e.target.closest?.("#tbovl .pm"); if (!pm || tb.ovSel === pm.dataset.pid) return;
  const k = heroToken(), c = k && menuOf(k), p = c?.t.team.find(x => x.id === pm.dataset.pid); if (!p) return;
  tb.ovSel = p.id; tb.ovCtx = "";
  const box = $("#bdetail"); if (box) box.innerHTML = bpDetail(c, p);
  document.querySelectorAll("#tbovl .pm").forEach(b => b.classList.toggle("sel", b.dataset.pid === p.id));
  const host = $("#tbovl"); if (host) host.dataset.sig = overlayBuild().html;
});
document.addEventListener("keydown", e => {
  const kind = tb?.ovKind;
  if (!kind || ui.section !== "table" || dlg.open) return;
  if (e.key === "Escape" || e.key === "b" || e.key === "B" || e.key === "и" || e.key === "И") {
    e.preventDefault(); e.stopImmediatePropagation();
    if (tb.ovCtx) { tb.ovCtx = ""; return drawOverlay(); }
    return kind === "target" || kind === "throw" ? stopAim() : tableActions.tbmenu("main");
  }
  if (kind === "target" || kind === "throw") {
    const cards = [...document.querySelectorAll("#tbovl .tcard:not(:disabled)")], at = cards.indexOf(document.activeElement);
    const d = {ArrowRight:1, ArrowDown:2, ArrowLeft:-1, ArrowUp:-2}[e.key];
    if (d && cards.length) { e.preventDefault(); cards[Math.max(0, Math.min(cards.length - 1, at < 0 ? 0 : at + d))].focus(); }
  }
}, true);
Object.assign(tableActions, {
  tbovpm:pid => { tb.ovSel = pid; tb.ovCtx = pid; drawOverlay(); },
  tbovctx:() => { tb.ovCtx = ""; drawOverlay(); },
  tbovitem:key => { tb.bagSel = key; drawOverlay(); },
  tbovtarget:id => {
    if (tb.throw && !tb.aim) { const th = tb.throw; tb.throw = null; tableDraw(); return throwAt(id, th.ball, th.trainer); }
    if (tb.aim) fireAim([id]);
  },
  tbtf:arg => {
    const [id, kind] = arg.split("|"), k = tb.view.tokens.find(x => x.id === id), c = k && menuOf(k);
    if (!c || !c.own || isDyn(c.p) || isMega(c.p)) return;
    const item = tfList(c).find(x => x.kind === kind);
    if (!item) return;
    stopAim();
    if (tfOf(k)?.kind === kind) tb.tf = null;                              // отжать: форма в этот ход не используется
    else if (!item.ok) return tableToast("Недоступно: " + item.why.toLowerCase() + ".");
    else { const forms = MEGAS[c.p.sp] || []; tb.tf = {id:k.id, kind, form:kind !== "mega" ? "" : forms.length === 1 ? forms[0].k : forms.length ? "" : "own"}; }
    if (tb.tf?.kind === "mega" && tb.tf.form === "own") tableToast("Своя мега-форма: по договорённости с мастером, типы остаются прежними.");
    tableDraw();
  },
  tbtfform:arg => { const [id, form] = arg.split("|"); if (tb.tf?.id === id) { tb.tf.form = form; tableDraw(); } },
  tbovgo:arg => {
    const [pid, how] = arg.split("|"), k = heroToken(), c = k && menuOf(k), p = c?.t.team.find(x => x.id === pid);
    if (!p) return;
    tb.ovCtx = ""; tb.menu.screen = "main";
    if (how === "out") { const tk = inPlay(c.t, p); if (tk) { if (p.dyn) { p.dyn = ""; commit(); } if (tb.tf?.id === tk.id) tb.tf = null; act("remove", {id:tk.id}).then(tableRefresh); tableToast(`Хорошо поработал, ${monName(p)}! Вернись!`); } }
    else { addFromSheet(c.t.id, p.id); tableToast(`Вперёд, ${monName(p)}!`); }
    tableDraw();
  },
  tbovsheet:pid => {
    const k = heroToken(), c = k && menuOf(k);
    if (!c) return;
    if (TABLE_MODE) return void window.open(SHEET_SITE, "_blank", "noopener");
    state.cur = c.t.id; save();
    ui.mon = pid; ui.screen = "mon"; ui.edit = false; ui.section = "trainers"; ui.entry = "";
    try { history.pushState(null, "", "#/"); } catch {}
    render();
  },
});
