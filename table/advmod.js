/* ---------- свои модули приключений ----------
 * Мастер загружает файл .json (format: "pokednd-adventure"): главы, тексты, сцены, проверки, выдачи, встречи.
 * Это только данные: кода в модуле нет, всё, что в нём написано, проверяется и показывается как текст.
 * Модуль хранится в браузере мастера. На сервере стола лежит лишь «где мы сейчас» (id модуля и отметки). */
const ADV_KEY = "poke5e-table-adventures", ADV_RAW = "poke5e-table-adventures-raw", MASTER_MAX = 60e6, ADV_MAX = 2500e3, IMG_MAX = 1500e3;
const OAK_PLACES = Object.entries(MAPS).map(([id, m]) => [id, m.title]);       // карты «Посылки Оака» запоминаем до загрузки чужих
const MAP_STYLES = ["floor", "arena", "water", "grass", "sand"];
let ADV_CACHE = null;
function advAll() {
  if (!ADV_CACHE) {
    try { ADV_CACHE = JSON.parse(localStorage.getItem(ADV_KEY)) || {}; } catch { ADV_CACHE = {}; }
    for (const m of Object.values(ADV_CACHE)) advMaps(m);
  }
  return ADV_CACHE;
}
function advMaps(m) { for (const [id, spec] of Object.entries(m.maps || {})) MAPS[id] = spec; }
function advSave() {
  try { localStorage.setItem(ADV_KEY, JSON.stringify(ADV_CACHE)); return true; } catch { return false; }
}
/* какое приключение идёт сейчас: «Оак» встроен, остальные — из браузера мастера */
const advId = () => tb?.view?.story?.id || "oak";
const advMissing = () => advId() !== "oak" && !advAll()[advId()];
const adv = () => advId() === "oak" ? OAK : advAll()[advId()] || OAK;
const places = () => advId() === "oak" ? OAK_PLACES : Object.entries(adv().maps || {}).map(([id, m]) => [id, m.title]);
const tablesOf = () => adv().tables || {grass:OAK.grass, forest:OAK.forest};
const tableOf = kind => tablesOf()[kind];
const encounterKinds = c => (Array.isArray(c.encounters) ? c.encounters : Object.keys(tablesOf())).filter(k => tablesOf()[k]);
function saveJson(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type:"application/json"}));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- проверка модуля ---------- */
const slugId = v => String(v ?? "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const txt = (v, max = 2000) => typeof v === "string" ? v.slice(0, max) : "";
const txtList = (v, n, max) => (Array.isArray(v) ? v : []).map(x => txt(x, max).trim()).filter(Boolean).slice(0, n);
const intIn = (v, lo, hi, d) => Number.isFinite(+v) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, Math.round(+v))) : d;
const SAFE_GIVE = ["heal", "shop"];
function checkAdventure(raw) {
  const errors = [], warns = [];
  const bad = (where, msg) => { if (errors.length < 40) errors.push(`${where}: ${msg}`); };
  const warn = (where, msg) => { if (warns.length < 20) warns.push(`${where}: ${msg}`); };
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.format !== "pokednd-adventure") return {errors:['Это не модуль приключения: в файле нет поля "format": "pokednd-adventure".'], warns};
  const id = slugId(raw.id), name = txt(raw.name, 80).trim();
  if (!id) bad("id", "нужен короткий латинский идентификатор, например \"pasio\"");
  if (/^__|^(constructor|prototype)$/.test(id)) bad("id", "этот идентификатор зарезервирован");
  if (id === "oak") bad("id", "идентификатор «oak» занят встроенным приключением");
  if (!name) bad("name", "нужно название");
  /* карты: свои получают префикс id модуля, чтобы не пересекаться с чужими */
  const maps = {}, mapRef = {}, images = {};
  for (const [key, m] of Object.entries(raw.maps && typeof raw.maps === "object" ? raw.maps : {}).slice(0, 40)) {
    const k = slugId(key);
    if (!k || !m || typeof m !== "object") { bad(`maps.${key}`, "нужна карта вида {title, cols, rows, style}"); continue; }
    const full = `${id}-${k}`;
    if (!MAP_STYLES.includes(m.style)) bad(`maps.${key}`, `style должен быть одним из: ${MAP_STYLES.join(", ")}`);
    maps[full] = {title:txt(m.title, 60).trim() || k, cols:intIn(m.cols, 8, 60, 24), rows:intIn(m.rows, 8, 60, 16), style:MAP_STYLES.includes(m.style) ? m.style : "floor",
      color:/^#[0-9a-f]{6}$/i.test(m.color || "") ? m.color : "", night:m.night === true, label:txt(m.label, 40)};
    mapRef[k] = full;
    /* картинка локации лежит в модуле как data-URL; в сам модуль она не попадает, её кладут в хранилище картинок стола */
    if (m.image !== undefined) {
      if (typeof m.image === "string" && safeImg(m.image) && m.image.length <= IMG_MAX) images[full] = m.image;
      else warn(`maps.${key}`, `image пропущена: нужен data:image/png, jpeg или webp в base64, не больше ${Math.round(IMG_MAX / 1000)} КБ`);
    }
  }
  const mapOf = (where, v, optional) => {
    if (v === undefined || v === null) { if (!optional) bad(where, "не указана карта"); return ""; }
    const k = slugId(v);
    if (mapRef[k]) return mapRef[k];
    if (has(MAPS, v) && OAK_PLACES.some(([m]) => m === v)) return v;
    bad(where, `карта «${v}» не описана в maps и не встроена`);
    return "";
  };
  const at = (where, a, mapName) => {
    const s = maps[mapName] || (mapName && has(MAPS, mapName) ? MAPS[mapName] : null);
    if (!Array.isArray(a) || a.length !== 2 || !a.every(Number.isFinite)) { bad(where, "at — это пара клеток [x, y]"); return [0, 0]; }
    const x = Math.round(a[0]), y = Math.round(a[1]);
    if (s && (x < 0 || y < 0 || x >= s.cols || y >= s.rows)) warn(where, `клетка [${x}, ${y}] за краем карты ${s.cols}×${s.rows}`);
    return [x, y];
  };
  const tokens = (where, list, mapName) => (Array.isArray(list) ? list : []).slice(0, 24).map((d, i) => {
    const w = `${where}.tokens[${i}]`;
    if (!d || typeof d !== "object") { bad(w, "нужен объект"); return null; }
    if (d.npc !== undefined) {
      const n = txt(d.npc, 60).trim();
      if (!n) bad(w, "у персонажа нет имени");
      return {npc:n, hp:intIn(d.hp, 1, 999, 10), ac:intIn(d.ac, 1, 40, 10), init:intIn(d.init, -10, 20, 0), size:intIn(d.size, 1, 4, 1), at:at(w, d.at, mapName), show:d.show === true};
    }
    if (!has(DATA.species, d.mon)) { bad(w, `нет покемона «${d.mon}» (нужен id как в poke5e, например "lucario")`); return null; }
    const out = {mon:d.mon, name:txt(d.name, 60).trim(), of:txt(d.of, 40).trim(), level:intIn(d.level, 1, 20, DATA.species[d.mon].ml), at:at(w, d.at, mapName), show:d.show === true};
    if (d.hp) out.hp = intIn(d.hp, 1, 2000, 0);
    if (d.ac) out.ac = intIn(d.ac, 1, 40, 0);
    if (["male", "female", "none"].includes(d.gender)) out.gender = d.gender;
    if (has(NATURES, d.nature)) out.nature = d.nature;
    if (d.mega !== undefined && d.mega !== "") {
      if ((MEGAS[d.mon] || []).some(f => f.k === d.mega)) out.mega = d.mega;
      else bad(w, `у «${d.mon}» нет мега-формы «${d.mega}» (ключи: ${(MEGAS[d.mon] || []).map(f => f.k).join(", ") || "формы нет"})`);
    }
    if (Array.isArray(d.stats) && d.stats.length === 6 && d.stats.every(Number.isFinite)) out.stats = d.stats.map(x => intIn(x, 1, 40, 10));
    if (Array.isArray(d.moves)) {
      out.moves = txtList(d.moves, 4, 60).filter(m => has(DATA.moves, m) || (bad(w, `нет приёма «${m}»`), false));
    }
    return out;
  }).filter(Boolean);
  const scene = (where, c, optional) => ({title:txt(c.title, 80), map:mapOf(`${where}.map`, c.map, optional), party:null, tokens:[]});
  const readList = (where, list) => (Array.isArray(list) ? list : []).slice(0, 12).map((r, i) => {
    const title = Array.isArray(r) ? txt(r[0], 80).trim() : "", paras = Array.isArray(r) ? txtList(r[1], 8, 1200) : [];
    if (!title || !paras.length) { bad(`${where}.read[${i}]`, 'нужен текст вида ["Заголовок", ["абзац", "абзац"]]'); return null; }
    return [title, paras];
  }).filter(Boolean);
  /* выдачи и действия главы */
  const itemsOf = (where, list) => (Array.isArray(list) ? list : []).slice(0, 10).map(i => {
    if (!i || typeof i !== "object") return null;
    const iid = slugId(i.id), nm = txt(i.name, 60).trim();
    if (iid && !has(DATA.items, iid) && !nm) { bad(where, `нет предмета «${i.id}»: укажите name для своего предмета`); return null; }
    if (!iid && !nm) return null;
    return {id:has(DATA.items, iid) ? iid : "", name:has(DATA.items, iid) ? "" : nm, q:intIn(i.q, 1, 99, 1)};
  }).filter(Boolean);
  const giveOf = (where, g, reads) => {
    if (typeof g === "string") {
      if (!SAFE_GIVE.includes(g)) bad(where, `готовые действия: ${SAFE_GIVE.join(", ")}; остальное опишите объектом`);
      return SAFE_GIVE.includes(g) ? g : null;
    }
    if (!g || typeof g !== "object") { bad(where, "нужна строка или объект"); return null; }
    const label = txt(g.label, 80).trim();
    if (!label) { bad(where, "у действия нет label (подпись кнопки)"); return null; }
    const out = {label};
    if (g.money) out.money = intIn(g.money, 0, 100000, 0);
    if (g.items) out.items = itemsOf(`${where}.items`, g.items);
    if (g.level) out.level = intIn(g.level, 1, 20, 1);
    if (g.heal === true) out.heal = true;
    if (g.shop === true) out.shop = true;
    if (g.show !== undefined) {
      if (Number.isInteger(g.show) && g.show >= 0 && g.show < reads) out.show = g.show;
      else if (g.show && typeof g.show === "object" && txt(g.show.title) && txtList(g.show.paras, 8, 1200).length) out.show = {title:txt(g.show.title, 80), paras:txtList(g.show.paras, 8, 1200)};
      else bad(`${where}.show`, "номер текста главы (read) или {title, paras}");
    }
    if (g.whisper) {
      const w = g.whisper, paras = txtList(w.paras, 8, 1200);
      if (!txt(w.title) || !paras.length) bad(`${where}.whisper`, "нужны title и paras");
      else out.whisper = {title:txt(w.title, 80), paras, to:w.to === "all" || !w.to ? "all" : intIn(w.to, 1, 9, 1)};
    }
    if (g.deal) {
      const d = g.deal, parts = txtList(d.parts, 8, 40), texts = txtList(d.texts, 8, 700);
      if (!txt(d.title) || !parts.length || (!txt(d.text) && texts.length !== parts.length)) bad(`${where}.deal`, "нужны title, parts и либо text (с меткой {part}), либо texts — по тексту на каждую часть");
      else out.deal = {title:txt(d.title, 80), parts, text:txt(d.text, 600), texts:texts.length === parts.length ? texts : [], tail:txt(d.tail, 600), items:d.items ? itemsOf(`${where}.deal.items`, d.items) : []};
    }
    if (g.marks) {
      const m = g.marks, area = Array.isArray(m.area) && m.area.length === 4 && m.area.every(Number.isFinite) ? m.area.map(Math.round) : null;
      if (!txt(m.name) || !area || area[2] < area[0] || area[3] < area[1]) bad(`${where}.marks`, "нужны name и area: [x1, y1, x2, y2] — прямоугольник клеток, где ставить метки");
      else out.marks = {name:txt(m.name, 40).trim(), count:intIn(m.count, 1, 12, 3), area, color:/^#[0-9a-f]{6}$/i.test(m.color || "") ? m.color : "#7a3fbf"};
    }
    if (g.clear) out.clear = txt(g.clear, 40).trim();
    if (!["money", "items", "level", "heal", "shop", "show", "whisper", "deal", "marks", "clear"].some(k => out[k] !== undefined)) bad(where, "действие ничего не делает");
    return out;
  };
  const chapters = [], seen = new Set();
  if (!Array.isArray(raw.chapters) || !raw.chapters.length) bad("chapters", "нужна хотя бы одна глава");
  const tables = {};
  for (const [key, t] of Object.entries(raw.tables && typeof raw.tables === "object" ? raw.tables : {}).slice(0, 8)) {
    const k = slugId(key), w = `tables.${key}`;
    if (!k || !t || !Array.isArray(t.rows) || !t.rows.length) { bad(w, "нужна таблица {name, map, step, rows}"); continue; }
    let prev = 0;
    const rows = t.rows.slice(0, 40).map((r, i) => {
      if (!Array.isArray(r) || !Number.isFinite(r[0]) || !txt(r[1]) || !Array.isArray(r[2])) { bad(`${w}.rows[${i}]`, "строка: [до_какого_числа, \"текст\", [[\"покемон\", сколько]], {особенности}]"); return null; }
      if (r[0] <= prev) bad(`${w}.rows[${i}]`, "числа d100 должны расти");
      prev = r[0];
      const group = r[2].slice(0, 8).filter(x => Array.isArray(x) && (has(DATA.species, x[0]) || (bad(`${w}.rows[${i}]`, `нет покемона «${x[0]}»`), false))).map(x => [x[0], intIn(x[1], 1, 8, 1)]);
      const sp = r[3] && typeof r[3] === "object" ? r[3] : {}, special = {};
      if (has(STATUS, sp.status)) special.status = sp.status;
      if (sp.noCatch === true) special.noCatch = true;
      if (sp.catchDc) special.catchDc = intIn(sp.catchDc, 1, 40, 11);
      if (sp.find && typeof sp.find === "object") special.find = {id:has(DATA.items, sp.find.id) ? sp.find.id : "", name:txt(sp.find.name, 60), label:txt(sp.find.label, 60) || txt(sp.find.name, 60) || "находка"};
      return [r[0], txt(r[1], 600), group, special];
    }).filter(Boolean);
    if (rows.length && rows[rows.length - 1][0] < 100) warn(w, "последняя строка кончается на числе меньше 100: на высокие броски встречи не будет");
    tables[k] = {name:txt(t.name, 60).trim() || k, map:mapOf(`${w}.map`, t.map, true), step:intIn(t.step, 1, 8, 3), rows};
  }
  for (const [i, c] of (Array.isArray(raw.chapters) ? raw.chapters : []).slice(0, 40).entries()) {
    const w = `chapters[${i}]`;
    if (!c || typeof c !== "object") { bad(w, "нужен объект"); continue; }
    const cid = slugId(c.id), title = txt(c.title, 100).trim();
    if (!cid) bad(w, "у главы нет id");
    else if (seen.has(cid)) bad(w, `id «${cid}» повторяется`);
    seen.add(cid);
    if (!title) bad(w, "у главы нет title");
    const ch = {id:cid, title, read:readList(w, c.read), notes:txtList(c.notes, 20, 900), checks:[], give:[]};
    for (const [j, x] of (Array.isArray(c.checks) ? c.checks : []).slice(0, 12).entries()) {
      const ww = `${w}.checks[${j}]`, skill = txt(x?.skill, 30).toLowerCase();
      if (!x || !(SKILLS.some(s => s[0] === skill) || AB.includes(skill))) { bad(ww, `навык «${x?.skill}» не знаю: acrobatics, athletics, perception, investigation… или str, dex, con, int, wis, cha`); continue; }
      ch.checks.push({skill, dc:intIn(x.dc, 1, 40, 10), title:txt(x.title, 80).trim() || skill, note:txt(x.note, 200), advMon:x.advMon === true, tries:intIn(x.tries, 0, 20, 0), broken:txt(x.broken, 60)});
    }
    /* испытание «успехи против провалов» и порог хитов босса: счётчики на панели мастера */
    ch.track = (Array.isArray(c.track) ? c.track : []).slice(0, 4).map((x, j) => {
      if (!x || typeof x !== "object" || !txt(x.title).trim()) { bad(`${w}.track[${j}]`, "нужен title"); return null; }
      return {id:slugId(x.id) || "t" + j, title:txt(x.title, 80).trim(), dc:intIn(x.dc, 1, 40, 15), need:intIn(x.need, 1, 10, 3), fail:intIn(x.fail, 1, 10, 3),
        note:txt(x.note, 300), onBad:txt(x.onBad, 300), won:txt(x.won, 300), lost:txt(x.lost, 300)};
    }).filter(Boolean);
    ch.watch = (Array.isArray(c.watch) ? c.watch : []).slice(0, 3).map((x, j) => {
      if (!x || typeof x !== "object" || !txt(x.token).trim()) { bad(`${w}.watch[${j}]`, "нужен token (начало имени фишки на карте)"); return null; }
      return {token:txt(x.token, 60).trim(), below:intIn(x.below, 0, 99999, 0), title:txt(x.title, 80).trim() || x.token, text:txt(x.text, 300)};
    }).filter(Boolean);
    if (c.encounters === true) ch.encounters = true;
    else if (Array.isArray(c.encounters)) {
      ch.encounters = c.encounters.map(slugId).filter(k => tables[k] || (bad(`${w}.encounters`, `нет таблицы «${k}» в tables`), false));
    }
    if (c.scenes !== undefined) {
      ch.scenes = (Array.isArray(c.scenes) ? c.scenes : []).slice(0, 8).map((sc, j) => {
        const ww = `${w}.scenes[${j}]`;
        if (!sc || typeof sc !== "object") { bad(ww, "нужен объект"); return null; }
        const out = scene(ww, sc);
        out.party = at(`${ww}.party`, sc.party, out.map);
        out.tokens = tokens(ww, sc.tokens, out.map);
        if (!out.title) out.title = `Сцена ${j + 1}`;
        return out;
      }).filter(Boolean);
      if (!ch.scenes.length) bad(w, "scenes пуст");
    } else if (c.map !== undefined) {
      ch.map = mapOf(`${w}.map`, c.map);
      ch.party = at(`${w}.party`, c.party, ch.map);
      ch.tokens = tokens(w, c.tokens, ch.map);
    }
    for (const [j, g] of (Array.isArray(c.give) ? c.give : []).slice(0, 12).entries()) {
      const e = giveOf(`${w}.give[${j}]`, g, ch.read.length);
      if (e) ch.give.push(e);
    }
    chapters.push(ch);
  }
  const shop = (Array.isArray(raw.shop) ? raw.shop : []).slice(0, 14).map((r, i) => {
    if (!Array.isArray(r) || !has(DATA.items, r[0])) { bad(`shop[${i}]`, `нет предмета «${r?.[0]}»`); return null; }
    return [r[0], intIn(r[1], 1, 99999, 100), txt(r[2], 120)];
  }).filter(Boolean);
  if (JSON.stringify(raw).length > ADV_MAX) bad("файл", `слишком большой (больше ${Math.round(ADV_MAX / 1000)} КБ)`);
  if (errors.length) return {errors, warns, images};
  return {errors, warns, images, mod:{format:"pokednd-adventure", id, name, about:txt(raw.about, 400), maps, tables, shop, chapters}};
}

/* ---------- загрузка файла ---------- */
/* ---------- перенос на другой компьютер ----------
 * Один файл: исходники модулей, картинки локаций и персонажей, при желании вход мастера за столом.
 * Исходник модуля храним рядом с проверенным: из проверенного исходный файл честно не восстановить. */
const rawAll = () => { try { return JSON.parse(localStorage.getItem(ADV_RAW)) || {}; } catch { return {}; } };
function rawKeep(id, raw) {
  try {
    const copy = JSON.parse(JSON.stringify(raw));
    for (const m of Object.values(copy.maps && typeof copy.maps === "object" ? copy.maps : {})) if (m && typeof m === "object") delete m.image;
    const all = rawAll();
    all[id] = copy;
    localStorage.setItem(ADV_RAW, JSON.stringify(all));
  } catch {}
}
function rawDrop(id) { try { const all = rawAll(); delete all[id]; localStorage.setItem(ADV_RAW, JSON.stringify(all)); } catch {} }
function masterBlock(head = true) {
  return `${head ? "<h4>Перенос на другой компьютер</h4>" : ""}
    <p class="tiny soft">Модули, картинки локаций и персонажей и вход мастера собираются в один файл. На другом компьютере загрузите его кнопкой «Загрузить модуль».</p>
    <div class="row"><button class="btn" data-act="tbmasterout">Экспорт моих правок (.json)</button></div>`;
}
function masterDialog() {
  const gm = tableStore().list.filter(x => x.role === "gm").length;
  dialog("Экспорт моих правок", `<p class="small">В файл попадут ваши модули, картинки локаций и картинки персонажей.</p>
    <label class="row small"><input type="checkbox" id="mgm"${gm ? " checked" : " disabled"}><span>Вход мастера за столами (${gm}): в файле будут <b>секретные ключи</b>, не отправляйте его другим.</span></label>
    <div class="row"><button class="btn success" data-act="tbmasterdo">Скачать файл</button></div>`);
}
async function masterExport(withGm) {
  const mods = advAll(), raws = rawAll(), faceList = faces();
  const out = {format:"pokednd-master", v:1, saved:new Date().toISOString(), modules:{}, places:{}, faces:faceList};
  const lost = [];
  for (const [id, m] of Object.entries(mods)) { if (raws[id]) out.modules[id] = raws[id]; else lost.push(m.name); }
  try {
    for (const k of await mapStore("readonly", s => s.getAllKeys())) {
      const v = await mapStore("readonly", s => s.get(k));
      if (v && safeImg(v.data)) out.places[k] = {data:v.data, w:v.w, h:v.h};
    }
  } catch {}
  const tables = withGm ? tableStore().list.filter(x => x.role === "gm").map(x => ({code:x.code, key:x.key, name:x.name, role:"gm"})) : [];
  if (tables.length) out.tables = tables;
  saveJson(`pokednd-master-${out.saved.slice(0, 10)}.json`, JSON.stringify(out));
  dialog("Файл скачан", `<p class="small">Модулей: <b>${Object.keys(out.modules).length}</b>, картинок локаций: <b>${Object.keys(out.places).length}</b>, картинок персонажей: <b>${Object.keys(faceList).length}</b>${tables.length ? `, входов мастера: <b>${tables.length}</b>` : ""}.</p>
    ${lost.length ? `<p class="small">Не попали в файл: ${lost.map(esc).join(", ")}. Их загрузили до этого обновления, и исходного файла браузер не помнит. Загрузите файл модуля заново и повторите экспорт.</p>` : ""}`);
}
async function masterImport(raw) {
  const sum = {modules:0, skipped:[], places:0, faces:0, tables:0};
  const all = advAll();
  for (const [id, r] of Object.entries(raw.modules && typeof raw.modules === "object" && !Array.isArray(raw.modules) ? raw.modules : {}).slice(0, 30)) {
    const res = checkAdventure(r);
    if (res.errors.length) { sum.skipped.push(`${id}: ${res.errors[0]}`); continue; }
    all[res.mod.id] = res.mod;
    advMaps(res.mod);
    rawKeep(res.mod.id, r);
    sum.modules++;
  }
  if (sum.modules && !advSave()) sum.skipped.push("браузер не дал записать модули");
  for (const [name, v] of Object.entries(raw.places && typeof raw.places === "object" ? raw.places : {}).slice(0, 60)) {
    if (!/^[a-z0-9_-]{1,90}$/.test(name) || !has(MAPS, name) || !v || typeof v.data !== "string" || !safeImg(v.data) || v.data.length > 4e6) continue;
    const w = intIn(v.w, 50, 6000, 0), h = intIn(v.h, 50, 6000, 0);
    if (!w || !h) continue;
    try { await mapStore("readwrite", s => s.put({data:v.data, w, h}, name)); ownMaps.add(name); sum.places++; } catch {}
  }
  for (const [name, data] of Object.entries(raw.faces && typeof raw.faces === "object" ? raw.faces : {}).slice(0, 200)) {
    if (name && name.length <= 60 && typeof data === "string" && safeImg(data) && data.length < 150000) { keepFace(name, data); sum.faces++; }
  }
  for (const x of (Array.isArray(raw.tables) ? raw.tables : []).slice(0, 12)) {
    if (x && x.role === "gm" && /^[A-Z0-9]{6}$/.test(x.code) && KEY_RE.test(x.key)) { remember(x.code, "gm", x.key, typeof x.name === "string" ? x.name.slice(0, 60) : ""); sum.tables++; }
  }
  tableDraw();
  dialog("Файл загружен", `<p class="small">Модулей: <b>${sum.modules}</b>, картинок локаций: <b>${sum.places}</b>, картинок персонажей: <b>${sum.faces}</b>${sum.tables ? `, входов мастера: <b>${sum.tables}</b>` : ""}.</p>
    ${sum.skipped.length ? `<p class="small">Пропущено:</p><ul class="notes">${sum.skipped.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
    ${sum.tables ? '<p class="small">Столы, где вы мастер, видны в списке «Мои столы» на вкладке «Стол».</p>' : ""}`);
}
function dataBlob(url) {
  const [head, b64] = url.split(","), bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], {type:head.slice(5, head.indexOf(";"))});
}
/* картинки из модуля вписываются в поле локации так же, как загруженные руками */
async function saveModImages(images) {
  let done = 0;
  for (const [name, url] of Object.entries(images)) {
    try {
      const map = await fitPicture(dataBlob(url), name);
      if (!map) continue;
      await mapStore("readwrite", s => s.put(map, name));
      ownMaps.add(name);
      done++;
    } catch {}
  }
  return done;
}
function pickAdventure() {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json,application/json";
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const master = (await file.slice(0, 120).text()).includes('"pokednd-master"');
    if (master && file.size > MASTER_MAX) return dialog("Файл не загружен", `<p>Файл слишком большой: ${Math.round(file.size / 1e6)} МБ, предел ${Math.round(MASTER_MAX / 1e6)} МБ.</p>`);
    if (!master && file.size > ADV_MAX) return dialog("Модуль не загружен", `<p>Файл слишком большой: ${Math.round(file.size / 1000)} КБ, предел — ${Math.round(ADV_MAX / 1000)} КБ. Картинки локаций можно вшить в карты как image (до 1,5 МБ каждая); остальные картинки загружаются на вкладке сюжета.</p>`);
    let raw;
    try { raw = JSON.parse(await file.text()); }
    catch (e) { return dialog("Модуль не загружен", `<p>Это не JSON: ${esc(e.message)}</p><p class="small soft">Проверьте запятые и кавычки; откройте файл в любом редакторе кода или на jsonlint.com.</p>`); }
    if (master && raw && raw.format === "pokednd-master") return masterImport(raw);
    const {errors, warns, mod, images} = checkAdventure(raw);
    if (errors.length) return dialog("В модуле есть ошибки", `<p class="small">Ничего не загружено. Исправьте и загрузите снова:</p><ul class="notes">${errors.map(e => `<li>${esc(e)}</li>`).join("")}</ul>`);
    const had = !!advAll()[mod.id];
    ADV_CACHE[mod.id] = mod;
    advMaps(mod);
    if (!advSave()) { if (!had) delete ADV_CACHE[mod.id]; return dialog("Модуль не сохранился", "<p>Браузер не дал записать модуль (возможно, приватное окно или нет места).</p>"); }
    rawKeep(mod.id, raw);
    const pics = await saveModImages(images), skipped = Object.keys(images).length - pics;
    tableDraw();
    dialog(had ? "Модуль обновлён" : "Модуль загружен", `<p><b>${esc(mod.name)}</b>: глав ${mod.chapters.length}, своих карт ${Object.keys(mod.maps).length}${pics ? `, картинок локаций сохранено: ${pics}` : ""}.</p>${skipped ? `<p class="small">Не удалось прочитать картинок: ${skipped}.</p>` : ""}${warns.length ? `<p class="small">Замечания, но модуль работает:</p><ul class="notes">${warns.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
      <div class="row"><button class="btn success" data-act="tbstory" data-arg="${esc(mod.id)}">Начать приключение</button></div>`);
  };
  input.click();
}

/* ---------- панель: выбор приключения ---------- */
function advStart() {
  const mine = Object.values(advAll());
  return `<section><h4>Приключения</h4>
    <p><b>${esc(OAK.name)}</b> — готовый ваншот на вечер: главы с текстами, карты, противники, случайные встречи, поимка, награды.</p>
    <div class="row"><button class="btn success" data-act="tbstory" data-arg="oak">Начать «${esc(OAK.name)}»</button></div>
    ${mine.length ? `<h4>Ваши модули</h4><ul class="cast">${mine.map(m => `<li><span class="grow small"><b>${esc(m.name)}</b><br><span class="tiny soft">глав ${m.chapters.length}${m.about ? " · " + esc(m.about) : ""}</span></span>
      <button class="btn mini success" data-act="tbstory" data-arg="${esc(m.id)}">Начать</button>
      <button class="btn mini subtle" data-act="tbadvget" data-arg="${esc(m.id)}" title="Скачать файл модуля">⤓</button>
      <button class="btn mini subtle" data-act="tbadvdel" data-arg="${esc(m.id)}" title="Убрать из браузера">✕</button></li>`).join("")}</ul>` : ""}
    <h4>Свой модуль</h4>
    <p class="tiny soft">Модуль — это файл .json с главами, текстами, сценами, проверками и выдачами. Он хранится в этом браузере; на другом устройстве загрузите его снова.</p>
    <div class="row"><button class="btn" data-act="tbadvup">Загрузить модуль (.json)</button><button class="btn subtle" data-act="tbadvtpl">Скачать шаблон</button></div>
    ${masterBlock()}</section>`;
}
function advLost() {
  return `<section><h4>Модуль не найден</h4><p class="small">Этот стол ведёт приключение «${esc(advId())}», но его файла нет в этом браузере: модули хранятся там, где их загрузили.</p>
    <div class="row"><button class="btn success" data-act="tbadvup">Загрузить модуль или файл переноса (.json)</button></div>
    <button class="btn mini subtle" data-act="tbstoryend">Убрать приключение со стола</button></section>`;
}
async function startAdventure(id) {
  const m = id === "oak" ? OAK : advAll()[id];
  if (!m) return;
  if (dlg.open) dlg.close();
  await saveStory({id, at:m.chapters[0].id, used:{}, done:{}, deals:{}, caught:{}, met:null, seenGrant:Math.max(0, ...(tb.view.grants || []).map(g => g.n))});
}

/* ---------- выдачи главы ---------- */
function giveEntry(g, i) {
  if (typeof g === "string") {
    if (!has(GIVE, g) || (adv() !== OAK && !SAFE_GIVE.includes(g))) return null;
    return {key:g, at:i, label:GIVE[g][0], run:GIVE[g][1]};
  }
  return g && typeof g === "object" ? {key:"g" + i, at:i, label:g.label, run:() => runGive(g)} : null;
}
function runGiveAt(i) {
  const c = chapter(), e = giveEntry((c.give || [])[i], i);
  if (!e) return;
  const key = c.id + ":" + e.key, run = async () => { await e.run(); if (e.key !== "reward" && e.key !== "shop") await saveStory({done:{...story().done, [key]:true}}); };
  if (story().done?.[key] && e.key !== "heal") ask(`Это уже сделано. Повторить «${esc(e.label)}»?`, run, "Повторить");
  else run();
}
const players = () => tb.view.seats.filter(s => s.no);
function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(secureRandom() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
async function runGive(g) {
  const what = {};
  for (const k of ["money", "items", "level", "heal"]) if (g[k]) what[k] = g[k];
  if (Object.keys(what).length) await act("grant", {...what, title:g.label});
  if (g.show !== undefined) {
    const r = typeof g.show === "number" ? chapter().read[g.show] : [g.show.title, g.show.paras];
    await act("show", {title:r[0], paras:r[1]});
    tableToast("Показано игрокам.");
  }
  if (g.shop) await act("shop", {open:true});
  if (g.whisper) await whisper(g.whisper);
  if (g.clear) await sendScene(tb.view.tokens.filter(k => k.kind === "npc" && k.owner === 0 && k.name.startsWith(g.clear)).map(k => ({op:"remove", id:k.id})));
  if (g.marks) await dropMarks(g.marks);
  if (g.deal) await deal(g.deal, g.label);
  await tableRefresh();
}
/* метки на случайных свободных клетках области: пузыри Dark Void, ловушки, улики. Это NPC без инициативы, в бой они не входят */
async function dropMarks(m) {
  const [x0, y0, x1, y1] = m.area, g = tb.view.grid, taken = tb.view.tokens.filter(k => !k.on);
  const cells = [];
  for (let x = Math.max(0, x0); x <= Math.min(x1, (g.cols || 24) - 1); x++) for (let y = Math.max(0, y0); y <= Math.min(y1, (g.rows || 16) - 1); y++)
    if (!taken.some(k => k.x < x + 1 && k.x + cellsOf(k) > x && k.y < y + 1 && k.y + cellsOf(k) > y)) cells.push([x, y]);
  const pick = shuffled(cells).slice(0, m.count);
  if (!pick.length) return tableToast("В этой области нет свободных клеток.");
  await sendScene(pick.map(([x, y], i) => ({op:"add", token:{kind:"npc", name:`${m.name} ${i + 1}`, color:m.color, avatar:"", hp:1, max:1, ac:1, speed:0, initMod:0, size:1, hidden:false, x, y}})));
  tableToast(`Меток на карте: ${pick.length}.`);
}
/* личное сообщение: приходит только тому месту за столом, которому адресовано, и видно мастеру */
async function whisper(w) {
  const list = players().filter(s => w.to === "all" || s.no === w.to);
  if (!list.length) return tableToast("За столом нет игроков, которым это адресовано.");
  for (const s of list) await act("whisper", {to:s.no, title:w.title, paras:w.paras});
  tableToast(`Личное сообщение: ${list.map(s => s.name).join(", ")}.`);
}
/* раздать части (слоги, улики) случайно: каждый игрок видит только свою */
async function deal(d, label) {
  const list = shuffled(players());
  if (!list.length) return tableToast("За столом нет игроков.");
  const got = list.map(s => ({s, parts:[], idx:[]}));
  shuffled(d.parts.map((p, i) => i)).forEach((i, n) => { got[n % got.length].parts.push(d.parts[i]); got[n % got.length].idx.push(i); });
  for (const x of got) {
    if (!x.parts.length) continue;
    const paras = d.texts?.length ? x.idx.map(i => d.texts[i]) : [d.text.replaceAll("{part}", x.parts.map(p => `«${p}»`).join(" и "))];
    await act("whisper", {to:x.s.no, title:d.title, paras:[...paras, ...(d.tail ? [d.tail] : [])]});
    if (d.items?.length) await act("grant", {to:x.s.no, items:d.items, title:d.title});
  }
  await saveStory({deals:{...story().deals, [label]:got.filter(x => x.parts.length).map(x => [x.s.name, x.parts.join(" · ")])}});
  tableToast("Раздано: у мастера список, кому что досталось.");
}
function dealsBlock() {
  const d = story()?.deals || {}, keys = Object.keys(d);
  return keys.length ? `<details class="read" data-key="deals"><summary>Кому что раздали</summary>${keys.map(k => `<p class="small"><b>${esc(k)}</b>: ${d[k].map(([n, p]) => `${esc(n)} — ${esc(p)}`).join("; ")}</p>`).join("")}</details>` : "";
}

/* ---------- личные сообщения у игрока ---------- */
const WHISPER_SEEN = "poke5e-table-whisper";
function popWhispers() {
  const v = tb?.view;
  if (!v || v.gm || viewMode) return;
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(WHISPER_SEEN)) || {}; } catch {}
  const fresh = (v.grants || []).filter(g => g.paras && g.n > (seen[v.code] || 0));
  if (!fresh.length) return;
  if (activeRoll || dlg.open) return void setTimeout(popWhispers, 1500);
  try { localStorage.setItem(WHISPER_SEEN, JSON.stringify({...seen, [v.code]:Math.max(...fresh.map(g => g.n))})); } catch {}
  dialog("Личное сообщение", fresh.map(w => `<h4>${esc(w.title)}</h4><div class="readbox">${w.paras.map(p => `<p>${esc(p)}</p>`).join("")}</div>`).join(""));
}

/* ---------- шаблон модуля ---------- */
const ADV_TEMPLATE = {
  format:"pokednd-adventure", id:"moy-modul", name:"Мой модуль", about:"Одна строка о приключении",
  _help:["Файл — обычный JSON: поля с подчёркиванием в начале (_help) игнорируются.",
    "id — латиницей, без пробелов. Карты описываются в maps, главы ссылаются на них по ключу.",
    "У карты можно добавить image: картинку локации (data:image/png|jpeg|webp;base64,…, до 1,5 МБ); при загрузке она вписывается в поле и сохраняется в браузере.",
    "style карты: floor, arena, water, grass, sand; можно color (#rrggbb) и night:true.",
    "Покемоны — id как в poke5e (lucario, darkrai); приёмы — id (aura-sphere). at — клетка [x, y], отсчёт с нуля.",
    "give: строки heal и shop — готовые; остальное объектом: money, items, level, heal, show, shop, whisper, deal.",
    "deal раздаёт части (слоги, улики) игрокам случайно и тайно; в text метка {part} заменится на их части, уже в кавычках «».",
    "marks ставит метки (NPC без инициативы) в случайных клетках прямоугольника area; clear убирает метки с таким началом имени.",
    "track в главе — испытание «успехи против провалов»: {title, dc, need, fail, note, onBad, won, lost}; watch — порог хитов босса: {token, below, title, text}."],
  maps:{port:{title:"Порт", cols:20, rows:14, style:"water", label:"Порт"}, hall:{title:"Зал", cols:16, rows:12, style:"floor", color:"#9a8f7a"}},
  shop:[["potion", 100, "Восстанавливает хиты"]],
  tables:{},
  chapters:[
    {id:"c1", title:"Глава 1. Начало", map:"port", party:[9, 10],
     read:[["Прибытие", ["Первый абзац текста для чтения вслух.", "Второй абзац."]]],
     notes:["Подсказка мастеру: что здесь происходит и чем закончится."],
     tokens:[{npc:"Встречающий", hp:10, ac:10, at:[9, 4], show:true}],
     checks:[{skill:"perception", dc:15, title:"Внимательность: заметить странное", note:"Что видят те, кто прошёл проверку"}],
     give:[{label:"Выдать стартовый набор", money:500, items:[{id:"potion", q:2}]}, {label:"Показать письмо", show:0},
       {label:"Раздать слоги сна", deal:{title:"Сон", parts:["ПО", "МО", "ГИ", "ТЕ"], text:"Во сне вы слышите шёпот: {part}."}}, "heal"]},
    {id:"c2", title:"Глава 2. Зал", scenes:[{title:"В зале", map:"hall", party:[7, 9], tokens:[{npc:"Соперник", hp:20, ac:12, at:[7, 2], show:true},
      {mon:"lucario", of:"соперника", level:10, at:[5, 3]}]}]}
  ]
};
function advTemplate() { saveJson("pokednd-module-template.json", JSON.stringify(ADV_TEMPLATE, null, 1)); }

Object.assign(tableActions, {
  tbtrk:arg => {
    const [i, op] = String(arg).split(":"), c = chapter(), x = (c.track || [])[+i];
    if (!x) return;
    const key = c.id + ":" + x.id, cur = story().trk?.[key] || [0, 0];
    let [ok, bad] = cur;
    if (op === "ok") ok = Math.min(x.need, ok + 1);
    else if (op === "bad") { bad = Math.min(x.fail, bad + 1); if (x.onBad) tableToast(x.onBad); }
    else if (op === "ok-") ok = Math.max(0, ok - 1);
    else if (op === "bad-") bad = Math.max(0, bad - 1);
    else if (op === "reset") { ok = 0; bad = 0; }
    saveStory({trk:{...story().trk, [key]:[ok, bad]}});
  },
  tbadvup:() => pickAdventure(),
  tbmasterout:() => masterDialog(),
  tbmasterdo:() => { const gm = !!document.querySelector("#mgm")?.checked; if (dlg.open) dlg.close(); masterExport(gm); },
  tbadvtpl:() => advTemplate(),
  tbadvget:id => { const m = advAll()[id]; if (m) saveJson(`pokednd-${m.id}.json`, JSON.stringify(m, null, 1)); },
  tbadvdel:id => { const m = advAll()[id]; if (m) ask(`Убрать модуль «${esc(m.name)}» из этого браузера? Файл у вас остаётся, если вы его скачивали.`, () => { delete ADV_CACHE[id]; rawDrop(id); for (const k of Object.keys(MAPS)) if (k.startsWith(id + "-")) delete MAPS[k]; advSave(); tableDraw(); }, "Убрать"); },
});
