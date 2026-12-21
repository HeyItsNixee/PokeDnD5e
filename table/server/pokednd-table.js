/* PokéDnD: игровой стол (карта, фишки, инициатива, журнал бросков).
 *
 * Все права проверяются здесь, а не в браузере:
 *  - мастер тот, кто создал стол (его ключ места, хранится только SHA-256);
 *  - игрок меняет только свои фишки;
 *  - игрокам не отдаются скрытые фишки, точные хиты и КД противников и их листы.
 * Стол принимает только известные поля нужного типа: лишнее отбрасывается.
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

module.exports = function tables({DIR, env, guard, auth, readJson, writeFile, checkShape, Fail, isObject, CODE_ABC}) {
  const LIMIT = {
    tables: env("MAX_TABLES", 30),
    ownerTables: env("MAX_OWNER_TABLES", 5),
    seats: 12,
    tokens: 80,
    log: 200,
    map: env("MAX_MAP", 3 * 1024 * 1024),
    maps: env("MAX_MAPS_BYTES", 60 * 1024 * 1024),
    avatar: 48 * 1024,
    mon: 24 * 1024,
    waiters: env("MAX_WAITERS", 60),
    seatWaiters: 4,
  };
  const HOLD = env("TABLE_HOLD", 25e3);               // сколько держим запрос «жду изменений»
  const TTL = env("TABLE_TTL", 120 * 24 * 3600e3);    // брошенный стол удаляется

  const dir = path.join(DIR, "tb");
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  const list = new Map();                             // код -> стол
  const waiting = new Map();                          // код -> Set(ожидающих)
  let waiters = 0, mapBytes = 0;
  const file = code => path.join(dir, code + ".json");
  const mapFile = code => path.join(dir, code + ".map");
  const CODE_RE = new RegExp(`^[${CODE_ABC}]{6}$`);

  for (const name of fs.readdirSync(dir)) {
    const code = name.slice(0, 6);
    if (name !== code + ".json" || !CODE_RE.test(code)) continue;
    try {
      const t = JSON.parse(fs.readFileSync(file(code), "utf8"));
      if (t.code !== code || !isObject(t.tokens) || !Array.isArray(t.seats)) continue;
      if (!t.oddsSet && t.odds === 4096) t.odds = 100;      // прежнее значение по умолчанию, мастер его не менял
      list.set(code, t);
      mapBytes += t.map ? t.map.size : 0;
    } catch (e) {
      console.error("пропущен повреждённый стол", code, e.code || e.message);
    }
  }
  const save = t => { if (!t.closed) writeFile(file(t.code), JSON.stringify(t)); };
  /* закрытие стола: убираем из памяти, стираем файлы с диска и будим ожидающих, чтобы игроки увидели «стол закрыт» */
  function drop(t) {
    t.closed = true;
    list.delete(t.code);
    LIVE.delete(t.code);
    mapBytes -= t.map ? t.map.size : 0;
    fs.rmSync(file(t.code), {force: true});
    fs.rmSync(mapFile(t.code), {force: true});
    fs.rmSync(file(t.code) + ".tmp", {force: true});
    fs.rmSync(mapFile(t.code) + ".tmp", {force: true});
    wake(t.code);
  }
  function sweep() {
    const now = Date.now();
    for (const t of [...list.values()]) if (now - t.upd > TTL) drop(t);
  }
  sweep();
  setInterval(sweep, 3600e3).unref();

  /* ---------- разбор значений ---------- */
  const text = (v, max, def = "") => typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").slice(0, max) : def;
  const int = (v, min, max, def) => Number.isFinite(v) ? Math.min(max, Math.max(min, Math.trunc(v))) : def;
  const half = (v, def) => Number.isFinite(v) ? Math.min(400, Math.max(-20, Math.round(v * 100) / 100)) : def;
  const IMG_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const img = (v, max) => typeof v === "string" && v.length <= max && IMG_RE.test(v) ? v : "";
  const slug = v => typeof v === "string" && /^[a-z0-9-]{0,80}$/.test(v) ? v : "";
  const ident = v => typeof v === "string" && /^[a-z0-9]{1,32}$/.test(v) ? v : "";
  const KINDS = ["trainer", "mon", "wild", "npc"];
  const TYPES = ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"];
  const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
  const ABRU = {str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", int: "ИНТ", wis: "МДР", cha: "ХАР"};
  /* стойкое состояние может быть только одно; временных — сколько угодно */
  const STATUS = {Asleep: "Сон", Burned: "Ожог", Frozen: "Заморозка", Paralysis: "Паралич", Poisoned: "Отравление", BadlyPoisoned: "Сильное отравление"};
  const COND = {flinched: "Вздрогнул", confused: "Сбит с толку", prone: "Ничком", grappled: "Схваченный", restrained: "Опутанный", frightened: "Испуганный", blinded: "Ослеплённый", incapacitated: "Недееспособный", stunned: "Оглушён"};
  const IMMUNE = {Burned: ["fire"], Frozen: ["ice"], Paralysis: ["electric"], Poisoned: ["poison", "steel"], BadlyPoisoned: ["poison", "steel"]};
  const dice = sides => 1 + crypto.randomInt(sides);

  /* какие поля фишки можно менять после её появления */
  const FIELDS = {
    name: v => text(v, 60),
    sp: slug,
    shiny: v => !!v,
    avatar: v => img(v, LIMIT.avatar),
    size: v => v === 0.5 ? 0.5 : int(v, 1, 4, 1),        // крошечные занимают полклетки
    hp: v => int(v, 0, 99999, 0),
    max: v => int(v, 0, 99999, 0),
    temp: v => int(v, 0, 99999, 0),
    ac: v => int(v, 0, 99, 10),
    speed: v => int(v, 0, 999, 30),
    initMod: v => int(v, -20, 40, 0),
    status: v => Object.hasOwn(STATUS, v) ? v : "",
    cond: v => Array.isArray(v) ? [...new Set(v.filter(x => Object.hasOwn(COND, x)))] : [],
    types: v => Array.isArray(v) ? v.filter(x => TYPES.includes(x)).slice(0, 2) : [],
    def: v => Object.fromEntries(TYPES.filter(x => isObject(v) && [0, 0.5, 2].includes(v[x])).map(x => [x, v[x]])),
    saves: v => Object.fromEntries(ABIL.map(a => [a, int(isObject(v) ? v[a] : 0, -20, 40, 0)])),
    pb: v => int(v, 2, 9, 2),
    xp: v => int(v, 0, 1e7, 0),
    color: v => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : "",
    hidden: v => !!v,
    dyn: v => v === "d" || v === "g" ? v : "",                  // Dynamax и Gigantamax своего покемона: видят все, картинку и размер выбирает клиент
    dynT: v => int(v, 0, 99, 0),                                // сколько ходов Dynamax осталось (0 — не считаем: до конца боя)
    mega: v => typeof v === "string" && /^m[a-z]?$/.test(v) ? v : "",      // ключ мега-формы (картинка и подпись); силу формы считает мон
    view: v => typeof v === "string" && /^[A-Za-z0-9_-]{22}$/.test(v) ? v : "",      // ссылка «только просмотр» на лист игрока
  };
  const SHARED = Object.keys(FIELDS).filter(k => k !== "hidden" && k !== "mega");   // игроку доступно всё, кроме скрытия и мега-формы дикого

  const cellsOf = k => Math.max(1, k.size);               // по правилам и крошечный стоит в целой клетке

  /* ---------- привязка покемона к тренеру ---------- */
  /* крупный встаёт рядом: на свободную соседнюю клетку, если ещё не стоит вплотную */
  function beside(t, k, to) {
    const s = cellsOf(k), c = cellsOf(to);
    const over = (a, x, y) => x < a.x + cellsOf(a) && x + s > a.x && y < a.y + cellsOf(a) && y + s > a.y;
    const near = k.x <= to.x + c && k.x + s >= to.x && k.y <= to.y + c && k.y + s >= to.y;
    if (near && !over(to, k.x, k.y)) return [k.x, k.y];
    const spots = [[-s, 0], [c, 0], [0, c], [0, -s], [-s, c], [c, c], [-s, -s], [c, -s]].map(([dx, dy]) => [to.x + dx, to.y + dy]);
    const others = Object.values(t.tokens).filter(a => a !== k && !(a.on && a.size < 1));
    return spots.find(([x, y]) => !others.some(a => over(a, x, y))) || spots[0];
  }
  const loose = (t, id) => { for (const r of Object.values(t.tokens)) if (r.on === id) delete r.on; };

  /* ---------- что видит участник ---------- */
  const order = t => Object.values(t.tokens).filter(k => k.init !== null)
    .sort((a, b) => b.init - a.init || b.initMod - a.initMod || a.n - b.n);
  /* противник — это то, что выставляет мастер как врага; персонаж и покемоны самого мастера (он тоже играет) — такая же партия, как у игроков */
  const foe = k => k.owner === 0 && (k.kind === "wild" || k.kind === "npc");
  const part = k => k.max ? Math.ceil(Math.min(1, k.hp / k.max) * 10) / 10 : 0;
  /* последнее попадание по фишке: по нему тренер решает, нужна ли реакция. Видят мастер, хозяин цели и хозяин нападавшего */
  function hitInfo(t, k, seat) {
    const h = t.hits?.[k.id];
    if (!h || Date.now() - h.at > 180000 || h.after.hp !== k.hp || h.after.temp !== k.temp) return null;
    const a = t.tokens[h.actor];
    if (!a || !(seat.no === 0 || k.owner === seat.no || a.owner === seat.no)) return null;
    const m = h.move;
    return {at: h.at, from: a.id, by: a.owner, name: seat.no === 0 || !a.hidden ? a.name : "?", move: m.name, mode: m.mode, type: m.type, natural: m.natural,
      total: m.mode === "attack" ? m.natural + m.atk : null, dc: m.mode === "save" ? m.dc : null, save: h.save ? {total: h.save.total, ok: h.save.total >= m.dc} : null};
  }
  function view(t, seat) {
    const gm = seat.no === 0;
    const tokens = Object.values(t.tokens).filter(k => gm || !k.hidden).map(k => {
      const {mon, ref, view: sheet, ...rest} = k;
      const hit = hitInfo(t, k, seat);
      if (hit) rest.hit = hit;
      if (!sheet) delete rest.view;
      if (gm) return {...rest, ...(sheet ? {view: sheet} : {}), ...(mon ? {mon} : {}), ...(ref && k.owner === 0 ? {ref} : {})};      // ссылка на лист мастера нужна ему самому
      if (k.owner === seat.no) return {...rest, ...(sheet ? {view: sheet} : {}), ...(ref ? {ref} : {})};
      if (!foe(k)) return rest;
      const {hp, max, temp, ac, initMod, hidden, def, saves, pb, xp, dc, conf, done, slept, catchDc, sr, ...seen} = rest;    // противник: только примерное здоровье
      return {...seen, part: part(k)};
    });
    const turns = order(t).map(k => !gm && k.hidden ? null : k.id).filter(Boolean);
    const cur = t.combat.turn && t.tokens[t.combat.turn];
    return {
      code: t.code, name: t.name, rev: t.rev, you: seat.no, gm,
      seats: t.seats.map(s => ({no: s.no, name: s.name})),
      grid: t.grid, map: t.map ? {rev: t.map.rev, w: t.map.w, h: t.map.h} : null,
      tokens, order: turns, ink: t.ink || [],
      combat: {on: t.combat.on, round: t.combat.round, turn: cur && (gm || !cur.hidden) ? cur.id : "", unseen: !!(cur && !gm && cur.hidden)},
      log: t.log.filter(l => gm || !l.gm).map(l => l.lines ? {...l, lines: l.lines.filter(x => gm || !x.gm).map(x => x.t)} : l),
      dynTurns: t.dynTurns ?? 3,
      ...(gm ? {roster: t.seats.filter(s => s.no > 0).map(s => ({no: s.no, name: s.name, sheets: s.roster || [], at: s.rosterAt || 0}))} : {}),
      ...(gm ? {odds: t.odds, story: t.story || null, xpFull: !!t.xpFull} : {}),
      acted: Object.keys(t.acted || {}),
      trace: [...(LIVE.get(t.code)?.values() || [])].filter(x => Date.now() - x.at < 6000 && (gm || (t.tokens[x.id] && !t.tokens[x.id].hidden))),
      grants: (t.grants || []).filter(g => gm || g.seat < 0 || g.seat === seat.no),
      shop: !!t.shop, show: t.show || null,
      check: t.check ? (gm ? t.check : (({dc, ...rest}) => rest)(t.check)) : null,
      music: t.music ? (({since, ...m}) => ({...m, pos: Math.round((m.playing ? m.pos + (Date.now() - since) / 1000 : m.pos) * 10) / 10}))(t.music) : null,
    };
  }

  /* ---------- ожидание изменений ---------- */
  function release(code, w) {
    const set = waiting.get(code);
    if (!set || !set.delete(w)) return false;
    waiters--;
    clearTimeout(w.timer);
    if (!set.size) waiting.delete(code);
    return true;
  }
  function answer(code, w) {
    if (!release(code, w)) return;
    const t = list.get(code), seat = t && t.seats.find(s => s.hash === w.hash);
    if (!seat) return w.reject(new Fail(404, "no-table"));
    w.resolve(t.rev === w.rev ? {rev: t.rev, same: true} : view(t, seat));
  }
  function wake(code) {
    for (const w of [...(waiting.get(code) || [])]) answer(code, w);
  }
  function wait(req, res, code, hash, rev) {
    const set = waiting.get(code) || new Set();
    const mine = [...set].filter(w => w.hash === hash);
    if (mine.length >= LIMIT.seatWaiters) answer(code, mine[0]);
    if (waiters >= LIMIT.waiters) throw new Fail(429, "busy");
    return new Promise((resolve, reject) => {
      const w = {hash, rev, resolve, reject};
      w.timer = setTimeout(() => answer(code, w), HOLD);
      const now = waiting.get(code) || new Set();
      now.add(w);
      waiting.set(code, now);
      waiters++;
      res.on("close", () => { if (release(code, w)) resolve({rev, same: true}); });
    });
  }

  /* ---------- изменения ---------- */
  /* «живой» след: куда сейчас тащат фишку. Живёт в памяти, на диск не пишется и через 6 секунд забывается */
  const LIVE = new Map();
  const liveOf = t => { let m = LIVE.get(t.code); if (!m) LIVE.set(t.code, (m = new Map())); return m; };
  function trace(t, seat, b) {
    const k = own(t, seat, b.id), live = liveOf(t);
    if (b.done === true) { if (!live.delete(k.id)) return {rev: t.rev}; }
    else {
      const g = t.grid || {cols: 24, rows: 16};
      const cell = (v, max) => Math.max(0, Math.min(max - 1, Math.round(Number(v) || 0)));
      live.set(k.id, {id: k.id, fx: cell(b.fx, g.cols || 24), fy: cell(b.fy, g.rows || 16), x: cell(b.x, g.cols || 24), y: cell(b.y, g.rows || 16), seat: seat.no, at: Date.now()});
    }
    t.rev++;
    wake(t.code);
    return {rev: t.rev};
  }
  function changed(t) {
    t.rev++;
    t.upd = Date.now();
    save(t);
    wake(t.code);
    return {rev: t.rev};
  }
  function token(t, id) {
    if (typeof id !== "string" || !Object.hasOwn(t.tokens, id)) throw new Fail(404, "no-token");
    return t.tokens[id];
  }
  function own(t, seat, id) {
    const k = token(t, id);
    if (seat.no !== 0 && k.owner !== seat.no) throw new Fail(k.hidden ? 404 : 403, k.hidden ? "no-token" : "not-yours");
    return k;
  }
  const gmOnly = seat => { if (seat.no !== 0) throw new Fail(403, "gm-only"); };

  function addToken(t, seat, raw) {
    if (!isObject(raw) || !KINDS.includes(raw.kind)) throw new Fail(400, "bad-token");
    const gm = seat.no === 0;
    if (!gm && raw.kind !== "trainer" && raw.kind !== "mon") throw new Fail(403, "gm-only");
    if (Object.keys(t.tokens).length >= LIMIT.tokens) throw new Fail(507, "too-many-tokens");
    if (!gm && Object.values(t.tokens).filter(k => k.owner === seat.no).length >= 12) throw new Fail(507, "too-many-tokens");
    const k = {id: "", n: ++t.serial, kind: raw.kind, owner: seat.no, x: half(raw.x, 0), y: half(raw.y, 0), init: null};
    k.id = "k" + k.n;
    for (const [name, check] of Object.entries(FIELDS)) k[name] = check(raw[name]);
    if (!gm) k.hidden = false;
    if (isObject(raw.ref) && ident(raw.ref.sid)) k.ref = {sid: ident(raw.ref.sid), pid: ident(raw.ref.pid)};
    if (gm && k.kind === "wild" && isObject(raw.mon)) {
      checkShape(raw.mon);
      if (Buffer.byteLength(JSON.stringify(raw.mon)) > LIMIT.mon) throw new Fail(413, "too-big");
      k.mon = raw.mon;
    }
    if (k.kind === "wild") {
      k.shiny = false;                                  // решает не клиент, а бросок самого стола
      if (raw.owned === true) k.owned = true;           // покемон чужого тренера
      k.catchDc = int(raw.catchDc, -1, 60, 0);          // своя Сл из приключения: 0 — по общим правилам, -1 — поймать нельзя
      k.sr = Number.isFinite(raw.sr) ? Math.min(30, Math.max(0, raw.sr)) : 0;
    }
    t.tokens[k.id] = k;
    return k;
  }
  function rollInit(t, seat, k) {
    const roll = dice(20);
    k.init = int(roll + k.initMod, -50, 99, 0);
    logLine(t, seat, {token: k.id, title: `${k.name}: инициатива`, total: k.init, chips: [[roll, false]], note: (k.initMod < 0 ? "−" : "+") + Math.abs(k.initMod)});
    if (k.hidden) t.log[t.log.length - 1].gm = true;
  }
  /* от чьего имени запись: персонаж (тренер или NPC), а не имя игрока; скрытые фишки себя не выдают */
  const trainerOf = (t, no) => Object.values(t.tokens).find(x => x.kind === "trainer" && x.owner === no && !x.hidden) || null;
  const charName = (t, no) => trainerOf(t, no)?.name || t.seats.find(s => s.no === no)?.name || "";
  function speaker(t, seat, tokenId) {
    let k = typeof tokenId === "string" && Object.hasOwn(t.tokens, tokenId) ? t.tokens[tokenId] : null;
    if (k && (k.hidden || (k.kind !== "trainer" && k.kind !== "npc"))) k = k.hidden ? null : (k.owner > 0 ? trainerOf(t, k.owner) : null);
    if (!k && seat.no > 0) k = trainerOf(t, seat.no);
    return k ? {ch: k.id, chn: text(k.name, 40)} : {ch: "", chn: ""};
  }
  const logLine = (t, seat, raw) => {
    const chips = Array.isArray(raw.chips) ? raw.chips.slice(0, 40).filter(Array.isArray).map(c => [int(c[0], -99999, 99999, 0), !!c[1]]) : [];
    t.log.push({n: ++t.serial, by: seat.no, who: seat.name, ...speaker(t, seat, raw.token), title: text(raw.title, 120), total: int(raw.total, -999999, 999999, null),
      chips, note: text(raw.note, 300), at: Date.now()});
    t.log = t.log.slice(-LIMIT.log);
  };
  const say = (t, title, hidden = false, extra = null) => {
    logLine(t, {no: -1, name: ""}, {title});
    if (extra) Object.assign(t.log[t.log.length - 1], extra);
    if (hidden) t.log[t.log.length - 1].gm = true;
  };

  /* ---------- урон, лечение, состояния ---------- */
  function damage(k, amount) {
    const soak = Math.min(k.temp, amount), was = k.hp;
    k.temp -= soak;
    k.hp = Math.max(0, k.hp - (amount - soak));
    return was > 0 && k.hp === 0;
  }
  /* ---------- опыт за бой ----------
   * Покемон, который применил приём против врага, «участвовал». Когда враг теряет сознание, его опыт
   * (200 × уровень × SR, считает стол при выставлении) делится между выжившими участниками и уходит в их листы. */
  const ally = k => !foe(k) && k.kind === "mon";
  const actors = t => Object.values(t.tokens).filter(k => t.acted && t.acted[k.id] && ally(k) && k.hp > 0);
  /* опыт за врага получают только те, кто бил именно его: у каждого врага свой список участников */
  const actorsFor = (t, foeToken) => Object.values(t.tokens).filter(k => t.fought?.[foeToken.id]?.[k.id] && ally(k) && k.hp > 0);
  function award(t, who, xp, why, full, alive = true) {
    const rec = who.filter(k => t.tokens[k.id] && (!alive || k.hp > 0));
    if (!rec.length || !(xp > 0)) return false;
    const each = full ? xp : Math.max(1, Math.floor(xp / rec.length)), bySeat = new Map();
    for (const k of rec) {
      if (!k.ref || typeof k.ref.sid !== "string") continue;
      if (!bySeat.has(k.owner)) bySeat.set(k.owner, []);
      bySeat.get(k.owner).push({sid: k.ref.sid, pid: String(k.ref.pid || ""), n: each, name: text(k.name, 40)});
    }
    for (const [no, list] of bySeat) grant(t, {seat: no, sid: list[0].sid, xp: list, title: why});
    say(t, `Опыт (${why}): ${rec.map(k => `${k.name} +${each}`).join(", ")}${full || rec.length < 2 ? "" : ` — ${xp} поровну на ${rec.length}`}`);
    return true;
  }
  /* бой кончился сам, когда живых врагов не осталось */
  const settle = t => { if (!Object.values(t.tokens).some(k => foe(k) && k.kind === "wild" && k.hp > 0)) { t.acted = {}; t.fought = {}; } };
  function fainted(t, k) {
    say(t, `${k.name} теряет сознание.`, k.hidden);
    if (foe(k) && k.kind === "wild" && k.xp > 0 && !k.paid) {
      k.paid = true;
      if (!award(t, actorsFor(t, k), k.xp, `победа над ${k.name}`, !!t.xpFull)) say(t, `Опыт за ${k.name}: ${k.xp}. Никто не участвовал, раздайте вручную.`, true);
    }
    settle(t);
  }
  function inflict(target, status, source) {
    if (Object.hasOwn(STATUS, status)) {
      if ((IMMUNE[status] || []).some(x => target.types.includes(x))) return `${target.name}: невосприимчив (${STATUS[status]})`;
      if (target.status) return `${target.name}: уже есть состояние «${STATUS[target.status]}», «${STATUS[status]}» не накладывается`;
      target.status = status;
      if (status === "Asleep") target.slept = 0;
      if (status === "Frozen") target.dc = 10 + source.pb;
      return `${target.name}: ${STATUS[status]}`;
    }
    if (!Object.hasOwn(COND, status) || target.cond.includes(status)) return "";
    target.cond.push(status);
    if (status === "confused") target.conf = 3;
    return `${target.name}: ${COND[status]}`;
  }
  function savingThrow(k, abilities) {
    const ab = abilities.reduce((best, a) => k.saves[a] > k.saves[best] ? a : best, abilities[0]);
    const worse = k.status === "Asleep" || (k.status === "Paralysis" && (ab === "str" || ab === "dex")) || (k.status === "Frozen" && ab === "dex") || (k.cond.includes("restrained") && ab === "dex");
    const natural = worse ? Math.min(dice(20), dice(20)) : dice(20);
    return {ab, natural, total: natural + k.saves[ab]};
  }

  /* приём против целей. Атака с уроном идёт в два шага: сначала только бросок атаки (wait),
     и лишь если он попал — бросок урона (op "dmg"). Всё остальное решается за один раз */
  const cleanDice = list => (Array.isArray(list) ? list : []).slice(0, 40).filter(d => Array.isArray(d) && [4, 6, 8, 10, 12, 20].includes(d[0]))
    .map(d => [d[0], int(d[1], 1, d[0], 1)]);
  const lands = (natural, atk, k) => natural === 20 || (natural !== 1 && natural + atk >= k.ac);
  function readMove(m) {
    if (!isObject(m) || !["attack", "save", "auto", "heal"].includes(m.mode)) throw new Fail(400, "bad-request");
    return {
      id: text(m.id, 60), name: text(m.name, 60), side: text(m.side, 60), mode: m.mode, type: TYPES.includes(m.type) ? m.type : "",
      natural: m.mode === "attack" ? int(m.d20, 1, 20, 1) : 0,
      nomiss: m.mode === "attack" && m.nomiss === true, note: text(m.note, 300),      // Z-Move и Max-приёмы не промахиваются
      atk: int(m.atk, -20, 60, 0), dc: int(m.dc, 0, 60, 0), flat: int(m.flat, -50, 200, 0), times: m.times === 2 ? 2 : 1,
      onSave: m.onSave === "full" || m.onSave === "half" ? m.onSave : "none",
      abilities: (Array.isArray(m.saveAb) ? m.saveAb : []).filter(a => ABIL.includes(a)),
      effects: (Array.isArray(m.fx) ? m.fx : []).slice(0, 4).filter(f => Array.isArray(f) && (Object.hasOwn(STATUS, f[0]) || Object.hasOwn(COND, f[0])) && ["hit", "fail", "failby", "nat", "natsave", "manual"].includes(f[1])),
    };
  }
  /* запись о приёме. То, что сделала скрытая фишка, целиком видит только мастер,
     а игроки — лишь что случилось с теми, кого они видят */
  function moveEntry(t, seat, actor, entry, lines) {
    logLine(t, seat, {...entry, token: actor.id});
    const line = t.log[t.log.length - 1];
    line.lines = lines;
    if (!actor.hidden) return;
    line.gm = true;
    const seen = lines.filter(x => !x.gm);
    if (seen.length) say(t, "Кто-то нападает из укрытия", false, {lines: seen});
  }
  const sign = n => (n < 0 ? "" : "+") + n;

  /* что приём сделал с целями; extra — крит, брошенный столом */
  const stepDown = f => f === 2 ? 1 : f === 1 ? 0.5 : 0;               // уязвимость → обычный урон → сопротивление → иммунитет
  function resolve(t, actor, m, targets, rolled, extra, opt = null) {
    if (ally(actor) && targets.some(foe)) (t.acted ||= {})[actor.id] = true;
    if (ally(actor)) for (const x of targets) if (foe(x)) ((t.fought ||= {})[x.id] ||= {})[actor.id] = true;
    const damaging = rolled.length > 0 && m.mode !== "heal";
    const base = Math.max(0, (rolled.reduce((sum, d) => sum + d[1], 0) + m.flat) * m.times);
    const lines = [], after = [];
    const keep = new Map();                                // что было до удара: по этому работают реакции тренера
    for (const k of targets) {
      const out = [], line = textLine => lines.push({t: textLine, gm: k.hidden});
      const snap = {hp: k.hp, temp: k.temp, status: k.status, cond: [...k.cond]};
      let hit = true, save = null, amount = base, raw = 0;
      if (m.mode === "heal") {
        const before = k.hp;
        k.hp = Math.min(k.max, k.hp + base);
        line(`${k.name}: +${k.hp - before} HP`);
        continue;
      }
      if (m.mode === "attack") {
        hit = m.follow || m.nomiss || lands(m.natural, m.atk, opt?.acBonus ? {ac: k.ac + opt.acBonus} : k);      // повторный удар серии идёт без нового броска атаки
        if (!hit) { line(`${k.name}: промах`); continue; }
        out.push(m.nomiss ? "попадание (не промахивается)" : m.natural === 20 ? "критическое попадание" : "попадание");
        amount += extra;
      }
      const needSave = m.abilities.length && m.dc && (m.mode === "save" || m.effects.some(f => ["fail", "failby", "natsave"].includes(f[1])));
      if (needSave) {
        save = opt?.save ? {...opt.save} : savingThrow(k, m.abilities);
        if (opt?.saveBonus) save.total += opt.saveBonus;
        save.ok = save.total >= m.dc;
        out.push(`спасбросок ${ABRU[save.ab]} ${save.ok ? "успешен" : "провален"}`);
        raw = amount;
        if (m.mode === "save" && save.ok) amount = m.onSave === "full" ? amount : m.onSave === "half" ? Math.floor(amount / 2) : 0;
      }
      let immune = false, dropped = false;
      if (damaging) {
        let factor = m.type && Object.hasOwn(k.def, m.type) ? k.def[m.type] : 1;
        if (opt?.resist) factor = stepDown(factor);
        immune = factor === 0;
        keep.set(k.id, {actor: actor.id, move: {...m}, rolled, extra, snap, save: save && {ab: save.ab, natural: save.natural, total: save.total}, at: Date.now()});
        amount = Math.floor(amount * factor);
        out.push(immune ? "иммунитет, урона нет" : `${amount} урона${factor === 2 ? " (уязвимость ×2)" : factor === 0.5 ? " (сопротивление ½)" : ""}`);
        if (amount > 0) {
          dropped = damage(k, amount);
          if (m.type === "fire" && k.status === "Frozen") { k.status = ""; after.push({t: `${k.name} оттаивает`, gm: k.hidden}); }
        }
      }
      line(`${k.name}: ${out.join(", ") || "цель приёма"}`);
      if (dropped) fainted(t, k);
      if (k.hp <= 0) continue;                           // кто уже без сознания, тому не до состояний
      if (immune) continue;                              // от урона, к которому есть иммунитет, нет и побочных эффектов
      for (const [status, when, n] of m.effects) {
        const happens = when === "hit" ? m.mode !== "save" || !save?.ok
          : when === "nat" ? m.natural >= int(n, 1, 20, 20)
          : when === "fail" ? !!save && !save.ok
          : when === "failby" ? !!save && m.dc - save.total >= int(n, 1, 20, 5)
          : when === "natsave" ? !!save && save.natural <= int(n, 1, 20, 5) : false;
        if (!happens) continue;
        const text_ = inflict(k, status, actor);
        if (text_) after.push({t: text_, gm: k.hidden});
      }
    }
    for (const [id, rec] of keep) { const k = t.tokens[id]; rec.after = {hp: k.hp, temp: k.temp}; (t.hits ||= {})[id] = rec; }
    const manual = m.effects.filter(f => f[1] === "manual").map(f => STATUS[f[0]] || COND[f[0]]);
    if (manual.length && targets.length) after.push({t: `По описанию приёма возможно: ${manual.join(", ")}. Решает мастер.`, gm: false});
    return [...lines, ...after];
  }

  /* скрытая фишка для игрока не существует */
  const aimedAt = (t, seat, ids) => (Array.isArray(ids) ? [...new Set(ids)].slice(0, 20) : [])
    .map(id => typeof id === "string" && Object.hasOwn(t.tokens, id) ? t.tokens[id] : null).filter(k => k && (seat.no === 0 || !k.hidden));

  /* ресурсы хода: действие (a), бонусное действие (b), реакция (r). Считаются только в бою и только у фишек в очереди.
     Действие и бонусное — лишь в свой ход (мастер вправе и вне очереди), реакция — когда угодно. Обновляются в начале хода фишки */
  const COSTS = ["a", "b", "r"];
  function pay(t, seat, actor, key) {
    if (!t.combat.on || actor.init === null) return;
    if (key !== "r" && seat.no !== 0 && t.combat.turn && t.combat.turn !== actor.id) throw new Fail(409, "not-turn");
    if (actor.spent?.[key]) throw new Fail(409, "spent-" + key);
    (actor.spent ||= {})[key] = 1;
  }
  function useMove(t, seat, b) {
    const actor = own(t, seat, b.id), m = readMove(b.move), targets = aimedAt(t, seat, b.targets);
    /* серия: первая атака платит за приём, остальные идут из заявленного числа */
    const part = int(b.move.part, 1, 6, 1), series = int(b.move.n, 1, 6, 1);
    if (part > 1) {
      const more = actor.multi;
      if (!more || more.id !== m.id || more.left < 1) throw new Fail(409, "no-attack");
      more.left--;
    } else {
      pay(t, seat, actor, COSTS.includes(b.move.cost) ? b.move.cost : "a");
      if (series > 1) actor.multi = {id: m.id, left: series - 1}; else delete actor.multi;
    }
    const wait = m.mode === "attack" && b.move.wait === true;
    /* PP диких считает стол; свои покемоны тратят PP в листе */
    const spent = actor.mon && Array.isArray(actor.mon.moves) ? actor.mon.moves.find(x => x && x.id === m.id) : null;
    if (spent) spent.used = int(spent.used, 0, 999, 0) + 1;
    if (t.pending) delete t.pending[actor.id];

    const title = `${actor.name}: ${m.name}`, note = [m.mode === "attack" && !m.nomiss ? `атака ${sign(m.atk)}` : m.mode === "save" ? `Сл ${m.dc}` : "", m.side, m.note];
    if (wait) {
      const hits = targets.filter(k => m.nomiss || lands(m.natural, m.atk, k)).map(k => k.id);
      const lines = targets.map(k => ({t: `${k.name}: ${!hits.includes(k.id) ? "промах" : m.nomiss ? "попадание (не промахивается)" : m.natural === 20 ? "критическое попадание" : "попадание"}`, gm: k.hidden}));
      const other = int(b.move.other, 1, 20, 0);            // второй d20 при преимуществе или помехе
      moveEntry(t, seat, actor, {title, total: m.nomiss ? null : m.natural + m.atk, chips: m.nomiss ? [] : [[m.natural, false], ...(other ? [[other, true]] : [])], note: note.filter(Boolean).join(" · ")}, lines);
      if (hits.length) (t.pending ||= {})[actor.id] = {seat: seat.no, hits, move: m, more: Math.max(0, int(b.move.chain, 0, 6, 0) - 1)};
      (t.last ||= {})[actor.id] = {seat: seat.no, move: m, missed: targets.filter(k => !hits.includes(k.id)).map(k => k.id), dealt: [], at: Date.now()};
      return {hit: hits.length, crit: !m.nomiss && m.natural === 20};
    }
    const rolled = cleanDice(b.move.dice);
    const crit = !m.nomiss && m.natural === 20 && rolled.length ? rolled.reduce((sum, d) => sum + dice(d[0]), 0) * m.times : 0;
    const lines = resolve(t, actor, m, targets, rolled, crit);
    (t.last ||= {})[actor.id] = {seat: seat.no, move: m, missed: [], dealt: targets.map(k => k.id), at: Date.now()};
    const base = Math.max(0, (rolled.reduce((sum, d) => sum + d[1], 0) + m.flat) * m.times);
    moveEntry(t, seat, actor, {title, total: m.mode === "attack" && !m.nomiss ? m.natural + m.atk : rolled.length || m.mode === "heal" ? base : null,
      chips: [...(m.natural && !m.nomiss ? [[m.natural, false]] : []), ...rolled.map(d => [d[1], false])],
      note: [...note, crit ? `крит +${crit}` : ""].filter(Boolean).join(" · ")}, lines);
  }

  /* урон после попавшей атаки: кому и с какими свойствами — стол помнит сам */
  function dealDamage(t, seat, b) {
    const actor = own(t, seat, b.id), p = t.pending?.[actor.id];
    if (!p || p.seat !== seat.no) throw new Fail(409, "no-attack");
    const d4 = int(b.d4, 0, 4, 0), extra = b.more === true;
    /* серия d4 заканчивается броском без 3 или 4 */
    if (b.end === true) {
      delete t.pending[actor.id];
      if (d4) say(t, `${actor.name}: ${p.move.name} — d4 = ${d4}, серия закончена`, actor.hidden);
      return;
    }
    if (extra && p.more < 1) throw new Fail(409, "no-attack");
    if (extra) p.more--;
    if (!p.more) delete t.pending[actor.id];                // у серии с остатком запись живёт до конца серии или «end»
    const m = extra ? {...p.move, flat: 0, natural: 0, follow: true} : p.move, rolled = cleanDice(b.dice), targets = aimedAt(t, seat, p.hits);
    if (!rolled.length) throw new Fail(400, "bad-request");
    const lines = resolve(t, actor, m, targets, rolled, 0);
    if (t.last?.[actor.id]) { t.last[actor.id].dealt = targets.map(k => k.id); t.last[actor.id].at = Date.now(); }
    moveEntry(t, seat, actor, {title: `${actor.name}: ${m.name} — ${extra ? "ещё удар" : "урон"}`, total: Math.max(0, (rolled.reduce((sum, d) => sum + d[1], 0) + m.flat) * m.times),
      chips: [...(d4 ? [[d4, false]] : []), ...rolled.map(d => [d[1], false])], note: [d4 ? `d4 = ${d4}` : "", m.flat ? sign(m.flat) : "", m.times === 2 ? "×2" : "", p.move.natural === 20 && !extra ? "крит: кости дважды" : ""].filter(Boolean).join(" · ")}, lines);
  }

  /* ---------- приключение: поимка, награды, магазин, проверки, тексты ---------- */
  const BALLS = {"poke-ball": ["Pokéball", 0], "great-ball": ["Great Ball", 5], "ultra-ball": ["Ultra Ball", 10], "master-ball": ["Master Ball", 99]};
  /* выдача: страница игрока сама вносит её в свой лист, один раз */
  function grant(t, g) {
    t.grants = [...(t.grants || []), {n: ++t.serial, ...g}].slice(-60);
  }
  /* правила 2024: цель ниже половины хитов — Сл −5, ниже десятой части — ещё −5 (итого −10) */
  const woundCut = k => (k.hp < k.max / 2 ? 5 : 0) + (k.hp < k.max / 10 ? 5 : 0);
  function catchDc(k) {
    if (k.catchDc > 0) return k.catchDc - woundCut(k);          // Сл приключения — для целой цели
    const level = int(k.mon?.level, 1, 20, 1);
    return 10 + Math.floor(k.sr || 0) + level - woundCut(k);
  }
  /* из чего сложилась Сл: игрок видит это в журнале, чтобы понимать, почему не вышло */
  function catchWhy(k, less, ballName) {
    const cut = woundCut(k), hpText = `хиты цели ${k.hp}/${k.max}`;
    let text;
    if (k.catchDc > 0) text = `задана приключением ${k.catchDc}`;
    else text = `10 + SR ${Math.floor(k.sr || 0)} + уровень ${int(k.mon?.level, 1, 20, 1)}`;
    text += cut ? ` − ${cut}: ${hpText}, цель ранена` : `, ${hpText}: ранений нет, снижения нет`;
    return text + (less ? `, −${less} за ${ballName}` : "");
  }
  function throwBall(t, seat, b) {
    const me = own(t, seat, b.id);
    if (me.kind !== "trainer" || !me.ref) throw new Fail(400, "bad-request");
    const k = aimedAt(t, seat, [b.target])[0];
    if (!k || k.kind !== "wild" || !isObject(k.mon)) throw new Fail(404, "no-token");
    if (k.owned) throw new Fail(409, "owned");
    if (!Object.hasOwn(BALLS, b.ball)) throw new Fail(400, "bad-request");
    const [ballName, less] = BALLS[b.ball], total = int(b.total, -50, 99, 0);
    const gap = (a, av, c, cv) => Math.max(0, c - (a + av), a - (c + cv));      // пустых клеток между фишками по одной оси
    const far = Math.max(gap(me.x, cellsOf(me), k.x, cellsOf(k)), gap(me.y, cellsOf(me), k.y, cellsOf(k))) * 5 + 5;
    /* отказ по правилам: покебол не тратится, но причина пишется в журнал */
    const refuse = why => {
      logLine(t, seat, {token: me.id, title: `${me.name}: ${ballName} в ${k.name}`, total, chips: b.chips, note: text(b.note, 100)});
      t.log[t.log.length - 1].lines = [{t: `Не поймал: ${why}. Покебол не потрачен`, gm: false}];
      return {caught: false, refused: true};
    };
    if (k.catchDc < 0) return refuse(`${k.name} поймать нельзя`);
    if (k.hp <= 0) return refuse(`${k.name} без сознания`);
    if (int(k.mon.level, 1, 20, 1) > int(b.level, 1, 20, 1)) return refuse(`${k.name} выше уровнем, чем тренер (${int(k.mon.level, 1, 20, 1)} против ${int(b.level, 1, 20, 1)})`);
    if (far > 60) return refuse(`слишком далеко: ${far} фт., бросок до 60 фт.`);
    const dc = catchDc(k) - less, ok = b.ball === "master-ball" || total >= dc;
    logLine(t, seat, {token: me.id, title: `${me.name}: ${ballName} в ${k.name}`, total, chips: b.chips, note: text(b.note, 100)});
    const why = `бросок ${total} против Сл ${dc} (${catchWhy(k, less, ballName)})`;
    t.log[t.log.length - 1].lines = [{t: b.ball === "master-ball" ? `${k.name} пойман! Master Ball ловит всегда` : ok ? `${k.name} пойман! ${why}` : `${k.name} вырывается, покебол сломан: ${why}. Не хватило ${dc - total}`, gm: false}];
    if (!ok) return {caught: false};
    endTurnIfGone(t, k.id);
    delete t.tokens[k.id];
    if (k.xp > 0 && !k.paid) award(t, actorsFor(t, k), Math.max(1, Math.floor(k.xp / 5)), `поимка ${k.name}`, !!t.xpFull);
    settle(t);
    t.caught = [...(t.caught || []), {seat: seat.no, who: seat.name, name: k.name}].slice(-100);
    grant(t, {seat: seat.no, sid: me.ref.sid, mon: {...k.mon, shiny: !!k.shiny}, hp: k.hp, status: k.status, title: `Пойман ${k.name}`});
    return {caught: true};
  }
  /* что-то из этого может быть в записи; всё остальное отбрасывается */
  const lines_ = (v, count, max) => (Array.isArray(v) ? v : []).slice(0, count).map(x => text(x, max)).filter(Boolean);

  /* ---------- то, что случается само в начале и конце хода ---------- */
  /* Dynamax закончился: форма и размер возвращаются, число ходов сбрасывается */
  function dynOff(t, k, text) {
    k.dyn = ""; delete k.dynT;
    if (k.dsz) k.size = k.dsz;
    delete k.dsz;
    if (text) say(t, text, k.hidden);
  }
  function endOfTurn(t, k) {
    if (!k || k.done === t.combat.round) return;          // «назад» и снова «дальше» не бьёт дважды
    k.done = t.combat.round;
    const note = textLine => say(t, textLine, k.hidden);
    if (k.dyn && k.dynT > 0 && --k.dynT <= 0) dynOff(t, k, `${k.name}: ходы ${k.dyn === "g" ? "Gigantamax" : "Dynamax"} вышли, форма спадает`);
    if (k.hp > 0 && (k.status === "Burned" || k.status === "Poisoned" || k.status === "BadlyPoisoned")) {
      const amount = k.status === "BadlyPoisoned" ? 2 * k.pb : k.pb;
      const dropped = damage(k, amount);
      note(`${k.name}: ${STATUS[k.status]} наносит ${amount} урона`);
      if (dropped) fainted(t, k);
    } else if (k.status === "Asleep") {
      const roll = dice(20), awake = roll >= 11 || (k.slept = (k.slept || 0) + 1) >= 3;
      note(`${k.name}: d20 на пробуждение ${roll} — ${roll >= 11 ? "просыпается" : awake ? "три раунда прошли, просыпается" : "спит дальше"}`);
      if (awake) k.status = "";
    } else if (k.status === "Frozen") {
      const roll = dice(20), total = roll + k.saves.str, free = total >= (k.dc || 12);
      note(`${k.name}: спасбросок СИЛ против заморозки ${total} — ${free ? "оттаивает" : "всё ещё заморожен"}`);
      if (free) k.status = "";
    }
    if (k.cond.includes("flinched")) k.cond = k.cond.filter(x => x !== "flinched");
    if (k.cond.includes("confused") && (k.conf = (k.conf || 3) - 1) <= 0) {
      k.cond = k.cond.filter(x => x !== "confused");
      note(`${k.name} больше не сбит с толку`);
    }
  }
  const dropBuffs = (t, id) => {
    for (const x of Object.values(t.tokens)) {
      if (!x.buffs?.some(y => y.until === id)) continue;
      for (const y of x.buffs.filter(y => y.until === id)) x.ac = Math.max(0, x.ac - y.ac);
      x.buffs = x.buffs.filter(y => y.until !== id);
      if (!x.buffs.length) delete x.buffs;
    }
  };
  function startOfTurn(t, k) {
    if (k) { delete k.spent; delete k.multi; dropBuffs(t, k.id); }
    if (!k || k.hp <= 0) return;
    const note = textLine => say(t, textLine, k.hidden);
    if (k.status === "Paralysis") {
      const roll = dice(4);
      if (roll === 1) note(`${k.name}: паралич (d4 = 1), в этот ход недееспособен`);
    }
    if (k.cond.includes("confused")) {
      const roll = dice(8);
      const what = {1: "бьёт себя: Struggle по себе, попадает автоматически, урон 2 + мод. ЛОВ/СИЛ (что выше), без типа",
        2: "бьёт ближайшего покемона (своего или чужого): Struggle с броском атаки; если рядом никого нет, бьёт себя", 3: "ничего не делает и не двигается",
        8: "замешательство проходит"}[roll] || "действует как хочет";
      note(`${k.name}: сбит с толку, d8 = ${roll} — ${what}`);
      if (roll === 2) {
        /* ближайшие покемоны (не тренеры, не он сам, не без сил); имена и расстояние видит только мастер, чтобы не выдать скрытых */
        const gap = (a, b) => 5 * Math.max(0, Math.max(b.x - (a.x + cellsOf(a) - 1), a.x - (b.x + cellsOf(b) - 1)), Math.max(b.y - (a.y + cellsOf(a) - 1), a.y - (b.y + cellsOf(b) - 1)));
        const near = Object.values(t.tokens).filter(x => x.id !== k.id && (x.kind === "mon" || x.kind === "wild") && x.hp > 0 && x.part !== 0).map(x => [x, gap(k, x)]).sort((x, y) => x[1] - y[1]);
        if (!near.length) say(t, `${k.name}: рядом нет покемонов, бьёт себя (автопопадание, 2 + мод. ЛОВ/СИЛ, что выше)`, true);
        else {
          const tied = near.filter(x => x[1] === near[0][1]);
          say(t, tied.length > 1
            ? `${k.name}: на одном расстоянии (${near[0][1]} фт.) ${tied.map(x => x[0].name).join(", ")}. Правила не говорят, кого бить: выберите по кубику d${tied.length} или решите сами`
            : `${k.name}: ближайший покемон — ${near[0][0].name} (${near[0][1]} фт.)`, true);
        }
      }
      if (roll === 8) k.cond = k.cond.filter(x => x !== "confused");
    }
  }

  function endTurnIfGone(t, id) {
    if (t.combat.turn !== id) return;
    const rest = order(t), i = rest.findIndex(k => k.id === id);
    t.combat.turn = rest.length > 1 ? rest[(i + 1) % rest.length].id : "";
  }

  const OPS = {
    add(t, seat, b) {
      const k = addToken(t, seat, b.token);
      if (k.kind === "wild" && !k.owned && t.odds > 0) {            // встреча бросает на шайни: d100, d1000… выпал максимум — повезло
        const roll = dice(t.odds);
        k.shiny = roll === t.odds;
        say(t, `${k.shiny ? "✨ Шайни! " : ""}${k.name}: бросок на шайни d${t.odds}`, true, {kind: "shiny", shiny: k.shiny, total: roll});     // сам бросок — только мастеру
        if (k.shiny && !k.hidden) say(t, `✨ Появился шайни: ${k.name}!`, false, {kind: "shiny", shiny: true});
      }
      if (b.join === true && seat.no === 0 && t.combat.on) rollInit(t, seat, k);          // подкрепление посреди боя
      return {id: k.id};
    },
    move(t, seat, b) {
      const k = own(t, seat, b.id);
      const ox = k.x, oy = k.y, jump = seat.no === 0 && b.jump === true;
      k.x = half(b.x, k.x);
      k.y = half(b.y, k.y);
      if (jump) k.jump = (k.jump || 0) + 1;                // смена сцены: это не ход, следа нет
      if (k.x === ox && k.y === oy) return;
      delete k.on;                                         // покемон пошёл сам — значит отвязался
      for (const r of Object.values(t.tokens)) {
        if (r.on !== k.id) continue;
        r.x = half(r.x + k.x - ox, r.x);
        r.y = half(r.y + k.y - oy, r.y);
        if (jump) r.jump = (r.jump || 0) + 1;
      }
    },
    edit(t, seat, b) {
      const k = own(t, seat, b.id);
      if (!isObject(b.patch)) throw new Fail(400, "bad-request");
      const was = k.hidden, hp0 = k.hp, dyn0 = k.dyn, size0 = k.size;
      /* игрок меняет мега-форму только у своего покемона (она приходит из его листа), у дикого — лишь мастер */
      for (const name of seat.no === 0 ? Object.keys(FIELDS) : k.kind === "mon" ? [...SHARED, "mega"] : SHARED) {
        if (Object.hasOwn(b.patch, name)) k[name] = FIELDS[name](b.patch[name]);
      }
      /* мастер может сменить форму дикого прямо в бою: вместе с новыми числами приходит и его запись */
      if (seat.no === 0 && k.kind === "wild" && isObject(b.patch.mon)) {
        checkShape(b.patch.mon);
        if (Buffer.byteLength(JSON.stringify(b.patch.mon)) > LIMIT.mon) throw new Fail(413, "too-big");
        k.mon = b.patch.mon;
      }
      /* Dynamax делает фишку большой; обычный размер помним, чтобы вернуть его, когда форма закончится */
      if (!dyn0 && k.dyn) { if (size0 < 4) k.dsz = size0; }
      else if (dyn0 && !k.dyn) { delete k.dynT; if (!Object.hasOwn(b.patch, "size") && k.dsz) k.size = k.dsz; delete k.dsz; }
      if (was && !k.hidden && k.shiny && k.kind === "wild") say(t, `✨ Появился шайни: ${k.name}!`, false, {kind: "shiny", shiny: true});
      if (foe(k) && hp0 > 0 && k.hp <= 0) fainted(t, k);
      else if (foe(k) && hp0 <= 0 && k.hp > 0) delete k.paid;
    },
    remove(t, seat, b) {
      own(t, seat, b.id);
      endTurnIfGone(t, b.id);
      loose(t, b.id);                                      // тренера убрали — спутники остаются на месте
      delete t.tokens[b.id];
    },
    /* to — фишка тренера; пусто — отвязать. Игрок привязывает своего покемона к своему тренеру, мастер — любого */
    attach(t, seat, b) {
      const k = token(t, b.id), gm = seat.no === 0;
      if (!gm && k.hidden) throw new Fail(404, "no-token");
      if (!b.to) {
        const carrier = k.on && t.tokens[k.on];            // отвязать может и тот, к кому привязали
        if (!gm && k.owner !== seat.no && carrier?.owner !== seat.no) throw new Fail(403, "not-yours");
        delete k.on;
        return;
      }
      own(t, seat, b.id);
      const to = own(t, seat, b.to);
      if (!["mon", "wild"].includes(k.kind) || to.kind !== "trainer") throw new Fail(400, "bad-request");
      if (k.size < 1) { k.x = to.x; k.y = to.y; } else [k.x, k.y] = beside(t, k, to);
      k.on = to.id;
      k.jump = (k.jump || 0) + 1;                          // перепрыгнул к тренеру: это не ход, следа нет
    },
    init(t, seat, b) {                                 // значение инициативы; null — убрать из боя
      const k = own(t, seat, b.id);
      if (b.value === null) { endTurnIfGone(t, k.id); k.init = null; }
      else k.init = int(b.value, -50, 99, 0);
    },
    combat(t, seat, b) {
      /* свой ход игрок может закончить сам, остальным ходом боя управляет мастер */
      const mine = t.combat.on && b.step === "next" && t.tokens[t.combat.turn]?.owner === seat.no;
      if (!mine) gmOnly(seat);
      const rest = order(t), i = rest.findIndex(k => k.id === t.combat.turn);
      if (b.step === "start") {
        if (!rest.length) throw new Fail(409, "nobody");
        const first = rest.find(k => !foe(k) || k.hp > 0) || rest[0];
        t.combat = {on: true, round: 1, turn: first.id};
        for (const k of Object.values(t.tokens)) { delete k.done; delete k.spent; delete k.multi; }
        t.pending = {};
        say(t, "Бой начался. Раунд 1");
        startOfTurn(t, first);
      } else if (b.step === "next" || b.step === "prev") {
        if (!t.combat.on || !rest.length) throw new Fail(409, "no-combat");
        const step = b.step === "next" ? 1 : -1;
        if (step > 0) endOfTurn(t, rest[i]);
        /* поверженные противники ходов не получают; у игроков в 0 HP ход остаётся */
        const out = k => foe(k) && k.hp <= 0;
        let next = i, round = t.combat.round;
        for (let tries = 0; tries < rest.length; tries++) {
          next += step;
          if (next >= rest.length) { next = 0; round++; }
          if (next < 0) { if (round === 1) return; next = rest.length - 1; round--; }
          if (!out(rest[next])) break;
        }
        if (round > t.combat.round) say(t, "Раунд " + round);
        t.combat.round = round;
        t.combat.turn = rest[next].id;
        t.pending = {};
        if (b.step === "next") startOfTurn(t, t.tokens[t.combat.turn]);
      } else if (b.step === "end") {
        t.combat = {on: false, round: 0, turn: ""};
        t.acted = {}; t.fought = {};
        for (const k of Object.values(t.tokens)) { k.init = null; delete k.spent; delete k.multi; for (const y of k.buffs || []) k.ac = Math.max(0, k.ac - y.ac); delete k.buffs; }
        for (const k of Object.values(t.tokens)) if (k.dyn) dynOff(t, k, `${k.name}: бой окончен, ${k.dyn === "g" ? "Gigantamax" : "Dynamax"} спадает`);
        t.hits = {}; t.last = {};
        t.pending = {};
        say(t, "Бой окончен");
      } else throw new Fail(400, "bad-request");
    },
    /* добавка к уже брошенному: боевая кость к атаке или урону. Сколько костей осталось, считает лист тренера */
    boost(t, seat, b) {
      const actor = own(t, seat, b.id), last = t.last?.[actor.id], sides = int(b.die, 4, 12, 6), value = int(b.value, 1, sides, 1), label = text(b.label, 50) || "Добавка";
      if (!last || last.seat !== seat.no || Date.now() - last.at > 180000) throw new Fail(409, "too-late");
      if (b.kind === "atk") {
        const m = {...last.move, atk: last.move.atk + value}, hits = last.missed.filter(id => t.tokens[id] && lands(m.natural, m.atk, t.tokens[id]));
        say(t, `${actor.name}: ${label} +${value} к атаке — ${hits.length ? "теперь попадание" : "всё равно мимо"}`, actor.hidden);
        if (!hits.length) return {hit: 0, crit: false};
        last.missed = last.missed.filter(id => !hits.includes(id));
        (t.pending ||= {})[actor.id] = {seat: seat.no, hits, move: m, more: 0};
        return {hit: hits.length, crit: m.natural === 20};
      }
      if (b.kind === "dmg") {
        const targets = last.dealt.map(id => t.tokens[id]).filter(k => k && (seat.no === 0 || !k.hidden));
        if (!targets.length) throw new Fail(409, "no-attack");
        const m = {...last.move, mode: "auto", flat: 0, times: 1, effects: [], abilities: [], dc: 0, onSave: "none"};
        const lines = resolve(t, actor, m, targets, [[sides, value]], 0);
        moveEntry(t, seat, actor, {title: `${actor.name}: ${label} к урону`, total: value, chips: [[value, false]], note: `d${sides}`}, lines);
        return;
      }
      throw new Fail(400, "bad-request");
    },
    /* реакция тренера на уже случившееся попадание. Стол откатывает цель и пересчитывает удар с новыми числами,
       а если реакция ничего не меняет, отказывает — тогда очки в листе не тратятся */
    react(t, seat, b) {
      const kind = text(b.kind, 12), k = token(t, b.id), n = int(b.n, 1, 30, 1), label = text(b.label, 60) || "Реакция тренера";
      const rec = t.hits?.[k.id];
      if (!rec || Date.now() - rec.at > 180000) throw new Fail(409, "too-late");
      const actor = t.tokens[rec.actor];
      if (!actor) throw new Fail(409, "too-late");
      if (kind === "notthis") own(t, seat, actor.id); else own(t, seat, k.id);
      if (k.hp !== rec.after.hp || k.temp !== rec.after.temp) throw new Fail(409, "too-late");     // с тех пор цели что-то уже сделали
      const m = {...rec.move}, opt = {}, before = rec.after.hp + rec.after.temp;
      const hitNow = (mm, o) => lands(mm.natural, mm.atk, o?.acBonus ? {ac: k.ac + o.acBonus} : k);
      if (kind === "sabotage") {
        if (m.mode !== "attack" || m.nomiss || m.natural === 20 || !hitNow(m, null)) throw new Fail(409, "no-effect");
        m.atk -= n; if (hitNow(m, null)) throw new Fail(409, "no-effect");
      } else if (kind === "defense") {
        if (m.mode === "attack") { opt.acBonus = n; if (m.nomiss || m.natural === 20 || hitNow(m, opt)) throw new Fail(409, "no-effect"); }
        else if (m.mode === "save" && rec.save && rec.save.total < m.dc) { opt.saveBonus = n; opt.save = rec.save; if (rec.save.total + n < m.dc) throw new Fail(409, "no-effect"); }
        else throw new Fail(409, "no-effect");
      } else if (kind === "dodge") {
        if (before <= 0 || (m.type && Object.hasOwn(k.def, m.type) ? k.def[m.type] : 1) === 0) throw new Fail(409, "no-effect");
        opt.resist = 1; if (rec.save) opt.save = rec.save;
      } else if (kind === "notthis") {
        if (!rec.save || rec.save.total >= m.dc + n || rec.save.total < m.dc) throw new Fail(409, "no-effect");
        m.dc += n; opt.save = rec.save;
      } else throw new Fail(400, "bad-request");
      const wasFoeDown = foe(k) && k.hp <= 0;
      Object.assign(k, {hp: rec.snap.hp, temp: rec.snap.temp, status: rec.snap.status, cond: [...rec.snap.cond]});
      if (foe(k) && k.hp > 0 && wasFoeDown) delete k.paid;
      const lines = resolve(t, actor, m, [k], rec.rolled, rec.extra, opt);
      moveEntry(t, seat, k, {title: `${k.name}: ${label}`, note: kind === "notthis" ? `Сл +${n}` : kind === "defense" ? `+${n}` : kind === "sabotage" ? `−${n}` : "ступенью лучше"}, lines);
    },
    /* лечение без приёма: лакомство, зелье, добавка тактика. Сколько осталось, считает лист */
    heal(t, seat, b) {
      const [k] = aimedAt(t, seat, [b.target]);
      if (!k) throw new Fail(404, "no-token");
      const rolled = cleanDice(b.dice), flat = int(b.flat, -50, 200, 0), amount = Math.max(0, rolled.reduce((sum, d) => sum + d[1], 0) + flat), was = k.hp;
      if (k.hp <= 0 && !b.revive) throw new Fail(409, "fainted");
      k.hp = Math.min(k.max, k.hp + amount);
      const actor = typeof b.id === "string" && Object.hasOwn(t.tokens, b.id) ? t.tokens[b.id] : null;
      logLine(t, seat, {title: `${actor ? actor.name + ": " : ""}${text(b.label, 60) || "Лечение"}`, total: amount, chips: rolled.map(d => [d[1], false]), note: flat ? sign(flat) : "", token: actor?.id});
      const line = t.log[t.log.length - 1];
      line.lines = [{t: `${k.name}: +${k.hp - was} HP`, gm: k.hidden}];
      if (actor?.hidden) line.gm = true;
    },
    /* временные бонусы союзникам до начала хода указанной фишки: Группа поддержки, Дух */
    buff(t, seat, b) {
      const until = own(t, seat, b.until), src = text(b.src, 30) || "Бонус", atk = int(b.atk, 0, 10, 0), dmg = int(b.dmg, 0, 10, 0), ac = int(b.ac, 0, 10, 0);
      if (!atk && !dmg && !ac) throw new Fail(400, "bad-request");
      const who = aimedAt(t, seat, b.targets).filter(k => !foe(k));
      for (const k of who) {
        for (const old of (k.buffs || []).filter(x => x.src === src)) k.ac = Math.max(0, k.ac - old.ac);
        k.buffs = (k.buffs || []).filter(x => x.src !== src).concat({src, atk, dmg, ac, until: until.id}).slice(0, 6);
        k.ac = int(k.ac + ac, 0, 99, k.ac);
      }
      say(t, `${until.name}: ${src} — ${[atk && `+${atk} к атаке`, dmg && `+${dmg} к урону`, ac && `+${ac} к КД`].filter(Boolean).join(", ")} (${who.length} союзн.) до начала следующего хода`, until.hidden);
    },
    /* потратить ресурс хода без приёма (Dash, Disengage, Dodge…); вернуть его может только мастер */
    spend(t, seat, b) {
      const k = own(t, seat, b.id), key = COSTS.includes(b.key) ? b.key : "";
      if (!key) throw new Fail(400, "bad-request");
      if (b.value === false) { gmOnly(seat); if (k.spent) delete k.spent[key]; delete k.multi; return; }
      pay(t, seat, k, key);
    },
    roll(t, seat, b) {
      /* бросок за скрытую фишку не должен выдавать её игрокам */
      const k = typeof b.token === "string" && Object.hasOwn(t.tokens, b.token) ? t.tokens[b.token] : null;
      logLine(t, seat, b);
      const line = t.log[t.log.length - 1];
      if (b.sheet === true) line.sheet = true;
      if (seat.no === 0 && (b.secret === true || (k && k.hidden))) line.gm = true;     // secret — бросок случайной встречи
    },
    /* рисование на карте: у каждого штрих в клетках карты; мастер стирает любые, игрок — свои */
    draw(t, seat, b) {
      const s = b.stroke, ink = t.ink ||= [];
      if (!isObject(s) || !["pen", "line", "arrow", "circle", "rect"].includes(s.kind) || !/^#[0-9a-fA-F]{6}$/.test(String(s.color))) throw new Fail(400, "bad-request");
      const g = t.grid || {cols: 24, rows: 16}, lim = (v, max) => Math.round(Math.max(-1, Math.min(max + 1, Number(v) || 0)) * 100) / 100;
      const pts = (Array.isArray(s.pts) ? s.pts : []).slice(0, s.kind === "pen" ? 80 : 2).filter(p => Array.isArray(p) && p.length === 2).map(p => [lim(p[0], g.cols || 24), lim(p[1], g.rows || 16)]);
      if (pts.length < (s.kind === "pen" ? 1 : 2)) throw new Fail(400, "bad-request");
      if (ink.length >= 200 || ink.reduce((n, x) => n + x.pts.length, 0) + pts.length > 4000) throw new Fail(507, "too-much-ink");
      ink.push({id: ++t.serial, seat: seat.no, kind: s.kind, color: String(s.color).toLowerCase(), w: int(s.w, 1, 3, 2), pts});
    },
    erase(t, seat, b) {
      const ink = t.ink || [], i = ink.findIndex(x => x.id === b.id);
      if (i < 0) throw new Fail(404, "no-stroke");
      if (seat.no !== 0 && ink[i].seat !== seat.no) throw new Fail(403, "not-yours");
      ink.splice(i, 1);
    },
    undraw(t, seat) {
      const ink = t.ink || [];
      for (let i = ink.length - 1; i >= 0; i--) if (ink[i].seat === seat.no) { ink.splice(i, 1); return; }
    },
    clearink(t, seat, b) {
      /* мастер может убрать всё; остальные — только свои штрихи */
      t.ink = (t.ink || []).filter(x => seat.no === 0 && b.all === true ? false : x.seat !== seat.no);
    },
    /* мастер сам решает, что игрок поймал дикого покемона: тот уходит с карты в лист игрока (или самого мастера) */
    give(t, seat, b) {
      gmOnly(seat);
      const k = token(t, b.id), to = int(b.to, 0, 999, -1), who = t.seats.find(s => s.no === to);
      if (k.kind !== "wild" || !isObject(k.mon)) throw new Fail(400, "bad-request");
      if (!who) throw new Fail(404, "no-seat");
      const trainer = Object.values(t.tokens).find(x => x.kind === "trainer" && x.owner === to && x.ref);
      if (!trainer) throw new Fail(409, "no-trainer");              // чей лист получит покемона, стол узнаёт по фишке тренера
      endTurnIfGone(t, k.id);
      loose(t, k.id);
      delete t.tokens[k.id];
      t.caught = [...(t.caught || []), {seat: to, who: who.name, name: k.name}].slice(-100);
      grant(t, {seat: to, sid: trainer.ref.sid, mon: {...k.mon, shiny: !!k.shiny}, hp: k.hp, status: k.status, title: `Пойман ${k.name}`});
      say(t, `${k.name} пойман: ${who.name}`);
    },
    /* встреча одной кнопкой: противники открываются, всем без инициативы она кидается, бой начинается */
    fight(t, seat) {
      gmOnly(seat);
      const all = Object.values(t.tokens), foes = all.filter(k => k.owner === 0 && k.kind === "wild" && k.hp > 0);
      if (!foes.length) throw new Fail(409, "nobody");
      for (const k of foes) if (k.hidden) OPS.edit(t, seat, {id: k.id, patch: {hidden: false}});
      for (const k of [...all.filter(k => !foe(k) && !k.hidden), ...foes]) if (k.init === null) rollInit(t, seat, k);
      if (!t.combat.on) OPS.combat(t, seat, {step: "start"});
    },
    use: useMove,
    dmg: dealDamage,
    catch: throwBall,
    /* музыка стола: ставит мастер, слышат все. Хранятся только номера ролика и плейлиста YouTube */
    music(t, seat, b) {
      gmOnly(seat);
      const m = t.music, id = v => typeof v === "string" && /^[\w-]{6,80}$/.test(v) ? v : "";
      if (b.do === "play") {
        const video = id(b.video), list = id(b.list);
        if (!video && !list) throw new Fail(400, "bad-request");
        t.music = {n: ++t.serial, video, list, title: text(b.title, 60), playing: true, since: Date.now(), pos: 0};
      } else if (b.do === "pause" && m?.playing) {
        m.pos += (Date.now() - m.since) / 1000;
        m.playing = false;
      } else if (b.do === "resume" && m && !m.playing) {
        m.since = Date.now();
        m.playing = true;
      } else if (b.do === "sync" && m) {
        /* мастер сообщает, на каком месте он слушает; остальные подтягиваются к нему */
        const pos = Number(b.pos);
        if (Number.isFinite(pos) && pos >= 0 && pos < 86400) { m.pos = Math.round(pos * 10) / 10; m.since = Date.now(); }
        if (id(b.vid)) m.vid = id(b.vid);
        if (Number.isInteger(b.idx) && b.idx >= 0 && b.idx < 1000) m.idx = b.idx;
      } else if (b.do === "stop") delete t.music;
    },
    /* смена сцены одним запросом: иначе десятки мелких упираются в ограничение частоты, особенно когда все сидят за одним Wi-Fi */
    batch(t, seat, b) {
      gmOnly(seat);
      if (!Array.isArray(b.ops) || b.ops.length > 60) throw new Fail(400, "bad-request");
      let failed = "";
      for (const x of b.ops) {
        if (!isObject(x) || !["combat", "remove", "move", "add", "grid", "edit"].includes(x.op)) throw new Fail(400, "bad-request");
        try { OPS[x.op](t, seat, x); }
        catch (e) { if (!(e instanceof Fail)) throw e; failed = failed || e.code || e.message; }
      }
      return {failed};
    },
    story(t, seat, b) {                                   // где в приключении мы сейчас; хранится только для мастера
      gmOnly(seat);
      if (b.story === null) { delete t.story; return; }
      if (!isObject(b.story)) throw new Fail(400, "bad-request");
      checkShape(b.story);
      if (Buffer.byteLength(JSON.stringify(b.story)) > 4000) throw new Fail(413, "too-big");
      t.story = b.story;
    },
    show(t, seat, b) {                                    // текст, который читают вслух, — на экраны игроков
      gmOnly(seat);
      const paras = lines_(b.paras, 8, 1200);
      if (!paras.length) { delete t.show; return; }
      t.show = {n: ++t.serial, title: text(b.title, 80), paras};
    },
    grant(t, seat, b) {
      gmOnly(seat);
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 10).filter(isObject)
        .map(i => ({id: slug(i.id), name: text(i.name, 60), q: int(i.q, 1, 99, 1)})).filter(i => i.id || i.name);
      const g = {seat: int(b.to, 0, 999, -1) || -1, money: int(b.money, 0, 100000, 0), items, level: int(b.level, 0, 20, 0), heal: b.heal === true, title: text(b.title, 80)};
      if (g.seat > 0 && !t.seats.some(s => s.no === g.seat)) throw new Fail(404, "no-seat");
      if (!g.money && !g.items.length && !g.level && !g.heal) throw new Fail(400, "bad-request");
      grant(t, g);
      say(t, `${g.seat > 0 ? charName(t, g.seat) + ": " : ""}${g.title || "награда от мастера"}`);
      /* враги не лечатся Покецентром, а свои фишки обновятся из листов */
    },
    /* личное сообщение одному игроку: видит только он и мастер (сны, подсказки, улики) */
    whisper(t, seat, b) {
      gmOnly(seat);
      const to = int(b.to, 1, 999, 0), paras = lines_(b.paras, 8, 1200);
      if (!to || !t.seats.some(s => s.no === to)) throw new Fail(404, "no-seat");
      if (!paras.length) throw new Fail(400, "bad-request");
      grant(t, {seat: to, title: text(b.title, 80), paras});
    },
    /* награда мастера вручную: бой с тренером, сюжет. Получатели — выбранные покемоны, иначе участники боя, иначе все на столе */
    award(t, seat, b) {
      gmOnly(seat);
      const xp = int(b.amount, 0, 1e6, 0);
      if (!xp) throw new Fail(400, "bad-request");
      let who = (Array.isArray(b.ids) ? b.ids : []).slice(0, 60).map(id => typeof id === "string" && Object.hasOwn(t.tokens, id) ? t.tokens[id] : null).filter(k => k && ally(k));
      if (!who.length) who = actors(t);
      if (!who.length) who = Object.values(t.tokens).filter(k => ally(k) && k.hp > 0);
      if (!award(t, who, xp, text(b.title, 60) || "награда мастера", b.mode ? b.mode === "full" : !!t.xpFull, false)) throw new Fail(409, "nobody");
    },
    xpmode(t, seat, b) { gmOnly(seat); t.xpFull = b.full === true; },
    shop(t, seat, b) { gmOnly(seat); t.shop = b.open === true; if (t.shop) say(t, "Покемарт открыт"); },
    check(t, seat, b) {
      gmOnly(seat);
      if (b.open !== true) { delete t.check; return; }
      const skill = typeof b.skill === "string" && /^[a-z ]{2,30}$/.test(b.skill) ? b.skill : "";
      if (!skill) throw new Fail(400, "bad-request");
      const tries = int(b.tries, 0, 20, 0);                // 0 — сколько угодно; замок даёт всего две попытки на всех
      t.check = {n: ++t.serial, skill, dc: int(b.dc, 1, 40, 10), title: text(b.title, 80), advMon: b.advMon === true, tries, left: tries, broken: text(b.broken, 60)};
    },
    checkroll(t, seat, b) {
      if (!t.check || t.check.n !== b.n) throw new Fail(409, "no-check");
      const total = int(b.total, -50, 99, 0), ok = total >= t.check.dc;
      logLine(t, seat, {title: `${text(b.name, 40) || seat.name}: ${t.check.title}`, total, chips: b.chips, note: text(b.note, 100)});
      t.log[t.log.length - 1].lines = [{t: ok ? "успех" : "провал", gm: false}];
      const {tries, title, broken} = t.check;
      if (tries) {                                         // попытки общие: успех или последний провал закрывают проверку
        t.check.left--;
        if (ok || t.check.left <= 0) { delete t.check; say(t, ok ? `${title}: получилось` : `${title}: ${broken || "попытки кончились"}`); }
      }
      return {ok};
    },
    grid(t, seat, b) {
      gmOnly(seat);
      const g = t.grid;
      t.grid = {size: Number.isFinite(b.size) ? Math.min(400, Math.max(16, Math.round(b.size * 100) / 100)) : g.size, ox: int(b.ox, -400, 400, g.ox), oy: int(b.oy, -400, 400, g.oy),
        cols: int(b.cols, 5, 200, g.cols), rows: int(b.rows, 5, 200, g.rows), show: typeof b.show === "boolean" ? b.show : g.show};
    },
    /* игрок сообщает мастеру, кто за него играет: тренеры, ссылка «только просмотр» и состав. Мастер открывает листы из вкладки «Игроки» */
    roster(t, seat, b) {
      if (!Array.isArray(b.sheets)) throw new Fail(400, "bad-request");
      seat.roster = b.sheets.filter(isObject).slice(0, 6).map(x => ({
        sid: text(x.sid, 60), name: text(x.name, 60), level: int(x.level, 1, 99, 1),
        view: typeof x.view === "string" && /^[A-Za-z0-9_-]{22}$/.test(x.view) ? x.view : "",
        team: (Array.isArray(x.team) ? x.team : []).filter(isObject).slice(0, 30).map(p => ({
          pid: text(p.pid, 60), sp: slug(p.sp), name: text(p.name, 60), level: int(p.level, 1, 99, 1),
          hp: int(p.hp, 0, 99999, 0), max: int(p.max, 0, 99999, 0), shiny: !!p.shiny,
          status: Object.hasOwn(STATUS, p.status) ? p.status : "", mega: FIELDS.mega(p.mega), dyn: FIELDS.dyn(p.dyn),
        })),
      }));
      seat.rosterAt = Date.now();
    },
    dynturns(t, seat, b) { gmOnly(seat); t.dynTurns = int(b.turns, 0, 20, 3); },
    odds(t, seat, b) { gmOnly(seat); t.odds = int(b.odds, 0, 100000, t.odds); t.oddsSet = true; },
    nomap(t, seat) {
      gmOnly(seat);
      if (!t.map) return;
      mapBytes -= t.map.size;
      t.map = null;
      fs.rmSync(mapFile(t.code), {force: true});
    },
  };

  function newTable(body, hash) {
    if (list.size >= LIMIT.tables) throw new Fail(507, "server-full");
    if ([...list.values()].filter(t => t.seats[0].hash === hash).length >= LIMIT.ownerTables) throw new Fail(507, "too-many-tables");
    let code = "";
    do { code = ""; for (let i = 0; i < 6; i++) code += CODE_ABC[crypto.randomInt(CODE_ABC.length)]; } while (list.has(code));
    const t = {code, name: text(body && body.name, 60) || "Стол", rev: 1, upd: Date.now(), serial: 0, odds: 100,
      seats: [{hash, no: 0, name: "Мастер"}], tokens: {}, log: [], map: null,
      grid: {size: 70, ox: 0, oy: 0, cols: 30, rows: 20, show: true}, combat: {on: false, round: 0, turn: ""}};
    save(t);
    list.set(code, t);
    return view(t, t.seats[0]);
  }
  /* чужой код и несуществующий стол неотличимы; перебор кодов ограничен */
  function find(code, ip) {
    const t = list.get(code);
    if (t) return t;
    guard("miss", ip);
    guard("missGlobal");
    throw new Fail(404, "no-table");
  }
  function seated(t, hash) {
    const seat = t.seats.find(s => s.hash === hash);
    if (!seat) throw new Fail(403, "not-seated");
    return seat;
  }

  async function route(req, res, ip, code, step, query) {
    const {hash} = auth(req), method = req.method;
    if (method !== "GET") guard(step === "/trace" ? "trace" : "table", ip);
    if (!code) {
      if (method === "POST") { guard("trade", ip); return newTable(await readJson(req, 500), hash); }
      if (method === "GET") return {tables: [...list.values()].filter(t => t.seats.some(s => s.hash === hash))
        .map(t => ({code: t.code, name: t.name, gm: t.seats[0].hash === hash, upd: t.upd}))};
      throw new Fail(405, "method");
    }
    if (!CODE_RE.test(code)) throw new Fail(404, "no-table");

    if (step === "/join" && method === "POST") {
      const body = await readJson(req, 500), t = find(code, ip), name = text(body && body.name, 30).trim() || "Игрок";
      let seat = t.seats.find(s => s.hash === hash);
      if (!seat) {
        if (t.seats.length > LIMIT.seats) throw new Fail(507, "table-full");
        seat = {hash, no: Math.max(...t.seats.map(s => s.no)) + 1, name};
        t.seats.push(seat);
        changed(t);
      } else if (seat.no && seat.name !== name && body && body.name) {
        seat.name = name;
        changed(t);
      }
      return view(t, seat);
    }
    const t = find(code, ip);
    if (!step && method === "GET") {
      const seat = seated(t, hash), rev = Number(query.get("rev"));
      return rev === t.rev ? wait(req, res, code, hash, rev) : view(t, seat);
    }
    if (!step && method === "DELETE") { gmOnly(seated(t, hash)); drop(t); return {ok: true}; }
    if (step === "/map") {
      const seat = seated(t, hash);
      if (method === "GET") {
        if (!t.map) throw new Fail(404, "no-map");
        return {rev: t.map.rev, data: fs.readFileSync(mapFile(code), "utf8")};
      }
      if (method !== "PUT") throw new Fail(405, "method");
      gmOnly(seat);
      const body = await readJson(req, LIMIT.map);
      if (!isObject(body) || typeof body.data !== "string" || !IMG_RE.test(body.data)) throw new Fail(400, "not-an-image");
      if (!list.has(code)) throw new Fail(404, "no-table");
      const size = body.data.length, grow = size - (t.map ? t.map.size : 0);
      if (mapBytes + grow > LIMIT.maps) throw new Fail(507, "server-full");
      writeFile(mapFile(code), body.data);
      mapBytes += grow;
      t.map = {rev: t.rev + 1, size, w: int(body.w, 1, 10000, 1000), h: int(body.h, 1, 10000, 1000)};
      return changed(t);
    }
    if (step === "/op" && method === "POST") {
      const body = await readJson(req, LIMIT.avatar + LIMIT.mon + 4096);
      if (!list.has(code)) throw new Fail(404, "no-table");
      const seat = seated(t, hash);
      if (!isObject(body) || typeof body.op !== "string" || !Object.hasOwn(OPS, body.op)) throw new Fail(400, "bad-request");
      const out = OPS[body.op](t, seat, body);
      if (body.op === "move") LIVE.get(code)?.delete(body.id);
      return {...changed(t), ...out};
    }
    if (step === "/trace" && method === "POST") {
      const body = await readJson(req, 500);
      if (!list.has(code)) throw new Fail(404, "no-table");
      if (!isObject(body)) throw new Fail(400, "bad-request");
      return trace(t, seated(t, hash), body);
    }
    throw new Fail(405, "method");
  }
  return {route, count: () => list.size};
};
