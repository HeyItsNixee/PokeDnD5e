/* ---------- синхронизация и общий доступ (только на своём сервере) ---------- */
/* Метка есть лишь в серверной сборке. В артефакте и в файле на диске этот модуль молчит. */
const metaTag = name => document.querySelector(`meta[name="${name}"]`)?.content || "";
const API = metaTag("pokednd-api");
/* Стол может жить на отдельном адресе. Тогда на странице листа есть TABLE_SITE, а на странице стола —
   TABLE_MODE: листы она берёт по API с адреса листа, а свой стол — со своего сервера (TABLE_API).
   Без этих меток (локальный запуск) всё на одной странице. */
const TABLE_API = metaTag("pokednd-table-api") || API;
const TABLE_MODE = metaTag("pokednd-mode") === "table";
const TABLE_SITE = metaTag("pokednd-table-site");
const SHEET_SITE = metaTag("pokednd-sheet-site");
const SYNC_KEY = KEY + "-sync";
const KEY_RE = /^[A-Za-z0-9_-]{43}$/, SID_RE = /^[a-z0-9]{1,32}$/, VIEW_RE = /^[A-Za-z0-9_-]{22}$/;
const LINK_RE = /^#\/(view|key|trade|link)\/([A-Za-z0-9_-]+)$/;
const VIEW_OK = new Set(["profile","list","mon","check","rolldmg","tray","traydie","theme","close","menu","menuclose","zoom","sort","more","shiny",
  "night","textsize","tab","pgclose","manual","traypop","traystep","trayside","dicecolor","diceanim","music","musicmini","musicedit","musicstop","musicmute","play","copyall","downall","viewrefresh","viewcopy","viewexit"]);

/* {key, sheets:{id:{rev, hash, view, at, auto, gone, conflict, conflictAt}}, dead:[id]}
   key — «ключ игрока». В sheets только листы, сохранённые на сервер: остальные тренеры живут в этом браузере. */
function readSync() {
  try {
    const s = JSON.parse(localStorage.getItem(SYNC_KEY));
    if (!s || !KEY_RE.test(s.key)) return null;
    const sheets = {};
    for (const [id, m] of Object.entries(s.sheets && typeof s.sheets === "object" ? s.sheets : {}))
      if (SID_RE.test(id) && m && typeof m === "object" && !m.off) sheets[id] = m;     /* off — пометка прежней версии: лист не на сервере */
    return {key:s.key, sheets, dead:Array.isArray(s.dead) ? s.dead.filter(x => SID_RE.test(x)) : []};
  } catch { return null; }
}
const writeSync = s => { try { s ? localStorage.setItem(SYNC_KEY, JSON.stringify(s)) : localStorage.removeItem(SYNC_KEY); } catch {} };
const syncOn = () => !!API && !viewMode && !!readSync();
const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const metaOf = (s, id) => s && has(s.sheets, id) ? s.sheets[id] : null;
const localOf = id => state.chars.find(c => c.id === id);

async function api(method, path, body, key, base = API, signal) {
  let res;
  try {
    res = await fetch(base + path, {method, signal, cache:"no-store", credentials:"omit", referrerPolicy:"no-referrer",
      headers:{...(key ? {Authorization:"Bearer " + key} : {}), ...(body ? {"Content-Type":"application/json"} : {})},
      body:body ? JSON.stringify(body) : undefined});
  } catch { throw Object.assign(new Error("offline"), {status:0}); }
  let json = null;
  try { json = await res.json(); } catch {}
  if (!res.ok || !json) throw Object.assign(new Error(json?.error || "http " + res.status), {status:res.status, code:json?.error, data:json});
  return json;
}
const apiProblem = e => !e.status ? "нет связи с сервером" : e.status === 429 ? "слишком много запросов, подождите немного"
  : e.status === 507 ? "на сервере кончилось место или лимит листов" : e.status === 413 || e.code === "too-complex" ? "лист слишком большой (уменьшите картинки)" : "сервер ответил ошибкой";

/* отпечаток листа: одинаков для одинаковых данных независимо от порядка полей.
   full — как считала прежняя версия: с ней сверяемся, чтобы после обновления не померещились правки */
const cleanCopy = t => cleanTrainer(JSON.parse(JSON.stringify(t)));
function stamp(t, full) {
  const text = JSON.stringify(cleanCopy(t), (k, v) => (k === "mega" && v === "") || (k === "dyn" && v === "") || (k === "dynT" && !v) || (k === "megaTypes" && !v.length) || (k === "fx" && !v.length) || (k === "grants" && !v.length) || (!full && k === "specExtra" && !Object.keys(v).length) ? undefined
    : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return text.length + "." + (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const same = (t, hash) => stamp(t) === hash || stamp(t, true) === hash;
const dirty = (t, m) => !m.rev || !same(t, m.hash);
const when = at => at ? new Date(at).toLocaleString("ru-RU", {day:"numeric", month:"long", hour:"2-digit", minute:"2-digit"}) : "неизвестно";

/* ---------- обмен с сервером ---------- */
const syncInfo = {busy:false, again:false, error:"", offline:false};
let syncTimer = 0, applying = false;
const syncSoon = (ms = 1500) => { clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, ms); };
/* пока пользователь что-то вводит или собирает персонажа, чужие изменения подождут */
/* на странице стола листы не редактируют, поэтому режим правки там не мешает обновлению */
const uiBusy = () => (dlg.open && dlg.dataset.win !== "trade") || !!document.getElementById("wheel") || (!TABLE_MODE && (ui.edit || ui.screen === "builder" || ui.screen === "monbuilder")) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);

function syncForget(id) {
  const s = readSync();
  if (!s || !has(s.sheets, id)) return;
  s.dead = [...s.dead.filter(x => x !== id), id];
  writeSync(s);
}
function patchSync(key, change) {
  const s = readSync();
  if (!s || s.key !== key) throw Object.assign(new Error("key changed"), {stale:true});
  change(s);
  writeSync(s);
}
const setMeta = (key, id, patch) => patchSync(key, s => s.sheets[id] = {...s.sheets[id], ...patch});
/* лист и сервер совпали на версии got.rev */
const matched = (key, id, got, data, view) => setMeta(key, id, {rev:got.rev, hash:stamp(data), at:got.at, ...(view === undefined ? {} : {view}), gone:"", conflict:0, conflictAt:0});

function putLocal(id, data) {
  data.id = id;
  const i = state.chars.findIndex(c => c.id === id);
  if (i < 0) state.chars.push(data);
  else state.chars[i] = data;
}
/* показать изменения, пришедшие с сервера */
function applyLocal() {
  if (state.chars.some(c => !isBlank(c))) state.chars = state.chars.filter(c => !isBlank(c));
  if (!state.chars.length) state.chars.push(newTrainer());
  if (!state.chars.some(c => c.id === state.cur)) state.cur = state.chars[0].id;
  applying = true;
  save();
  applying = false;
  render();
}
async function pushSheet(key, id, rev) {
  const t = localOf(id);
  if (!t || isBlank(t)) return "skip";
  const data = cleanCopy(t);
  try {
    matched(key, id, await api("PUT", "/me/sheets/" + id, {rev, data}, key), data);
    return "ok";
  } catch (e) {
    if (e.status === 409 || e.status === 404) { syncInfo.again = true; return "changed"; }   /* кто-то успел раньше: разберёт следующий проход */
    if (e.status === 413 || e.code === "too-complex") { notify(`«${t.name}» слишком большой и не отправлен: уменьшите картинки.`); return "big"; }
    throw e;
  }
}
/* впервые положить лист на сервер. Возвращает ключ; null — на сервере другая версия и нужен выбор */
async function uploadSheet(id) {
  const before = readSync(), s = before || {key:newKey(), sheets:{}, dead:[]};
  s.sheets[id] = {rev:0, hash:"", view:""};
  s.dead = s.dead.filter(x => x !== id);
  writeSync(s);
  save();
  try {
    const sent = await pushSheet(s.key, id, 0);
    if (sent === "changed") { if (await pullSheet(s.key, id, undefined, () => true) === "conflict") return null; }
    else if (sent !== "ok") throw {status:413};
  } catch (e) {                                    /* не отправилось: листа на сервере нет */
    const cur = readSync();
    if (cur && !cur.sheets[id]?.rev) { delete cur.sheets[id]; writeSync(before || hasUploaded(cur) ? cur : null); }
    throw e;
  }
  return s.key;
}
/* на сервере есть версия, которой здесь не видели. mayReplace — можно ли сейчас подменить лист */
async function pullSheet(key, id, view, mayReplace) {
  const got = await api("GET", "/me/sheets/" + id, null, key);
  const local = localOf(id), m = metaOf(readSync(), id), theirs = cleanCopy(got.data);
  theirs.id = id;
  if (!local) return "skip";
  if (stamp(local) === stamp(theirs)) { matched(key, id, got, theirs, view); return "same"; }
  if (m?.rev && same(local, m.hash)) {
    if (!mayReplace()) return "later";
    putLocal(id, theirs);
    matched(key, id, got, theirs, view);
    applyLocal();
    return "updated";
  }
  /* правки есть и здесь, и на сервере: ничего не трогаем, пока пользователь не выберет */
  setMeta(key, id, {rev:m?.rev || 0, hash:m?.hash || "", view:view ?? m?.view ?? "", conflict:got.rev, conflictAt:got.at});
  return "conflict";
}
async function syncPass(key) {
  for (const id of readSync().dead) {
    await api("DELETE", "/me/sheets/" + id, null, key);
    patchSync(key, s => { s.dead = s.dead.filter(x => x !== id); delete s.sheets[id]; });
  }
  const remote = await api("GET", "/me", null, key);
  const listed = new Set(remote.sheets.map(r => r.id)), fresh = [], updated = [];
  syncInfo.remote = new Map(remote.sheets.map(r => [r.id, r.rev]));
  let changed = false;

  for (const r of remote.sheets) {
    if (!SID_RE.test(r.id)) continue;
    const s = readSync();
    if (s.dead.includes(r.id)) continue;
    const m = metaOf(s, r.id), local = localOf(r.id);
    if (!local) {                       /* лист появился на другом устройстве */
      if (uiBusy()) continue;
      const got = await api("GET", "/me/sheets/" + r.id, null, key);
      if (uiBusy() || localOf(r.id)) continue;
      const theirs = cleanCopy(got.data);
      putLocal(r.id, theirs);
      matched(key, r.id, got, theirs, r.view);
      fresh.push(theirs.name);
      changed = true;
      continue;
    }
    if (m && m.rev === r.rev) {
      if (m.view !== r.view || m.at !== r.at || m.gone || m.conflict) setMeta(key, r.id, {view:r.view, at:r.at, gone:"", conflict:0, conflictAt:0});
      if (m.auto !== false && !same(local, m.hash)) await pushSheet(key, r.id, m.rev);
      continue;
    }
    if (m?.conflict === r.rev) continue;
    if (await pullSheet(key, r.id, r.view, () => !uiBusy()) === "updated") updated.push(localOf(r.id).name);
  }

  for (const t of [...state.chars]) {
    const s = readSync(), m = metaOf(s, t.id);
    if (!m || m.gone || listed.has(t.id) || isBlank(t) || s.dead.includes(t.id)) continue;
    if (m.rev && remote.off?.includes(t.id)) { setMeta(key, t.id, {gone:"off", conflict:0}); continue; }
    if (m.rev && remote.gone.includes(t.id)) {
      if (!same(t, m.hash)) { setMeta(key, t.id, {gone:"deleted", conflict:0}); continue; }
      if (uiBusy()) continue;          /* удалён на другом устройстве, а здесь не менялся */
      state.chars = state.chars.filter(c => c !== t);
      patchSync(key, x => delete x.sheets[t.id]);
      changed = true;
      continue;
    }
    await pushSheet(key, t.id, 0);
  }

  if (changed) applyLocal();
  if (fresh.length) notify("Появились листы с ваших других устройств: " + fresh.join(", "));
  else if (updated.length) notify(`Лист «${updated.join("», «")}» обновлён с другого устройства`);
}
function syncFailed(e) {
  if (e.stale) return;
  syncInfo.error = apiProblem(e);
  syncInfo.offline = !e.status || e.status === 429;
}
async function syncNow() {
  clearTimeout(syncTimer);
  const s = readSync();
  if (!API || viewMode || !s) return;
  if (syncInfo.busy) { syncInfo.again = true; return syncInfo.busy; }
  syncInfo.busy = (async () => {
    drawBadge();
    try {
      await syncPass(s.key);
      if (!TABLE_MODE) await tradeCheck(s.key);      /* обмены — дело страницы листа */
      syncInfo.error = "";
    } catch (e) { syncFailed(e); }
  })();
  await syncInfo.busy;
  syncInfo.busy = false;
  drawBadge();
  askConflict();
  paintShare();
  if (syncInfo.again) { syncInfo.again = false; syncSoon(800); }
}

/* ---------- сообщения ---------- */
let toastTimer = 0;
function notify(text) {
  const line = dlg.open && $("#dlg .dlgmsg");
  if (line) { line.textContent = text; return; }
  const box = $("#toast") || document.body.appendChild(Object.assign(document.createElement("div"), {id:"toast"}));
  box.setAttribute("role", "status");
  box.textContent = text;
  box.className = "show";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.className = "", 5000);
}

/* ---------- значок в шапке и плашка просмотра ---------- */
const conflictId = () => {
  const s = readSync();
  if (!s) return "";
  const ids = Object.keys(s.sheets).filter(id => s.sheets[id].conflict && localOf(id));
  return ids.includes(state.cur) ? state.cur : ids[0] || "";
};
/* [подпись, вид, значок для узкого экрана] */
function syncLabel() {
  if (conflictId()) return ["Конфликт версий: нажмите", "bad", "⚠"];
  const t = T(), m = metaOf(readSync(), t.id);
  if (!m || isBlank(t)) return ["Поделиться", "", "🔗"];
  if (m.gone) return ["Лист убран с сервера", "bad", "⚠"];
  if (syncInfo.error) return syncInfo.offline ? ["Нет связи, отправится позже", "warn", "☁ ⚠"] : ["Ошибка синхронизации", "bad", "⚠"];
  const changed = dirty(t, m);
  if (syncInfo.busy && changed) return ["Сохраняю…", "", "☁ …"];
  if (m.auto === false) return changed ? ["Не отправлено на сервер", "warn", "☁ !"] : ["На сервере", "", "☁ ✓"];
  return changed ? ["Скоро сохранится", "", "☁ …"] : ["Синхронизировано", "", "☁ ✓"];
}
const badgeText = ([text, kind, icon]) => `<span class="bi" aria-hidden="true">${icon}</span><span class="synctext">${icon === "☁ ✓" || icon === "☁ …" || icon === "🔗" ? " " : " · "}${text}</span>`;
const badgeParts = () => {
  const l = syncLabel();
  return {l, act:conflictId() ? "conflictopen" : "share"};
};
/* кнопка синхронизации справа от названия; есть только на своём сервере */
function syncBadge() {
  if (!API || viewMode) return "";
  const {l, act} = badgeParts();
  return `<button class="syncbadge ${l[1]}" data-act="${act}" title="${esc(l[0])}" aria-label="${esc(l[0])}">${badgeText(l)}</button>`;
}
/* на узком экране у значка нет подписи, поэтому о бедах говорим отдельной строкой под шапкой */
function syncStrip() {
  if (!API || viewMode) return "";
  const {l, act} = badgeParts();
  return l[1] === "bad" ? `<button class="syncstrip" data-act="${act}">⚠ ${esc(l[0])}</button>` : "";
}
function drawBadge() {
  const b = $(".syncbadge");
  if (!b) return;
  const wrap = document.createElement("template");
  wrap.innerHTML = syncBadge();
  if (wrap.content.firstChild && b.outerHTML !== wrap.content.firstChild.outerHTML) b.replaceWith(wrap.content.firstChild);
  const strip = $(".syncstrip"), next = syncStrip();
  if ((strip?.outerHTML || "") === next) return;
  strip?.remove();
  if (next) $("#app .topbar, #app .gtop")?.insertAdjacentHTML("afterend", next);
}
let viewing = null;     /* {id, rev, at, ready, gone, problem} */
function viewBanner() {
  if (!viewing) return syncStrip();
  if (!viewing.ready) return `<div class="viewbar" role="status"><b>👁 ${esc(viewing.problem || "Загружаю лист…")}</b><span class="vb-b">${viewing.problem ? btn("viewrefresh","Повторить","","btn mini") : ""}${btn("viewexit","Открыть мои листы","","btn mini subtle")}</span></div>`;
  const s = readSync(), own = !!s && Object.values(s.sheets).some(m => m.view === viewing.id);
  return `<div class="viewbar" role="status"><b>👁 ${own ? "Так лист видят по вашей ссылке" : "Чужой лист: только просмотр"}</b>
    <span class="small">${viewing.gone ? "Владелец убрал этот лист с сервера. Вы видите последнюю загруженную версию." : `Обновлён: ${esc(when(viewing.at))}. Новые правки владельца подтянутся сами.`}</span>
    <span class="vb-b">${btn("viewrefresh","Обновить","","btn mini subtle")}${own ? "" : btn("viewcopy","Сохранить копию себе","","btn mini success")}${btn("viewexit", own ? "Мой лист" : "Мои листы","","btn mini subtle")}</span></div>`;
}
/* в режиме просмотра прячем всё, что меняет лист, но не сами картинки */
function lockView() {
  if (!viewMode) return;
  document.querySelectorAll("#app [data-act]").forEach(el => { if (!VIEW_OK.has(el.dataset.act)) { el.disabled = true; if (el.dataset.act !== "bond") el.hidden = true; } });
  document.querySelectorAll("#app input, #app select, #app textarea").forEach(el => { if (el.id !== "search" && el.id !== "sq" && el.id !== "stype" && el.id !== "skind" && el.id !== "dicecolor" && !/^xp-/.test(el.id)) el.disabled = true; });
  document.querySelectorAll("#app input[type=file]").forEach(el => {
    const frame = el.closest(".frame");
    if (!frame) { (el.closest("label") || el).hidden = true; return; }
    el.remove();
    frame.classList.remove("pickable");
    frame.removeAttribute("title");
    frame.querySelector(".veil")?.remove();
    if (frame.classList.contains("empty")) frame.closest(".art").hidden = true;
  });
  document.querySelectorAll("#app #cash, #app #amt").forEach(el => el.hidden = true);
  if (viewing && !viewing.ready) $("#app main").hidden = true;
}

/* ---------- диалоги ---------- */
const pageUrl = () => location.origin + location.pathname;
function qrSvg(text) {
  const code = new QR.Code(-1, QR.level.M);
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR-код" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

/* то, что видно в окне, но не хранится: код, QR, ошибка, идущая операция */
const win = {code:null, qr:false, error:"", busy:false};
const msgLine = '<p class="small dlgmsg" role="status" aria-live="polite"></p>';
const errLine = () => win.error ? `<p class="warn small" role="alert">${esc(win.error)}</p>` : "";
const copyRow = (id, value, label) => `<div class="addrow"><input id="${id}" class="sharelink" readonly value="${esc(value)}" aria-label="${label}">${btn("copyfield","Скопировать",id,"btn")}</div>`;
const hasUploaded = s => !!s && Object.values(s.sheets).some(m => m.rev);

function libBox() {
  const s = readSync();
  if (!hasUploaded(s)) return "";
  const url = pageUrl() + "#/key/" + s.key, code = win.code && Date.now() < win.code.until ? win.code.code : "";
  return `<h4>Ключ игрока: все ваши листы на любом устройстве</h4>
    <p class="small">Откройте эту ссылку на другом устройстве (телефон, планшет, другой компьютер), и туда подключатся <b>все ваши тренеры, сохранённые на сервер</b>. Новые листы и правки дальше появляются на устройствах сами. <b>Никому её не отправляйте: по ней можно менять ваши листы.</b> Для просмотра друзьям дайте ссылку для просмотра.</p>
    ${copyRow("libkey", url, "Ключ игрока")}
    <div class="addrow">${btn("libcode","Код для другого устройства","","btn subtle")}${btn("libqr", win.qr ? "Скрыть QR-код" : "Показать QR-код","","btn subtle")}</div>
    ${code ? `<p class="small">На другом устройстве откройте «Меню → Настройки → Подключить листы» и введите (действует 10 минут, один раз):</p><p class="paircode">${esc(code.slice(0, 4))}-${esc(code.slice(4))}</p>` : ""}
    ${win.qr ? `<div class="qrbox">${qrSvg(url)}<p class="small soft">Наведите камеру телефона: откроется ключ игрока.</p></div>` : ""}
    <p class="small"><button class="linkish" data-act="syncstop">Забыть ключ на этом устройстве</button></p>`;
}
function shareBody() {
  const t = T(), s = readSync(), m = metaOf(s, t.id);
  const who = isBlank(t) ? "" : `<p class="small">Тренер: <b>${esc(t.name)}</b></p>`;
  const connect = `<p class="small">Листы уже есть на другом устройстве? <button class="linkish" data-act="connectopen">Подключить листы</button></p>`;
  if (isBlank(t)) return `<p class="small">Сначала заполните тренера, тогда его можно будет сохранить на сервер.</p>${libBox() || connect}`;
  if (!m || m.gone || !m.rev) {
    const gone = m?.gone === "off" ? "Этот лист убрали с сервера на другом устройстве. Здесь он остался обычной копией."
      : m?.gone === "deleted" ? "Этот тренер удалён на другом устройстве, но здесь вы его меняли, поэтому он остался." : "";
    return `${who}${gone ? `<p class="warn small">${gone}</p>` : ""}<p>Лист можно сохранить на сервер. Тогда:</p>
      <ul class="mdl"><li>его можно открыть с другого устройства (телефон, планшет, компьютер) по вашему <b>ключу игрока</b>, правки синхронизируются сами;</li><li>друзьям и Мастеру можно дать <b>ссылку для просмотра</b>: лист откроется целиком, но изменить его по ней нельзя.</li></ul>
      ${errLine()}<button class="btn success big" data-act="sharenew"${win.busy ? " disabled" : ""}>${win.busy ? "Сохраняю…" : "Сохранить лист на сервер"}</button>${libBox() || connect}`;
  }
  const changed = dirty(t, m), off = win.busy ? " disabled" : "";
  const button = (act, label, cls = "btn subtle", lock = off) => `<button class="${cls}" data-act="${act}"${lock}>${label}</button>`;
  return `${who}${libBox()}
    <h4>Для просмотра другими</h4>
    ${m.view ? `${copyRow("viewlink", pageUrl() + "#/view/" + m.view, "Ссылка для просмотра")}
      <p class="small soft">Откроется весь лист, но менять его по этой ссылке нельзя. Смотрящие видят новые правки сами, примерно за полминуты. <button class="linkish" data-act="viewoff">Отключить ссылку</button></p>`
      : `<div class="addrow">${button("viewon","Создать ссылку для просмотра","btn")}</div>`}
    <h4>Состояние</h4>
    <p class="small">${m.conflict ? "⚠ Лист изменён и здесь, и на другом устройстве." : changed ? "⚠ Лист изменился после отправки: на сервере пока старая версия." : "✓ На сервере актуальная версия."} Отправлено: ${esc(when(m.at))}.${syncInfo.error ? " " + esc(syncInfo.error[0].toUpperCase() + syncInfo.error.slice(1)) + "." : ""}</p>
    ${errLine()}
    ${m.conflict ? `<div class="addrow">${button("conflictopen","Выбрать, какую версию оставить","btn success")}</div>` : ""}
    <div class="addrow">${button("sharepush","Отправить на сервер сейчас", changed ? "btn" : "btn subtle")}${button("syncpull","Загрузить с сервера")}</div>
    <div class="addrow">${button("syncauto","Автосинхронизация: " + (m.auto === false ? "выключена" : "включена"))}${button("syncprev","Вернуть прошлую версию")}${button("sharedel","Убрать с сервера","btn danger")}</div>
    <p class="small soft">Лист хранится и в этом браузере: без сети он продолжает работать, а правки уйдут на сервер при первой возможности. «Прошлая версия» — каким лист был перед последней серией правок (серии считаются по 10 минут), на случай если вы что-то испортили.</p>`;
}
function openShare() {
  const top = dlg.open && dlg.dataset.win === "share" ? dlg.scrollTop : 0;
  dialog("Лист на сервере: устройства и просмотр", `${shareBody()}${msgLine}<div class="addrow dlgfoot">${btn("files","Файлом","","btn subtle mini")}${btn("close","Готово","","btn")}</div>`);
  dlg.dataset.win = "share";
  dlg.scrollTop = top;
}
/* перерисовать открытое окно, не сбивая выделение в поле */
function paintShare() {
  if (!dlg.open || dlg.dataset.win !== "share" || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  const note = $("#dlg .dlgmsg")?.textContent || "";
  openShare();
  $("#dlg .dlgmsg").textContent = note;
}
/* выполнить действие из окна: кнопки заперты, ошибка показывается в нём же */
async function inWindow(work, done) {
  if (win.busy) return;
  win.busy = true;
  win.error = "";
  paintShare();
  let note = "";
  try { note = await work() || ""; syncInfo.error = ""; }
  catch (e) { if (!e.stale) win.error = "Не получилось: " + apiProblem(e) + "."; }
  win.busy = false;
  drawBadge();
  render();
  if (dlg.open && dlg.dataset.win === "share") openShare();
  if (note) notify(note);
  done?.();
}
const current = () => ({s:readSync(), id:T().id, m:metaOf(readSync(), T().id)});

/* ---------- две версии одного листа ---------- */
let asking = "";                       /* чей выбор сейчас на экране */
const asked = new Set();
function showConflict(id) {
  const t = localOf(id), m = metaOf(readSync(), id);
  if (!t || !m?.conflict) return;
  asked.add(id + ":" + m.conflict);
  /* за столом выбор не предлагаем: берём то, что у игрока на сервере */
  if (ui.section === "table" && !ui.edit) { asking = id; resolve("take"); return; }
  if (ui.edit || ui.screen === "builder" || ui.screen === "monbuilder") {
    dialog("Лист изменён на двух устройствах", "<p>Сначала закончите правку (кнопка «Готово» или «Сохранить»), потом выберите версию: значок вверху останется.</p>");
    return;
  }
  asking = id;
  dialog("Лист изменён на двух устройствах", `<p>Лист «${esc(t.name)}» правили и здесь, и на другом устройстве, пока они не были синхронизированы. Что оставить?</p>
    <p class="small soft">Версия на сервере отправлена: ${esc(when(m.conflictAt))}.</p>
    <ul class="mdl"><li><b>Взять с сервера</b>: правки, сделанные здесь, пропадут.</li><li><b>Оставить мою</b>: сервер станет таким же, как здесь; правки с другого устройства пропадут.</li><li><b>Сохранить обе</b>: ваша версия остаётся и уходит на сервер, а версия с сервера сохраняется как отдельный лист.</li></ul>
    ${msgLine}<div class="addrow dlgfoot">${btn("synctake","Взять с сервера","","btn subtle")}${btn("synckeep","Оставить мою","","btn subtle")}${btn("syncboth","Сохранить обе","","btn success")}</div>`);
  dlg.dataset.win = "conflict";
}
function askConflict() {
  const id = conflictId(), m = id && metaOf(readSync(), id);
  if (!m || uiBusy() || asked.has(id + ":" + m.conflict)) return;
  showConflict(id);
}
async function resolve(how) {
  const id = asking, s = readSync(), t = localOf(id);
  if (!s || !t || win.busy) return;
  win.busy = true;
  try {
    const got = await api("GET", "/me/sheets/" + id, null, s.key), theirs = cleanCopy(got.data);
    let note = "Лист отправлен на сервер";
    if (how === "take") {
      putLocal(id, theirs);
      matched(s.key, id, got, theirs);
      note = "Взята версия с сервера";
    } else {
      if (await pushSheet(s.key, id, got.rev) !== "ok") throw {status:409};
      if (how === "both") {
        theirs.id = uid();
        theirs.name = `${theirs.name.slice(0, 55)} (версия с другого устройства)`;
        state.chars.splice(state.chars.findIndex(c => c.id === id) + 1, 0, theirs);
        note = "Сохранены обе: вторая лежит в списке тренеров";
      }
    }
    asking = "";
    dlg.close();
    ui.mon = null; if (ui.screen === "mon") ui.screen = "trainer";
    applyLocal();
    notify(note);
  } catch (e) { notify("Не получилось: " + apiProblem(e) + "."); }
  win.busy = false;
  drawBadge();
}

/* ---------- подключение этого устройства ---------- */
let pendingKey = "";
function connectDialog(error = "") {
  dialog("Подключить свои листы", `<p class="small">Сюда можно ввести <b>код</b> с другого устройства (вид <code>ABCD-EFGH</code>) или вставить <b>ключ-ссылку</b>. Код берётся в окне «Поделиться» на устройстве, где листы уже есть.</p>
    <div class="addrow"><input id="connectin" class="sharelink" placeholder="ABCD-EFGH или ссылка" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Код или ключ-ссылка">${btn("connectgo","Подключить","","btn success")}</div>
    <p class="warn small" id="connecterr" role="alert">${esc(error)}</p>`);
}
async function connectInput(text) {
  const link = /#\/key\/([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/.exec(text);
  if (link) return askConnect(link[1]);
  const code = text.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const say = t => { const box = $("#connecterr"); if (box) box.textContent = t; };
  if (code.length !== 8) return say("Это не похоже ни на ссылку, ни на код. Код выглядит так: ABCD-EFGH.");
  try {
    const res = await api("POST", "/pair/claim", {code});
    if (!KEY_RE.test(res.key)) throw {status:500};
    askConnect(res.key);
  } catch (e) { say(e.status === 404 ? "Такого кода нет: он одноразовый и живёт 10 минут." : "Не получилось: " + apiProblem(e) + "."); }
}
function askConnect(key) {
  const cur = readSync();
  if (cur?.key === key && TABLE_MODE) { if (dlg.open) dlg.close(); syncNow(); return; }
  if (cur?.key === key) { dialog("Подключить свои листы", "<p>Это устройство уже подключено к этому ключу.</p>"); syncNow(); return; }
  const own = TABLE_MODE ? 0 : state.chars.filter(c => !isBlank(c)).length;
  pendingKey = key;
  dialog("Подключить свои листы", `<p>Здесь появятся тренеры, сохранённые под этим ключом, и дальше они будут синхронизироваться.</p>
    <p class="warn small"><b>Подключайтесь только к своему ключу.</b> Тот, у кого он есть, видит и может менять всё, что с ним синхронизируется. Если ключ прислал кто-то другой — нажмите «Отмена».</p>
    ${own ? `<label class="check small"><input type="checkbox" id="upl"> это мой ключ: сохранить на сервер и тренеров из этого браузера (${own})</label>` : ""}
    ${cur ? '<p class="small">Прежний ключ на этом устройстве будет заменён.</p>' : ""}
    <div class="addrow dlgfoot">${btn("connect","Подключить","","btn success")}${btn("close","Отмена","","btn subtle")}</div>`);
}

const syncActions = {
  share:() => { closeMenu(); win.error = ""; openShare(); syncNow(); },
  connectopen:() => { closeMenu(); connectDialog(); },
  connectgo:() => connectInput($("#connectin").value.trim()),
  connect:async () => {
    const upload = !!$("#upl")?.checked;
    writeSync({key:pendingKey, dead:[], sheets:upload ? Object.fromEntries(state.chars.filter(c => !isBlank(c)).map(c => [c.id, {rev:0, hash:"", view:""}])) : {}});
    pendingKey = "";
    asked.clear();
    dlg.close();
    draft = null;
    if (!TABLE_MODE) { ui.section = "trainers"; ui.screen = "list"; ui.edit = false; }
    render();
    const before = state.chars.filter(c => !isBlank(c)).length;
    await syncNow();
    render();
    if (!syncInfo.error && !conflictId()) notify(`Ключ игрока подключён. Новых листов на этом устройстве: ${Math.max(0, state.chars.filter(c => !isBlank(c)).length - before)}`);
    else if (syncInfo.error) notify("Не получилось: " + syncInfo.error + ".");
  },
  syncstop:() => { pending = () => { writeSync(null); syncInfo.error = ""; };
    dialog("Забыть ключ", `<p>Тренеры останутся в этом браузере, но перестанут обновляться. Копии на сервере и на других устройствах не пропадут.</p><p class="small">Если других устройств с этим ключом нет и ссылка нигде не записана, вернуться к копиям на сервере будет нечем.</p><div class="addrow dlgfoot">${btn("yes","Забыть ключ","","btn danger")}${btn("close","Отмена","","btn subtle")}</div>`); },

  sharenew:() => {
    const id = T().id;
    inWindow(async () => {
      const key = await uploadSheet(id);
      if (!key) return;
      setMeta(key, id, {view:(await api("POST", `/me/sheets/${id}/view`, null, key)).view});
      return "Лист сохранён на сервер";
    }, askConflict);
  },
  sharepush:() => {
    const {s, id, m} = current();
    if (m.conflict) return showConflict(id);
    inWindow(async () => {
      if (!dirty(T(), m)) { const what = await pullSheet(s.key, id, undefined, () => true); return what === "same" ? "На сервере уже эта версия" : what === "updated" ? "На сервере была версия новее: загрузил её" : ""; }
      const sent = await pushSheet(s.key, id, m.rev);
      if (sent === "ok") return "Лист отправлен на сервер";
      if (sent === "changed") await pullSheet(s.key, id, undefined, () => true);
    }, () => { if (conflictId() === id) showConflict(id); });
  },
  syncpull:() => {
    const {s, id, m} = current();
    if (m.conflict) return showConflict(id);
    inWindow(async () => {
      if ((await api("GET", "/me/sheets/" + id, null, s.key)).rev === m.rev) return "На сервере та же версия";
      const what = await pullSheet(s.key, id, undefined, () => true);
      return what === "updated" ? "Лист обновлён с другого устройства" : "";
    }, () => { if (conflictId() === id) showConflict(id); });
  },
  syncauto:() => {
    const {s, id, m} = current();
    setMeta(s.key, id, {auto:m.auto === false});
    paintShare();
    drawBadge();
    if (m.auto === false) syncNow();
  },
  syncprev:() => {
    const {s, id} = current();
    let prev = null;
    inWindow(async () => {
      try { prev = await api("GET", `/me/sheets/${id}/prev`, null, s.key); }
      catch (e) { if (e.code === "no-prev") return "Прошлой версии пока нет: она появится после следующих изменений"; throw e; }
    }, () => {
      if (!prev) return;
      const old = cleanCopy(prev.data);
      pending = () => {
        putLocal(id, old);
        state.cur = id;
        const m = metaOf(readSync(), id);
        if (m?.rev && !m.conflict) pushSheet(s.key, id, m.rev).then(r => { notify(r === "ok" ? "Прошлая версия вернулась и отправлена на сервер" : "Прошлая версия вернулась здесь"); drawBadge(); }, syncFailed);
      };
      dialog("Вернуть прошлую версию?", `<p>Лист станет таким, каким он был ${esc(when(prev.at))}. Нынешняя версия будет заменена.</p><div class="addrow dlgfoot">${btn("yes","Вернуть","","btn danger")}${btn("share","Отмена","","btn subtle")}</div>`);
    });
  },
  sharedel:() => dialog("Убрать лист с сервера?", `<p>Ссылка для просмотра перестанет работать, на других устройствах лист останется как обычная копия без синхронизации. Здесь он тоже останется.</p><div class="addrow dlgfoot">${btn("sharedelyes","Убрать","","btn danger")}${btn("share","Отмена","","btn subtle")}</div>`),
  sharedelyes:() => {
    const {s, id} = current();
    openShare();
    inWindow(async () => {
      await api("DELETE", `/me/sheets/${id}/server`, null, s.key);
      patchSync(s.key, x => delete x.sheets[id]);
      return "Лист убран с сервера";
    });
  },
  viewon:() => { const {s, id} = current(); inWindow(async () => { setMeta(s.key, id, {view:(await api("POST", `/me/sheets/${id}/view`, null, s.key)).view}); }); },
  viewoff:() => { const {s, id} = current(); inWindow(async () => { await api("DELETE", `/me/sheets/${id}/view`, null, s.key); setMeta(s.key, id, {view:""}); return "Старая ссылка для просмотра отключена"; }); },
  libcode:() => {
    const s = readSync();
    inWindow(async () => { const res = await api("POST", "/pair", null, s.key); win.code = {code:res.code, until:Date.now() + res.ttl * 1000}; });
  },
  libqr:() => { win.qr = !win.qr; openShare(); },
  copyfield:id => {
    const field = $("#" + id), fail = () => { field.select(); notify("Не удалось скопировать самим: текст выделен, скопируйте вручную."); };
    navigator.clipboard ? navigator.clipboard.writeText(field.value).then(() => notify("Скопировано"), fail) : fail();
  },

  conflictopen:() => showConflict(conflictId()),
  synctake:() => resolve("take"),
  synckeep:() => resolve("keep"),
  syncboth:() => resolve("both"),

  viewrefresh:() => refreshView(true),
  viewexit:() => location.assign(location.pathname),
  viewcopy:() => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      const chars = (Array.isArray(raw?.chars) ? raw.chars.map(cleanTrainer) : []).filter(c => !isBlank(c));
      const copy = cleanCopy(T());
      copy.id = uid();
      chars.push(copy);
      localStorage.setItem(KEY, JSON.stringify({cur:copy.id, chars}));
      location.assign(location.pathname);
    } catch { dialog("Копия", "<p>Браузер не даёт сохранить копию. Выгрузите лист файлом со страницы «Резервные копии».</p>"); }
  },
};

/* ---------- запуск ---------- */
/* ссылку-ключ сразу убираем из адресной строки */
function takeLink() {
  const m = API && LINK_RE.exec(location.hash);
  if (!m) return {};
  if (m[1] === "view" && VIEW_RE.test(m[2])) {
    viewMode = true;
    viewing = {id:m[2], rev:0, at:0, ready:false, gone:false, problem:""};
    const t = newTrainer();
    state = {cur:t.id, chars:[t]};
    return {view:m[2]};
  }
  if (m[1] === "key" && KEY_RE.test(m[2])) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch {}
    return {key:m[2]};
  }
  /* вход за стол по одноразовому коду со страницы листа */
  if (m[1] === "link" && TABLE_MODE && /^[A-Z0-9]{8}$/.test(m[2])) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch {}
    return {link:m[2]};
  }
  if (m[1] === "trade" && TRADE_RE.test(m[2])) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch {}
    return {trade:m[2]};
  }
  return {};
}
async function refreshView(manual) {
  const asked = viewing;
  if (!asked) return;
  try {
    const got = await api("GET", "/view/" + asked.id);
    if (viewing !== asked) return;              /* пока ждали ответ, из просмотра вышли */
    if (viewing.ready && got.rev === viewing.rev && !viewing.gone) { if (manual) notify("Лист актуален"); return; }
    if (viewing.ready && dlg.open) return;
    const first = !viewing.ready, t = cleanCopy(got.data);
    state = {cur:t.id, chars:[t]};
    Object.assign(viewing, {rev:got.rev, at:got.at, ready:true, gone:false, problem:""});
    if (first) { ui.section = "trainers"; ui.screen = "trainer"; ui.mon = null; }
    else if (ui.screen === "mon" && !t.team.some(p => p.id === ui.mon)) ui.screen = "trainer";
    render();
    if (!first) notify("Владелец обновил лист");
  } catch (e) {
    if (viewing !== asked) return;
    if (viewing.ready) {
      if (e.status === 404) { viewing.gone = true; render(); }
      else if (manual) notify("Не удалось обновить: " + apiProblem(e) + ".");
      return;
    }
    viewing.problem = e.status === 404 ? "Эта ссылка больше не работает." : "Не получилось загрузить: " + apiProblem(e) + ".";
    render();
  }
}
function startSync(link) {
  /* две вкладки с листом не должны затирать друг друга */
  addEventListener("storage", e => {
    if (e.key !== KEY || viewMode || !e.newValue) return;
    try {
      const raw = JSON.parse(e.newValue);
      if (!Array.isArray(raw.chars) || !raw.chars.length) return;
      state.chars = raw.chars.map(cleanTrainer);
      if (!state.chars.some(c => c.id === state.cur)) state.cur = state.chars[0].id;
      if (!uiBusy()) render();
    } catch {}
  });
  if (!API) return;
  addEventListener("hashchange", () => { if (LINK_RE.test(location.hash)) location.reload(); });
  const wake = () => { if (document.visibilityState !== "visible") return; viewMode ? refreshView() : syncNow(); };
  setInterval(wake, 30000);
  document.addEventListener("visibilitychange", wake);
  addEventListener("online", wake);
  if (link.view) { refreshView(); return; }
  dlg.addEventListener("close", () => { if (readSync()) syncSoon(600); });
  dlg.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "connectin") { e.preventDefault(); connectInput(e.target.value.trim()); } });
  let drawLater = 0;
  onSave = () => {
    if (applying || !readSync()) return;
    syncSoon();
    clearTimeout(drawLater);
    drawLater = setTimeout(drawBadge, 250);
  };
  dlg.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "tradecode") { e.preventDefault(); tradeActions.tradego(); } });
  dlg.addEventListener("change", e => { if (e.target.id === "tradetrainer") { swap.sid = e.target.value; e.target.blur(); drawTrade(); } });
  if (link.key) askConnect(link.key);
  if (link.link) { connectDialog(); connectInput(link.link); }
  syncNow().then(() => { if (link.trade) openTrade(link.trade); });
}
