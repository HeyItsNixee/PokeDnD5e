/* ================= оболочка сайта: шапка, меню, разделы, подвал (по компонентам poke5e.app) ================= */
const svg = body => `<svg viewBox="0 0 100 100" aria-hidden="true">${body}</svg>`;
const L = (x1, y1, x2, y2, cls = "thin") => `<line class="stroke ${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
const C = (r, cls = "") => `<circle class="stroke ${cls}" cx="50" cy="50" r="${r}"/>`;
const P = (d, cls = "") => `<path class="stroke ${cls}" d="${d}"/>`;
const R = (x, y, w, h, rx = 2.5, cls = "thin") => `<rect class="stroke ${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
const BALL = C(40) + C(12.5, "thin") + L(62.5,50,90,50) + L(37.5,50,10,50);
const ICON = {
  pokemon:svg(BALL),
  moves:svg('<polygon class="stroke thin" points="50,0 61.5,29.7 93.3,25 73.2,50 93.3,75 61.5,70.3 50,100 38.5,70.3 6.7,75 26.8,50 6.7,25 38.5,29.7"/>'),
  tms:svg('<ellipse class="stroke" cx="50" cy="50" rx="40" ry="25"/><ellipse class="stroke thin" cx="50" cy="50.5" rx="10" ry="6.25"/>'),
  items:svg(P("M20 50V85Q20 90 25 90H75Q80 90 80 85V50A30 27.5 0 1 0 20 50Z") + P("M30 27.5A15 15 0 1 1 70 27.5", "thin") + R(32.5,62.5,35,15) + R(7.5,55,12.5,30,5) + R(80,55,12.5,30,5) + P("M34 50A16 16 0 1 1 66 50", "thin") + '<circle class="fill" r="4" cx="50" cy="47.5"/>'),
  trainers:svg(R(15,10,70,80,10,"") + L(50,79,75,79) + L(15,75,85,65) + P("M35 72V57C35 50 39 46 42 45A12.5 12.5 0 1 1 58 45C61 46 65 50 65 57V68", "thin")),
  rules:svg(P("M81.5 74.5A40 40 0 1 0 63.5 87.5", "round") + L(32.5,32.5,64,32.5,"thin round") + L(32.5,44,58,44,"thin round") + L(32.5,56,56,56,"thin round") + L(32.5,67.5,56,67.5,"thin round") + R(65,50,15,40,0) + P("M65 55V48L72.5 34L80 48V55", "thin")),
  resources:svg(P("M50 25H30Q25 25 25 30V70Q25 75 30 75H70Q75 75 75 70V50") + L(50,50,82.5,17.5,"round") + L(82.5,17.5,82.5,32.5,"round") + L(82.5,17.5,67.5,17.5,"round")),
  fakemon:svg(BALL + L(20,25,33,35,"thick") + L(80,25,67,35,"thick")),
  "encounter-tool":svg(P("M15 10H38L50 29L62 10H85L50 64Z") + P("M60 52A40 20 0 1 1 40 52") + P("M55 60A25 10.5 0 1 1 45 60", "thin") + '<ellipse class="fill" rx="7.5" ry="4" cx="50" cy="70"/>'),
  backups:svg(P("M20 15H70L85 30V80Q85 85 80 85H20Q15 85 15 80V20Q15 15 20 15Z") + R(32.5,15,35,28) + R(27.5,57,45,28) + L(58,22,58,36,"")),
  settings:svg(C(15, "thin") + C(30, "") + [0,45,90,135,180,225,270,315].map(a => `<line class="stroke thick" x1="50" y1="8" x2="50" y2="20" transform="rotate(${a} 50 50)"/>`).join("")),
  table:svg(R(10,18,80,64,6,"") + L(36.5,18,36.5,82) + L(63.5,18,63.5,82) + L(10,50,90,50) + '<circle class="fill" r="9" cx="50" cy="34"/><circle class="fill" r="9" cx="23" cy="66"/>'),
  menu:svg(L(10,25,90,25,"round") + L(10,50,90,50,"round") + L(10,75,90,75,"round")),
};
const NAV = [["pokemon","Покемоны","red"],["moves","Приёмы","blue"],["tms","TM","purple"],["items","Предметы","yellow"],["trainers","Тренеры","green"],["rules","Справочник","navy"],["table","Стол","forest"],["resources","Ресурсы","orange"],["fakemon","Fakemon","pink"],["encounter-tool","Встречи","forest"],["backups","Копии","grey"],["settings","Настройки","grey"]];
const themeOf = s => NAV.find(n => n[0] === s)?.[2] || "green";
/* стол есть только там, где есть сервер */
const navItems = () => NAV.filter(n => n[0] !== "table" || API);

/* ---------- шапка, меню, подвал ---------- */
const storageNote = (cls = "") => storageOk ? "" : `<span class="small nosave ${cls}">${needLoad ? "⚠ Браузер пока не отдаёт сохранённое, пробую снова…" : "⚠ Браузер не даёт сохранять: пользуйтесь экспортом"}</span>`;
function header() {
  if (TABLE_MODE) return tableHeader();
  return `<header class="topbar"><a class="site-title" href="#/">Poké<span>DnD</span></a>${syncBadge()}${tableBadge()}
    <nav class="nav-bar" aria-label="Разделы">${navItems().slice(0, API ? 7 : 6).map(([id, name, color]) => `<a class="navlink nav-${id} theme-${color} ${ui.section === id ? "active" : ""}" href="#/${id}"><span class="ico">${ICON[id]}</span><span>${name}</span></a>`).join("")}
      <button class="navlink" data-act="menu"><span class="ico">${ICON.menu}</span><span class="wide">Ещё</span><span class="narrow">Меню</span></button></nav>
    ${storageNote()}<button class="themebtn" data-act="theme" aria-label="День или ночь">◐</button></header>${viewBanner()}`;
}
const menu = () => $("#menu");
function openMenu() {
  menu().innerHTML = `<div class="menu-wipe"></div><div class="menu-box"><div class="menu-head"><p>Меню</p><button class="menu-close" data-act="menuclose" aria-label="Закрыть">&times;</button></div>
    <ul>${navItems().map(([id, name, color], i) => `<li class="theme-${color}" style="--i:${i}"><a href="#/${id}"><span class="orb">${ICON[id]}</span><span>${name}</span></a></li>`).join("")}</ul></div>`;
  menu().classList.remove("closing");
  menu().showModal();
}
function closeMenu() {
  const m = menu();
  if (!m.open) return;
  m.classList.add("closing");
  setTimeout(() => { m.close(); m.classList.remove("closing"); }, 300);
}
function footer() {
  const links = `<a href="https://github.com/Auroratide/poke5e" target="_blank" rel="noopener">GitHub оригинала</a><a href="https://poke5e.app" target="_blank" rel="noopener">poke5e.app</a>`;
  return `<footer class="foot"><div class="foot-row"><span>${SITE_NAME} · фанатский инструмент на основе poke5e</span><span class="foot-links">${links}</span><button class="foot-more" data-act="more" aria-expanded="${!!ui.more}">${ui.more ? "Меньше" : "Больше"} <i>⌃</i></button></div>
    <div class="foot-extra ${ui.more ? "open" : ""}"><div><p>${links}</p></div></div>
    <p class="license">Оригинал сайта: Auroratide. Контент — сообщество. Pokémon — товарные знаки Nintendo, Dungeons &amp; Dragons — Wizards of the Coast.</p></footer>`;
}

/* ---------- каркас страницы ---------- */
const backdrop = section => `<div class="window" aria-hidden="true"><div class="icon-shadow">${ICON[section]}</div><div class="backdrop"></div></div>`;
const cardHtml = (title, extra, body, back) => `<article class="card"><header>${back ? `<a class="back" href="${back}">‹ Список</a>` : ""}<h2>${title}</h2>${extra || ""}</header><div class="body" id="body">${body}</div></article>`;
const listPage = (side, main) => `<div class="page ${main ? "has-main" : "no-main"}"><div class="side">${side}</div><div class="main">${main || ""}</div></div>`;
const searchBox = (placeholder, extra = "") => `<div class="row searchrow"><input class="grow" id="sq" type="search" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(ui.q)}" autocomplete="off">${extra}</div>`;
const sortHead = cols => `<div class="thead">${cols.map(([key, name]) => `<button data-act="sort" data-arg="${key}" class="${ui.sort === key ? "on" : ""}">${name}${ui.sort === key ? (ui.desc ? " ▾" : " ▴") : ""}</button>`).join("")}</div>`;
const sorted = (list, keys) => {
  const key = keys[ui.sort] || Object.values(keys)[0], dir = ui.desc ? -1 : 1;
  return [...list].sort((a, b) => { const x = key(a), y = key(b); return (typeof x === "string" ? x.localeCompare(y) : x - y) * dir; });
};
const row = (section, id, cells) => `<a class="trow ${ui.entry === id ? "on" : ""}" href="#/${section}/${esc(id)}">${cells}</a>`;
const needle = () => ui.q.trim().toLowerCase().replace(/é/g, "e");
const matches = name => name.toLowerCase().replace(/é/g, "e").includes(needle());
const typeFilter = () => `<select id="stype" aria-label="Тип">${opts([["","Все типы"], ...Object.entries(TYPES).map(([k, v]) => [k, v[0]])], ui.type)}</select>`;

/* ---------- списки разделов ---------- */
const LISTS = {
  pokemon:() => sorted(Object.entries(DATA.species).filter(([, s]) => (matches(s.n) || String(s.no) === needle()) && (!ui.type || s.t.includes(ui.type))),
      {no:x => x[1].no || 1e9, name:x => x[1].n, sr:x => x[1].sr})
    .map(([id, s]) => row("pokemon", id, `<span class="num0">${spriteSrc(id) ? `<img loading="lazy" src="${spriteSrc(id)}" alt="">` : ""}${s.no ? "#" + s.no : "—"}</span><span class="primary">${esc(s.n)}</span><span>${types(s.t)}</span><span>SR ${srText(s.sr)}</span>`)),
  moves:() => sorted(Object.entries(DATA.moves).filter(([, m]) => matches(m.n) && (!ui.type || m.t === ui.type)), {name:x => x[1].n, type:x => x[1].t, pp:x => x[1].pp || 0})
    .map(([id, m]) => row("moves", id, `<span class="primary">${esc(m.n)}</span><span>${types([m.t])}</span><span>${m.p.filter(a => AB.includes(a)).map(a => ABRU[a]).join("/")}</span><span>PP ${m.pp || "—"}</span>`)),
  tms:() => sorted(Object.entries(DATA.tms).filter(([n, id]) => DATA.moves[id] && (matches(DATA.moves[id].n) || n === needle()) && (!ui.type || DATA.moves[id].t === ui.type)), {no:x => +x[0], name:x => DATA.moves[x[1]].n})
    .map(([n, id]) => row("tms", n, `<span class="num0">TM${String(n).padStart(2, "0")}</span><span class="primary">${esc(DATA.moves[id].n)}</span><span>${types([DATA.moves[id].t])}</span><span></span>`)),
  items:() => sorted(Object.entries(DATA.items).filter(([, v]) => matches(v[0]) && (!ui.kind || v[1] === ui.kind)), {name:x => x[1][0], cost:x => x[1][2] || 0})
    .map(([id, v]) => row("items", id, `<span class="num0">${itemPic(id, v[0], v[4]) ? `<img loading="lazy"${v[4] ? "" : ' class="ico"'} src="${itemPic(id, v[0], v[4])}" alt="">` : ""}</span><span class="primary">${esc(v[0])}</span><span class="small">${ITEM_KIND[v[1]] || esc(v[1])}</span><span>${v[2] ? "₽" + v[2] : "—"}</span>`)),
};
const ITEM_KIND = {pokeball:"Покебол", medicine:"Медицина", berry:"Ягода", "held item":"Держимый", evolution:"Эволюция", "trainer gear":"Снаряжение"};
const listHtml = section => LISTS[section]().join("") || '<p class="small">Ничего не найдено.</p>';
function sideList(section, title) {
  const extra = section === "items" ? `<select id="skind" aria-label="Вид предмета">${opts([["","Все предметы"], ...Object.entries(ITEM_KIND)], ui.kind)}</select>` : typeFilter();
  const heads = {pokemon:[["no","№"],["name","Имя"],["sr","SR"]], moves:[["name","Имя"],["type","Тип"],["pp","PP"]], tms:[["no","№"],["name","Приём"]], items:[["name","Имя"],["cost","Цена"]]}[section];
  return `<h1>${title}</h1>${searchBox("Поиск по английскому названию", extra)}${sortHead(heads)}<div class="roster rows-${section}" id="rows">${listHtml(section)}</div>`;
}

/* ---------- карточки разделов ---------- */
function speciesCard(id) {
  const s = DATA.species[id], a = artOf(id), shiny = ui.shiny;
  const pic = a && (shiny && a[1] || a[0]);
  const img = pic ? `<img class="zoom" data-act="zoom" src="data:image/webp;base64,${pic}" alt="${esc(s.n)}">`
    : `${!a && !window.NO_ART ? loader() : ""}<img src="${spriteSrc(id)}" alt="${esc(s.n)}" style="image-rendering:pixelated">`;
  const evo = DATA.evo.filter(e => e[0] === id || e[1] === id).map(([from, to, , asi]) => {
    const cond = DATA.evo.find(e => e[0] === from && e[1] === to)[2].map(([k, v]) => `${COND[k] || k} ${v}`).join(", ");
    return `<p class="row small"><a href="#/pokemon/${from}">${esc(DATA.species[from]?.n || from)}</a> → <a href="#/pokemon/${to}">${esc(DATA.species[to]?.n || to)}</a><span class="soft">${esc(cond)}${asi ? ` · +${asi} очк.` : ""}</span></p>`;
  }).join("");
  const moveLinks = list => list.map(m => DATA.moves[m] ? `<a class="chip" style="background:var(--${DATA.moves[m].t})" href="#/moves/${m}">${esc(DATA.moves[m].n)}</a>` : "").join("");
  const levels = [["start","Стартовые"],["level2","2 уровень"],["level6","6 уровень"],["level10","10 уровень"],["level14","14 уровень"],["level18","18 уровень"]];
  const byLevel = levels.filter(([k]) => s.mv[k]?.length).map(([k, n]) => `<h3>${n}</h3><div class="chips-row">${moveLinks(s.mv[k])}</div>`).join("");
  const tm = (s.mv.tm || []).map(n => DATA.tms[n]).filter(Boolean);
  const egg = s.mv.egg || [];
  return cardHtml(esc(s.n), types(s.t), `<div class="side-art"><div class="facts">
      ${dl([["Номер", s.no ? "#" + s.no : "—"], ["SR", srText(s.sr)], ["Мин. уровень", s.ml], ["Размер", SIZES[s.size] || esc(s.size)], ["КД", s.ac], ["Хиты", `${s.hp} (d${s.hd})`], ["Скорость", speeds(s.spd)], ["Чувства", speeds(s.sen)], ["Яйцо", s.egg.map(g => EGG[g] || esc(g)).join(", ")], ["Пол ♂:♀", esc(s.gr)]], "one")}
      <p class="small"><span class="en">EN</span>${esc(s.desc)}</p></div>
      <div class="art"><div class="frame">${img}</div>${a?.[1] ? btn("shiny", shiny ? "✨ Shiny: да" : "✨ Shiny: нет", "", "btn subtle mini") : ""}</div></div>
    <section>${attrBlock(s.a)}${dl([["Спасброски", s.sv.map(x => ABRU[x] || x).join(", ")], ["Навыки", s.sk.map(skillName).join(", ")]], "one")}</section>
    ${section("Способности", s.ab.filter(([x]) => DATA.abilities[x]).map(([x, hidden]) => `<p class="small"><b>${esc(DATA.abilities[x][0])}</b>${hidden ? " (скрытая)" : ""}: ${desc("abilities", x, DATA.abilities[x][1])}</p>`).join(""))}
    ${evo ? section("Эволюция", evo) : ""}
    ${section("Приёмы", byLevel + (egg.length ? `<h3>Яичные</h3><div class="chips-row">${moveLinks(egg)}</div>` : "") + (tm.length ? `<details><summary>TM (${tm.length})</summary><div class="chips-row">${moveLinks(tm)}</div></details>` : ""))}
    <div class="actions">${isBlank(T()) ? "" : btn("take", `Взять в команду: ${esc(T().name)}`, id, "btn success")}</div>`, "#/pokemon");
}
function moveCard(id, tmNo, back = "#/moves") {
  const m = DATA.moves[id];
  const mine = Object.entries(DATA.tms).filter(([, v]) => v === id).map(([n]) => `TM${String(n).padStart(2, "0")}`);
  return cardHtml((tmNo ? `TM${String(tmNo).padStart(2, "0")}: ` : "") + esc(m.n), types([m.t]), `<section>
    ${dl([["Сила", m.p.map(a => ABRU[a] || esc(a)).join(", ") || "—"], ["Время", esc(m.tm)], ["PP", m.pp || "—"], ["Длительность", esc(m.du)], ["Дистанция", esc(m.r)], ["TM", mine.join(", ")]], "one")}
    <div class="pre">${desc("moves", id, m.d)}</div>${moveTable(m)}${m.hl ? `<h3>На высоких уровнях</h3><div class="pre small">${esc(m.hl)}</div>` : ""}
    ${m.dice ? `<h3>Кости по уровням</h3><div class="chips-row">${Object.entries(m.dice).map(([l, d]) => btn("rolldmg", `ур. ${l}: ${esc(d)}`, d, "btn subtle")).join("")}</div>` : ""}</section>`, back);
}
function itemCard(id) {
  const v = DATA.items[id];
  return cardHtml(esc(v[0]), itemPic(id, v[0], v[4]) ? `<img class="${v[4] ? "pixel" : "ico"}" src="${itemPic(id, v[0], v[4])}" alt="" width="40" height="40">` : "", `<section>${dl([["Вид", ITEM_KIND[v[1]] || esc(v[1])], ["Цена", v[2] ? "₽" + v[2] : "не продаётся"]], "one")}<div class="pre">${desc("items", id, v[3])}</div></section>
    <div class="actions">${isBlank(T()) ? "" : btn("give", `Положить в инвентарь: ${esc(T().name)}`, id, "btn success")}</div>`, "#/items");
}

/* ---------- справочник ---------- */
const para = text => String(text).replace(/\n/g, " ");
/* таблицы, которые сайт строит из данных, строим из тех же данных сами */
const GENERATED = {
  abilities:() => Object.entries(DATA.abilities).sort((a, b) => a[1][0].localeCompare(b[1][0])).map(([id, v]) => `<p class="small"><b>${esc(v[0])}</b>: ${desc("abilities", id, v[1])}</p>`).join(""),
  specializations:() => `<p class="small">Выбирается на 1, 7 и 18 уровнях. Одну и ту же можно брать повторно: каждый ранг снова даёт бонус тренеру и ещё +1 ко всем навыкам ваших покемонов этого типа. Ранги правятся ползунками в листе тренера (кнопка «Изменить»), от 0 до 5.</p><table class="info"><tr><th>Специализация</th><th>Тип</th><th>Бонус тренеру</th></tr>${Object.entries(SPECS).map(([k, v]) => `<tr><td>${v[0]}${enTag(v[0], SPEC_EN[k])}</td><td>${types([v[1]])}</td><td>${v[3] ? "+1 " + ABRU[v[3]] : skillName(v[2])}</td></tr>`).join("")}</table>`,
  "status-conditions":() => Object.values(STATUS).map(v => `<h3>${v[0]}</h3><p>${v[1]}</p>`).join(""),
  "trainer-paths":() => Object.entries(PATHS).map(([k, [name, list]]) => `<h2>${name}${enTag(name, PATH_EN[k])}</h2>${list.map(([l, n, text]) => `<h3>${n} <span class="soft small">${l} ур.</span></h3><p>${text}</p>`).join("")}`).join(""),
  "trainer-origins":() => DATA.origins.map(o => `<h3>${o.ru}</h3><p>${o.about}</p><p class="small"><b>${esc(featRu(o.feat))}</b>${enTag(featRu(o.feat), o.feat)}: ${esc(o.effect)}</p>`).join(""),
};
/* на сайте оригинала эти таблицы и списки рисует скрипт, поэтому в тексте они пустые: заполняем их на месте */
const DND_MON_FEATS = {"Alert":"", "Charger":"при рукопашных приёмах", "Durable":"", "Elemental Adept":"выберите тип покемона", "Observant":"", "Resilient":"", "Savage Attacker":"", "Sentinel":"", "Skill Expert":"кроме Обращения с животными", "Skilled":"кроме Обращения с животными", "Skulker":"", "Speedy":"", "Tough":""};
const intoTable = (html, rows) => html.replace(/<tbody>\s*<\/tbody>/, () => `<tbody>${rows}</tbody>`);
const intoList = (html, rows) => html.replace(/<ul>\s*<\/ul>/, () => `<ul>${rows}</ul>`);
const withDb = (title, name) => { const rec = dndFind("feats", name); return rec ? `<details data-key="ref-${esc(name)}"><summary>${title}</summary>${dndText(rec)}</details>` : title; };
const FILLED = {
  natures:html => intoTable(html, Object.entries(NATURES).map(([k, v], i) => `<tr><td>${4 * i + 1}–${4 * i + 4}</td><td>${natureName(k)}${enTag(natureName(k), k)}</td><td>${v.length ? "+1 " + ABRU[v[0]] : "—"}</td><td>${v.length ? "−1 " + ABRU[v[1]] : "—"}</td></tr>`).join("")),
  "pokemon-leveling":html => intoTable(html, XP.map((x, i) => `<tr><td>${i + 1}</td><td>${x.toLocaleString("ru-RU")}</td></tr>`).join(""))
    .replace("Инструмент ниже подскажет, сколько опыта он даёт.</p>", () => `Инструмент ниже подскажет, сколько опыта он даёт.</p><div class="xpcalc"><label>Уровень <input id="xp-level" type="number" min="1" max="20" value="1" inputmode="numeric"></label><label>SR <select id="xp-sr">${["1/8", "1/4", "1/2", ...Array.from({length:15}, (_, i) => String(i + 1))].map(v => `<option${v === "1" ? " selected" : ""}>${v}</option>`).join("")}</select></label><span>Опыт: <output id="xp-out">200</output></span></div>`),
  feats:html => {
    const trainer = Object.keys(DATA.trainerFeats).map(n => `<li>${withDb(`${esc(featRu(n))}${enTag(featRu(n), n)}`, n)}</li>`).join("");
    const dnd = Object.entries(DND_MON_FEATS).map(([n, q]) => `<li>${withDb(`${esc(featRu(n, true))}${enTag(featRu(n, true), n)}${q ? ` (${q})` : ""}`, n)}</li>`).join("");
    const own = Object.entries(DATA.monFeats).filter(([n]) => !Object.hasOwn(DND_MON_FEATS, n)).map(([n, v]) => `<h3>${esc(featRu(n, true))}${enTag(featRu(n, true), n)}</h3><p>${esc(typeof v === "string" ? v : v.desc || "")}</p>`).join("");
    const note = DNDSU ? "" : '<p class="small soft">Описания черт D&D появятся, когда рядом с листом лежит база dnd.su.</p>';
    return intoList(html, dnd).replace(/<\/ul>/, () => `</ul>${own}`)
      .replace(/(<\/section>)/, (all) => `<details class="trainerfeats" data-key="ref-trainer-feats"><summary>Черты тренера из этого листа</summary>${note}<ul>${trainer}</ul></details>${all}`);
  },
  faq:html => intoList(html, [...html.matchAll(/<h3 id="([^"]*)">(.*?)<\/h3>/g)].map(m => `<li><a href="#${m[1]}">${m[2]}</a></li>`).join("")),
};
document.addEventListener("input", e => {
  if (e.target.id !== "xp-level" && e.target.id !== "xp-sr") return;
  const level = Number(document.getElementById("xp-level").value), [up, down] = document.getElementById("xp-sr").value.split("/");
  const ok = Number.isInteger(level) && level >= 1 && level <= 20;
  document.getElementById("xp-out").textContent = ok ? (200 * level * up / (down || 1)).toLocaleString("ru-RU") : "—";
});
function rulesSide() {
  return `<h1>Справочник</h1>${searchBox("Поиск по разделам")}<nav class="roster toc" id="rows">${tocHtml()}</nav>`;
}
function tocHtml() {
  return DATA.rules.toc.map(([title, entries]) => {
    const found = entries.filter(([slug, name, en]) => matches(name) || matches(en) || DATA.rules.pages[slug].h.toLowerCase().includes(needle()));
    return found.length ? `<h3>${title}</h3>${found.map(([slug, name, en]) => `<a class="trow one ${ui.entry === slug ? "on" : ""}" href="#/rules/${slug}"><span>${esc(name)}${enTag(name, en)}</span></a>`).join("")}` : "";
  }).join("") || '<p class="small">Ничего не найдено.</p>';
}
function rulesCard(slug) {
  const page = DATA.rules.pages[slug], [, name, en] = DATA.rules.toc.flatMap(g => g[1]).find(e => e[0] === slug);
  const made = GENERATED[slug];
  /* оглавление страницы, как на dnd.su: по заголовкам второго уровня */
  const heads = [];
  const text = FILLED[slug] ? FILLED[slug](page.h) : page.h;
  const body = (text + (made ? `<section>${made()}</section>` : "")).replace(/<h2( id="([^"]*)")?>(.*?)<\/h2>/g, (all, attr, id, text) => {
    const anchor = id || "part-" + heads.length;
    heads.push([anchor, text.replace(/<[^>]+>/g, "")]);
    return `<h2 id="${anchor}">${text}</h2>`;
  });
  const toc = heads.length > 2 ? `<nav class="contents"><b>Содержание</b><ul>${heads.map(([id, text]) => `<li><a href="#${id}">${text}</a></li>`).join("")}</ul></nav>` : "";
  return cardHtml(`${esc(name)}${enTag(name, en)}`, "", `<div class="rules">${page.lost && !made && !FILLED[slug] ? '<p class="small soft">Часть интерактивных блоков этой страницы не перенесена: смотрите на poke5e.app.</p>' : ""}${toc}${body}</div>`, "#/rules");
}

/* ---------- список тренеров ---------- */
function trainerRows() {
  return state.chars.filter(c => !isBlank(c) && (matches(c.name) || c.tags.toLowerCase().includes(needle()))).map(c => `<div class="entry"><button class="tbubble${tintClass(c)}"${tintStyle(c)} data-act="open" data-arg="${c.id}">
      <span class="token">${c.avatar ? `<img src="${c.avatar}" alt="">` : esc(c.name.slice(0, 2))}</span><span class="tname">${esc(c.name)}</span>
      <span class="tinfo">Ур. <b>${c.level}</b>${has(PATHS, c.path) ? ` • ${PATHS[c.path][0]}` : ""} • покемонов: ${c.team.length}</span></button>
      <span class="order">${btn("tup","▲",c.id)}${btn("tdown","▼",c.id)}</span></div>`).join("");
}
function trainerListPage() {
  const rows = trainerRows();
  return listPage(`<h1>Список тренеров</h1><div class="row between"><button class="linkish small" data-act="files">Импорт по сохранению &gt;</button>${API ? '<button class="linkish small" data-act="connectopen">Подключить листы с другого устройства &gt;</button>' : ""}${btn("newchar","+ Новый тренер","","btn")}</div>
    ${searchBox("Поиск")}<div class="roster" id="rows">${rows || `<div class="getstarted"><p>Здесь появятся ваши тренеры.</p>${btn("newchar","Создать тренера","","btn big")}</div>`}</div>`, "");
}

/* ---------- прочие разделы ---------- */
const staticPage = (title, body) => `<div class="page static"><div class="main">${cardHtml(title, "", body)}</div></div>`;
function sectionView() {
  const s = ui.section, e = ui.entry;
  if (s === "pokemon") return listPage(sideList(s, "Покемоны"), has(DATA.species, e) ? speciesCard(e) : "");
  if (s === "moves") return listPage(sideList(s, "Приёмы"), has(DATA.moves, e) ? moveCard(e) : "");
  if (s === "tms") return listPage(sideList(s, "TM"), has(DATA.tms, e) && DATA.moves[DATA.tms[e]] ? moveCard(DATA.tms[e], e, "#/tms") : "");
  if (s === "table") return tableView();
  if (s === "items") return listPage(sideList(s, "Предметы"), has(DATA.items, e) ? itemCard(e) : "");
  if (s === "rules") return listPage(rulesSide(), has(DATA.rules.pages, e) ? rulesCard(e) : "");
  if (s === "resources") return staticPage("Ресурсы", DATA.rules.resources.map(r => `<section><h2>${esc(r.name)}</h2><p>${esc(r.description)}</p><ul>${(r.details || "").split("\n").filter(x => x.startsWith("- ")).map(x => `<li>${esc(x.slice(2))}</li>`).join("")}</ul><p><a class="btn" href="${esc(r.href)}" target="_blank" rel="noopener">${esc(r.cta)}</a></p></section>`).join(""));
  if (s === "fakemon") return staticPage("Fakemon", '<section><p>Редактор своих видов покемонов <b>пока не перенесён</b>. В оригинале он хранит виды на сервере сайта.</p></section>');
  if (s === "encounter-tool") return staticPage("Инструмент встреч", '<section><p>Подбор встреч для мастера <b>пока не перенесён</b>.</p><p><a href="#/rules/encounters">Правила встреч в справочнике</a></p></section>');
  if (s === "backups") return staticPage("Резервные копии", `<section><p class="small">${syncOn() ? "Листы хранятся в этом браузере и синхронизируются с сервером." : "Всё хранится в этом браузере."} Здесь можно сохранить сразу всех тренеров одним текстом.</p><textarea id="allbox" rows="8" aria-label="Все тренеры">${esc(JSON.stringify(state.chars.filter(c => !isBlank(c))))}</textarea>
    <div class="row">${btn("copyall","Копировать","","btn")}${window.top === window ? btn("downall","Скачать файл","","btn") : ""}${btn("importall","Восстановить из текста","","btn subtle")}</div><p><label class="small">Или файл: <input type="file" id="allfile" accept=".json,application/json"></label></p><p id="allmsg" class="warn small"></p></section>`);
  if (s === "settings") return staticPage("Настройки", `<section><h3>Оформление</h3><div class="row">${btn("night","☀ День","0",`btn ${isNight() ? "subtle" : ""}`)}${btn("night","☾ Ночь","1",`btn ${isNight() ? "" : "subtle"}`)}</div>
    <h3>Размер текста</h3><div class="row">${[["m","Обычный"],["l","Крупный"],["xl","Очень крупный"]].map(([k, n]) => btn("textsize", n, k, `btn ${look.size === k ? "" : "subtle"}`)).join("")}</div>
    <h3>Кубики</h3><div class="row">${btn("diceanim","Бросать с анимацией","1",`btn ${diceAnimated() ? "" : "subtle"}`)}${btn("diceanim","Только результат","0",`btn ${diceAnimated() ? "subtle" : ""}`)}</div><p class="small">Цвет кубиков</p>${diceColorPicker()}
    ${API && !viewMode ? `<h3>Синхронизация</h3><div class="row">${btn("share","Поделиться и синхронизация","","btn")}${btn("connectopen","Подключить листы","","btn subtle")}</div>` : ""}
    <h3>База dnd.su</h3><p class="small">${DNDSU ? `Подключена: черт ${dndNames("feats").length}, рас ${dndNames("races").length}, предысторий ${dndNames("backgrounds").length}, предметов ${dndNames("items").length}.` : "Не найдена. Положите файл <b>dndsu-2024.js</b> рядом с index.html и обновите страницу."}</p></section>
    <section><h2>Лицензии и источники</h2><p class="small">Основано на <a href="https://github.com/Auroratide/poke5e" target="_blank" rel="noopener">poke5e</a> (<a href="https://poke5e.app" target="_blank" rel="noopener">poke5e.app</a>). Код оригинала — лицензия ISC:</p>
    <details data-key="isc"><summary>Текст лицензии ISC</summary><pre class="license-text">${esc(ISC_LICENSE)}</pre></details>
    <p class="small">Области приёмов и накладываемые состояния на игровом столе взяты из данных <a href="https://github.com/MissingGlitch/pokemon5e-foundry-module" target="_blank" rel="noopener">pokemon5e-foundry-module</a>. Лицензия MIT:</p>
    <details data-key="mit"><summary>Текст лицензии MIT</summary><pre class="license-text">${esc(MIT_MODULE)}</pre></details>
    <p class="small">Данные Pokémon 5e — неофициальный фанатский контент, не одобрен и не поддерживается Wizards of the Coast, Game Freak или Nintendo. Части материалов могут принадлежать им.</p></section>`);
  return "";
}
const loader = () => `<span class="loader" role="status" aria-label="Загрузка">${ICON.pokemon}</span>`;
const isNight = () => document.documentElement.classList.contains("night");

/* ---------- навигация ---------- */
function applyRoute(path) {
  const [section = "", entry = "", sub = ""] = path.replace(/^#\/?/, "").split("/").map(x => { try { return decodeURIComponent(x); } catch { return ""; } });
  const next = TABLE_MODE ? "table" : NAV.some(n => n[0] === section) ? section : "trainers";
  if (next !== ui.section) { ui.q = ""; ui.type = ""; ui.kind = ""; ui.sort = ""; ui.desc = false; }
  ui.section = next; ui.entry = entry; ui.sub = sub;
  if (next === "trainers") { if (!["builder", "monbuilder"].includes(ui.screen) || section) { ui.screen = section && !viewMode ? "list" : ui.screen === "mon" ? "mon" : "trainer"; ui.edit = false; } }
}
function navigate(path) {
  closeMenu();
  applyRoute(path);
  try { if (location.hash !== path) history.pushState(null, "", path); } catch {}
  render();
}
addEventListener("popstate", () => { applyRoute(location.hash); render(); });
document.addEventListener("click", e => {
  const a = e.target.closest("a[href^='#']");
  if (!a || a.target === "_blank") return;
  e.preventDefault();
  const href = a.getAttribute("href");
  if (href.startsWith("#/")) navigate(href);
  else document.getElementById(href.slice(1))?.scrollIntoView({behavior:"smooth"});
});
document.addEventListener("input", e => {
  if (e.target.id !== "sq") return;
  ui.q = e.target.value;
  $("#rows").innerHTML = ui.section === "rules" ? tocHtml() : ui.section === "trainers" ? trainerRows() : listHtml(ui.section);
});
document.addEventListener("change", e => {
  if (e.target.id === "stype") { ui.type = e.target.value; $("#rows").innerHTML = listHtml(ui.section); }
  if (e.target.id === "skind") { ui.kind = e.target.value; $("#rows").innerHTML = listHtml(ui.section); }
  if (e.target.id === "allfile") e.target.files[0]?.text().then(importAll);
});
function importAll(text) {
  if (viewMode) return;
  try {
    const raw = JSON.parse(text);
    const list = (Array.isArray(raw) ? raw : [raw]).filter(x => x && Array.isArray(x.team)).map(cleanTrainer);
    if (!list.length) throw 0;
    list.forEach(t => { if (state.chars.some(c => c.id === t.id)) t.id = uid(); state.chars.push(t); });
    state.chars = state.chars.filter(c => !isBlank(c));
    save(); render(); $("#allmsg").textContent = `Добавлено тренеров: ${list.length}.`;
  } catch { $("#allmsg").textContent = "Это не похоже на сохранение листа."; }
}

/* ---------- броски с листа и лоток кубиков ---------- */
/* mode — из rollMode: при преимуществе или помехе кидаются два d20 */
function d20(title, bonus, mode, more) {
  const side = mode?.side || "";
  return rollDice(side ? [20, 20] : [20], {...more, title, hue:210, summary:v => {
    const keep = side && (side === "adv" ? v[1] > v[0] : v[1] < v[0]) ? 1 : 0, n = v[keep];
    return {total:n + (bonus || 0), chips:v.map((x, i) => [x, i !== keep]), dropped:v.map((_, i) => i).filter(i => i !== keep),
      note:`${bonus === null ? "" : `<span>${sign(bonus)}</span>`}${n === 20 ? "<em>крит!</em>" : n === 1 ? "<em>провал</em>" : ""}${whyHtml(mode)}${mode?.extra || ""}`};
  }});
}
/* бросает инициативу и возвращает итог. ref — какую фишку на столе это касается */
async function rollInit(t, p, name, ref) {
  const {bonus, mode} = initCalc(t, p);
  if (spendOnce(t, p, mode)) commit();
  const v = await d20(`${name}: инициатива`, bonus, mode, ref && {init:ref});
  return (mode.side === "adv" ? Math.max(...v) : mode.side === "dis" ? Math.min(...v) : v[0]) + bonus;
}
function parseDice(text) {
  const spec = [];
  let flat = 0;
  for (const [, sgn, count, sides, plain] of String(text).replace(/\s+/g, "").matchAll(/([+-]?)(?:(\d*)d(\d+)|(\d+))/g)) {
    if (sides) { if ([4,6,8,10,12,20].includes(+sides)) for (let i = 0; i < Math.min(20, +count || 1); i++) spec.push(+sides); }
    else flat += (sgn === "-" ? -1 : 1) * +plain;
  }
  return {spec, flat};
}
/* mode: преимущество или помеха на урон — всё бросается дважды; times — множитель (Berserk) */
function rollDamage(text, title = "Урон", mode, times = 1) {
  const {spec, flat} = parseDice(text);
  if (!spec.length) return;
  const side = mode?.side || "", n = spec.length;
  rollDice(side ? [...spec, ...spec] : spec, {title, hue:355, summary:v => {
    const sum = list => list.reduce((a, c) => a + c, 0);
    const second = side && (side === "adv" ? sum(v.slice(n)) > sum(v.slice(0, n)) : sum(v.slice(n)) < sum(v.slice(0, n)));
    const used = i => !side || (i >= n) === !!second;
    return {total:(sum(v.filter((_, i) => used(i))) + flat) * times, chips:v.map((x, i) => [x, !used(i)]), dropped:v.map((_, i) => i).filter(i => !used(i)),
      note:`${flat ? `<span>${sign(flat)}</span>` : ""}${times > 1 ? `<span>×${times}</span>` : ""}${whyHtml(mode)}`};
  }});
}
/* бросок покемона: узнать преимущество, потратить разовые эффекты, перерисовать лист */
function monRoll(ref) {
  if (!ref) return null;
  const t = T(), p = ui.screen === "mon" ? M() : null;
  const mode = rollMode(t, p, ref);
  if (p && mode.r.kind === "skill" && specBonus(t, p)) mode.extra = `<span class="why">в том числе +${specBonus(t, p)} от специализации тренера</span>`;
  mode.times = p && mode.r.kind === "dmg" && hasAb(p, "berserk") && lowHp(t, p) ? 2 : 1;
  if (spendOnce(t, p, mode)) commit();
  return mode;
}
const splitArg = arg => { const i = arg.lastIndexOf("|"); return i < 0 ? ["", arg] : [arg.slice(0, i), arg.slice(i + 1)]; };
function rollOne(sides, {title, mod = 0, hue = 275} = {}) {
  return rollDice([sides], {title, hue, summary:([v]) => ({total:v + mod, chips:[[v, false]], note:mod ? `<span>${sign(mod)}</span>` : ""})});
}
function diceColorPicker() {
  const cur = diceColor();
  return `<div class="dicecolors" role="group" aria-label="Цвет кубиков"><button class="swatch auto${cur ? "" : " on"}" data-act="dicecolor" data-arg="" title="Разные (как было)" aria-label="Разные цвета"></button>${DICE_COLORS
    .map(([c, name]) => `<button class="swatch${cur === c ? " on" : ""}" data-act="dicecolor" data-arg="${c}" style="background:${c}" title="${name}" aria-label="${name}"></button>`).join("")}<input type="color" id="dicecolor" value="${cur || "#7b3fe4"}" title="Свой цвет" aria-label="Свой цвет кубиков"></div>`;
}
/* ---------- меню кубиков: колонка над кнопкой ---------- */
const DIE_SHAPE = {4:"50,6 96,87 4,87", 6:"15,15 85,15 85,85 15,85", 8:"50,3 94,50 50,97 6,50", 10:"50,3 96,43 50,97 4,43",
  12:"50,4 96,37 79,92 21,92 4,37", 20:"50,3 92,26 92,74 50,97 8,74 8,26"};
const dieIcon = n => `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="${DIE_SHAPE[n]}"/><text x="50" y="${n === 4 ? 67 : n === 10 ? 47 : 53}">${n}</text></svg>`;
const TRAY_DIE = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4L90 27V73L50 96L10 73V27Z M50 4L74 66H26Z M10 27L26 66L50 96L74 66L90 27 M10 27H90 M10 73L26 66 M90 73L74 66"/></svg>';
function trayPopup() {
  const side = (arg, label) => `<button class="${ui.diceSide === arg ? "on" : ""}" data-act="trayside" data-arg="${arg}" aria-pressed="${ui.diceSide === arg}">${label}</button>`;
  if (ui.trayPop === "mod") return `<div class="tray-pop" role="group" aria-label="Модификатор, преимущество и помеха">
    <div class="tray-mod"><span>+/−</span><b>${ui.diceMod ? sign(ui.diceMod) : 0}</b>
      <button data-act="traystep" data-arg="-1" aria-label="Меньше">−</button><button data-act="traystep" data-arg="1" aria-label="Больше">+</button></div>
    <div class="tray-sides">${side("dis", "Помеха")}${side("adv", "Преимущество")}</div></div>`;
  if (ui.trayPop === "color") return `<div class="tray-pop">${diceColorPicker()}</div>`;
  return "";
}
function tray(fresh) {
  const mod = ui.diceMod || 0, side = ui.diceSide || "";
  const tool = (act, arg, label, inner, cls = "") => `<button class="${cls}" data-act="${act}" data-arg="${arg}" title="${label}" aria-label="${label}">${inner}</button>`;
  const bar = !ui.tray ? "" : `<div class="tray-row">${trayPopup()}<div class="tray-bar" role="toolbar" aria-label="Кубики">
    ${[4, 6, 8, 10, 12, 20].map(s => tool("traydie", s, "d" + s, dieIcon(s), s === 20 ? side : "")).join("")}
    <i class="tray-sep"></i>
    ${tool("traypop", "mod", "Модификатор, преимущество и помеха", `<b>${mod || side ? (mod ? sign(mod) : "") + (side === "adv" ? "▲" : side === "dis" ? "▼" : "") : "+/−"}</b>`, `${side}${ui.trayPop === "mod" ? " on" : ""}`)}
    ${tool("traypop", "color", "Цвет кубиков", wheelSvg(WHEEL_ICON.color), ui.trayPop === "color" ? "on" : "")}
  </div></div>`;
  return `<div class="tray${ui.tray ? " open" : ""}${fresh ? " fresh" : ""}">${bar}<button class="tray-main" data-act="tray" aria-label="Бросить кубик" aria-expanded="${!!ui.tray}">${ui.tray ? "✕" : TRAY_DIE}</button></div>`;
}
/* бросок из колонки: модификатор и преимущество действуют один раз */
function trayRoll(sides) {
  if (![4, 6, 8, 10, 12, 20].includes(sides)) return;
  const mod = ui.diceMod || 0, side = sides === 20 ? ui.diceSide || "" : "";
  ui.diceMod = 0; ui.trayPop = "";
  if (sides === 20) ui.diceSide = "";                 /* на других кубиках преимущество ждёт своего d20 */
  redrawTray();
  const title = "d" + sides + (side === "adv" ? " с преимуществом" : side === "dis" ? " с помехой" : "");
  if (sides === 20) return d20(title, mod || null, side ? {side, adv:[], dis:[]} : null);
  return rollOne(sides, {title, mod});
}
const redrawTray = fresh => { const el = $(".tray"); if (el) el.outerHTML = tray(fresh); };
function setDiceColor(c) {
  try { isDiceColor(c) ? localStorage.setItem(DICE_COLOR_KEY, c) : localStorage.removeItem(DICE_COLOR_KEY); } catch {}
  ui.section === "settings" ? render() : redrawTray();
}
document.addEventListener("change", e => { if (e.target.id === "dicecolor") setDiceColor(e.target.value); });

const siteActions = {
  menu:openMenu,
  menuclose:closeMenu,
  more:() => { ui.more = !ui.more; const f = $(".foot-extra"), b = $(".foot-more"); f.classList.toggle("open", ui.more); b.setAttribute("aria-expanded", ui.more); b.firstChild.textContent = ui.more ? "Меньше " : "Больше "; },
  sort:key => { ui.desc = ui.sort === key ? !ui.desc : false; ui.sort = key; render(); },
  shiny:() => { ui.shiny = !ui.shiny; render(); },
  zoom:() => { const src = $(".art img.zoom")?.src; if (src) dialog("Арт", `<img class="zoomed" src="${src}" alt="">`); },
  open:id => { state.cur = id; ui.screen = "trainer"; ui.edit = false; try { history.pushState(null, "", "#/"); } catch {} commit(); },
  tup:id => shiftTrainer(id, -1),
  tdown:id => shiftTrainer(id, 1),
  take:id => { ui.entry = ""; try { history.pushState(null, "", "#/"); } catch {} openMonBuilder(id); },
  give:id => { addItem(id, "", 1); save(); dialog("Инвентарь", `<p>${esc(DATA.items[id][0])} теперь у тренера ${esc(T().name)}.</p>`); },
  textsize:v => { look.size = v; applyLook(); render(); },
  night:v => { document.documentElement.classList.toggle("night", v === "1"); try { localStorage.setItem(KEY + "-night", v); } catch {} render(); },
  diceanim:v => { try { localStorage.setItem(DICE_KEY, v); } catch {} render(); },
  copyall:() => { const box = $("#allbox"), fail = () => { box.select(); $("#allmsg").textContent = "Текст выделен: нажмите Ctrl+C."; }; navigator.clipboard ? navigator.clipboard.writeText(box.value).then(() => $("#allmsg").textContent = "Скопировано.", fail) : fail(); },
  downall:() => saveFile("trainers.json", $("#allbox").value),
  importall:() => importAll($("#allbox").value),
  tray:() => { ui.tray = !ui.tray; ui.trayPop = ""; redrawTray(ui.tray); },
  traydie:n => trayRoll(+n),
  traypop:k => { ui.trayPop = ui.trayPop === k ? "" : k; redrawTray(); },
  traystep:v => { ui.diceMod = clamp((ui.diceMod || 0) + (+v < 0 ? -1 : 1), -30, 30); redrawTray(); },
  trayside:v => { ui.diceSide = ui.diceSide === v || (v !== "adv" && v !== "dis") ? "" : v; redrawTray(); },
  dicecolor:c => setDiceColor(c),
  initroll:arg => { const t = T(), p = arg ? t.team.find(x => x.id === arg) : null; if (!arg || p) rollInit(t, p, p ? monName(p) : t.name, {sid:t.id, pid:p?.id || ""}); },
  check:arg => { const [title, bonus] = splitArg(arg), mode = monRoll(actEl?.dataset.roll); d20(title, +bonus, mode); },
  rolldmg:arg => { const [title, dice] = splitArg(arg), mode = monRoll(actEl?.dataset.roll); rollDamage(dice, title || "Урон", mode, mode?.times); },
};
function shiftTrainer(id, step) {
  const i = state.chars.findIndex(c => c.id === id), j = i + step;
  if (i < 0 || j < 0 || j >= state.chars.length) return;
  [state.chars[i], state.chars[j]] = [state.chars[j], state.chars[i]];
  commit();
}
function saveFile(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], {type:"application/json"}));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
