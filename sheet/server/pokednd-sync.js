/* PokéDnD: синхронизация листов.
 *
 * Игровой стол — в соседнем файле pokednd-table.js.
 * Без зависимостей. Слушает только 127.0.0.1, наружу его отдаёт nginx по пути /api/.
 * Сервер хранит JSON как есть и никогда его не исполняет и не подставляет в HTML.
 *
 * Доступ: «ключ игрока» (случайные 32 байта, создаёт браузер) в заголовке Authorization.
 * На диске лежит только SHA-256 ключа. Для чтения чужого листа есть отдельная ссылка просмотра.
 */
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const env = (name, fallback) => (process.env[name] ? Number(process.env[name]) : fallback);
const HOST = "127.0.0.1";                         // не менять: наружу ходим только через nginx
const PORT = env("PORT", 8791);
/* "sheets" — листы и обмен, "table" — только игровой стол, пусто — всё вместе (локальный запуск и тесты) */
const ROLE = ["sheets", "table"].includes(process.env.ROLE) ? process.env.ROLE : "";
/* адрес страницы стола: только ей разрешаем читать и сохранять листы из браузера с другого адреса */
const TABLE_ORIGIN = /^https?:\/\/[a-z0-9.-]+(:\d+)?$/.test(process.env.TABLE_ORIGIN || "") ? process.env.TABLE_ORIGIN : "";
const FOR_TABLE = /^\/api\/(ping|me|me\/rolls|me\/sheets\/[a-z0-9]{1,32}|pair\/claim)$/;
const DIR = process.env.STATE_DIRECTORY || path.join(__dirname, "data");

const LIMIT = {
  body: env("MAX_BODY", 3 * 1024 * 1024),         // один лист
  sheets: env("MAX_SHEETS", 40),                  // листов на один ключ
  ownerBytes: env("MAX_OWNER_BYTES", 20 * 1024 * 1024),
  totalBytes: env("MAX_TOTAL_BYTES", 200 * 1024 * 1024),
  owners: env("MAX_OWNERS", 300),
  depth: 12,
  nodes: 40000,
  gone: 200,                                      // сколько удалённых листов помним
  mon: env("MAX_MON", 300 * 1024),                // один покемон в обмене
  trades: env("MAX_TRADES", 120),                 // обменов на сервере всего
  ownerTrades: env("MAX_OWNER_TRADES", 10),       // незавершённых обменов на один ключ
};
/* незавершённый обмен живёт двое суток после последнего изменения;
   состоявшийся — месяц, а если кто-то так и не забрал покемона, то полгода */
const TRADE_OPEN = env("TRADE_OPEN_TTL", 48 * 3600e3);
const TRADE_DONE = env("TRADE_DONE_TTL", 30 * 24 * 3600e3);
const TRADE_LOST = env("TRADE_LOST_TTL", 180 * 24 * 3600e3);
/* [сколько, за какое время в мс] */
const RATE = {
  all: [env("RATE_ALL", 240), 60e3],
  write: [env("RATE_WRITE", 90), 60e3],
  newOwner: [env("RATE_NEW_OWNER", 5), 3600e3],
  newOwnerGlobal: [env("RATE_NEW_OWNER_GLOBAL", 60), 24 * 3600e3],
  claim: [env("RATE_CLAIM", 8), 600e3],
  claimGlobal: [env("RATE_CLAIM_GLOBAL", 120), 600e3],
  trade: [env("RATE_TRADE", 30), 600e3],           // новые обмены
  miss: [env("RATE_MISS", 30), 600e3],             // неверные коды обмена: защита от перебора
  missGlobal: [env("RATE_MISS_GLOBAL", 300), 600e3],
  table: [env("RATE_TABLE", 300), 60e3],           // действия за игровым столом
  trace: [env("RATE_TRACE", 900), 60e3],           // «живой» след, пока фишку тащат
};
const PAIR_TTL = env("PAIR_TTL", 600e3);
/* «прошлая версия»: не чаще раза в это время текущая версия листа откладывается в сторону */
const PREV_STEP = env("PREV_STEP", 600e3);
const CODE_ABC = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // без 0/O, 1/I/L

const KEY_RE = /^[A-Za-z0-9_-]{43}$/;
const SID_RE = /^[a-z0-9]{1,32}$/;
const VIEW_RE = /^[A-Za-z0-9_-]{22}$/;
const TRADE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;

class Fail extends Error {
  constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra; }
}
const sha = text => crypto.createHash("sha256").update(text).digest("hex");

/* ---------- хранилище ---------- */
const usersDir = path.join(DIR, "u");
fs.mkdirSync(usersDir, {recursive: true, mode: 0o700});
/* gone: тренер удалён; off: лист убран с сервера, но копии на устройствах остаются */
const owners = new Map();   // hash -> {sheets: Map(sid -> {rev, view, size, at, prevAt, prevSize, keptAt}), gone: [sid], off: [sid]}
const views = new Map();    // view -> [hash, sid]
let totalBytes = 0;

function writeFile(file, text) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, text, {mode: 0o600});
  fs.renameSync(tmp, file);
}
const sheetFile = (hash, sid) => path.join(usersDir, hash, "s-" + sid + ".json");
const prevFile = (hash, sid) => path.join(usersDir, hash, "p-" + sid + ".json");
function saveIndex(hash) {
  const o = owners.get(hash);
  writeFile(path.join(usersDir, hash, "index.json"), JSON.stringify({sheets: [...o.sheets], gone: o.gone, off: o.off}));
}
for (const hash of fs.readdirSync(usersDir)) {
  if (!/^[0-9a-f]{64}$/.test(hash)) continue;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(usersDir, hash, "index.json"), "utf8"));
    const o = {sheets: new Map(raw.sheets), gone: raw.gone || [], off: raw.off || []};
    owners.set(hash, o);
    for (const [sid, s] of o.sheets) {
      totalBytes += s.size + (s.prevSize || 0);
      /* листы, сохранённые прежней версией службы, не помнят время: берём время файла */
      if (!s.at) { try { s.at = Math.floor(fs.statSync(sheetFile(hash, sid)).mtimeMs); } catch { s.at = Date.now(); } }
      if (s.view) views.set(s.view, [hash, sid]);
    }
  } catch (e) {
    console.error("пропущен повреждённый каталог", hash.slice(0, 8), e.code || e.message);
  }
}

/* ---------- ограничение частоты ---------- */
const buckets = new Map();
function limited(name, who = "") {
  const [max, span] = RATE[name], key = name + "|" + who, now = Date.now();
  let b = buckets.get(key);
  if (!b || b.until <= now) {
    if (buckets.size > 20000) throw new Fail(429, "busy");
    buckets.set(key, (b = {n: 0, until: now + span}));
  }
  return ++b.n > max;
}
const guard = (name, who) => { if (limited(name, who)) throw new Fail(429, "slow-down"); };

/* ---------- коды сопряжения (живут только в памяти) ---------- */
const pairs = new Map();    // код -> {key, until}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of pairs) if (v.until <= now) pairs.delete(k);
  for (const [k, v] of buckets) if (v.until <= now) buckets.delete(k);
}, 30e3).unref();

/* ---------- разбор запроса ---------- */
function readJson(req, max) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return reject(new Fail(415, "json-only"));
    if (Number(req.headers["content-length"]) > max) return reject(new Fail(413, "too-big"));
    const parts = [];
    let size = 0;
    req.on("data", chunk => {
      size += chunk.length;
      if (size > max) { reject(new Fail(413, "too-big")); req.destroy(); return; }
      parts.push(chunk);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(parts).toString("utf8"))); }
      catch { reject(new Fail(400, "bad-json")); }
    });
    req.on("error", () => reject(new Fail(400, "aborted")));
  });
}
const isObject = v => v !== null && typeof v === "object" && !Array.isArray(v);
/* лист должен быть похож на тренера и не быть «бомбой» из вложенностей */
function checkSheet(data, sid) {
  if (!isObject(data) || !Array.isArray(data.team) || data.id !== sid || typeof data.name !== "string") throw new Fail(400, "not-a-sheet");
  checkShape(data);
}
function checkShape(data) {
  let nodes = 0;
  const stack = [[data, 0]];
  while (stack.length) {
    const [v, depth] = stack.pop();
    if (++nodes > LIMIT.nodes || depth > LIMIT.depth) throw new Fail(400, "too-complex");
    if (v && typeof v === "object") {
      for (const k of Object.keys(v)) {
        if (k === "__proto__") throw new Fail(400, "bad-key");
        stack.push([v[k], depth + 1]);
      }
    }
  }
}
function auth(req) {
  const m = /^Bearer (\S+)$/.exec(req.headers.authorization || "");
  if (!m || !KEY_RE.test(m[1])) throw new Fail(401, "no-key");
  return {key: m[1], hash: sha(m[1])};
}
function ownBytes(o) {
  let sum = 0;
  for (const s of o.sheets.values()) sum += s.size + (s.prevSize || 0);
  return sum;
}
function readSheet(hash, sid) {
  return JSON.parse(fs.readFileSync(sheetFile(hash, sid), "utf8"));
}

/* ---------- операции ---------- */
function putSheet(hash, sid, body, ip) {
  if (!isObject(body) || !Number.isInteger(body.rev) || body.rev < 0) throw new Fail(400, "bad-request");
  checkSheet(body.data, sid);
  const text = JSON.stringify(body.data), size = Buffer.byteLength(text);
  let o = owners.get(hash);
  const old = o && o.sheets.get(sid);
  if (old ? body.rev !== old.rev : body.rev !== 0) throw new Fail(old ? 409 : 404, old ? "conflict" : "gone", {rev: old ? old.rev : 0});
  const grow = size - (old ? old.size : 0);
  if (totalBytes + grow > LIMIT.totalBytes) throw new Fail(507, "server-full");
  if (o && ownBytes(o) + grow > LIMIT.ownerBytes) throw new Fail(507, "quota");
  if (o && !old && o.sheets.size >= LIMIT.sheets) throw new Fail(507, "too-many-sheets");
  if (!o) {
    if (owners.size >= LIMIT.owners) throw new Fail(507, "server-full");
    guard("newOwner", ip);
    guard("newOwnerGlobal");
    fs.mkdirSync(path.join(usersDir, hash), {recursive: true, mode: 0o700});
    owners.set(hash, (o = {sheets: new Map(), gone: [], off: []}));
  }
  /* номер версии начинается с времени: после удаления и повторной загрузки он не повторится */
  const rev = old ? old.rev + 1 : Math.floor(Date.now() / 1000);
  const at = Date.now();
  const next = {rev, view: old ? old.view : "", size, at};
  if (old) Object.assign(next, keepPrev(hash, sid, o, old, grow, at));
  writeFile(sheetFile(hash, sid), text);
  o.sheets.set(sid, next);
  o.gone = o.gone.filter(x => x !== sid);
  o.off = o.off.filter(x => x !== sid);
  totalBytes += grow;
  saveIndex(hash);
  return {rev, at};
}
/* отложить то, что сейчас лежит на сервере, прежде чем записать новое. Если не хватает места, обходимся без этого */
function keepPrev(hash, sid, o, old, grow, now) {
  const was = {prevAt: old.prevAt, prevSize: old.prevSize || 0, keptAt: old.keptAt};
  if (old.keptAt && now - old.keptAt < PREV_STEP) return was;
  const more = old.size - was.prevSize;
  if (totalBytes + grow + more > LIMIT.totalBytes || ownBytes(o) + grow + more > LIMIT.ownerBytes) return was;
  writeFile(prevFile(hash, sid), fs.readFileSync(sheetFile(hash, sid), "utf8"));
  totalBytes += more;
  return {prevAt: old.at, prevSize: old.size, keptAt: now};
}
function dropView(s) {
  if (s.view) views.delete(s.view);
  s.view = "";
}
/* list: "gone" — тренера удалили; "off" — убрали только с сервера */
function deleteSheet(hash, sid, list = "gone") {
  if (list === "gone") {
    for (const t of [...trades.values()]) if (t.state === "open" && ["a", "b"].some(k => t[k] && t[k].hash === hash && t[k].sid === sid)) dropTrade(t.code);
  }
  const o = owners.get(hash), s = o && o.sheets.get(sid);
  if (!s) return {ok: true};
  dropView(s);
  o.sheets.delete(sid);
  o.gone = o.gone.filter(x => x !== sid);
  o.off = o.off.filter(x => x !== sid);
  o[list] = [...o[list], sid].slice(-LIMIT.gone);
  totalBytes -= s.size + (s.prevSize || 0);
  saveIndex(hash);
  fs.rmSync(sheetFile(hash, sid), {force: true});
  fs.rmSync(prevFile(hash, sid), {force: true});
  return {ok: true};
}
function need(hash, sid) {
  const o = owners.get(hash), s = o && o.sheets.get(sid);
  if (!s) throw new Fail(404, "gone");
  return s;
}

/* ---------- обмен покемонами ----------
 * Сервер только сводит двух игроков: хранит оба предложения и отмечает подтверждения.
 * Чужие листы он не меняет: когда подтвердили оба, каждый браузер сам переносит покемона в свой лист.
 * Игрок видит обмен, только если он участник или знает код ещё свободного обмена. */
const tradesDir = path.join(DIR, "t");
fs.mkdirSync(tradesDir, {recursive: true, mode: 0o700});
const trades = new Map();   // код -> {code, state, rev, at, upd, doneAt, a, b}
const tradeFile = code => path.join(tradesDir, code + ".json");
for (const name of fs.readdirSync(tradesDir)) {
  const code = name.slice(0, 8);
  if (name !== code + ".json" || !TRADE_RE.test(code)) continue;
  try {
    const t = JSON.parse(fs.readFileSync(tradeFile(code), "utf8"));
    if (t.code === code && t.a && (t.state === "open" || t.state === "done")) trades.set(code, t);
  } catch (e) {
    console.error("пропущен повреждённый обмен", code, e.code || e.message);
  }
}
const saveTrade = t => writeFile(tradeFile(t.code), JSON.stringify(t));
function dropTrade(code) {
  trades.delete(code);
  fs.rmSync(tradeFile(code), {force: true});
}
const expired = (t, now) => t.state === "open" ? now - t.upd > TRADE_OPEN
  : now - t.doneAt > (t.a.applied && t.b.applied ? TRADE_DONE : TRADE_LOST);
function sweepTrades() {
  const now = Date.now();
  for (const t of [...trades.values()]) if (expired(t, now)) dropTrade(t.code);
}
sweepTrades();
setInterval(sweepTrades, 30e3).unref();

/* что видит участник: без хешей ключей; номер листа — только у своей стороны */
function tradeView(t, hash) {
  const side = x => x && {name: x.name, no: x.no, mon: x.mon, ok: x.ok, applied: x.applied, ...(x.hash === hash ? {sid: x.sid} : {})};
  return {code: t.code, state: t.state, rev: t.rev, upd: t.upd, a: side(t.a), b: side(t.b)};
}
const isMine = (t, hash) => t.a.hash === hash || (!!t.b && t.b.hash === hash);
const sideOf = (t, hash, sid) => ["a", "b"].find(k => t[k] && t[k].hash === hash && t[k].sid === sid);
function checkOffer(body, hash) {
  if (!isObject(body) || typeof body.sid !== "string" || !SID_RE.test(body.sid)) throw new Fail(400, "bad-request");
  const {sid, name, no, mon} = body;
  if (typeof name !== "string" || name.length > 200 || typeof no !== "string" || !/^\d{5}$/.test(no)) throw new Fail(400, "bad-request");
  if (!isObject(mon) || typeof mon.sp !== "string" || mon.sp.length > 80 || typeof mon.id !== "string" || !SID_RE.test(mon.id)) throw new Fail(400, "not-a-pokemon");
  checkShape(mon);
  if (Buffer.byteLength(JSON.stringify(mon)) > LIMIT.mon) throw new Fail(413, "too-big");
  need(hash, sid);                                 // меняться можно только листом, который лежит на сервере
  return {hash, sid, name, no, mon, ok: false, applied: false};
}
/* один незавершённый обмен на тренера: так покемона нельзя пообещать двоим */
function checkFree(hash, sid, except) {
  for (const t of trades.values()) {
    if (t.code !== except && t.state === "open" && sideOf(t, hash, sid)) throw new Fail(409, "already", {code: t.code});
  }
  let open = 0;
  for (const t of trades.values()) if (t.code !== except && t.state === "open" && isMine(t, hash)) open++;
  if (open >= LIMIT.ownerTrades) throw new Fail(507, "too-many-trades");
}
function createTrade(body, hash) {
  const offer = checkOffer(body, hash);
  checkFree(hash, offer.sid);
  if (trades.size >= LIMIT.trades) {               // освобождаем место за счёт самых старых уже полученных обменов
    const done = [...trades.values()].filter(t => t.state === "done" && t.a.applied && t.b.applied).sort((x, y) => x.doneAt - y.doneAt);
    if (!done.length) throw new Fail(507, "server-full");
    dropTrade(done[0].code);
  }
  let code = "";
  do { code = ""; for (let i = 0; i < 8; i++) code += CODE_ABC[crypto.randomInt(CODE_ABC.length)]; } while (trades.has(code));
  const now = Date.now(), t = {code, state: "open", rev: 1, at: now, upd: now, doneAt: 0, a: offer, b: null};
  saveTrade(t);
  trades.set(code, t);
  return tradeView(t, hash);
}
/* чужой занятый обмен и несуществующий код неотличимы */
function findTrade(code, hash, ip) {
  const t = trades.get(code);
  if (t && !expired(t, Date.now()) && (isMine(t, hash) || (t.state === "open" && !t.b))) return t;
  guard("miss", ip);
  guard("missGlobal");
  throw new Fail(404, "no-trade");
}
function changeTrade(t, change) {
  const next = {...t, a: {...t.a}, b: t.b && {...t.b}};
  change(next);
  next.upd = Date.now();
  saveTrade(next);                                 // сначала на диск, потом в память
  trades.set(next.code, next);
  return next;
}
async function tradeRoute(req, ip, code, step) {
  const {hash} = auth(req), method = req.method;
  if (method !== "GET") guard("write", ip);
  if (!code) {
    if (method === "GET") return {trades: [...trades.values()].filter(t => isMine(t, hash) && !expired(t, Date.now())).map(t => tradeView(t, hash))};
    if (method === "POST") { guard("trade", ip); return createTrade(await readJson(req, LIMIT.mon + 2048), hash); }
    throw new Fail(405, "method");
  }
  if (!step && method === "GET") return tradeView(findTrade(code, hash, ip), hash);
  if (!step && method === "PUT") {                 // присоединиться или заменить своего покемона
    const body = await readJson(req, LIMIT.mon + 2048);
    const t = findTrade(code, hash, ip);
    if (t.state !== "open") throw new Fail(409, "done");
    const offer = checkOffer(body, hash);
    let key = sideOf(t, hash, offer.sid);
    if (!key) {
      if (t.b) throw new Fail(409, "taken");
      if (t.a.hash === hash && t.a.sid === offer.sid) throw new Fail(409, "same-sheet");
      key = "b";
    }
    checkFree(hash, offer.sid, code);
    return tradeView(changeTrade(t, n => {
      n[key] = offer;
      n.rev++;                                     // предложение изменилось: оба подтверждают заново
      n.a.ok = false;
      n.b && (n.b.ok = false);
    }), hash);
  }
  if (!step && method === "DELETE") {
    const t = findTrade(code, hash, ip);
    if (!isMine(t, hash)) throw new Fail(404, "no-trade");
    if (t.state !== "open") throw new Fail(409, "done");
    dropTrade(code);
    return {ok: true};
  }
  if (method !== "POST") throw new Fail(405, "method");
  const body = await readJson(req, 200);
  const t = findTrade(code, hash, ip);
  const key = isObject(body) && typeof body.sid === "string" ? sideOf(t, hash, body.sid) : null;
  if (!key) throw new Fail(404, "no-trade");
  if (step === "/ok") {
    if (t.state !== "open") throw new Fail(409, "done");
    if (!t.b) throw new Fail(409, "alone");
    if (body.rev !== t.rev) throw new Fail(409, "changed");   // подтверждают только то, что видели
    return tradeView(changeTrade(t, n => {
      n[key].ok = body.ok !== false;
      if (n.a.ok && n.b.ok) { n.state = "done"; n.doneAt = Date.now(); }
    }), hash);
  }
  if (t.state !== "done") throw new Fail(409, "not-done");
  return tradeView(changeTrade(t, n => { n[key].applied = true; }), hash);
}

const tables = require("./pokednd-table.js")({DIR, env, guard, auth, readJson, writeFile, checkShape, Fail, isObject, CODE_ABC});

/* ---------- броски с листа за стол ----------
   Лист и стол живут на разных адресах. Лист кладёт бросок в ящик своего ключа, страница стола
   с тем же ключом его забирает. Только в памяти, через полторы минуты бросок пропадает. */
const boxes = new Map();                      // хэш ключа -> {items, waiting, seen}
const ROLL_TTL = 90e3, ROLL_HOLD = env("ROLL_HOLD", 25e3), ROLL_WAITERS = env("MAX_ROLL_WAITERS", 100);
let rollWaiters = 0;
function boxOf(hash) {
  if (!owners.has(hash)) throw new Fail(404, "nothing-to-share");
  let b = boxes.get(hash);
  if (!b) boxes.set(hash, (b = {items: [], waiting: new Set(), seen: 0}));
  return b;
}
function drain(b) {
  const fresh = b.items.filter(x => Date.now() - x.at < ROLL_TTL).map(x => x.roll);
  b.items = [];
  return fresh;
}
function cleanRoll(r) {
  if (!isObject(r)) throw new Fail(400, "bad-request");
  const str = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, n) : "";
  const num = v => Number.isFinite(v) ? Math.max(-999999, Math.min(999999, Math.round(v))) : 0;
  const init = isObject(r.init) && typeof r.init.sid === "string" && SID_RE.test(r.init.sid)
    ? {sid: r.init.sid, pid: typeof r.init.pid === "string" && /^[a-z0-9]{0,32}$/.test(r.init.pid) ? r.init.pid : ""} : null;
  return {title: str(r.title, 120), total: num(r.total), note: str(r.note, 300),
    chips: (Array.isArray(r.chips) ? r.chips : []).slice(0, 40).filter(Array.isArray).map(c => [num(c[0]), !!c[1]]), init};
}
function putRoll(hash, roll) {
  const b = boxOf(hash);
  b.items = [...b.items, {roll, at: Date.now()}].slice(-12);
  const table = b.waiting.size > 0 || Date.now() - b.seen < 5000;
  [...b.waiting].pop()?.();                   // самой свежей странице стола
  return {table};
}
function takeRolls(res, hash) {
  const b = boxOf(hash);
  b.seen = Date.now();
  if (b.items.length) return {rolls: drain(b)};
  if (b.waiting.size >= 3 || rollWaiters >= ROLL_WAITERS) return {rolls: [], busy: true};
  return new Promise(resolve => {
    const finish = rolls => {
      if (!b.waiting.delete(done)) return;
      rollWaiters--;
      clearTimeout(timer);
      b.seen = Date.now();
      resolve({rolls: rolls()});
    };
    const done = () => finish(() => drain(b));
    const timer = setTimeout(done, ROLL_HOLD);
    b.waiting.add(done);
    rollWaiters++;
    res.on("close", () => {                   // страница ушла: броски остаются в ящике
      if (!b.waiting.has(done)) return;
      finish(() => []);
      b.seen = 0;                             // и листу не говорим, что стол слушает
    });
  });
}

async function route(req, res, ip) {
  const url = req.url, method = req.method;
  let m;
  if ((m = /^\/api\/tables(?:\/([A-Z0-9]{6})(\/join|\/op|\/map|\/trace)?)?(\?rev=\d{1,12})?$/.exec(url))) return tables.route(req, res, ip, m[1], m[2], new URLSearchParams(m[3] || ""));
  if (url === "/api/ping" && method === "GET") return {app: "pokednd-sync", v: 3};
  if ((m = /^\/api\/trades(?:\/([23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8})(\/ok|\/applied)?)?$/.exec(url))) return tradeRoute(req, ip, m[1], m[2]);

  if (url === "/api/pair/claim" && method === "POST") {
    guard("claim", ip);
    guard("claimGlobal");
    const body = await readJson(req, 200);
    const code = String((body && body.code) || "").toUpperCase();
    const found = pairs.get(code);
    if (!found || found.until <= Date.now()) throw new Fail(404, "no-code");
    pairs.delete(code);                            // одноразовый
    return {key: found.key};
  }

  if ((m = /^\/api\/view\/([A-Za-z0-9_-]{22})$/.exec(url)) && method === "GET") {
    const found = views.get(m[1]);
    if (!found) throw new Fail(404, "no-view");
    const s = owners.get(found[0]).sheets.get(found[1]);
    return {rev: s.rev, at: s.at, data: readSheet(...found)};
  }

  if (url === "/api/me" && method === "GET") {
    const {hash} = auth(req), o = owners.get(hash);
    return {
      sheets: o ? [...o.sheets].map(([id, s]) => ({id, rev: s.rev, view: s.view, at: s.at})) : [],
      gone: o ? o.gone : [],
      off: o ? o.off : [],
    };
  }

  if (url === "/api/me/rolls") {
    const {hash} = auth(req);
    if (method === "GET") return takeRolls(res, hash);
    if (method !== "POST") throw new Fail(405, "method");
    guard("write", ip);
    return putRoll(hash, cleanRoll(await readJson(req, 4000)));
  }

  if (url === "/api/pair" && method === "POST") {
    const {key, hash} = auth(req);
    guard("write", ip);
    if (!owners.has(hash)) throw new Fail(404, "nothing-to-share");
    for (const [code, v] of pairs) if (v.key === key) pairs.delete(code);   // новый код отменяет старый
    if (pairs.size >= 500) throw new Fail(429, "busy");
    let code = "";
    for (let i = 0; i < 8; i++) code += CODE_ABC[crypto.randomInt(CODE_ABC.length)];
    pairs.set(code, {key, until: Date.now() + PAIR_TTL});
    return {code, ttl: Math.floor(PAIR_TTL / 1000)};
  }

  if ((m = /^\/api\/me\/sheets\/([a-z0-9]{1,32})(\/view|\/prev|\/server)?$/.exec(url)) && SID_RE.test(m[1])) {
    const sid = m[1], {hash} = auth(req);
    if (method !== "GET") guard("write", ip);
    if (m[2] === "/prev") {
      if (method !== "GET") throw new Fail(405, "method");
      const s = need(hash, sid);
      if (!s.prevSize) throw new Fail(404, "no-prev");
      return {at: s.prevAt, data: JSON.parse(fs.readFileSync(prevFile(hash, sid), "utf8"))};
    }
    if (m[2] === "/server") {
      if (method !== "DELETE") throw new Fail(405, "method");
      return deleteSheet(hash, sid, "off");
    }
    if (m[2]) {
      const s = need(hash, sid);
      if (method === "POST") {
        if (!s.view) {
          s.view = crypto.randomBytes(16).toString("base64url");
          views.set(s.view, [hash, sid]);
          saveIndex(hash);
        }
        return {view: s.view};
      }
      if (method === "DELETE") { dropView(s); saveIndex(hash); return {ok: true}; }
      throw new Fail(405, "method");
    }
    if (method === "GET") { const s = need(hash, sid); return {rev: s.rev, at: s.at, data: readSheet(hash, sid)}; }
    if (method === "PUT") return putSheet(hash, sid, await readJson(req, LIMIT.body), ip);
    if (method === "DELETE") return deleteSheet(hash, sid);
    throw new Fail(405, "method");
  }
  throw new Fail(404, "not-found");
}

function reply(res, status, body) {
  if (res.destroyed) return;                       // клиент ушёл, пока ждал изменений
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(text),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
  });
  res.end(text);
}

const server = http.createServer({maxHeaderSize: 8192}, async (req, res) => {
  try {
    /* адрес клиента сообщает nginx; снаружи до этого порта не достучаться */
    const ip = String(req.headers["x-real-ip"] || req.socket.remoteAddress || "").slice(0, 64);
    if (!/\/trace$/.test(req.url)) guard("all", ip);        // след считается отдельно: он идёт частыми короткими запросами
    if (TABLE_ORIGIN && ROLE !== "table" && FOR_TABLE.test(req.url)) {
      res.setHeader("Vary", "Origin");
      if (req.headers.origin === TABLE_ORIGIN) {
        res.setHeader("Access-Control-Allow-Origin", TABLE_ORIGIN);
        if (req.method === "OPTIONS") {
          res.writeHead(204, {"Access-Control-Allow-Methods": "GET, PUT, POST", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "7200"});
          return res.end();
        }
      }
    }
    const forTable = /^\/api\/tables(\/|\?|$)/.test(req.url);
    if (ROLE && (ROLE === "table" ? !forTable && req.url !== "/api/ping" : forTable)) throw new Fail(404, "not-found");
    reply(res, 200, await route(req, res, ip));
  } catch (e) {
    if (res.headersSent || res.destroyed) return;
    if (e instanceof Fail) return reply(res, e.status, {error: e.code, ...e.extra});
    console.error(e.code || e.stack);              // подробности только в журнал, не клиенту
    reply(res, 500, {error: "server"});
  }
});
server.headersTimeout = 10e3;
server.requestTimeout = 20e3;
server.keepAliveTimeout = 5e3;
server.maxHeadersCount = 50;
server.maxConnections = 160;                       // часть соединений ждёт изменений за столом
server.listen(PORT, HOST, () => console.log(`pokednd-sync: ${HOST}:${PORT}, листов ключей: ${owners.size}`));
