/* ---------- приключение за столом ----------
 * Мастер ведёт главы на вкладке «Сюжет»; всё, что меняет листы игроков (деньги, предметы, уровни,
 * лечение, пойманные), стол отдаёт «выдачами», а страница игрока вносит их в свой лист один раз. */
const BALL_IDS = ["poke-ball", "great-ball", "ultra-ball", "master-ball"];
const SHOW_SEEN = "poke5e-table-show";
const itemTitle = i => i.id && has(DATA.items, i.id) ? DATA.items[i.id][0] : i.name || i.id;

/* ---------- свои тренеры за столом ---------- */
function myTrainers() {
  const ids = new Set(tb.view.tokens.filter(k => k.owner === tb.view.you && k.ref).map(k => k.ref.sid));
  return state.chars.filter(c => ids.has(c.id));
}
const myTrainer = () => { const list = myTrainers(); return list.find(c => c.id === state.cur) || list[0] || null; };
const trainerToken = t => tb.view.tokens.find(k => k.owner === tb.view.you && k.kind === "trainer" && k.ref?.sid === t.id);
function putItem(t, id, name, q) {
  const known = id && has(DATA.items, id), have = t.inv.find(i => i.id === (known ? id : "") && i.name === (known ? "" : name || id));
  if (have) have.q += q; else t.inv.push({id:known ? id : "", name:known ? "" : name || id, q});
}

/* ---------- выдачи от стола ---------- */
function applyGrant(t, g) {
  const got = [];
  if (g.money) { t.money += g.money; got.push("₽" + g.money); }
  for (const i of g.items || []) { putItem(t, i.id, i.name, i.q); got.push(`${itemTitle(i)}${i.q > 1 ? " ×" + i.q : ""}`); }
  if (g.level) {
    const low = t.team.filter(p => !p.boxed && p.level < g.level);
    for (const p of low) setLevel(p, g.level);
    if (low.length) got.push(`${low.map(monName).join(", ")} — уровень ${g.level}. Новые приёмы выберите в листе`);
  }
  for (const x of g.xp || []) {
    const p = t.team.find(y => y.id === x.pid);
    if (!p || p.level >= 20 && p.xp >= XP[19]) continue;
    const gain = isOutsider(t, p) ? Math.floor(x.n * 1.5) : x.n;
    p.xp = Math.min(1e7, p.xp + gain);
    got.push(`${monName(p)} +${gain} опыта${p.level < 20 && p.xp >= XP[p.level] ? ` (хватает на уровень ${p.level + 1}!)` : ""}`);
  }
  if (g.heal) {
    for (const p of t.team) { p.lost = 0; p.tempHp = 0; p.status = ""; p.fx = p.fx.filter(c => !SHEET_CONDS.includes(c)); for (const m of p.moves) m.used = 0; }
    got.push("покемоны здоровы, PP восстановлены");
  }
  if (g.mon) {
    const p = cleanTrainer({id:"wild", team:[g.mon]}).team[0];
    if (p) {
      p.id = uid();
      p.lost = Math.max(0, maxHp(wildOwner(p.level), p) - num(g.hp));
      p.status = has(STATUS, g.status) ? g.status : "";
      p.xp = XP[p.level - 1];
      p.boxed = t.team.filter(x => !x.boxed).length >= SLOTS[t.level - 1];
      t.team.push(p);
      got.push(`${monName(p)} теперь у ${t.name}${p.boxed ? " (на PC: слоты заняты)" : ""}`);
    }
  }
  return got;
}
function applyGrants() {
  if (!tb?.view || viewMode) return;
  const news = [];
  for (const g of tb.view.grants || []) {
    if (g.paras || (tb.view.gm && g.seat !== 0)) continue;         // мастер получает только то, что адресовано ему самому как игроку
    const key = `${tb.view.code}-${g.n}`;
    for (const t of myTrainers()) {
      if ((g.sid && g.sid !== t.id) || t.grants.includes(key)) continue;
      t.grants = [...t.grants, key].slice(-80);
      news.push(...applyGrant(t, g));
    }
  }
  if (!news.length) return;
  save();
  tableToast(`Получено: ${[...new Set(news)].join(" · ")}`);
}

/* ---------- то, что мастер показывает игрокам ---------- */
const seenShow = () => { try { return JSON.parse(localStorage.getItem(SHOW_SEEN)) || {}; } catch { return {}; } };
function popShow() {
  const s = tb?.view?.show;
  if (!s || tb.view.gm || seenShow()[tb.view.code] === s.n) return;
  if (activeRoll || dlg.open) return void setTimeout(popShow, 1500);
  try { localStorage.setItem(SHOW_SEEN, JSON.stringify({...seenShow(), [tb.view.code]:s.n})); } catch {}
  dialog(esc(s.title), `<div class="readbox">${s.paras.map(p => `<p>${esc(p)}</p>`).join("")}</div>`);
}

/* ---------- плашки над картой: проверка и магазин ---------- */
function storyPrompts() {
  const v = tb.view, c = v.check, out = [];
  const beasts = v.gm ? v.tokens.filter(k => isFoe(k) && k.kind === "wild") : [];
  if (v.combat.on && beasts.length && beasts.every(k => k.hp <= 0)) out.push('<div class="vtt-banner ask">Противники без сознания <button class="btn mini success" data-act="tbend">Закончить бой</button></div>');
  if (c) out.push(`<div class="vtt-banner ask">${v.gm ? `Проверка у игроков: ${esc(c.title)} · Сл ${c.dc}${c.tries ? ` · попыток ${c.left}` : ""} <button class="btn mini subtle" data-act="tbcheckoff">Закрыть</button>`
    : `Проверка: ${esc(c.title)}${c.tries ? ` · попыток ${c.left}` : ""} <button class="btn mini success" data-act="tbcheckroll">${tb.rolled === c.n ? "Бросить ещё раз" : "Бросить"}</button>`}</div>`);
  if (v.shop) out.push(`<div class="vtt-banner ask">Покемарт открыт ${v.gm ? '<button class="btn mini subtle" data-act="tbshopoff">Закрыть</button>' : '<button class="btn mini success" data-act="tbshop">Купить</button>'}</div>`);
  return out.join("");
}
async function rollCheck() {
  const c = tb.view.check, t = myTrainer();
  if (!c) return;
  if (!t) return tableToast("Сначала выставьте на стол своего тренера.");
  const skill = SKILLS.find(s => s[0] === c.skill), ability = skill ? skill[2] : c.skill;
  const bonus = skill ? skillBonus(t, skill[0], skill[2]) : tmod(t, ability);
  const mode = rollMode(t, null, skill ? "skill:" + skill[0] : "check:" + ability);
  /* по приключению: преимущество, если активный покемон владеет этим навыком; активные — те, чьи фишки на столе */
  const out = tb.view.tokens.filter(k => k.owner === tb.view.you && k.ref?.sid === t.id && k.ref.pid).map(k => k.ref.pid);
  const helper = c.advMon ? t.team.find(p => (out.length ? out.includes(p.id) : !p.boxed) && p.skills.includes(c.skill)) : null;
  if (helper) mode.adv.push(monName(helper));
  const side = mode.adv.length && !mode.dis.length ? "adv" : mode.dis.length && !mode.adv.length ? "dis" : "";
  const take = v => side === "adv" ? Math.max(...v) : side === "dis" ? Math.min(...v) : v[0];
  const values = await rollDice(side ? [20, 20] : [20], {title:`${t.name}: ${c.title}`, hue:210, silent:true, summary:v => ({total:take(v) + bonus, chips:v.map(x => [x, x !== take(v)]), note:`<span>${sign(bonus)}</span>`})});
  spendOnce(t, null, mode);
  const total = take(values) + bonus, other = side ? values[values[0] === take(values) ? 1 : 0] : 0;
  try {
    const r = await tableOp("checkroll", {n:c.n, name:t.name, total, chips:[[take(values), false], ...(other ? [[other, true]] : [])], note:sign(bonus) + (side === "adv" ? " · преимущество" : side === "dis" ? " · помеха" : "")});
    tb.rolled = c.n;
    tableToast(r.ok ? `Успех! (${total})` : `Провал (${total})`);
    tableDraw();
  } catch {}
}

/* ---------- Покемарт ---------- */
function shopDialog(note = "") {
  const t = myTrainer();
  if (!t) return tableToast("Сначала выставьте на стол своего тренера.");
  dialog("Покемарт", `<p>${esc(t.name)}: <b>₽${num(t.money)}</b></p><div class="shop">${(adv().shop || []).map(([id, price, what]) => {
    const have = t.inv.find(i => i.id === id)?.q || 0;
    return `<div class="row"><span class="grow"><b>${esc(DATA.items[id][0])}</b>${have ? ` <span class="small soft">есть ${have}</span>` : ""}<br><span class="tiny soft">${esc(what)}</span></span>
      <button class="btn mini ${t.money >= price ? "success" : "subtle"}" data-act="tbbuy" data-arg="${id}"${t.money >= price ? "" : " disabled"}>₽${price}</button></div>`;
  }).join("")}</div><p class="small soft" role="status">${esc(note)}</p>`);
}
function buy(id) {
  const t = myTrainer(), row = (adv().shop || []).find(x => x[0] === id);
  if (!t || !row || !tb.view.shop || t.money < row[1]) return;
  t.money -= row[1];
  putItem(t, id, "", 1);
  save();
  act("roll", {title:`${t.name} покупает: ${DATA.items[id][0]}`, note:"₽" + row[1]});
  shopDialog(`Куплено: ${DATA.items[id][0]}`);
}

/* ---------- поимка ---------- */
const ballsOf = t => BALL_IDS.map(id => [id, t.inv.find(i => i.id === id)?.q || 0]).filter(([, q]) => q > 0);
function catchBlock(k) {
  if (!tb.view || k.kind !== "wild" || k.owned || k.part === 0 || k.hp <= 0) return "";
  const t = myTrainer();
  if (tb.view.gm && !t) return "";                       // мастер, который сам не играет, ничего не бросает
  if (!t || !trainerToken(t)) return '<p class="small soft">Чтобы ловить, выставьте на стол своего тренера.</p>';
  const balls = ballsOf(t);
  if (!balls.length) return `<p class="small soft">У ${esc(t.name)} нет покеболов.</p>`;
  return `<div class="row catch"><select id="tbball" aria-label="Покебол">${opts(balls.map(([id, q]) => [id, `${DATA.items[id][0]} ×${q}`]), tb.ball || balls[0][0])}</select><button class="btn mini success" data-act="tbcatch" data-arg="${esc(k.id)}">Поймать</button></div>`;
}
/* стат-блок для мастера: дикий покемон (весь лист) или NPC (то, что мастер задал при выставлении) */
function statBlock(k) {
  const mod_ = v => sign(Math.floor((v - 10) / 2));
  if (k.kind === "npc" || !k.mon) {
    const saves = k.saves ? AB.map(a => `<span>${ABRU[a]} ${sign(k.saves[a] || 0)}</span>`).join(" ") : "";
    const def = k.def ? Object.entries(k.def).map(([t, m]) => `${esc(TYPES[t]?.[0] || t)} ${m === 2 ? "×2" : m === 0 ? "иммунитет" : "×½"}`).join(", ") : "";
    return dl([["КД", k.ac], ["Хиты", `${k.hp} / ${k.max}${k.temp ? ` (+${k.temp})` : ""}`], ["Скорость", `${k.speed} фт.`], ["Инициатива", sign(k.initMod || 0)], ["Бонус мастерства", k.pb ? sign(k.pb) : ""],
      ["Сл способностей", k.dc || ""], ["Спасброски", saves], ["Защита типов", def], ["Состояния", (k.cond || []).map(c => CONDS[c]).filter(Boolean).join(", ")], ["Статус", has(STATUS, k.status) ? STATUS[k.status][0] : ""]]);
  }
  const p = wildMon(k), t = wildOwner(p.level), s = sp(p), d = defenses(t, p), pb = prof(p.level);
  const abilities = [p.abil, ...p.extraAbils].filter(id => has(DATA.abilities, id));
  const attrs = AB.map((a, i) => `<div><b>${ABRU[a]}</b><br>${monScore(t, p, i)} (${mod_(monScore(t, p, i))})</div>`).join("");
  const saves = AB.filter(a => p.saves.includes(a)).map(a => `${ABRU[a]} ${sign(battleMod(t, p, a) + pb)}`).join(", ");
  const skills = SKILLS.filter(([id]) => p.skills.includes(id)).map(([id, n, a]) => `${esc(n)} ${sign(monSkill(t, p, id, a))}`).join(", ");
  const moves = p.moves.map(x => {
    const c = moveCalc(t, p, x.id), m = c.m, left = m.pp ? Math.max(0, m.pp - x.used) : null;
    const line = [c.atk !== null ? `атака ${sign(c.atk)}` : "", c.dc ? `Сл ${c.dc} ${m.sv.map(a => ABRU[a] || a).join("/")}` : "", c.dmg ? esc(c.dmg) : "", m.r ? esc(m.r) : "", left === null ? "" : `PP ${left}/${m.pp}`].filter(Boolean).join(" · ");
    return `<li><b>${esc(m.n)}</b> ${types([m.t])}<br><span class="small">${line}</span></li>`;
  }).join("");
  return `<div class="statblock"><p>${types(typesOf(p))} <span class="small soft">ур. ${p.level} · SR ${srText(s.sr)} · ${esc(natureName(p.nature))}</span></p>
    ${dl([["КД", monAc(p)], ["Хиты", `${k.hp} / ${k.max}${k.temp ? ` (+${k.temp})` : ""}`], ["Скорость", `${k.speed} фт.`], ["Инициатива", sign(k.initMod || 0)], ["Бонус мастерства", sign(pb)],
      ["Статус", has(STATUS, k.status) ? STATUS[k.status][0] : ""], ["Состояния", (k.cond || []).map(c => CONDS[c]).filter(Boolean).join(", ")]])}
    <div class="statattrs">${attrs}</div>
    ${dl([["Спасброски", saves], ["Навыки", skills], ["Уязвимости", d.weak.length ? types(d.weak) : ""], ["Сопротивления", d.resist.length ? types(d.resist) : ""], ["Иммунитеты", d.immune.length ? types(d.immune) : ""]])}
    <h4>Приёмы</h4><ul class="statmoves">${moves || "<li>Приёмов нет.</li>"}</ul>
    ${abilities.length ? `<h4>Способности</h4>${abilities.map(id => `<p class="small"><b>${esc(DATA.abilities[id][0])}</b>: ${esc(String(DATA.abilities[id][1]).slice(0, 400))}</p>`).join("")}` : ""}
    ${p.feats.length ? `<h4>Черты</h4><p class="small">${p.feats.map(f => esc(f.name)).join(", ")}</p>` : ""}</div>`;
}
function statDialog(id) {
  const k = tb.view.tokens.find(x => x.id === id);
  if (k && tb.view.gm) dialog(`${esc(k.name)}: стат-блок`, statBlock(k));
}
/* мастер сам подтверждает, что игрок поймал покемона: тот уходит с карты прямо в карточку тренера */
function giveBlock(k) {
  if (!tb.view.gm || k.kind !== "wild" || !k.mon) return "";
  const who = tb.view.seats.filter(s => tb.view.tokens.some(x => x.kind === "trainer" && x.owner === s.no));
  if (!who.length) return '<p class="tiny soft">Чтобы отдать пойманного, на столе должен стоять тренер игрока.</p>';
  return `<div class="row give"><label class="small">Поймал <select id="tbgiveto">${opts(who.map(s => [s.no, s.no ? s.name : `${s.name} (вы)`]), who[0].no)}</select></label>
    <button class="btn mini success" data-act="tbgivemon" data-arg="${esc(k.id)}">Отдать пойманного</button></div>`;
}
async function giveMon(id) {
  const k = tb.view.tokens.find(x => x.id === id), to = num($("#tbgiveto")?.value);
  if (!k) return;
  try {
    await tableOp("give", {id, to});
    tableToast(`${k.name} отправлен в карточку тренера`);
    tb.sel = "";
    await tableRefresh();
  } catch {}
}
let catching = false;
async function throwAt(id, chosen, trainerId) {
  const k = tb.view.tokens.find(x => x.id === id), t = trainerId ? state.chars.find(c => c.id === trainerId) : myTrainer(), me = t && trainerToken(t);
  if (!k || !me || catching) return;
  const ball = chosen || $("#tbball")?.value || ballsOf(t)[0]?.[0];
  const stock = t.inv.find(i => i.id === ball && i.q > 0);
  if (!stock) return;
  const bonus = skillBonus(t, "animal handling", "wis"), mode = rollMode(t, null, "skill:animal handling");
  if (["Poisoned", "BadlyPoisoned", "Asleep", "Burned", "Paralysis", "Frozen"].includes(k.status)) mode.adv.push(STATUS[k.status][0]);
  for (const c of ["restrained", "confused"]) if (k.cond.includes(c)) mode.adv.push(CONDS[c]);
  const side = mode.adv.length && !mode.dis.length ? "adv" : mode.dis.length && !mode.adv.length ? "dis" : "";
  const take = v => side === "adv" ? Math.max(...v) : side === "dis" ? Math.min(...v) : v[0];
  catching = true;
  try {
    const values = await rollDice(side ? [20, 20] : [20], {title:`${t.name} бросает покебол`, hue:355, silent:true, summary:v => ({total:take(v) + bonus, chips:v.map(x => [x, x !== take(v)]), note:`<span>Обращение с животными ${sign(bonus)}</span>`})});
    const other = side ? values[values[0] === take(values) ? 1 : 0] : 0;
    const r = await tableOp("catch", {id:me.id, target:k.id, ball, level:t.level, total:take(values) + bonus,
      chips:[[take(values), false], ...(other ? [[other, true]] : [])], note:sign(bonus) + (side === "adv" ? " · преимущество" : side === "dis" ? " · помеха" : "")});
    if (r.refused) { tableToast("Бросок не засчитан: причина в журнале. Покебол цел."); return tableRefresh(); }
    /* бросок состоялся: покебол потрачен в любом случае */
    stock.q--;
    if (!stock.q) t.inv = t.inv.filter(i => i !== stock);
    spendOnce(t, null, mode);
    save();
    tableToast(r.caught ? `${k.name} пойман!` : `${k.name} вырывается`);
    await tableRefresh();
  } catch {} finally { catching = false; }
}

/* ---------- мастер: ход приключения ---------- */
const story = () => tb.view.story;
const chapter = () => adv().chapters.find(c => c.id === story()?.at) || adv().chapters[0];
async function saveStory(patch) {
  const next = {id:"oak", at:"start", used:{}, done:{}, ...tb.view.story, ...patch};
  tb.view.story = next;
  tableDraw();
  await act("story", {story:next});
}
const partySize = () => clamp(num(story()?.party, 0) || tb.view.tokens.filter(k => k.kind === "trainer" && k.owner > 0).length || tb.view.seats.length - 1 || 1, 1, 8);

/* NPC-покемон с заданными уровнем, хитами и приёмами */
function storyMon(def) {
  const p = newMon(def.mon, def.level), t = wildOwner(p.level);
  if (def.moves) p.moves = def.moves.filter(id => has(DATA.moves, id)).map(id => ({id, used:0}));
  else p.moves = makeWild(def.mon, def.level).moves;
  p.gender = def.gender || p.gender;
  if (def.mega) p.mega = def.mega;            // дикая мега-форма (Rogue Mega Evolution): КД +2, модификаторы ×2
  p.nature = def.nature || "Hardy";
  if (def.stats) AB.forEach((a, i) => p.base[i] += def.stats[i] - monScore(t, p, i));
  if (def.hp) p.hpAdj = def.hp - maxHp(t, p);
  return p;
}
function monToken(p, name, cell, extra) {
  const t = wildOwner(p.level), stats = tokenStats(t, p);
  return {op:"add", token:{kind:"wild", ...stats, color:TYPES[typesOf(p)[0]]?.[1] || "", name, hp:stats.max, xp:winXp(p), mon:p, sr:sp(p).sr, x:cell[0], y:cell[1], ...extra}};
}
/* hidden — игроки пока не видят; мастер открывает по одному, всех разом или кнопкой боя */
function sceneToken(def, hidden = false) {
  if (def.npc) return {op:"add", token:{kind:"npc", name:def.npc, color:NPC_COLOR, avatar:faces()[def.npc] || "", hp:def.hp, max:def.hp, ac:def.ac, speed:30, initMod:def.init || 0, size:def.size || 1, hidden, x:def.at[0], y:def.at[1]}};
  const p = storyMon(def);
  return monToken(p, def.name || (def.of ? `${sp(p).n} (${def.of})` : sp(p).n), def.at, {owned:true, catchDc:-1, hidden, ...(def.mega ? {mega:def.mega} : {}), ...(def.ac ? {ac:def.ac} : {})});
}
const hideNew = () => story()?.hide !== false;

/* свои картинки персонажей: мастер загружает один раз, дальше они ставятся во всех сценах */
const FACES = "poke5e-table-faces";
function faces() {
  try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(FACES)) || {}).filter(([, v]) => safeImg(v))); }
  catch { return {}; }
}
function keepFace(name, data) {
  const all = faces();
  if (data) all[name] = data; else delete all[name];
  try { localStorage.setItem(FACES, JSON.stringify(all)); } catch {}
}
async function setFace(id, data) {
  const k = tb.view.tokens.find(x => x.id === id);
  if (!k) return;
  const same = k.kind === "npc" ? tb.view.tokens.filter(x => x.kind === "npc" && x.name === k.name) : [k];
  if (k.kind === "npc") keepFace(k.name, data);
  for (const x of same) await act("edit", {id:x.id, patch:{avatar:data}});
  await tableRefresh();
}
function pickFace(id) {
  /* поле выбора файла живёт отдельно от панели: она может перерисоваться, пока открыт диалог */
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp";
  input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const data = await smallImage(String(reader.result), 96);
      if (data) await setFace(id, data);
      else tableToast("Не получилось: нужна картинка PNG, JPEG или WebP.");
    };
    reader.readAsDataURL(file);
  };
  input.click();
}

/* ---------- кто на карте у мастера и бой ---------- */
/* противник — дикие и NPC мастера; персонаж и покемоны самого мастера, если он тоже играет, — партия, как у игроков */
const isFoe = k => k.owner === 0 && (k.kind === "wild" || k.kind === "npc");
const partyOf = () => tb.view.tokens.filter(k => !isFoe(k));
const foesOf = () => tb.view.tokens.filter(isFoe);
const canFight = () => foesOf().some(k => k.kind === "wild" && k.hp > 0);
async function showAll(hidden) {
  const ops = foesOf().filter(k => !!k.hidden !== hidden).map(k => ({op:"edit", id:k.id, patch:{hidden}}));
  if (!ops.length) return;
  await sendScene(ops);
  await tableRefresh();
}
function endEncounter() {
  ask("Закончить встречу: остановить бой и убрать всех персонажей и покемонов мастера?", () => staged("Убираю…", async () => { await sendScene(clearFoes()); }), "Закончить");
}
const fightButton = () => !tb.view.combat.on && canFight() ? '<button class="btn success grow" data-act="tbfight" title="Показать противников, кинуть инициативу всем и начать бой">⚔ Раскрыть и в бой</button>' : "";
function castBlock() {
  const list = foesOf();
  if (!list.length) return "";
  const hidden = list.filter(k => k.hidden).length;
  return `<h4>Кто на карте${hidden ? ` · скрыто ${hidden}` : ""}</h4><ul class="cast">${list.map(k => `<li class="${k.hidden ? "hid" : ""}"><button class="who" data-act="tbpick" data-arg="${esc(k.id)}"><span class="tbpic">${tokenPicture(k)}</span><span class="grow">${esc(k.name)}</span></button>
    <button class="btn mini ${k.hidden ? "success" : "subtle"}" data-act="tbreveal" data-arg="${esc(k.id)}">${k.hidden ? "Показать" : "Скрыть"}</button></li>`).join("")}</ul>
    <div class="row">${hidden ? '<button class="btn mini" data-act="tbshowall">Показать всех</button>' : ""}${hidden < list.length ? '<button class="btn mini subtle" data-act="tbhideall">Скрыть всех</button>' : ""}<button class="btn mini subtle" data-act="tbencend">Закончить встречу</button></div>
    <div class="row">${fightButton()}</div>`;
}
/* убрать всех, кого выставлял мастер, и закончить бой */
const clearFoes = () => [...(tb.view.combat.on || tb.view.order.length ? [{op:"combat", step:"end"}] : []),
  ...tb.view.tokens.filter(k => isFoe(k) && !k.on).map(k => ({op:"remove", id:k.id}))];
async function sendScene(ops) {
  const r = await tableOp("batch", {ops});
  if (r.failed) tableToast(tableProblem({code:r.failed, message:r.failed}));
}
/* ---------- свои картинки локаций ----------
 * Лежат в браузере мастера, в IndexedDB: в localStorage картинкам тесно. */

const ownMaps = new Set();
let mapsAsked = false;
function mapStore(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("poke5e-table-maps", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("maps");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result, tx = db.transaction("maps", mode), request = run(tx.objectStore("maps"));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
function askMaps() {
  if (mapsAsked) return;
  mapsAsked = true;
  mapStore("readonly", s => s.getAllKeys()).then(keys => { if (!keys.length) return; for (const k of keys) ownMaps.add(k); tableDraw(); }).catch(() => {});
}
async function ownMap(name) {
  try { const m = await mapStore("readonly", s => s.get(name)); return m && safeImg(m.data) ? m : null; }
  catch { return null; }
}
/* картинка целиком вписывается в поле локации: тогда фишки встают на те же клетки */
function fitPicture(file, name) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const c = document.createElement("canvas"), {w, h} = mapSize(name);
      c.width = w; c.height = h;
      const g = c.getContext("2d"), k = Math.min(w / img.width, h / img.height);
      g.fillStyle = "#15131d";
      g.fillRect(0, 0, w, h);
      const pixel = isPixelArt(img);
      g.imageSmoothingEnabled = !pixel;
      g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
      let data = pixel ? c.toDataURL("image/png") : "";
      if (data && data.length < 2.8e6) return resolve({data, w, h});
      for (const quality of [.88, .75, .6, .45]) {
        data = lossy(c, quality);
        if (data.length < 2.8e6) break;
      }
      resolve({data, w, h});
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}
function pickPlace(name) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/png,image/jpeg,image/webp";
  input.onchange = async () => {
    const file = input.files[0], map = file && await fitPicture(file, name);
    if (!map) return file && tableToast("Не получилось прочитать этот файл как картинку.");
    try { await mapStore("readwrite", s => s.put(map, name)); }
    catch { return tableToast("Браузер не дал сохранить картинку (возможно, приватное окно)."); }
    ownMaps.add(name);
    tableDraw();
    tableToast("Картинка сохранена: «Поставить сцену» возьмёт её.");
  };
  input.click();
}
async function dropPlace(name) {
  try { await mapStore("readwrite", s => s.delete(name)); } catch {}
  ownMaps.delete(name);
  tableDraw();
}
function placesBlock() {
  askMaps();
  const PLACES = places(), n = PLACES.filter(([id]) => ownMaps.has(id)).length;
  return `<details class="read" data-key="places"><summary>Картинки локаций${n ? ` · своих ${n}` : ""}</summary>
    <p class="tiny soft">Своя картинка вписывается в поле локации и хранится в этом браузере. Берётся при постановке сцен и встреч.</p>
    <ul class="cast">${PLACES.map(([id, name]) => `<li><span class="grow small">${name}${ownMaps.has(id) ? " · <b>своя</b>" : ""}</span><button class="btn mini subtle" data-act="tbplacepic" data-arg="${id}">${ownMaps.has(id) ? "Заменить" : "Своя картинка"}</button>${ownMaps.has(id) ? `<button class="btn mini subtle" data-act="tbplaceoff" data-arg="${id}">Вернуть нарисованную</button>` : ""}</li>`).join("")}</ul></details>`;
}
async function setMap(name) {
  const own = await ownMap(name), size = mapSize(name), {cols, rows} = mapSpec(name);
  /* картинка, сохранённая под прежний размер локации, не подходит к сетке */
  const {data, w, h} = own && own.w === size.w && own.h === size.h ? own : await pictureMap(name);
  await tableApi("PUT", `/tables/${tb.code}/map`, {data, w, h}, tb.key);
  return {op:"grid", size:size.cell, ox:0, oy:0, cols, rows};
}
/* привязанные идут за своим тренером сами */
const gatherParty = (at, name) => tb.view.tokens.filter(k => !isFoe(k) && !k.on).map((k, i) =>
  ({op:"move", id:k.id, x:clamp(at[0] - 3 + (i % 8), 0, mapSpec(name).cols - 1), y:clamp(at[1] + Math.floor(i / 8), 0, mapSpec(name).rows - 1), jump:true}));
const scenesOf = c => c.scenes || [c];
let staging = false;
async function staged(label, work) {
  if (staging) return;
  staging = true;
  tableToast(label);
  try { await work(); await tableRefresh(); focusBoard(); }
  catch (e) { if (e.status !== undefined) tableToast(tableProblem(e)); else throw e; }
  finally { staging = false; }
}
function setScene(i = 0) {
  const c = chapter(), scene = scenesOf(c)[i];
  if (!scene) return;
  const go = () => staged("Ставлю сцену…", async () => {
    const grid = await setMap(scene.map), hide = hideNew(), tokens = scene.tokens || [];
    await sendScene([...clearFoes(), grid, ...gatherParty(scene.party, scene.map), ...tokens.map(d => sceneToken(d, hide && !d.show))]);
    tableToast(hide && tokens.some(d => !d.show) ? "Сцена на столе. Часть противников пока скрыта от игроков." : "Сцена на столе.");
  });
  if (tb.view.tokens.some(k => isFoe(k) && !k.on)) ask(`Убрать противников и персонажей прошлой сцены и поставить «${esc(scene.title || c.title)}»?`, go, "Поставить");
  else go();
}
/* случайная встреча: d100 видит только мастер, уже сыгранные сцены перебрасываются */
async function rollEncounter(kind) {
  const table = tableOf(kind), used = story().used?.[kind] || [], free = used.length < table.rows.length;
  let roll, row;
  do { roll = 1 + Math.floor(secureRandom() * 100); row = table.rows.findIndex(r => roll <= r[0]); } while (free && used.includes(row));
  await act("roll", {title:`Встреча: ${table.name.toLowerCase()}, d100`, total:roll, chips:[[roll, false]], secret:true});
  await saveStory({met:{kind, row, roll}, used:{...story().used, [kind]:[...new Set([...used, row])]}});
}
/* случайная встреча ставит только покемонов: карта и все фишки игроков и мастера остаются на местах.
   Место — свободный блок клеток примерно в 8 клетках от партии */
function encounterSpot(count, step) {
  const g = tb.view.grid, cols = g.cols || 24, rows = g.rows || 16, w = Math.min(step, count) * 2, h = Math.ceil(count / step) * 2;
  const taken = tb.view.tokens.filter(k => !k.on), party = partyOf().filter(k => !k.hidden && !k.on);
  const cx = party.length ? party.reduce((s, k) => s + k.x, 0) / party.length : cols / 2, cy = party.length ? party.reduce((s, k) => s + k.y, 0) / party.length : rows / 2;
  const free = (x, y) => !taken.some(k => k.x < x + w + 1 && k.x + cellsOf(k) > x - 1 && k.y < y + h + 1 && k.y + cellsOf(k) > y - 1);
  let best = null;
  for (let x = 0; x <= Math.max(0, cols - w); x++) for (let y = 0; y <= Math.max(0, rows - h); y++) {
    const score = Math.abs(Math.hypot(x + w / 2 - cx, y + h / 2 - cy) - 8) + (free(x, y) ? 0 : 1000);
    if (!best || score < best.score) best = {score, x, y};
  }
  return best ? [best.x, best.y] : [0, 0];
}
function placeEncounter() {
  const {kind, row} = story().met, table = tableOf(kind), [, , group, special = {}] = table.rows[row];
  const list = group.flatMap(([id, n]) => Array(n).fill(id));
  /* игроков больше четырёх — противников прибавляется */
  const extra = special.noCatch ? 0 : Math.max(0, partySize() - 4);
  for (let i = 0; i < extra; i++) list.push(list[i % list.length]);
  const go = () => staged("Выставляю встречу…", async () => {
    const corner = encounterSpot(list.length, table.step), ops = [...clearFoes()];
    const count = {}, same = {};
    for (const id of list) same[id] = (same[id] || 0) + 1;
    for (let i = 0; i < list.length; i++) {
      const id = list[i], p = makeWild(id, DATA.species[id].ml);
      if (id === "pikachu") p.gender = i % 2 ? "female" : "male";
      count[id] = (count[id] || 0) + 1;
      ops.push(monToken(p, `${sp(p).n}${same[id] > 1 ? " " + count[id] : ""}`, [corner[0] + (i % table.step) * 2, corner[1] + Math.floor(i / table.step) * 2],
        {status:special.status || "", catchDc:special.noCatch ? -1 : special.catchDc || 11, hidden:hideNew()}));
    }
    await sendScene(ops);
    tableToast(hideNew() ? "Встреча на карте, игроки её пока не видят." : "Встреча на карте.");
  });
  if (tb.view.tokens.some(k => isFoe(k) && !k.on && k.hp > 0)) ask("Убрать дикого покемона и противников, которые сейчас на карте, и выставить новую встречу? Игроки, ваш персонаж и карта останутся как есть.", go, "Выставить");
  else go();
}
const giveAll = (what, title) => act("grant", {...what, title}).then(() => tableRefresh());
function rewardDialog() {
  const players = tb.view.seats.filter(s => s.no), n = Math.max(1, players.length);
  const share = Math.max(0, Math.floor((OAK.reward - OAK.upfront * n) / n));
  const caught = no => (story().caught || {})[no] || 0;
  dialog("Награда Оака", `<p class="small">₽${OAK.reward} на отряд, ₽${OAK.upfront} каждый уже получил. Остаток на человека можно поправить; за пойманных добавится по ₽${OAK.perCatch}.</p>
    <label class="small">Каждому <input id="tbshare" class="num wide" type="number" min="0" value="${share}"></label>
    <ul>${players.map(s => `<li>${esc(s.name)}: поймано ${caught(s.no)} <label class="small">поправить <input class="num" type="number" min="0" id="tbcaught${s.no}" value="${caught(s.no)}"></label></li>`).join("") || "<li>Игроков за столом нет.</li>"}</ul>
    <div class="row">${players.length ? '<button class="btn success" data-act="tbpay">Выплатить</button>' : ""}</div>`);
}
async function pay() {
  const share = Math.max(0, num($("#tbshare")?.value));
  const list = tb.view.seats.filter(s => s.no).map(s => ({to:s.no, money:share + OAK.perCatch * Math.max(0, num($("#tbcaught" + s.no)?.value))}));
  dlg.close();
  for (const x of list) await act("grant", {...x, items:[{id:"pokedex", q:1}], title:`награда Оака: ₽${x.money} и Покедекс`});
  await saveStory({done:{...story().done, reward:true}});
  await tableRefresh();
}
/* кто сколько поймал: считаем по выдачам стола и храним в сюжете, чтобы не потерялось */
function countCatches() {
  if (!tb?.view?.gm || !story()) return;
  const seen = story().seenGrant || 0, fresh = (tb.view.grants || []).filter(g => g.mon && g.n > seen);
  if (!fresh.length) return;
  const caught = {...story().caught};
  for (const g of fresh) caught[g.seat] = (caught[g.seat] || 0) + 1;
  saveStory({caught, seenGrant:Math.max(...fresh.map(g => g.n))});
}
const GIVE = {
  kit:["Выдать задаток: ₽500, Potion, 5 покеболов", () => giveAll({money:OAK.upfront, items:[{id:"potion", q:1}, {id:"poke-ball", q:5}]}, "задаток Оака: ₽500, Potion, 5 покеболов")],
  level2:["Покемоны всех — уровень 2", () => giveAll({level:2}, "покемоны получают 2 уровень")],
  heal:["Покецентр: вылечить всех", () => giveAll({heal:true}, "сестра Joy лечит покемонов")],
  won:["Рядовые побеждены (уровень 3)", async () => { await saveStory({grunts:"won"}); await showText(1); await giveAll({level:3}, "за бой с Rocket: покемоны получают 3 уровень"); }],
  lost:["Рядовые сбежали (уровень 3)", async () => { await saveStory({grunts:"lost"}); await showText(2); await giveAll({level:3}, "за бой с Rocket: покемоны получают 3 уровень"); }],
  shop:["Открыть Покемарт", () => act("shop", {open:true}).then(() => tableRefresh())],
  grunts:["Выпустить покемонов рядовых", () => staged("Рядовые вступают в бой…", async () => {
    const cells = [[2, 6], [4, 6], [3, 7], [5, 7]];
    const defs = OAK.chapters.find(c => c.id === "mart").scenes[1].tokens.filter(d => d.mon);
    await sendScene(defs.map((d, i) => ({...sceneToken({...d, at:cells[i]}), join:true})));      // бой уже идёт — инициатива сразу
  })],
  reward:["Выплатить награду", () => rewardDialog()],
};
const showText = i => { const r = chapter().read[i]; if (!r) return; return act("show", {title:r[0], paras:r[1]}).then(() => tableToast("Показано игрокам.")); };
function storyPanel() {
  const s = story();
  if (!s) return advStart();
  if (advMissing()) return advLost();
  const c = chapter(), at = adv().chapters.indexOf(c), check = tb.view.check;
  const read = (c.read || []).map(([title, paras], i) => `<details class="read"${i === 0 ? " open" : ""} data-key="${c.id}${i}"><summary>${esc(title)}</summary><div class="readbox">${paras.map(p => `<p>${esc(p)}</p>`).join("")}</div>
    <button class="btn mini" data-act="tbshowtext" data-arg="${i}">Показать игрокам</button></details>`).join("");
  const checks = (c.checks || []).map((x, i) => `<button class="btn mini ${check?.title === x.title ? "" : "subtle"}" data-act="tbcheck" data-arg="${i}" title="${esc(x.note || "")}">${esc(x.title)} · Сл ${x.dc}</button>`).join("");
  let met = "";
  if (c.encounters) {
    const m = s.met, row = m && tableOf(m.kind)?.rows[m.row], find = row?.[3]?.find;
    met = `<h4>Случайные встречи</h4><div class="row">${encounterKinds(c).map(k => `<button class="btn mini" data-act="tbmeet" data-arg="${k}">🎲 ${esc(tableOf(k).name)} <small>${(s.used?.[k] || []).length}/${tableOf(k).rows.length}</small></button>`).join("")}</div>
      ${row ? `<div class="met"><p><b>d100: ${m.roll}</b> · ${esc(row[1])}</p><div class="row"><button class="btn mini success" data-act="tbplace">Выставить на карту</button>
        <button class="btn mini subtle" data-act="tbmetshow">Показать игрокам</button></div>
        ${find ? `<div class="row"><span class="small">Находка (${esc(find.label)}):</span>${tb.view.seats.filter(x => x.no).map(x => `<button class="btn mini subtle" data-act="tbfind" data-arg="${x.no}">${esc(x.name)}</button>`).join("")}</div>` : ""}</div>` : ""}`;
  }
  const outcome = s.grunts ? `<p class="small soft">Бой в переулке: ${s.grunts === "won" ? "рядовые побеждены" : "рядовые сбежали — в финале у них могут остаться покемоны"}.</p>` : "";
  const give = (c.give || []).map((g, i) => giveEntry(g, i)).filter(Boolean).map(e => `<button class="btn mini ${s.done?.[c.id + ":" + e.key] ? "subtle" : ""}" data-act="tbgive" data-arg="${e.at}">${s.done?.[c.id + ":" + e.key] ? "✓ " : ""}${esc(e.label)}</button>`).join("");
  return `<section class="story"><div class="row"><select id="tbchapter" class="grow" aria-label="Глава">${opts(adv().chapters.map(x => [x.id, x.title]), c.id)}</select></div>
    <div class="scenes">${(c.scenes || c.map ? scenesOf(c) : []).map((x, i) => `<button class="scene" data-act="tbscene" data-arg="${i}">${c.scenes ? `<b>${i + 1}</b><span>${esc(x.title)}</span>` : "<span>Поставить сцену</span>"}<i aria-hidden="true">▶</i></button>`).join("")}</div>
    <div class="row chapnav"><button class="btn mini subtle" data-act="tbchap" data-arg="-1"${at ? "" : " disabled"} aria-label="Предыдущая глава">← Глава</button><button class="btn mini subtle" data-act="tbchap" data-arg="1"${at < adv().chapters.length - 1 ? "" : " disabled"} aria-label="Следующая глава">Глава →</button></div>
    <label class="small"><input type="checkbox" id="tbstorehide"${hideNew() ? " checked" : ""}> противников ставить скрытыми</label>
    ${castBlock()}${read}<h4>Мастеру</h4><ul class="notes">${(c.notes || []).map(n => `<li>${esc(n)}</li>`).join("")}</ul>
    ${trackBlock(c)}${checks ? `<h4>Проверки</h4><div class="row">${checks}</div>` : ""}${met}${outcome}${give ? `<h4>Действия</h4><div class="row">${give}</div>` : ""}
    <p class="small soft">Игроков: <input id="tbparty" class="num" type="number" min="1" max="8" value="${partySize()}"> (больше четырёх — во встречах прибавляются покемоны)</p>
    ${dealsBlock()}${placesBlock()}<details class="read" data-key="master"><summary>Перенос на другой компьютер</summary>${masterBlock(false)}</details>
    <button class="btn mini subtle" data-act="tbstoryend">Убрать приключение со стола</button></section>`;
}
/* испытание «успехи против провалов» и порог хитов босса — по описанию главы в модуле */
function trackBlock(c) {
  const trk = story().trk || {}, pips = (n, max, cls) => Array.from({length:max}, (_, j) => `<i class="pip ${cls}${j < n ? " on" : ""}"></i>`).join("");
  const list = (c.track || []).map((x, i) => {
    const [ok, bad] = trk[c.id + ":" + x.id] || [0, 0], won = ok >= x.need, lost = bad >= x.fail;
    return `<div class="track${won ? " won" : lost ? " lost" : ""}"><p><b>${esc(x.title)}</b> <span class="small">· Сл ${x.dc}: ${x.need} успеха раньше ${x.fail} провалов</span></p>
      <div class="row"><span class="small">Успехи</span>${pips(ok, x.need, "ok")}<span class="small">Провалы</span>${pips(bad, x.fail, "bad")}</div>
      ${x.note ? `<p class="small soft">${esc(x.note)}</p>` : ""}
      ${won ? `<p class="small"><b>Испытание пройдено.</b> ${esc(x.won)}</p>` : lost ? `<p class="small"><b>Испытание провалено.</b> ${esc(x.lost)}</p>` : ""}
      <div class="row"><button class="btn mini success" data-act="tbtrk" data-arg="${i}:ok">+ успех</button><button class="btn mini" data-act="tbtrk" data-arg="${i}:bad">+ провал</button>
        <button class="btn mini subtle" data-act="tbtrk" data-arg="${i}:ok-" title="Убрать успех">− успех</button><button class="btn mini subtle" data-act="tbtrk" data-arg="${i}:bad-" title="Убрать провал">− провал</button>
        <button class="btn mini subtle" data-act="tbtrk" data-arg="${i}:reset">Сброс</button></div></div>`;
  }).join("");
  const watch = (c.watch || []).map(x => {
    const k = tb.view.tokens.find(t => t.name.startsWith(x.token));
    if (!k) return `<p class="small soft"><b>${esc(x.title)}</b>: фишки «${esc(x.token)}» на карте нет.</p>`;
    const hit = k.hp <= x.below;
    return `<div class="track${hit ? " won" : ""}"><p><b>${esc(x.title)}</b>: ${k.hp} / ${k.max} хитов · порог ${x.below}${hit ? "" : `, осталось снять ${k.hp - x.below}`}</p>
      ${hit ? `<p class="small"><b>Порог достигнут.</b> ${esc(x.text)}</p>` : ""}</div>`;
  }).join("");
  return list || watch ? `<h4>Ход сцены</h4>${list}${watch}` : "";
}
const storyActions = {
  tbstory:id => startAdventure(id || "oak"),
  tbstoryend:() => ask("Убрать приключение? Отметки глав и встреч сотрутся, карта и фишки останутся.", () => { tb.view.story = null; tableDraw(); act("story", {story:null}); }, "Убрать"),
  tbchap:step => { const at = adv().chapters.indexOf(chapter()) + +step, next = adv().chapters[at]; if (next) saveStory({at:next.id, met:null}); },
  tbscene:i => setScene(num(i)),
  tbshowtext:i => showText(+i),
  tbcheck:i => { const x = chapter().checks[+i]; if (x) act("check", {open:true, skill:x.skill, dc:x.dc, title:x.title, advMon:!!x.advMon, tries:x.tries || 0, broken:x.broken || ""}).then(() => tableRefresh()); },
  tbcheckoff:() => act("check", {open:false}).then(() => tableRefresh()),
  tbcheckroll:() => rollCheck(),
  tbmeet:kind => rollEncounter(kind),
  tbplace:() => placeEncounter(),
  tbmetshow:() => { const m = story().met; act("show", {title:"Встреча", paras:[tableOf(m.kind).rows[m.row][1]]}).then(() => tableToast("Показано игрокам.")); },
  tbfind:no => { const m = story().met, find = tableOf(m.kind).rows[m.row][3].find; act("grant", {to:+no, items:[{id:find.id, name:find.name, q:1}], title:`находка: ${find.label}`}).then(() => tableRefresh()); },
  tbgive:at => runGiveAt(num(at)),
  tbpay:() => pay(),
  tbfight:() => act("fight", {}).then(() => tableRefresh()),
  tbreveal:id => { const k = tb.view.tokens.find(x => x.id === id); if (k) act("edit", {id, patch:{hidden:!k.hidden}}).then(() => tableRefresh()); },
  tbshowall:() => showAll(false),
  tbhideall:() => showAll(true),
  tbencend:() => endEncounter(),
  tbface:id => pickFace(id),
  tbnoface:id => setFace(id, ""),
  tbplacepic:id => pickPlace(id),
  tbplaceoff:id => dropPlace(id),
  tbshop:() => shopDialog(),
  tbshopoff:() => act("shop", {open:false}).then(() => tableRefresh()),
  tbbuy:id => buy(id),
  tbcatch:id => throwAt(id),
  tbgivemon:id => giveMon(id),
  tbstats:id => statDialog(id),
};
Object.assign(tableActions, storyActions);
document.addEventListener("change", e => {
  const el = e.target;
  if (!tb?.view) return;
  if (el.id === "tbchapter") { el.blur(); saveStory({at:el.value, met:null}); }
  else if (el.id === "tbstorehide") { el.blur(); saveStory({hide:el.checked}); }
  else if (el.id === "tbparty") { el.blur(); saveStory({party:clamp(num(el.value, 4), 1, 8)}); }
  else if (el.id === "tbball") { tb.ball = el.value; el.blur(); }
});
