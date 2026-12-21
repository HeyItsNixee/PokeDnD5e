/* ================= интерфейс: структура как на poke5e.app ================= */
window.ART = window.ART || {};
const SIZES = {tiny:"Крошечный",small:"Маленький",medium:"Средний",large:"Большой",huge:"Огромный",gargantuan:"Громадный",varies:"Разный"};
const GENDERS = {"":"—",male:"♂ Самец",female:"♀ Самка",none:"Без пола"};
const STATUS_COLOR = {Asleep:"#9dc3f5",Burned:"#ff9a52",Frozen:"#7ff0d4",Paralysis:"#f6d54a",Poisoned:"#d98cf0",BadlyPoisoned:"#b076f5"};
const EGG = {monster:"Монстр",grass:"Растение",bug:"Жук",flying:"Летающие","water-1":"Водные 1","water-2":"Водные 2","water-3":"Водные 3",field:"Полевые",fairy:"Фея","human-like":"Человекоподобные",mineral:"Минерал",amorphous:"Аморфные",ditto:"Дитто",dragon:"Дракон",undiscovered:"Неизвестно"};

const moveTable = m => m.tb ? `<table class="mtable"><thead><tr>${m.tb[0].map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${m.tb.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "";
const desc = (kind, id, en) => DATA.ru[kind][id] ? esc(DATA.ru[kind][id]) : `<span class="en" title="Ещё не переведено">EN</span>${esc(en)}`;

/* ---------- картинки ---------- */
const png = b => `data:image/png;base64,${b}`;
const spriteSrc = id => window.SPRITES?.[id] ? png(window.SPRITES[id]) : "";
const loading = new Set();
function artOf(spId) {
  const c = DATA.species[spId].c;
  if (window.ART[c]) return window.ART[c][spId];
  if (window.NO_ART) return null;
  if (!loading.has(c)) {
    loading.add(c);
    const s = document.createElement("script");
    s.src = `img/art/${c}.js`;
    s.onload = () => render();
    document.body.appendChild(s);
  }
  return null;
}
/* mega: null или {shot} — картинка мега-формы; пока её нет, остаётся обычный спрайт с подсветкой */
const sprite = (spId, shiny, itemId, mega = null) => {
  const src = mega?.shot || (shiny && artOf(spId)?.[2] ? png(artOf(spId)[2]) : spriteSrc(spId));
  const held = itemId && DATA.items[itemId]?.[4];
  return `<span class="sprite${mega ? " mega" : ""}">${src ? `<img${mega?.shot ? ' class="megaart"' : ""} src="${src}" alt="">` : "<b>?</b>"}${held ? `<img class="held" src="${png(held)}" alt="">` : ""}</span>`;
};
function portrait(p) {
  const form = megaForm(p), shot = form && megaPic(form.f);
  if (shot) return `<img class="megapic" src="${shot}" alt="${esc(form.n)}">`;
  const gshot = p.dyn === "g" && gmaxPic(gmaxFileOf(p.sp));
  if (gshot) return `<img class="megapic" src="${gshot}" alt="Gigantamax">`;
  if (p.avatar) return `<img class="photo" src="${p.avatar}" alt="">`;
  const a = artOf(p.sp), pic = a && (p.shiny && a[1] || a[0]);
  if (pic) return `<img src="data:image/webp;base64,${pic}" alt="${esc(sp(p).n)}">`;
  return spriteSrc(p.sp) ? `<img src="${spriteSrc(p.sp)}" alt="" style="image-rendering:pixelated">` : "<b>?</b>";
}
const unphoto = (target, has_) => has_ ? `<button class="linkish tiny" data-act="noavatar" data-arg="${target}">Убрать фото</button>` : "";
/* фото сжимаем до 400px, чтобы влезало в хранилище браузера */
function readImage(file, done) {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const k = Math.min(1, 400 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    done(c.toDataURL("image/webp", .85));
  };
  img.onerror = () => { URL.revokeObjectURL(url); dialog("Фото", "<p>Не получилось прочитать этот файл как картинку.</p>"); };
  img.src = url;
}

/* ---------- кусочки разметки ---------- */
const types = list => `<span class="types">${list.map(x => `<span style="background:var(--${esc(x)})">${esc(TYPES[x]?.[0] || x)}</span>`).join("")}</span>`;
const section = (title, html) => `<section><h2>${title}</h2>${html}</section>`;
const dl = (pairs, cls = "") => `<dl class="flat ${cls}">${pairs.filter(x => x && x[1] !== "" && x[1] !== null).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
const meter = (cur, max, cls) => { const r = max ? clamp(cur / max, 0, 1) : 0; return `<div class="meter"><i class="${cls || (r > .5 ? "" : r > .2 ? "mid" : "low")}" style="width:${r * 100}%"></i></div>`; };
const numInput = (key, value, label, extra = "") => `<input class="num" type="number" data-f="${key}" value="${esc(value)}" aria-label="${label}" ${extra}>`;
const statusTag = s => has(STATUS, s) ? `<span class="status" style="background:${STATUS_COLOR[s]}">${STATUS[s][0]}</span>` : "";
/* mon: {t, p} — броски покемона, с учётом преимущества и помехи */
const rollAttr = (mon, ref) => { if (!mon) return {cls:"", attr:"", title:""}; const m = markOf(mon.t, mon.p, ref); return {cls:m.cls, attr:` data-roll="${esc(ref)}"`, title:m.title}; };
const attrBlock = (scores, who, mon) => `<div class="attrs">${AB.map(a => `<b>${ABRU[a]}</b>`).join("")}${AB.map((a, i) => {
  const text = `${scores[i]} (${sign(mod(scores[i]))})`;
  const r = rollAttr(mon, "check:" + a);
  return who ? `<button class="roll${r.cls}" data-act="check" data-arg="${esc(who)}: проверка ${ABRU[a]}|${mod(scores[i])}"${r.attr} title="${esc(r.title || "Бросить d20")}">${text}</button>` : `<span>${text}</span>`;
}).join("")}</div>`;
/* вся строка — одна кнопка броска; владение настраивается только в конструкторе */
const profRow = (rank, name, value, title, mon, ref) => { const r = rollAttr(mon, ref); return `<button class="prof roll${r.cls}" data-act="check" data-arg="${esc(title || name)}|${value}"${r.attr} title="${esc(r.title || "Бросить d20 " + sign(value))}"><i>${rank === 2 ? "★" : rank ? "⦿" : ""}</i><span>${name}</span><b>${sign(value)}</b></button>`; };
const paragraphs = text => `<div class="pre small">${esc(text)}</div>`;
const featList = (feats, mon) => feats.map(f => {
  const ru = featRu(f.name, mon), rec = mon && !Object.hasOwn(DND_MON_FEATS, f.name) ? null : dndFind("feats", f.name);
  return `<div class="feat"><p class="small"><b>${esc(ru)}</b>${enTag(ru, f.name)}${f.desc ? `: ${esc(f.desc)}` : ""}</p>${rec ? dndText(rec) : ""}</div>`;
}).join("");
const featEditor = (owner, feats) => `${feats.map((f, i) => `<div class="row"><b>${esc(featRu(f.name, owner === "p"))}</b><input class="grow" data-f="${owner}.feats.${i}.desc" value="${esc(f.desc)}" placeholder="Что даёт" aria-label="Описание черты">${btn("delfeat","✕",`${owner}:${i}`,"btn subtle mini")}</div>`).join("")}
  <div class="row"><input id="feat-${owner}" list="feats" placeholder="Название черты" aria-label="Новая черта">${btn("addfeat","+ Черта",owner,"btn mini")}</div><datalist id="feats">${Object.keys(owner === "t" ? DATA.trainerFeats : DATA.monFeats).map(n => `<option value="${esc(n)}">${esc(featRu(n, owner === "p"))}</option>`).join("")}</datalist>`;
const tagsView = tags => tags.trim() ? `<section class="row">${tags.split(",").map(x => x.trim()).filter(Boolean).map(x => `<span class="status" style="background:var(--input);color:var(--text)">${esc(x)}</span>`).join("")}</section>` : "";

/* ---------- левая колонка: список покемонов ---------- */
function rosterEntry(t, p) {
  const hp = curHp(t,p), max = maxHp(t,p), form = megaForm(p);
  return `<div class="entry"><button class="bubble ${ui.screen === "mon" && ui.mon === p.id ? "on" : ""}" data-act="mon" data-arg="${p.id}">
      ${sprite(p.sp, p.shiny, p.items[0], formShot(p))}
      <span style="grid-area:name"><b>${esc(monName(p))}</b>${megaBadge(p)}${dynBadge(p)} ${tradeLock(p.id, t.id) ? '<span class="tradetag" title="Участвует в обмене">⇄</span>' : ""}${statusTag(p.status)}${sp(p).sr > maxSr(t) ? ' <span class="warn tiny" title="SR выше вашего максимума">не слушается</span>' : ""}</span>
      <span style="grid-area:g">${p.gender === "male" ? "♂" : p.gender === "female" ? "♀" : ""}</span>
      <span style="grid-area:bar">${meter(hp, max)}</span>
      <span style="grid-area:hp" class="small">${hp}/${max}</span><span style="grid-area:lv;justify-self:end" class="small">Ур. ${p.level}</span>
    </button><span class="order">${btn("up","▲",p.id)}${btn("down","▼",p.id)}</span></div>`;
}
function rosterList(t) {
  const q = ui.search.toLowerCase();
  const match = p => !q || monName(p).toLowerCase().includes(q) || sp(p).n.toLowerCase().includes(q) || p.tags.toLowerCase().includes(q);
  const team = t.team.filter(p => !p.boxed && match(p)), box = t.team.filter(p => p.boxed && match(p));
  return (team.map(p => rosterEntry(t,p)).join("") || `<p class="small">${q ? "Никого не найдено." : "Пока пусто. Начните со стартового покемона."}</p>`)
    + (box.length ? `<h3>Бокс</h3>${box.map(p => rosterEntry(t,p)).join("")}` : "");
}
/* карта тренера: весь блок открывает профиль */
function trainerCard(t) {
  const max = trainerMaxHp(t), hp = Math.max(0, max - t.lost), on = ui.screen === "trainer";
  const path = has(PATHS, t.path) && t.level >= 2 ? " · " + PATHS[t.path][0] : "";
  return `<button class="tcard${on ? " on" : ""}" data-act="profile" title="Открыть профиль тренера"${on ? ' aria-current="page"' : ""}>
    <span class="tchead"><span>Карта тренера</span><span>${on ? "открыта" : "открыть ›"}</span></span>
    <span class="tcface">${t.avatar ? `<img src="${t.avatar}" alt="">` : esc(t.name.slice(0, 2))}</span>
    <span class="tcbody"><b>${esc(t.name)}</b><span class="small">Ур. ${t.level}${path}</span>
      ${meter(hp, max)}<span class="tcstats small"><span>HP ${hp}/${max}</span><span>КД ${dndAc(t)}</span><span>₽${num(t.money)}</span></span></span>
  </button>`;
}
function side(t) {
  const carried = t.team.filter(p => !p.boxed).length, slots = SLOTS[t.level-1];
  return `<div class="side${tintClass(t)}"${tintStyle(t)}>${trainerCard(t)}
    <div class="row between sidehead"><h1>Покемоны</h1>${btn("add","+ Покемон","","btn")}</div>
    ${state.chars.length > 1 ? `<div class="row"><select class="grow" data-f="cur" aria-label="Тренер">${opts(state.chars.map(c => [c.id, c.name]), t.id)}</select></div>` : ""}
    <div class="row" style="margin-top:.4em"><input class="grow" id="search" placeholder="Поиск" aria-label="Поиск покемона" value="${esc(ui.search)}"><span class="small ${carried > slots ? "warn" : ""}">слоты ${carried}/${slots}</span></div>
    <div class="roster" id="roster">${rosterList(t)}</div></div>`;
}

const warnBox = list => list.length ? `<section class="audit"><details data-key="audit" ${list.length < 4 ? "open" : ""}><summary>⚠ Не по правилам или не заполнено: ${list.length}</summary><ul>${list.map(x => `<li>${x.mon ? `<button class="linkish" data-act="mon" data-arg="${x.mon}">${esc(x.text)}</button>` : esc(x.text)}</li>`).join("")}</ul></details></section>` : "";

/* ---------- карточка тренера ---------- */
function hpBlock(owner, cur, max, temp) {
  return `${meter(cur, max)}<div class="hpline"><span class="tiny"><b>HP</b></span>${numInput(owner + ".curHp", cur, "Текущие хиты")}<span>/ ${max}</span>${temp ? `<span class="small">+${temp} врем.</span>` : ""}</div>
    <div class="row"><input class="num" type="number" id="amt" placeholder="0" aria-label="Сколько хитов">${btn("hit","Урон",owner,"btn danger mini")}${btn("heal","Лечить",owner,"btn success mini")}${btn("temp","Временные",owner,"btn subtle mini")}</div>`;
}
const hdBlock = (key, max, die) => `<div class="hdb" style="margin:.5em 0">${meter(max - num(T().used[key]), max, "blue")}<div class="row tiny" style="justify-content:flex-end">Кости хитов ${numInput(key === "hd" ? "t.hdLeft" : "p.hdLeft", Math.max(0, max - num(T().used[key])), "Кости хитов", `min="0" max="${max}"`)} / ${max} (d${die})</div></div>`;
const moneyBlock = t => `<div class="wallet"><div class="hpline"><label class="tiny" for="money"><b>Деньги</b></label><span>₽</span><input id="money" class="num" type="number" data-f="t.money" value="${esc(t.money)}"></div>
    <div class="row"><input class="num" type="number" id="cash" min="0" placeholder="0" aria-label="Сумма денег">${btn("spend","Потратить","","btn danger mini")}${btn("earn","Получить","","btn success mini")}</div></div>`;
/* ---------- страницы карточки: значок = страница; выбранный крупнее и в цвете. Инвентарь открывается из рюкзака ---------- */
const TABS = {
  t:[["main","Главное"],...(SHOW_DND ? [["dnd","Лист DnD"]] : []),["feats","Умения"],["bio","О персонаже"]],
  p:[["main","Главное"],["moves","Приёмы"],["feats","Умения"],["info","Прочее"],["inv","Сумка"]],
};
const TAB_ICON = {
  main:svg(R(8,20,84,62,10,"") + '<circle class="fill" cx="32" cy="44" r="10"/><path class="fill" d="M16 72c1-11 8-16 16-16s15 5 16 16z"/>' + L(58,40,80,40,"round") + L(58,56,80,56,"round")),
  moves:ICON.moves, bio:ICON.trainers,
  skills:svg([22,50,78].map(y => `<polyline class="stroke round" points="8,${y} 16,${y+8} 29,${y-9}"/>` + L(46,y,92,y,"round")).join("")),
  dnd:svg(P("M50 8L86 20V50C86 72 70 86 50 94 30 86 14 72 14 50V20Z") + L(50,32,50,70,"round") + L(34,50,66,50,"round")),
  feats:svg('<polygon class="stroke" points="50,8 62,37 93,39 69,59 77,90 50,73 23,90 31,59 7,39 38,37"/>'),
  info:svg(R(20,10,60,80,8,"") + L(34,32,66,32,"thin round") + L(34,50,66,50,"thin round") + L(34,68,54,68,"thin round")),
};
const tabKind = () => ui.screen === "mon" ? "p" : "t";
/* по ссылке просмотра рюкзака нет, поэтому там инвентарь — обычная страница */
const pagesOf = kind => viewMode && !TABS[kind].some(x => x[0] === "inv") ? [...TABS[kind], ["inv","Инвентарь"]] : TABS[kind];
const tabOf = kind => ui.tab[kind] === "inv" || TABS[kind].some(([id]) => id === ui.tab[kind]) ? ui.tab[kind] : "main";
const pageName = (kind, id) => TABS[kind].find(x => x[0] === id)?.[1] || (id === "inv" ? "Инвентарь" : id);
let trPg = "";    /* «Умения» и «О персонаже» открываются окном поверх листа, а не отдельной страницей */
const PG = {t:["feats", "bio", "inv"], p:[]};      /* у покемона «Сумка» — обычная вкладка листа */
function pgOverlay(kind, owner, t, panes) {
  const id = ui.pg;
  if (!id || ui.pgKind !== kind || ui.pgFor !== owner.id || ui.edit || !panes[id]) { if (ui.pgKind === kind) ui.pgShown = ""; return ""; }
  const fresh = ui.pgShown !== kind + id; ui.pgShown = kind + id;
  const name = pageName(kind, id);
  return `<div class="pgov${tintClass(t)}${fresh ? " fresh" : ""}${ui.pgClosing ? " closing" : ""}"${tintStyle(t)} role="dialog" aria-modal="true" aria-label="${name}"><div class="pgbg" data-act="pgclose"></div><section class="pgwin"><header><h3>${name}</h3><button class="pgx" data-act="pgclose" aria-label="Закрыть" title="Закрыть">✕</button></header><div class="pgbody tabbody" data-page="${id}">${panes[id]}</div></section></div>`;
}
let trNav = "";   /* страницы карточки тренера на главной вкладке рисуются блоком внутри листа */
function pageNav(kind) {
  const cur = tabOf(kind), list = pagesOf(kind);
  return `<nav class="pagenav" aria-label="Страницы карточки">${list.map(([id, name]) => `<button class="pagetab${id === cur ? " on" : ""}" data-act="tab" data-arg="${id}" aria-label="${name}" title="${name}"${id === cur ? ' aria-current="page"' : ""}><span class="ti">${id === "inv" ? wheelSvg(WHEEL_ICON.inventory) : TAB_ICON[id]}</span><span class="pagelabel">${name}</span></button>`).join("")}</nav>`;
}
function tabbed(kind, panes) {
  const cur = tabOf(kind);
  const head = cur === "inv" && !viewMode && kind === "t" ? `<div class="pagehead"><h3>Инвентарь</h3>${btn("tab","‹ Назад", ui.back || "main", "btn subtle mini")}</div>` : "";
  return `<div class="tabbody" data-page="${cur}" aria-label="${pageName(kind, cur)}">${head}${panes[cur]}</div>`;
}
/* уровень тренера растёт вместе с уровнями его покемонов: считаем по таблице из справочника и предлагаем повысить */
function levelHint(t) {
  if (t.level >= 20) return "";
  const i = trainerLevelInfo(t);
  if (i.target > t.level) return `<div class="lvhint ready"><b>Пора на уровень ${i.target}.</b> Сумма уровней ${i.slots} лучших покемонов — ${i.sum}.${viewMode ? "" : ` ${btn("trainerup", "Повысить до " + i.target, i.target, "btn mini success")}`}</div>`;
  return `<div class="lvhint small soft" title="Считаются ${i.slots} лучших покемонов, в том числе те, что лежат на PC">Уровень тренера: сумма уровней лучших покемонов <b>${i.sum}</b> из <b>${i.next}</b> для уровня ${t.level + 1} (ещё ${i.missing}).</div>`;
}
const empty = text => `<p class="small soft">${text}</p>`;
function trainerView(t) {
  const L = t.level, pb = prof(L);
  const saves = AB.map(a => {
    const fixed = a === "cha" || (L >= 10 && t.resolve === a), on = fixed || t.saves.includes(a);
    return profRow(on ? 1 : 0, ABRU[a], tmod(t,a) + (on ? pb : 0), "Спасбросок " + ABRU[a], {t, p:null}, "save:" + a);
  }).join("");
  const skills = SKILLS.map(([id, name, a]) => profRow(skillRank(t,id), name, skillBonus(t,id,a), name, {t, p:null}, "skill:" + id)).join("");
  const specs = [...new Set(activeSpecs(t))].map(s => {
    const v = SPECS[s], r = specRank(t, s);
    const own = v[3] ? `+${r} ${ABRU[v[3]]} (не выше 20)` : `навык «${skillName(v[2])}»${skillRank(t, v[2]) === 2 ? " (компетентность)" : ""}`;
    return `<p class="small"><b>${v[0]}</b>${enTag(v[0], SPEC_EN[s])} ${types([v[1]])} <span class="pips" title="Ранг ${r} из ${SPEC_MAX}">${"●".repeat(r)}${"○".repeat(SPEC_MAX - r)}</span><br>Ранг ${r}: ${own}; +${r} к навыкам покемонов этого типа.</p>`;
  }).join("");
  const feature = ([lvl, name, text]) => `<p class="small" style="${lvl > L ? "opacity:.45" : ""}"><b>${name}</b> <span class="soft">${lvl} ур.</span><br>${text}</p>`;
  const resList = resources(t).filter(r => r[0] !== "hd").map(([k, name, max]) => `<div class="row"><span class="grow small">${name}</span>${btn("use","−",k,"btn subtle mini")}<b>${Math.max(0, max - num(t.used[k]))}/${max}</b>${btn("unuse","+",k,"btn subtle mini")}</div>`).join("");
  const path = has(PATHS, t.path) && L >= 2 ? PATHS[t.path] : null;
  const items = t.inv.map((it, i) => {
    const d = DATA.items[it.id];
    return `<li>${itemImg(it.id, it.name || d?.[0], d?.[4])}<div class="grow"><b>${esc(d ? d[0] : it.name)}</b> × ${numInput("t.inv."+i+".q", it.q, "Количество", 'min="0"')} ${btn("delitem","✕",i,"btn subtle mini")}${d ? `<div class="pre">${desc("items", it.id, d[3])}</div>` : dndFind("items", it.name) ? dndText(dndFind("items", it.name)) : ""}</div></li>`;
  }).join("");
  const about = dl([["Раса", esc(t.race)], ["Пол", esc(t.gender)], ["Возраст", esc(t.age)], ["Регион", esc(t.region)], ["Предыстория", esc(t.background)], ["Языки", esc(t.languages)]], "one");
  const lore = [["Раса","races",t.race],["Предыстория","backgrounds",t.background]].map(([label, kind, value]) => { const rec = dndFind(kind, value); return rec ? `<section><details data-key="lore-${kind}"><summary>${label}: ${esc(rec.name)}</summary>${dndText(rec)}</details></section>` : ""; }).join("");
  const story = (about.includes("<dt>") ? `<section>${about}</section>` : "") + lore + (t.bio ? section("О персонаже", paragraphs(t.bio)) : "") + (t.notes ? section("Заметки", paragraphs(t.notes)) : "") + tagsView(t.tags);
  const panes = {
      main:trainerSheet(t),
      dnd:dndView(t),
      skills:`<section><div class="rollbox">${segHtml(t)}</div>${empty(`Пассивное восприятие: <b>${10 + skillBonus(t,"perception","wis")}</b>`)}<div class="profs skills">${skills}</div></section>`,
      inv:`<section>${items ? `<ul class="items">${items}</ul>` : empty("Инвентарь пуст.")}<div class="row">${btn("additem","+ Предмет","","btn mini")}${t.inv.length ? "" : btn("kit","Стартовый набор","","btn subtle mini")}</div></section>`,
      feats:(specs ? section("Специализации", specs) : "")
        + section("Путь тренера" + (path ? ": " + path[0] + enTag(path[0], PATH_EN[t.path]) : ""), (path ? path[1].map(feature).join("") : `<p class="small">${L < 2 ? "Открывается на 2 уровне." : "Не выбран. Нажмите «Изменить»."}</p>`) + resList + `<details data-key="class"><summary>Умения класса</summary>${CLASS_F.map(feature).join("")}</details>`)
        + (t.feats.length ? section("Черты", featList(t.feats)) : ""),
      bio:story || `<section>${empty("Пока пусто. Заполняется кнопкой «Изменить».")}</section>`,
    };
  trPg = pgOverlay("t", t, t, panes);
  return tabbed("t", panes);
}
const labelled = (label, control) => `<label>${label}${control}</label>`;
const select = (key, list, cur) => `<select data-f="${key}">${opts(list, cur)}</select>`;
/* карточка специализации: полный эффект и ползунок ранга; attr связывает ползунок с конструктором или листом */
const specSlider = (t, k, attr) => {
  const v = SPECS[k], r = specRank(t, k);
  const have = v[2] ? skillRank(t, v[2]) : 0;
  const text = !r && have ? "Этот навык у вас уже есть: получите компетентность." : r && have === 2 ? "Сейчас у вас компетентность в этом навыке." : "";
  const note = text ? `<p class="small"><b>${text}</b></p>` : "";
  return `<div class="speccard ${r ? "on" : ""}" style="--c:var(--${v[1]})"><div><b>${v[0]}</b>${enTag(v[0], SPEC_EN[k])} ${types([v[1]])}</div><p class="small">${specEffect(k)}</p>${note}
    <span class="rank" style="--v:${r}">${"<i></i>".repeat(SPEC_MAX + 1)}<input type="range" min="0" max="${SPEC_MAX}" step="1" value="${r}" ${attr} aria-label="${v[0]}: ранг"><output>${r}</output></span></div>`;
};
function specPicker(t, attr) {
  const taken = activeSpecs(t).length, allowed = specAllowed(t);
  return `<p class="small">Это ручная правка для домашних правил и подарков мастера. По правилам специализации берут на 1, 7 и 18 уровнях (и у Хоббиста): их выбирают при создании и повышении уровня, ранг растёт при повторном выборе. Ранг (от 0 до 5) показывает, сколько раз взята специализация.</p>
    <p class="speccount ${taken > allowed ? "over" : ""}">Взято рангов: <b>${taken}</b>, по уровню положено <b>${allowed}</b>.${taken > allowed ? " Это сверх правил: уменьшите лишнее, если это не решение мастера." : ""}</p>
    <div class="speccards">${Object.keys(SPECS).map(k => specSlider(t, k, attr(k))).join("")}</div>`;
}
function trainerEdit(t) {
  return `<section><p class="small soft">Здесь всё правится свободно, без ограничений (для домашних правил). Нарушения покажет проверка по правилам.</p></section>`
    + section("Основное", `<div class="form">${labelled("Имя", field("t.name", t.name))}${labelled("Уровень", field("t.level", t.level, "number", 'min="1" max="20"'))}${labelled("Поправка КД", field("t.acAdj", t.acAdj, "number"))}${labelled("Поправка хитов", field("t.hpAdj", t.hpAdj, "number"))}</div>`)
    + section("Персонаж", `<div class="form">${labelled("Раса", field("t.race", t.race, "text", 'list="dnd-races"'))}${labelled("Пол", field("t.gender", t.gender))}${labelled("Возраст", field("t.age", t.age))}${labelled("Родной регион", field("t.region", t.region))}${labelled("Предыстория", field("t.background", t.background, "text", 'list="dnd-backgrounds"'))}${labelled("Языки", field("t.languages", t.languages))}</div>${dndList("races", "dnd-races")}${dndList("backgrounds", "dnd-backgrounds")}`)
    + section("Характеристики", `<div class="form">${AB.map(a => labelled(ABRU[a], field("t.base."+a, t.base[a], "number", 'min="1" max="30"'))).join("")}</div><p class="tiny soft">Без бонусов специализаций: они добавляются сами.</p>`)
    + section("Специализации", specPicker(t, k => `data-f="t.rank.${k}"`))
    + section("Путь тренера", `<div class="form">${labelled("Путь", select("t.path", [["","—"], ...Object.entries(PATHS).map(([k, v]) => [k, `${v[0]} [${PATH_EN[k]}]`])], t.path))}
        ${t.level >= 10 ? labelled("Решимость (спасбросок)", select("t.resolve", [["","—"], ...AB.filter(a => a !== "cha").map(a => [a, ABRU[a]])], t.resolve)) : ""}
        ${pathAt(t,"ace",9) ? labelled("Тактика (характеристика)", select("t.tactic", [["","—"], ...AB.map(a => [a, ABRU[a]])], t.tactic)) : ""}
        ${pathAt(t,"typemaster",9) ? labelled("Накопление (тип)", select("t.resist", [["","—"], ...[...new Set(activeSpecs(t))].map(s => [SPECS[s][1], TYPES[SPECS[s][1]][0]])], t.resist)) : ""}</div>`)
    + section("Черты", featEditor("t", t.feats))
    + section("Описание и заметки", `<label class="small"><b>О персонаже</b><textarea data-f="t.bio">${esc(t.bio)}</textarea></label><label class="small"><b>Заметки</b><textarea data-f="t.notes">${esc(t.notes)}</textarea></label><div class="form">${labelled("Метки через запятую", field("t.tags", t.tags))}</div>`);
}

/* ---------- карточка покемона ---------- */
function moveView(t, p, x, i) {
  const c = moveCalc(t,p,x.id), m = c.m, mods = m.p.filter(a => AB.includes(a));
  const best = Math.max(...mods.map(a => monMod(t,p,a)));
  const atk = rollAttr({t, p}, "atk:" + x.id), dmg = rollAttr(m.kind === "healing" ? null : {t, p}, "dmg:" + x.id);
  const stats = [c.atk === null ? "" : `<button class="roll${atk.cls}" data-act="check" data-arg="${esc(`${monName(p)}: ${m.n}, атака`)}|${c.atk}"${atk.attr} title="${esc(atk.title || "Бросить атаку")}">Атака <b>${sign(c.atk)}</b> 🎲</button>`, c.dc === null ? "" : `<span>Спас ${m.sv.map(a => ABRU[a] || esc(a)).join("/")} <b>Сл ${c.dc}</b></span>`, c.dmg ? `<button class="roll${dmg.cls}" data-act="rolldmg" data-arg="${esc(`${monName(p)}: ${m.n}`)}|${esc(c.dmg)}"${dmg.attr} title="${esc(dmg.title || "Бросить кости")}">${m.kind === "healing" ? "Лечение" : "Урон"} <b>${esc(c.dmg)}</b>${c.stab ? ` <span class="tiny">STAB ${sign(c.stab)}</span>` : ""} 🎲</button>` : ""].join("");
  return `<div class="move${ui.openMove === x.id ? " open" : ""}" data-mv="${esc(x.id)}"><div class="head" style="--c:var(--${esc(m.t)})">
      <div class="row"><b class="grow">${esc(m.n)}</b>${m.pp ? `PP ${numInput("p.pp."+i, Math.max(0, ppMax(p, x.id) - x.used), "PP " + m.n, `min="0" max="${ppMax(p, x.id)}"`)} / ${ppMax(p, x.id)}` : ""}</div>
      <div class="tiny">${esc(TYPES[m.t]?.[0] || m.t)}</div></div>
    ${stats ? `<div class="stats">${stats}</div>` : ""}
    <div class="info">${dl([["Сила", mods.map(a => monMod(t,p,a) === best ? `<b>${ABRU[a]}</b>` : ABRU[a]).join(", ")], ["Дистанция", esc(m.r)], ["Время", esc(m.tm)], ["Длительность", esc(m.du)]], "one")}
      <div class="pre">${desc("moves", x.id, m.d)}</div>${moveTable(m)}${m.hl ? `<details data-key="hl-${esc(x.id)}"><summary>На высоких уровнях</summary><div class="pre">${esc(m.hl)}</div></details>` : ""}</div></div>`;
}
const speeds = list => list.map(([k, v]) => `${esc(MOVEKIND[k] || k)} ${v} фт.`).join(", ");
/* шесть характеристик шестиугольником, как на экране сводки в игре */
function monRadar(t, p) {
  const vals = AB.map((_, i) => monScore(t, p, i)), cx = 100, cy = 100, R = 62, top = 20;
  const pt = (i, k) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k].map(v => Math.round(v * 10) / 10); };
  const ring = k => AB.map((_, i) => pt(i, k).join(",")).join(" ");
  const shape = vals.map((v, i) => pt(i, Math.max(.08, Math.min(1, v / top))).join(",")).join(" ");
  const label = (i) => { const [x, y] = pt(i, 1.36); return `<text x="${x}" y="${y}" text-anchor="middle" class="rl">${ABRU[AB[i]]}</text><text x="${x}" y="${y + 12}" text-anchor="middle" class="rv">${vals[i]}</text>`; };
  return `<svg class="radar" viewBox="0 0 200 200" role="img" aria-label="Характеристики: ${AB.map((a, i) => ABRU[a] + " " + vals[i]).join(", ")}"><polygon points="${ring(1)}" class="rg"/><polygon points="${ring(.5)}" class="rg"/>${AB.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${pt(i, 1)[0]}" y2="${pt(i, 1)[1]}" class="rg"/>`).join("")}<polygon points="${shape}" class="rs"/>${AB.map((_, i) => label(i)).join("")}</svg>`;
}
function monView(t, p) {
  const s = sp(p), pb = prof(p.level), def = defenses(t,p), next = XP[p.level], from = XP[p.level-1];
  const abilities = [p.abil, ...p.extraAbils].filter(id => has(DATA.abilities, id));
  const saves = AB.map(a => { const on = p.saves.includes(a) || (a === "wis" && pathAt(t,"guru",5)); return profRow(on ? 1 : 0, ABRU[a], battleMod(t,p,a) + (on ? pb : 0), `${monName(p)}: спасбросок ${ABRU[a]}`, {t, p}, "save:" + a); }).join("");
  const skills = SKILLS.map(([id, name, a]) => profRow(p.skills.includes(id) ? 1 : 0, name, monSkill(t,p,id,a), `${monName(p)}: ${name}`, {t, p}, "skill:" + id)).join("");
  const asi = asiInfo(p);
  const bond = `<div class="small">Связь</div><div class="pips">${[-3,-2,-1,0,1,2,3].map(v => `<button data-act="bond" data-arg="${v}" class="${p.bond === v ? "on" : ""}" title="${v}" aria-label="Связь ${v}">${p.bond === v ? "♥" : "♡"}</button>`).join("")}</div>${p.bond <= -2 ? `<div class="tiny warn">${p.bond === -3 ? "d20 на команду: 10 и меньше — не слушается" : "d20 на команду: 10 и меньше — с помехой"}</div>` : ""}`;
  const heldItems = p.items.map((id, i) => { const d = DATA.items[id]; return `<li>${itemImg(id, "", d[4])}<div class="grow"><b>${esc(d[0])}</b> ${btn("dropheld","✕",i,"btn subtle mini")}<div class="pre">${desc("items", id, d[3])}</div></div></li>`; }).join("");
  const panes = {
      main:monSheet(t, p),
      moves:`<section>${rollBox(t, p, true)}${p.moves.map((x, i) => moveView(t,p,x,i)).join("") || empty("Приёмов пока нет.")}<div class="row">${btn("learn","+ Приём","","btn mini")}</div></section>`,
      inv:`<section><h3>Сумка: ${esc(monName(p))}</h3>${empty(`Занято мест: ${p.items.length} из ${1 + featCount(p, "Ambidextrous")}`)}${heldItems ? `<ul class="items">${heldItems}</ul>` : empty("Покемон ничего не держит.")}<div class="row">${btn("addheld","+ Предмет","","btn mini")}</div></section>`,
      skills:`<section><div class="rollbox">${segHtml(p)}</div>${specBonus(t, p) ? empty(`В числах уже учтено <b>+${specBonus(t, p)}</b> от специализации тренера.`) : ""}<div class="profs skills">${skills}</div></section>`,
      feats:(abilities.length ? section("Способности", abilities.map(id => `<p class="small"><b>${esc(DATA.abilities[id][0])}</b>: ${desc("abilities", id, DATA.abilities[id][1])}</p>`).join("")) : "")
        + (p.feats.length ? section("Черты", featList(p.feats, true)) : "")
        || `<section>${empty("Ни способностей, ни черт.")}</section>`,
      info:(p.notes ? section("Заметки", paragraphs(p.notes)) : "") + `<section><details data-key="dm"><summary>Информация для мастера</summary>
      ${dl([["Вид", `#${s.no} ${esc(s.n)}`], ["Мин. уровень", s.ml], ["Хиты вида", `${s.hp} (d${s.hd})`], ["КД вида", s.ac], ["Яйцо", s.egg.map(g => EGG[g] || esc(g)).join(", ")], ["Пол ♂:♀", esc(s.gr)], ["Опыт за победу", Math.round(200 * p.level * s.sr)]], "one")}
      ${attrBlock(s.a)}<p class="small"><span class="en">EN</span>${esc(s.desc)}</p></details></section>` + tagsView(p.tags),
    };
  trPg = pgOverlay("p", p, t, panes);
  return tabbed("p", panes);
}
function monEdit(t, p) {
  const s = sp(p), asi = asiInfo(p);
  const typeOpts = [["","как у вида"], ...Object.entries(TYPES).map(([k, v]) => [k, v[0]])];
  const checks = (list, act, on) => `<div class="checks">${list.map(([id, name]) => `<label><input type="checkbox" data-check="${act}" value="${esc(id)}"${on.includes(id) ? " checked" : ""}> ${name}</label>`).join("")}</div>`;
  const evoName = id => DATA.items[id]?.[0] || id;
  return section("Основное", `<div class="form">${labelled("Кличка", field("p.nick", p.nick))}${labelled("Уровень", field("p.level", p.level, "number", 'min="1" max="20"'))}${labelled("Характер", select("p.nature", Object.entries(NATURES).map(([k, v]) => [k, v.length ? `${natureName(k)} (+${ABRU[v[0]]} −${ABRU[v[1]]})` : natureName(k)]), p.nature))}${labelled("Пол", select("p.gender", Object.entries(GENDERS), p.gender))}${labelled("Тера-тип", select("p.tera", [["","—"], ...typeOpts.slice(1)], p.tera))}${labelled("Поправка КД", field("p.acAdj", p.acAdj, "number"))}${labelled("Поправка хитов", field("p.hpAdj", p.hpAdj, "number"))}</div><label class="small"><input type="checkbox" data-check="shiny"${p.shiny ? " checked" : ""}> Shiny ✨</label>`)
    + section("Очки характеристик (ASI)", `<p class="small ${asi.free < 0 ? "warn" : ""}">Свободно ${asi.free} из ${asi.earned} (по ${asi.per} на 4/8/12/16/20 уровнях плюс эволюции).</p><div class="form">${AB.map((a, i) => labelled(`${ABRU[a]} (итог ${monScore(t,p,i)})`, field("p.imp."+i, p.imp[i], "number"))).join("")}</div>`)
    + section("Способности", checks(s.ab.map(([id, h]) => [id, esc(DATA.abilities[id]?.[0] || id) + (h ? " (скрытая)" : "")]), "abil", [p.abil, ...p.extraAbils]))
    + section("Спасброски", checks(AB.map(a => [a, ABRU[a]]), "psave", p.saves))
    + section("Приёмы", p.moves.map((x, i) => `<div class="row"><span class="grow">${esc(DATA.moves[x.id].n)}</span>${btn("delmove","✕",i,"btn subtle mini")}</div>`).join("") + `${p.moves.length > 4 ? '<p class="small warn">Больше 4 приёмов можно только с Extra Move.</p>' : ""}${btn("learn","+ Приём","","btn mini")}`)
    + section("Держит предмет", p.items.map((id, i) => `<div class="row"><span class="grow">${esc(evoName(id))}</span>${btn("dropheld","✕",i,"btn subtle mini")}</div>`).join("") + btn("addheld","+ Предмет","","btn mini"))
    + section("Черты", featEditor("p", p.feats))
    + section("Заметки", `<textarea data-f="p.notes" aria-label="Заметки">${esc(p.notes)}</textarea><div class="form">${labelled("Метки через запятую", field("p.tags", p.tags))}</div>`)
    + `<section><details data-key="adv"><summary>Дополнительно</summary><div class="form">${labelled("Тип 1", select("p.types.0", typeOpts, p.types[0]))}${labelled("Тип 2", select("p.types.1", typeOpts, p.types[1]))}${labelled("Размер", select("p.size", [["","как у вида"], ...Object.entries(SIZES)], p.size))}${labelled("Кость хитов", select("p.hd", [["0","как у вида"],["6","d6"],["8","d8"],["10","d10"],["12","d12"],["20","d20"]], p.hd))}${labelled("Скорость (текстом)", field("p.speed", p.speed))}${labelled("Чувства (текстом)", field("p.senses", p.senses))}${labelled("Поправка STAB", field("p.stabAdj", p.stabAdj, "number"))}</div></details></section>`;
}

/* ---------- карточка и страница ---------- */
function card(t) {
  const p = ui.screen === "mon" ? M() : null;
  const title = p ? esc(monName(p)) + megaBadge(p) + dynBadge(p) : esc(t.name);
  const extra = p ? types(typesOf(p)) : `<span class="small">Ур. <b style="font-size:1.4em">${t.level}</b></span>`;
  const navOnSheet = !ui.edit && !p && tabOf("t") === "main";      /* вкладки — блок внутри листа, как у тренера */
  trNav = navOnSheet ? pageNav(p ? "p" : "t") : "";
  trPg = "";
  const body = p ? (ui.edit ? monEdit(t,p) : monView(t,p)) : (ui.edit ? trainerEdit(t) : trainerView(t));
  if (p && !ui.edit) {
    /* лист покемона собран так же, как карта тренера; цвет карточки — основной тип покемона */
    const no = String(sp(p).no).padStart(3, "0"), kind = typesOf(p)[0];
    return `<div class="main"><article class="card sheetcard trcard gamemon tinted" style="--accent:var(--${has(TYPES, kind) ? kind : "normal"});--bg-text:#fff"><header class="sheethead">${gameOn() ? '<button class="linkish back" data-act="ov" data-arg="party" aria-label="К команде">‹</button>' : '<button class="linkish back" data-act="list" aria-label="К списку покемонов">‹</button>'}<span class="gno"><small>No.</small>${no}</span><h2>${title}</h2>${extra}<span class="small">Ур. <b style="font-size:1.4em">${p.level}</b></span>${viewMode ? "" : bagButton(p, "dock")}</header>
      ${viewMode ? "" : cardBar()}<div class="tsheet monsheet navonly"><div class="tsnav">${pageNav("p")}</div></div><div class="leafbox"><div class="body" id="body">${body}</div></div></article></div>`;
  }
  return `<div class="main"><article class="card sheetcard trcard${tintClass(t)}"${tintStyle(t)}><header class="sheethead">${gameOn() ? "" : '<button class="linkish back" data-act="list" aria-label="К списку покемонов">‹</button>'}<h2>${title}</h2>${extra}${ui.edit ? "" : segHtml(t)}${viewMode || ui.edit ? '<button class="palette" data-act="palette" title="Цвет карточки" aria-label="Цвет карточки"><i></i></button>' : ""}</header>
    ${viewMode ? "" : cardBar()}${ui.edit || navOnSheet ? "" : pageNav(p ? "p" : "t")}<div class="leafbox"><div class="body" id="body">${body}</div></div></article></div>`;
}
/* в режиме правки «Готово» всегда под рукой; остальные действия — в круговом меню у аватарки */
const cardBar = () => ui.edit ? `<div class="cardbar">${btn("edit","Готово","","btn")}</div>` : "";
function colorDialog() {
  const t = T();
  dialog("Цвет карточки", `<p class="small">Фон берётся из темы (день или ночь), а обводка, заголовки и кнопки — этого цвета.</p>
    <div class="swatches">${CARD_COLORS.map(([c, n]) => `<button class="swatch ${t.color === c ? "on" : ""}" data-act="cardcolor" data-arg="${c}" style="background:${c}" title="${n}" aria-label="${n}"></button>`).join("")}</div>
    <p><label class="small">Свой цвет <input type="color" id="owncolor" value="${isColor(t.color) ? t.color : "#3f8f3f"}"></label></p>
    <div class="row">${btn("cardcolor","Как в теме","","btn subtle")}</div>`);
}
document.addEventListener("change", e => {
  if (viewMode || e.target.id !== "owncolor" || !isColor(e.target.value)) return;
  T().color = e.target.value; dlg.close(); commit();
});
let shown = "";
function pageView(t) {
  if (ui.section !== "trainers") return sectionView();
  if (ui.screen === "builder") return builderView();
  if (ui.screen === "monbuilder") return monBuilderView();
  if (ui.screen === "list") return trainerListPage();
  return `<div class="page ${ui.mobileList ? "show-list" : ""}">${side(t)}${card(t)}</div>`;
}
/* стол уже нарисован: событие синхронизации или листа не должно пересобирать карту (она мигает и «перезагружается») */
const tableKeyNow = () => ui.section === "table" && typeof tb !== "undefined" && tb?.view && !viewMode ? [tb.code, tb.role, ui.entry, ui.sub].join("|") : "";
function render() {
  const tkey = tableKeyNow();
  if (tkey && $("#board") && $("#app").dataset.tbkey === tkey) { tableDraw(); drawBadge(); return; }
  settleMegas();                         /* форма без нужных камней спадает и на загруженных листах */
  const t = T();
  if (ui.screen === "mon" && !M()) ui.screen = "trainer";
  if (ui.screen === "monbuilder" && !mdraft) ui.screen = "trainer";
  const building = ui.section === "trainers" && (ui.screen === "builder" || ui.screen === "monbuilder");
  const key = [ui.section, ui.entry, ui.sub, t.id, ui.screen, ui.mon, ui.edit, building && (ui.screen === "builder" ? draft.step : mdraft.step)].join();
  const same = key === shown, listKey = ui.section + ui.screen;
  const top = same ? $("#body")?.scrollTop || 0 : 0;
  const stageTop = same ? $(".stage")?.scrollTop || 0 : 0;      /* прокрутка листа не должна сбрасываться от клика внутри него */
  const rosterTop = $("#app").dataset.list === listKey ? $("#roster, #rows")?.scrollTop || 0 : 0;
  const open = new Set([...document.querySelectorAll("#app details[open]")].map(e => e.dataset.key));
  const focus = document.activeElement?.dataset?.f, bfocus = document.activeElement?.dataset?.b, mfocus = document.activeElement?.dataset?.mb, idFocus = ["stype","skind"].includes(document.activeElement?.id) && document.activeElement.id;
  /* анимация появления только при смене экрана, а не на каждый клик */
  const entered = $("#app").dataset.view !== [ui.section, ui.entry, ui.screen, ui.mon].join();
  trPg = "";
  $("#app").innerHTML = gameOn() ? gameRoot(t) : `${header()}<main class="stage theme-${themeOf(ui.section)} ${entered ? "entered" : ""} ${$("#app").dataset.list !== listKey ? "newlist" : ""}">${backdrop(ui.section)}${pageView(t)}</main>${trPg}${ui.section === "table" ? "" : footer()}${building ? "" : tray()}`;
  $("#app").dataset.view = [ui.section, ui.entry, ui.screen, ui.mon].join();
  $("#app").dataset.tbkey = tableKeyNow();
  $("#app").dataset.list = listKey;
  document.querySelectorAll("#app details").forEach(e => e.open = open.has(e.dataset.key));
  gameAfter();
  if ($("#body")) $("#body").scrollTop = top;
  if (stageTop && $(".stage")) $(".stage").scrollTop = stageTop;
  { const pb = $(".pgov .pgbody"); if (pb && !$(".pgov.fresh")) pb.scrollTop = ui.pgTop || 0; }
  if ($("#roster, #rows")) $("#roster, #rows").scrollTop = rosterTop;
  if (focus) document.querySelector(`[data-f="${CSS.escape(focus)}"]`)?.focus({preventScroll:true});
  if (bfocus) document.querySelector(`[data-b="${CSS.escape(bfocus)}"]`)?.focus({preventScroll:true});
  if (mfocus) document.querySelector(`[data-mb="${CSS.escape(mfocus)}"]`)?.focus({preventScroll:true});
  if (idFocus) $("#" + idFocus)?.focus({preventScroll:true});
  shown = key;
  syncTableMusic();
  lockView();
  syncMusic();
  watchBag();
}
const commit = () => { settleMegas(); save(); render(); };

/* ---------- диалоги ---------- */
const dlg = $("#dlg");
function dialog(title, html) {
  dlg.innerHTML = `<div class="row"><h3 class="grow" style="margin:0">${title}</h3>${btn("close","✕","","btn subtle mini")}</div>${html}`;
  dlg.dataset.win = "";          /* окно синхронизации помечает себя, чтобы обновляться на месте */
  if (!dlg.open) dlg.showModal();
}
let pending = null;
const ask = (text, yes, label = "Да") => { pending = yes; dialog("Подтверждение", `<p>${text}</p><div class="row">${btn("yes",label,"","btn")}${btn("close","Отмена","","btn subtle")}</div>`); };
let picker = null;
function pick(title, source, onPick, extra = "", all = false) {
  picker = {source, onPick, all};
  dialog(title, `<input id="q" placeholder="Поиск по английскому названию" style="width:100%" autocomplete="off">${extra}<div class="list" id="results"></div>`);
  fill();
}
function fill() {
  const found = picker.source($("#q").value.trim().toLowerCase());
  /* полный список без обрезки, по группам: новичку не нужно знать, что именно ввести в поиск */
  if (picker.all) {
    let last = "";
    $("#results").innerHTML = found.map(([id, html, group, locked, tip]) => {
      const head = group && group !== last ? `<h4 class="pickgrp">${group}</h4>` : "";
      last = group || last;
      return head + (locked ? `<div class="picked locked" title="${esc(tip || "")}">${html}</div>` : btn("picked", html, id).replace("<button", `<button title="${esc(tip || "")}"`));
    }).join("") || '<span class="soft">Ничего не найдено</span>';
    return;
  }
  $("#results").innerHTML = found.slice(0, 60).map(([id, html]) => btn("picked", html, id)).join("") + (found.length > 60 ? `<span class="small soft">Ещё ${found.length - 60}: уточните поиск</span>` : "") || '<span class="soft">Ничего не найдено</span>';
}
function filesDialog() {
  dialog("Сохранения", `<p class="small">Всё хранится в этом браузере. Чтобы перенести тренера на другое устройство или отдать игроку, скопируйте текст или скачайте файл.</p>
    <textarea id="json" rows="7" aria-label="Данные тренера">${esc(JSON.stringify(T()))}</textarea>
    <div class="row">${btn("copy","Копировать","","btn")}${window.top === window ? btn("download","Скачать файл","","btn") : ""}${btn("import","Импортировать текст","","btn subtle")}</div>
    <p><label class="small">Или файл: <input type="file" id="file" accept=".json,application/json"></label></p><div id="msg" class="warn small"></div>
    <p class="tiny soft">Неофициальный фанатский инструмент. Правила, данные и картинки: poke5e.app (код сайта — ISC, © Timothy Foster). Pokémon © Nintendo / Game Freak.</p>`);
}
function importText(text) {
  if (viewMode) return;
  try {
    const raw = JSON.parse(text);
    if (!raw || !Array.isArray(raw.team)) throw 0;
    const t = cleanTrainer(raw);
    if (state.chars.some(c => c.id === t.id)) t.id = uid();
    state.chars.push(t); state.cur = t.id; ui.screen = "trainer"; ui.edit = false; dlg.close(); commit();
  } catch { $("#msg").textContent = "Это не похоже на сохранение листа."; }
}
function setLevel(p, lvl, die) {
  const want = Math.max(0, lvl - p.minLvl);
  while (p.gains.length < want) p.gains.push(die || avgDie(hdOf(p)));
  p.gains.length = want;
  p.level = lvl;
  if (p.xp < XP[lvl-1] || (XP[lvl] !== undefined && p.xp >= XP[lvl])) p.xp = XP[lvl-1];
}

/* ---------- действия ---------- */
function damage(obj, max, amount, kind) {
  let hp = Math.max(0, max - obj.lost);
  const n = Math.abs(amount);
  if (kind === "hit") { const soak = Math.min(obj.tempHp, n); obj.tempHp -= soak; hp = Math.max(0, hp - (n - soak)); }
  else if (kind === "heal") hp = Math.min(max, hp + n);
  else obj.tempHp = n;
  obj.lost = max - hp;
}
const hpAction = kind => owner => { const o = owner === "t" ? T() : M(); damage(o, owner === "t" ? trainerMaxHp(T()) : maxHp(T(), o), num($("#amt").value), kind); commit(); };
const ownerOf = key => key === "t" ? T() : M();
const move = (id, step) => {
  const team = T().team, i = team.findIndex(p => p.id === id);
  let j = i + step;
  while (team[j] && team[j].boxed !== team[i].boxed) j += step;
  if (team[j]) [team[i], team[j]] = [team[j], team[i]];
  commit();
};
let relearn = null;
/* ---------- страницы карточки: сдвиг за пальцем, листаются по кругу ---------- */
const SLIDE_MS = 260;
const stillMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/* копия страницы только для глаз: без id и служебных атрибутов, нажать на неё нельзя */
function ghostPage(el) {
  el.removeAttribute("id");
  el.querySelectorAll("[id]").forEach(x => x.removeAttribute("id"));
  for (const a of ["data-act", "data-roll", "data-f", "data-key", "data-up", "data-check", "name"]) el.querySelectorAll(`[${a}]`).forEach(x => x.removeAttribute(a));
  el.className = "body pagecopy";
  el.inert = true;
  el.setAttribute("aria-hidden", "true");
  return el;
}
const slideTo = (el, from, to) => el.animate([{transform:`translateX(${from}px)`}, {transform:`translateX(${to}px)`}], {duration:SLIDE_MS, easing:"cubic-bezier(.25,.8,.35,1)", fill:"both"});
/* forward — новая страница приезжает справа; dx — где палец отпустил прежнюю */
function slidePage(forward, draw, dx = 0) {
  const was = $("#body"), top = was?.scrollTop;
  if (!was || stillMotion()) return draw();
  const old = was.cloneNode(true);
  draw();
  const now = $("#body");
  if (!now) return;
  const width = now.parentElement.clientWidth, side = forward ? 1 : -1;
  now.parentElement.append(ghostPage(old));
  old.scrollTop = top;
  const gone = () => old.remove();
  slideTo(old, dx, -side * width).finished.then(gone, gone);
  slideTo(now, side * width + dx, 0).finished.then(a => a.cancel(), () => {});
}
function turnPage(id, forward, dx) {
  const kind = tabKind();
  if (id === "inv" && !viewMode) ui.back = tabOf(kind);
  if ($("#body")?.contains(document.activeElement)) document.activeElement.blur();     /* недописанное в поле сначала сохраняется */
  /* оверлейные страницы (умения, о персонаже) открываются поверх листа — лист остаётся там, где был;
     обычная вкладка начинается с её верха */
  const overlay = (PG[kind] || []).includes(id);
  slidePage(forward, () => { ui.tab[kind] = id; render(); if ($("#body")) $("#body").scrollTop = 0; if (!overlay && $(".stage")) $(".stage").scrollTop = 0; }, dx);
}
/* соседняя страница по кругу; из инвентаря, открытого рюкзаком, свайп ведёт обратно */
function nextPage(kind, step) {
  const cur = tabOf(kind), list = TABS[kind].map(x => x[0]);
  if (!list.includes(cur)) return ui.back || "main";
  return list[(list.indexOf(cur) + step + list.length) % list.length];
}
/* соседняя страница, пока палец её только тянет: рисуется, но не выбирается */
function peekPage(kind, id) {
  const saved = ui.tab[kind], el = document.createElement("div");
  ui.tab[kind] = id;
  el.innerHTML = kind === "p" ? monView(T(), M()) : trainerView(T());
  ui.tab[kind] = saved;
  return ghostPage(el);
}
/* где свайпать нельзя: ползунок, поле, в котором сейчас печатают, и то, что само прокручивается вбок */
function keepsSwipe(el) {
  if (el.matches("input[type=range]") || (el === document.activeElement && el.matches("input,textarea"))) return true;
  for (; el && el.id !== "body"; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  return false;
}
let drag = null;
function dropDrag() {
  const d = drag;
  drag = null;
  if (!d?.copy) return;
  const dx = d.dx, edge = d.side * d.body.parentElement?.clientWidth, copy = d.copy, gone = () => copy.remove();
  d.body.style.transform = "";
  if (!d.body.isConnected || stillMotion()) return gone();
  slideTo(d.body, dx, 0).finished.then(a => a.cancel(), () => {});
  slideTo(copy, dx + edge, edge).finished.then(gone, gone);
}
document.addEventListener("touchstart", e => {
  dropDrag();
  const el = e.target;
  if (e.touches.length !== 1 || !el.closest?.(".leafbox") || !$("#body .tabbody") || keepsSwipe(el)) return;
  drag = {x:e.touches[0].clientX, y:e.touches[0].clientY, at:e.timeStamp, body:$("#body"), dx:0, side:0, copy:null};
}, {passive:true});
document.addEventListener("touchmove", e => {
  if (!drag) return;
  if (e.touches.length !== 1 || !drag.body.isConnected) return dropDrag();
  const dx = e.touches[0].clientX - drag.x, dy = e.touches[0].clientY - drag.y;
  if (!drag.copy) {                                   /* ещё не ясно, листают или прокручивают */
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    if (Math.abs(dx) < 1.4 * Math.abs(dy)) return dropDrag();
  }
  const side = dx < 0 ? 1 : -1, box = drag.body.parentElement;
  if (side !== drag.side) {
    drag.copy?.remove();
    drag.side = side;
    drag.copy = peekPage(tabKind(), nextPage(tabKind(), side));
    box.append(drag.copy);
  }
  drag.dx = dx;
  drag.body.style.transform = `translateX(${dx}px)`;
  drag.copy.style.transform = `translateX(${dx + side * box.clientWidth}px)`;
}, {passive:true});
document.addEventListener("touchend", e => {
  const d = drag;
  if (!d?.copy || !d.body.isConnected) return dropDrag();
  const far = Math.abs(d.dx) > Math.min(90, d.body.clientWidth * .25), flick = e.timeStamp - d.at < 300 && Math.abs(d.dx) > 30;
  if (!far && !flick) return dropDrag();
  drag = null;
  d.copy.remove();
  d.body.style.transform = "";
  if (tabKind() === "t" && tabOf("t") !== "inv") return dropDrag();      /* страницы тренера — окна, листать их свайпом нельзя */
  turnPage(nextPage(tabKind(), d.side), d.side > 0, d.dx);
}, {passive:true});
document.addEventListener("touchcancel", dropDrag, {passive:true});
let actEl = null;   /* нажатый элемент: броскам нужен его data-roll */
const actions = {
  close: () => dlg.close(),
  tab: id => {
    const kind = tabKind(), order = [...new Set([...TABS[kind].map(x => x[0]), "inv"])], from = tabOf(kind);
    if (dlg.open) dlg.close();
    if (!ui.edit && PG[kind]?.includes(id)) {
      if (kind === "t" && id === "inv" && gameOn()) return actions.ov("bag");        /* в игровом виде инвентарь — окно «Сумка» */
      ui.pg = id; ui.pgKind = kind; ui.pgFor = kind === "p" ? M().id : T().id; ui.pgClosing = false; ui.pgTop = 0; render(); return;
    }
    if (order.includes(id) && id !== from) turnPage(id, order.indexOf(id) > order.indexOf(from));
  },
  pgclose: () => {
    if (!ui.pg || ui.pgClosing) return;
    ui.pgClosing = true; document.querySelector(".pgov")?.classList.add("closing");
    setTimeout(() => { ui.pg = ""; ui.pgClosing = false; render(); }, 200);
  },
  yes: () => { dlg.close(); pending(); commit(); },
  theme: () => { const night = document.documentElement.classList.toggle("night"); try { localStorage.setItem(KEY + "-night", night ? "1" : "0"); } catch {} if (ui.section === "settings") render(); },
  profile: () => { ui.pg = ""; if (ui.tab.t === "inv") delete ui.tab.t; ui.screen = "trainer"; ui.edit = false; ui.mobileList = false; render(); },
  list: () => { ui.mobileList = true; render(); },
  mon: id => { ui.pg = ""; if (ui.tab.p === "inv") delete ui.tab.p; ui.screen = "mon"; ui.mon = id; ui.edit = false; ui.mobileList = false; render(); },
  edit: () => { if (!ui.edit) return ui.screen === "mon" ? openMonEdit() : openEdit(); ui.edit = false; render(); },
  up: id => move(id, -1),
  down: id => move(id, 1),
  bond: v => { M().bond = num(v); commit(); },
  hit: hpAction("hit"), heal: hpAction("heal"), temp: hpAction("temp"),
  earn: () => { const n = Math.abs(num($("#cash").value)); if (n) { T().money += n; commit(); } },
  spend: () => {
    const n = Math.abs(num($("#cash").value)), t = T();
    if (n > t.money) return dialog("Деньги", `<p>Не хватает: есть ₽${num(t.money)}, а нужно ₽${n}.</p>`);
    if (n) { t.money -= n; commit(); }
  },
  use: k => { const r = resources(T()).find(x => x[0] === k); T().used[k] = Math.min(r[2], num(T().used[k]) + 1); commit(); },
  unuse: k => { T().used[k] = Math.max(0, num(T().used[k]) - 1); commit(); },
  noavatar: owner => { ownerOf(owner).avatar = ""; commit(); },
  addfeat: owner => { const name = $("#feat-" + owner).value.trim(); if (name) { ownerOf(owner).feats.push({name:featKey(name, owner === "p"), desc:""}); commit(); } },
  delfeat: arg => { const [owner, i] = arg.split(":"); const [f] = ownerOf(owner).feats.splice(num(i), 1); if (owner === "p" && f) M().featPts = Math.max(0, M().featPts - monFeatCost(T(), f.name)); commit(); },
  delmove: i => { M().moves.splice(num(i), 1); commit(); },
  dropheld: i => { M().items.splice(num(i), 1); commit(); },
  delitem: i => { T().inv.splice(num(i), 1); commit(); },
  box: () => { M().boxed = !M().boxed; commit(); },
  rest: who => {
    const p = who === "p" ? M() : null, list = p ? [p] : T().team;
    dialog(p ? "Отдых: " + esc(monName(p)) : "Отдых команды", `<h3>Долгий отдых</h3><p class="small">Хиты, PP и кости хитов восстанавливаются${p ? "" : ", ресурсы тренера, ячейки заклинаний и особенности листа DnD тоже"}.</p>${btn("longrest","Долгий отдых",who,"btn success")}
      <h3>Покецентр</h3><p class="small">Полные хиты и снятие статусов. PP и кости хитов не восстанавливаются.</p>${btn("center","Покецентр",who,"btn")}
      <h3>Короткий отдых</h3><p class="small">Бросьте кости хитов, впишите остаток в поле «Кости хитов», а лечение — кнопкой «Лечить».${p ? "" : " Восстановится «Группа поддержки» и всё, что в листе DnD помечено «короткий отдых»."}</p>${btn("shortrest","Короткий отдых",who,"btn subtle")}`);
  },
  longrest: who => {
    const t = T();
    if (who === "t") { t.lost = 0; t.tempHp = 0; t.used = {}; dndRest(t, "long"); }
    (who === "p" ? [M()] : t.team).forEach(p => { p.lost = 0; p.tempHp = 0; p.mega = ""; p.fx = []; p.moves.forEach(x => x.used = 0); p.dyn = ""; ["hd-", "mega-", "z-", "dyn-"].forEach(x => delete t.used[x + p.id]); });
    dlg.close(); commit();
  },
  center: who => { (who === "p" ? [M()] : T().team.filter(p => !p.boxed)).forEach(p => { p.lost = 0; p.status = ""; p.mega = ""; p.dyn = ""; p.fx = []; }); dlg.close(); commit(); },
  shortrest: who => { (who === "p" ? [M()] : T().team).forEach(p => { p.mega = ""; p.dyn = ""; p.fx = []; }); if (who === "t") { delete T().used.cheer; dndRest(T(), "short"); } dlg.close(); commit(); },
  levelup: () => openMonLevel(),
  tlevelup: () => openEdit(true),
  points: () => openPoints(),
  evolve: () => openEvolve(),
  doevolve: to => openEvolvePoints(to),
  release: () => { const p = M(); if (tradeLock(p.id)) return lockedDialog(p); ask(`Отпустить ${esc(monName(p))}? Это нельзя отменить.`, () => { T().team = T().team.filter(x => x !== p); ui.screen = "trainer"; }, "Отпустить"); },
  transfer: () => {
    if (API) return exchangeDialog();
    const others = state.chars.filter(c => c.id !== state.cur);
    dialog("Передать покемона", others.length ? `<div class="list">${others.map(c => btn("dotransfer", esc(c.name), c.id)).join("")}</div>` : "<p>Сначала создайте или импортируйте второго тренера.</p>");
  },
  dotransfer: id => {
    const t = T(), to = state.chars.find(c => c.id === id), p = M();
    if (tradeLock(p.id)) return lockedDialog(p);
    p.ot = otOf(t, p);                              /* первый тренер остаётся за покемоном */
    t.team = t.team.filter(x => x !== p);
    p.boxed = to.team.filter(x => !x.boxed).length >= SLOTS[to.level-1];
    to.team.push(p); ui.screen = "trainer"; dlg.close(); commit();
  },
  trainerup: n => {
    const t = T(), i = trainerLevelInfo(t), to = Math.min(i.target, num(n, i.target));
    if (to <= t.level) return;
    t.level = to;
    commit();
    notify(`${t.name}: уровень ${to}. Проверьте новые умения, пути и покеслоты (${SLOTS[to - 1]})`);
  },
  addxp: () => {
    const t = T(), p = M(), n = num($("#xpadd")?.value);
    if (n <= 0) return $("#xpadd")?.focus();
    const gain = isOutsider(t, p) ? Math.floor(n * 1.5) : n;
    p.xp = Math.min(1e7, p.xp + gain);
    commit();
    notify(`${monName(p)}: +${gain} опыта${gain !== n ? ` (${n} × 1,5 за обменянного)` : ""}`);
  },
  add: () => openMonBuilder(),
  learn: () => {
    const p = M();
    const open = egg => {
      const GROUPS = [["старт", "Стартовые"], ["ур.", "По уровню"], ["TM", "TM"], ["яйцо", "Яйцо"]];
      const groupOf = how => (GROUPS.find(([k]) => how.includes(k)) || ["", "Прочее"])[1];
      const lvl = how => how === "старт" ? -1 : how.includes("ур.") ? num(how) : how === "TM" ? 100 : 200;
      const list = legalMoves(p, {egg}).filter(([id]) => !p.moves.some(x => x.id === id)).sort((a, b) => lvl(a[1]) - lvl(b[1]));
      /* то, что покемон выучит на следующих уровнях: показываем, но выбрать пока нельзя */
      const mv = sp(p).mv, now = new Set(legalMoves(p, {egg}).map(([id]) => id));
      const later = [10, 14, 18, 2, 6].sort((a, b) => a - b).filter(l => l > p.level).flatMap(l => (mv["level" + l] || []).filter(id => has(DATA.moves, id) && !now.has(id) && !p.moves.some(x => x.id === id)).map(id => [id, l]));
      const info = id => {
        const m = DATA.moves[id], bits = [m.tm, m.pp ? "PP " + m.pp : "", m.r].filter(Boolean).join(" · ");
        return `${bits}${bits ? ". " : ""}${String(m.d || "").slice(0, 220)}`;
      };
      const brief = id => { const d = String(DATA.moves[id].d || "").replace(/\s+/g, " "), i = d.search(/[.!?](\s|$)/); return esc((i > 0 && i < 110 ? d.slice(0, i + 1) : d.slice(0, 100) + (d.length > 100 ? "…" : ""))); };
      const row = (id, tag) => `<span class="grow"><b>${esc(DATA.moves[id].n)}</b><small class="mvbrief">${brief(id)}</small></span>${types([DATA.moves[id].t])}<span class="tiny">${tag}</span>`;
      pick(p.moves.length >= maxMoves(p) ? "Заменить приём" : "Выучить приём", q => [
        ...list.filter(([id]) => DATA.moves[id].n.toLowerCase().includes(q)).map(([id, how]) => [id, row(id, how), groupOf(how), false, info(id)]),
        ...later.filter(([id]) => DATA.moves[id].n.toLowerCase().includes(q)).map(([id, l]) => [id, row(id, `с ${l} ур.`), "Откроются позже", true, info(id)])],
        id => {
          if (p.moves.length < maxMoves(p)) { p.moves.push({id, used:0}); return; }
          dialog(`Что забыть ради ${esc(DATA.moves[id].n)}?`, `<div class="list">${p.moves.map((x, i) => btn("replace", `<b class="grow">${esc(DATA.moves[x.id].n)}</b>${types([DATA.moves[x.id].t])}`, `${i}:${id}`)).join("")}</div>`);
        }, `<label class="row small"><input type="checkbox" id="egg"${egg ? " checked" : ""}> яичные приёмы (разведение, с согласия мастера)</label><p class="tiny soft">Здесь все приёмы, которые этот покемон может выучить сейчас. Под названием — краткое описание; полный текст появится при наведении.</p>`, true);
    };
    relearn = open;
    open(false);
  },
  replace: arg => { const [i, id] = arg.split(":"); M().moves[num(i)] = {id, used:0}; dlg.close(); commit(); },
  additem: () => pickItem("Добавить предмет", () => true, true, id => addItem(id.startsWith("custom:") ? "" : id, id.startsWith("custom:") ? id.slice(7) : "", 1)),
  addheld: () => pickItem("Держит предмет", v => v[1] === "held item" || v[1] === "berry", false, id => { M().items.push(id); }),
  picked: id => { const fn = picker.onPick; dlg.close(); fn(id); commit(); },
  kit: () => {
    addItem("poke-ball", "", 5); addItem("potion", "", 1); addItem("pokedex", "", 1); addItem("", "Лицензия тренера", 1);
    const t = T();
    commit();
    rollDice([4,4,4,4], {title:"Стартовые деньги", hue:45, summary:moneyRoll}).then(v => { t.money += 1000 + 100 * v.reduce((a, c) => a + c, 0); commit(); });
  },
  files: filesDialog,
  newchar: () => openBuilder(),
  blank: () => { const t = newTrainer(); state.chars.push(t); state.cur = t.id; ui.screen = "trainer"; ui.edit = true; commit(); },
  delchar: () => ask(`Удалить тренера «${esc(T().name)}» вместе с покемонами?`, () => {
    syncForget(state.cur);
    state.chars = state.chars.filter(c => c.id !== state.cur);
    if (!state.chars.length) state.chars.push(newTrainer());
    state.cur = state.chars[0].id; ui.screen = "trainer";
  }, "Удалить"),
  copy: () => {
    const box = $("#json"), fail = () => { box.select(); $("#msg").textContent = "Текст выделен: нажмите Ctrl+C."; };
    box.value = JSON.stringify(T());
    navigator.clipboard ? navigator.clipboard.writeText(box.value).then(() => $("#msg").textContent = "Скопировано.", fail) : fail();
  },
  download: () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(T(), null, 1)], {type:"application/json"}));
    a.download = "trainer.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  import: () => importText($("#json").value),
};
function pickItem(title, filter, custom, onPick) {
  const plain = s => s.toLowerCase().replace(/é/g, "e");
  pick(title, q => {
    const found = Object.entries(DATA.items).filter(([, v]) => filter(v) && plain(v[0]).includes(plain(q)))
      .map(([id, v]) => [id, `${v[4] ? `<img src="${png(v[4])}" alt="" width="24" height="24">` : ""}<b class="grow">${esc(v[0])}</b><span class="tiny">${v[2] ? "₽" + v[2] : ""}</span>`]);
    const base = custom && q.length > 1 ? dndNames("items").filter(n => dndNorm(n).includes(dndNorm(q))).slice(0, 20).map(n => ["custom:" + n, `<b class="grow">${esc(n)}</b><span class="tiny">dnd.su</span>`]) : [];
    return custom && q ? [...found, ...base, ["custom:" + q, `Свой предмет: «${esc(q)}»`]] : found;
  }, onPick);
}
function addMon(id) {
  const t = T(), p = newMon(id);
  const [m, f] = String(sp(p).gr).split(":").map(Number);
  p.gender = m + f ? (Math.random() * (m + f) < m ? "male" : "female") : "none";
  p.boxed = t.team.filter(x => !x.boxed).length >= SLOTS[t.level-1];
  t.team.push(p); ui.screen = "mon"; ui.mon = p.id; ui.edit = true; ui.mobileList = false;
}
function addItem(id, name, q) {
  const inv = T().inv, ex = inv.find(i => i.id === id && i.name === name);
  if (ex) ex.q += q; else inv.push({id, name, q});
}

/* ---------- события ---------- */
document.addEventListener("scroll", e => { if (e.target?.classList?.contains("pgbody")) ui.pgTop = e.target.scrollTop; }, true);
document.addEventListener("keydown", e => { if (e.key === "Escape" && ui.pg && !dlg.open) actions.pgclose(); });
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]");
  if (b && has(actions, b.dataset.act) && (!viewMode || VIEW_OK.has(b.dataset.act))) { actEl = b; actions[b.dataset.act](b.dataset.arg); }
});
function setField(key, value) {
  const path = key.split("."), root = path.shift();
  const owner = root === "t" ? T() : M();
  if (path[0] === "curHp") {
    const max = root === "t" ? trainerMaxHp(owner) : maxHp(T(), owner);
    owner.lost = max - clamp(num(value, max - owner.lost), 0, max);
  } else if (path[0] === "hdLeft") {
    const key_ = root === "t" ? "hd" : "hd-" + owner.id;
    T().used[key_] = owner.level - clamp(num(value, owner.level), 0, owner.level);
  } else if (path[0] === "rank") {
    setSpecRank(owner, path[1], value);
  } else if (path[0] === "pp") {
    const x = owner.moves[num(path[1])], max = ppMax(owner, x.id);
    x.used = max - clamp(num(value, max - x.used), 0, max);
  } else {
    let obj = owner;
    while (path.length > 1) obj = obj[path.shift()];
    const k = path[0];
    obj[k] = typeof obj[k] === "number" ? num(value, obj[k]) : value;
    if (key === "t.level") owner.level = clamp(owner.level, 1, 20);
    if (key.startsWith("p.types")) owner.types = owner.types.filter(Boolean);
    if (key.startsWith("t.dnd.")) owner.dnd = cleanDnd(owner.dnd);
  }
}
document.addEventListener("input", e => {
  const el = e.target;
  /* пока ползунок тянут, меняется только цифра; сам ранг записывается, когда отпустят */
  if (el.type === "range" && el.closest(".rank")) { el.parentElement.style.setProperty("--v", el.value); el.nextElementSibling.textContent = el.value; return; }
  if (el.id === "q") return fill();
  if (el.dataset.find) return applyFind(el);
  if (el.dataset.mb) return monInput(el);
  if (el.dataset.b) return builderInput(el);
  /* поиск и тексты обновляются на лету без полной перерисовки, чтобы не терять курсор */
  if (el.id === "search") { ui.search = el.value; $("#roster").innerHTML = rosterList(T()); return; }
  if (viewMode) return;
  if (el.tagName === "TEXTAREA" && el.dataset.f) { setField(el.dataset.f, el.value); save(); }
});
document.addEventListener("change", e => {
  const el = e.target;
  if (viewMode) return;
  if (el.id === "egg") return relearn(el.checked);
  if (el.dataset.bup) { if (el.files[0]) readImage(el.files[0], url => { draft.avatar = safeImg(url); saveDraft(); render(); }); return; }
  if (el.dataset.l) return levelChange(el);
  if (el.dataset.mb) return monChange(el);
  if (el.dataset.db) return dbChange(el);
  if (el.dataset.b) { if (!["name","race","gender","age","bio","nick","q"].includes(el.dataset.b)) builderChange(el); return; }
  if (el.id === "file") { el.files[0]?.text().then(importText); return; }
  if (el.dataset.up) { const owner = ownerOf(el.dataset.up); if (el.files[0]) readImage(el.files[0], url => { owner.avatar = safeImg(url); commit(); }); return; }
  const check = el.dataset.check;
  if (check) {
    const p = M();
    if (check === "shiny") p.shiny = el.checked;
    else if (check === "psave") p.saves = el.checked ? [...p.saves, el.value] : p.saves.filter(x => x !== el.value);
    else {
      const all = new Set([p.abil, ...p.extraAbils].filter(Boolean));
      el.checked ? all.add(el.value) : all.delete(el.value);
      [p.abil = "", ...p.extraAbils] = [...all];
    }
    return commit();
  }
  const key = el.dataset.f;
  if (!key || el.tagName === "TEXTAREA") return;
  if (key === "cur") { state.cur = el.value; ui.screen = "trainer"; ui.edit = false; }
  else if (key === "p.level") setLevel(M(), clamp(num(el.value, M().level), 1, 20));
  else setField(key, el.value);
  /* перерисовка после того, как браузер перенесёт фокус или обработает клик */
  save(); setTimeout(render, 120);
});
try {
  const night = localStorage.getItem(KEY + "-night");
  document.documentElement.classList.toggle("night", night ? night === "1" : matchMedia("(prefers-color-scheme: dark)").matches);
} catch {}
/* окно «Обмен» у покемона: свои тренеры или другой игрок */
function exchangeDialog() {
  const others = state.chars.filter(c => c.id !== state.cur && !isBlank(c));
  dialog("Обмен", `<h4>С другим игроком</h4><p class="small">Один покемон на одного. Меняется только после того, как подтвердят оба.</p>
    <div class="addrow">${btn("tradenew", `Предложить ${esc(monName(M()))}`, "", "btn success")}${btn("tradeenter","У меня есть код","","btn subtle")}</div>
    <h4>Своему тренеру</h4>${others.length ? `<div class="list">${others.map(c => btn("dotransfer", esc(c.name), c.id)).join("")}</div>` : '<p class="small soft">Других тренеров в этом браузере нет.</p>'}`);
}
function lockedDialog(p) {
  dialog("Покемон в обмене", `<p>${esc(monName(p))} участвует в незавершённом обмене. Сначала закончите или отмените его.</p><div class="addrow dlgfoot">${btn("trade","Открыть обмен","","btn")}${btn("close","Закрыть","","btn subtle")}</div>`);
}
Object.assign(actions, builderActions, monBuilderActions, siteActions, musicActions, syncActions, megaActions, rollActions, wheelActions, tradeActions, tableActions, tpActions, {
  palette:colorDialog,
  cardcolor:c => { T().color = isColor(c) ? c : ""; dlg.close(); commit(); },
});
