/* ================= игровой интерфейс листа =================
   Страница тренера на весь экран: сверху «На главную», слева вертикальное меню (оно раскрывается),
   а «Покемоны», «Сумка» и «Покедекс» открываются оверлеями в духе консольной игры.
   Все цвета берутся из темы, поэтому день и ночь работают одинаково. */
const gameOn = () => ui.section === "trainers" && (ui.screen === "trainer" || ui.screen === "mon") && !viewMode;
const OVL = {
  card:'<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="9" width="30" height="22" rx="4"/><circle cx="15" cy="19" r="3.4"/><path d="M9.5 27c1-3 3-4 5.5-4s4.500 1 5.500 4M24 17h7M24 23h5"/></g></svg>',
  party:'<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><circle cx="12" cy="20" r="5"/><circle cx="29" cy="11" r="4.2"/><circle cx="29" cy="29" r="4.2"/><path d="M17 18l8-5M17 22l8 5"/></g></svg>',
  bag:'<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 14c0-5 3-8 7-8s7 3 7 8"/><rect x="8" y="14" width="24" height="21" rx="7"/><path d="M14 24h12"/></g></svg>',
  dex:'<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8h20a6 6 0 0 1 6 6v18H13a6 6 0 0 1-6-6z"/><path d="M13 8v24M18 15h9M18 21h9"/></g></svg>',
  back:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 5 7.500 12l7 7" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  menu:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/></svg>',
};
OVL.card = icoImg("card"); OVL.party = icoImg("mon"); OVL.bag = icoImg("bag"); OVL.dex = icoImg("dex");
const RAIL = [["gprofile", "Карта тренера", "card"], ["party", "Покемоны", "party"], ["bag", "Сумка", "bag"], ["dex", "Покедекс", "dex"]];
const BAGCATS = [["pokeball", "Покеболы"], ["medicine", "Лекарства"], ["evolution", "Эволюция"], ["berry", "Ягоды"], ["held item", "Предметы"], ["trainer gear", "Снаряжение"]];
const genderMark = g => g === "male" ? '<i class="gn m">♂</i>' : g === "female" ? '<i class="gn f">♀</i>' : "";

function gameRail() {
  const cur = ui.ov || (ui.screen === "trainer" ? "gprofile" : "party");
  return `<div class="railbox"><nav class="rail${ui.railOpen ? " open" : ""}" aria-label="Меню тренера"><button class="railtoggle" data-act="railtoggle" aria-label="Развернуть меню">${OVL.menu}</button>
    ${RAIL.map(([id, name, ico]) => `<button class="railbtn${cur === id ? " on" : ""}" data-act="${id === "gprofile" ? "gprofile" : "ov"}" data-arg="${id}" aria-label="${name}" title="${name}"><i>${OVL[ico]}</i><span>${name}</span></button>`).join("")}</nav></div>`;
}
function gameRoot(t) {
  const picker = state.chars.length > 1 ? `<select class="gchar" data-f="cur" aria-label="Тренер">${opts(state.chars.map(c => [c.id, c.name]), t.id)}</select>` : "";
  return `<main class="stage gamestage theme-${themeOf("trainers")}">${backdrop("trainers")}
    <div class="gtop"><button class="gohome" data-act="gotrainers">${OVL.back}<span>К выбору тренера</span></button>${picker}<span class="gbadges">${syncBadge()}${tableBadge()}<button class="themebtn" data-act="theme" aria-label="День или ночь">◐</button></span></div>${syncStrip()}${storageNote("gnosave")}
    <div class="gwrap">${gameRail()}<div class="gcard">${card(t)}</div></div>${ovHtml(t)}</main>${trPg}${tray()}`;
}

/* ---------- список команды (общий для «Покемоны» и «Сумка») ---------- */
function ovTeam(t) { return t.team.filter(p => !p.boxed); }
function ovSelected(t) {
  const all = t.team;
  return all.find(p => p.id === ui.ovSel) || all.find(p => p.id === ui.lastMon && !p.boxed) || ovTeam(t)[0] || all[0] || null;
}
function pmRow(t, p, i, sel, act) {
  const max = maxHp(t, p), cur = curHp(t, p), r = max ? cur / max : 0;
  return `<li style="--i:${i}"><button class="pm${sel ? " sel" : ""}${cur <= 0 ? " ko" : ""}" data-act="${act}" data-arg="${p.id}" data-pid="${p.id}">
    <span class="pmsp">${sprite(p.sp, p.shiny, p.items[0], formShot(p))}</span><span class="pmn"><span><b>${esc(monName(p))}</b>${megaBadge(p)}${dynBadge(p)}${tradeLock(p.id, t.id) ? ' <span class="tradetag" title="Участвует в обмене">⇄</span>' : ""}${statusTag(p.status)}</span>${genderMark(p.gender)}</span>
    <span class="pmbar"><i class="${hpClass(r)}" style="width:${Math.max(0, Math.min(1, r)) * 100}%"></i></span>
    <span class="pmhp">${cur}/${max}</span><span class="pmlv">Ур. <b>${p.level}</b></span></button></li>`;
}
function ovArt(p) { return p ? `<div class="ovpic" key="${p.id}">${portrait(p)}</div><p class="ovcap"><b>${esc(monName(p))}</b> ${genderMark(p.gender)} <span>Ур. ${p.level}</span> ${types(typesOf(p))}</p>` : '<p class="ovcap">В команде пока никого.</p>'; }

function partyOv(t) {
  const sel = ovSelected(t), box = t.team.filter(p => p.boxed);
  let i = 0;
  return `<header class="ovhead"><button class="ovback" data-act="ovclose" aria-label="Закрыть">${OVL.back}</button><i class="ovico">${OVL.party}</i><h1>Покемоны</h1><button class="btn ovadd" data-act="add">+ Покемон</button></header>
    <ul class="ovlist">${ovTeam(t).map(p => pmRow(t, p, i++, sel?.id === p.id, "ovpm")).join("") || '<li class="ovnone">Команда пуста. Нажмите «+ Покемон».</li>'}
    ${box.length ? `<li class="ovsep">Бокс</li>${box.map(p => pmRow(t, p, i++, sel?.id === p.id, "ovpm")).join("")}` : ""}</ul>
    <figure class="ovart" id="ovart">${ovArt(sel)}</figure><p class="ovhint">Наведите курсор или коснитесь покемона, чтобы увидеть его. Нажмите, чтобы открыть карточку.</p>`;
}

/* ---------- сумка ---------- */
const bagCat = i => DATA.items[i.id] ? DATA.items[i.id][1] : "trainer gear";
const bagKey = i => i.id || i.name;
function bagOv(t) {
  const cat = BAGCATS.some(c => c[0] === ui.bagTab) ? ui.bagTab : "pokeball";
  const list = t.inv.filter(i => i.q > 0 && bagCat(i) === cat), sel = list.find(i => bagKey(i) === ui.bagSel) || list[0] || null;
  const team = ovTeam(t), pick = ui.bagAct ? `<p class="bagpick">${ui.bagAct === "give" ? "Кому отдать" : "На кого применить"}: выберите покемона слева. <button class="btn mini subtle" data-act="bgcancel">Отмена</button></p>` : "";
  const d = sel && DATA.items[sel.id];
  const menu = sel && ui.bagMenu && !ui.bagAct ? `<div class="bagmenu" role="menu"><button data-act="bguse" role="menuitem">Использовать</button><button data-act="bggive" role="menuitem"${DATA.items[sel.id] ? "" : " disabled"}>Дать покемону</button><button data-act="bgcancel" role="menuitem">Отмена</button></div>` : "";
  const rows = list.map((i, n) => { const it = DATA.items[i.id]; return `<li style="--i:${n}">${sel && bagKey(i) === bagKey(sel) ? menu : ""}<button class="bagitem${sel && bagKey(i) === bagKey(sel) ? " sel" : ""}" data-act="bgitem" data-arg="${esc(bagKey(i))}">${itemImg(i.id, i.name, it?.[4])}<span class="bin">${esc(it ? it[0] : i.name)}</span><span class="biq">×</span><b>${i.q}</b></button></li>`; }).join("");
  return `<header class="ovhead"><button class="ovback" data-act="ovclose" aria-label="Закрыть">${OVL.back}</button><i class="ovico">${OVL.bag}</i><h1>Сумка</h1><span class="ovmoney">Ваши деньги <b>₽ ${num(t.money)}</b></span><button class="btn ovadd" data-act="additem">+ Предмет</button></header>
    <ul class="ovlist compact">${team.map((p, i) => pmRow(t, p, i, false, "bgmon")).join("") || '<li class="ovnone">Команда пуста.</li>'}</ul>
    <section class="bagpane"><nav class="bagtabs" aria-label="Разделы сумки">${BAGCATS.map(([id, name]) => { const n = t.inv.filter(i => i.q > 0 && bagCat(i) === id).length; return `<button class="${id === cat ? "on" : ""}${n ? "" : " none"}" data-act="bgtab" data-arg="${id}"${id === cat ? ' aria-current="true"' : ""}>${name}<small>${n}</small></button>`; }).join("")}</nav>
      <ul class="baglist">${rows || `<li class="ovnone">В этом разделе пусто.${t.inv.length ? "" : " " + btn("kit", "Стартовый набор", "", "btn subtle mini")}</li>`}</ul>${pick}
      <div class="bagdesc">${sel ? `<div class="row bagedit">Количество ${numInput("t.inv." + t.inv.indexOf(sel) + ".q", sel.q, "Количество", 'min="0"')} ${btn("delitem", "Убрать из сумки", t.inv.indexOf(sel), "btn subtle mini")}</div>` : ""}<b>${sel ? esc(d ? d[0] : sel.name) : ""}</b><p>${sel ? (d ? desc("items", sel.id, d[3]) : "Свой предмет.") : "Выберите предмет."}</p></div></section>`;
}

/* ---------- покедекс ---------- */
function dexList() {
  const q = (ui.dexQ || "").toLowerCase().trim();
  return Object.keys(DATA.species).filter(id => { const s = DATA.species[id]; return (ui.dexFake || s.no > 0) && (!q || s.n.toLowerCase().includes(q) || String(s.no) === q); })
    .sort((a, b) => DATA.species[a].no - DATA.species[b].no || DATA.species[a].n.localeCompare(DATA.species[b].n));
}
function specArt(id, shiny) {
  const a = artOf(id), pic = a && (shiny && a[1] || a[0]);
  return pic ? `<img src="data:image/webp;base64,${pic}" alt="${esc(DATA.species[id].n)}">` : spriteSrc(id) ? `<img src="${spriteSrc(id)}" alt="" style="image-rendering:pixelated">` : "<b>?</b>";
}
const caughtSet = () => new Set(state.chars.flatMap(c => c.team.map(p => p.sp)));
function dexOv() {
  if (ui.dexOpen && has(DATA.species, ui.dexOpen)) return dexDetail(ui.dexOpen);
  const list = dexList(), got = caughtSet(), sel = has(DATA.species, ui.dexSel) && list.includes(ui.dexSel) ? ui.dexSel : list[0];
  return `<header class="ovhead"><button class="ovback" data-act="ovclose" aria-label="Закрыть">${OVL.back}</button><i class="ovico">${OVL.dex}</i><h1>Покедекс</h1>
    <span class="dxcount" title="Покемоны ваших команд">${[...got].filter(id => has(DATA.species, id) && (ui.dexFake || DATA.species[id].no > 0)).length}<small> в командах</small></span><span class="dxcount">${list.length}<small> всего</small></span>
    <input id="dexq" class="dxq" placeholder="Поиск" aria-label="Поиск по покедексу" value="${esc(ui.dexQ || "")}"><label class="dxfake"><input type="checkbox" data-act="dexfake"${ui.dexFake ? " checked" : ""}> Фейкмоны</label></header>
    <figure class="ovart dxart" id="ovart">${sel ? dexArt(sel) : ""}</figure>
    <ul class="dxlist" id="dxlist">${list.map(id => `<li><button class="dx${id === sel ? " sel" : ""}" data-act="dexopen" data-arg="${id}" data-sp="${id}"><span class="dxsp"><img data-lazy="${id}" alt=""></span><span class="dxno">№${String(DATA.species[id].no).padStart(3, "0")}</span><span class="dxn">${esc(DATA.species[id].n)}</span><i class="dxball${got.has(id) ? " on" : ""}" title="${got.has(id) ? "Есть в команде" : ""}"></i></button></li>`).join("") || '<li class="ovnone">Ничего не найдено.</li>'}</ul>`;
}
const dexArt = id => `<div class="ovpic" key="${id}">${specArt(id)}</div><p class="ovcap"><b>${esc(DATA.species[id].n)}</b> ${types(DATA.species[id].t)}</p>`;
function dexDetail(id) {
  const s = DATA.species[id], ab = (s.ab || []).map(([k, h]) => (DATA.abilities?.[k]?.[0] || k) + (h ? " (скрытая)" : "")).join(", ");
  const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  return `<header class="ovhead"><button class="ovback" data-act="dexclose" aria-label="Назад">${OVL.back}</button><i class="ovico">${OVL.dex}</i><h1>Покедекс</h1></header>
    <figure class="ovart dxart big" id="ovart"><div class="ovpic" key="${id}">${specArt(id)}</div></figure>
    <section class="dxinfo"><div class="dxtitle"><span class="dxno">№${String(s.no).padStart(3, "0")}</span><b>${esc(s.n)}</b>${types(s.t)}</div>
      <table>${row("Размер", SIZES[s.size] || esc(s.size))}${row("SR", srText(s.sr))}${row("КД", s.ac)}${row("Хиты", s.hp)}${row("Скорость", speeds(s.spd || []))}${row("Способности", esc(ab) || "—")}</table>
      <p class="dxdesc">${DATA.ru?.species?.[id] ? esc(DATA.ru.species[id]) : esc(s.desc || "")}</p></section>`;
}

/* ---------- карта тренера: портрет, плитки, навыки и спасброски на одном экране ---------- */
const hpTile = t => {
  const max = trainerMaxHp(t), cur = Math.max(0, max - t.lost);
  return `<div class="tstile tshp"><span class="tslabel">Здоровье</span>
    <div class="tshpv"><input class="tsinput" type="number" data-f="t.curHp" value="${cur}" aria-label="Текущее здоровье"${viewMode ? " disabled" : ""}><span>/ ${max}</span></div>
    ${t.tempHp ? `<span class="tiny">+${t.tempHp} временных</span>` : ""}
    ${viewMode ? "" : `<div class="tshpctl"><input class="tsamt" type="number" id="amt" min="0" placeholder="#" aria-label="Сколько хитов"><button class="tsminus" data-act="hit" data-arg="t" aria-label="Урон" title="Урон">−</button><button class="tsplus" data-act="heal" data-arg="t" aria-label="Лечить" title="Лечить">+</button></div>
    <button class="tslink" data-act="temp" data-arg="t">Временные хиты</button>`}</div>`;
};
function xpTile(t) {
  const i = trainerLevelInfo(t), ready = i.target > t.level;
  return `<div class="tstile tsxp${ready ? " ready" : ""}"><span class="tslabel">Опыт</span>
    <b class="tsbig">${i.sum}${i.next ? ` / ${i.next}` : ""}</b>
    <span class="tiny">${t.level >= 20 ? "высший уровень" : `сумма ур. ${i.slots} лучших покемонов`}</span>
    ${ready && !viewMode ? `<button class="tsfull" data-act="trainerup" data-arg="${i.target}">Повысить до ${i.target}</button>` : ""}</div>`;
}
const condsBox = t => {
  const on = t.conds || [];
  return `${on.length ? on.map(k => `<div class="tscond"><button class="tschip cond" data-act="tcond" data-arg="${k}" title="Нажмите, чтобы снять"${viewMode ? " disabled" : ""}>${TCOND[k]}${viewMode ? "" : " ✕"}</button><p class="tiny">${TCOND_INFO[k]}</p></div>`).join("") : '<span class="tiny soft">нет</span>'}
    ${viewMode ? "" : `<details data-key="tconds"><summary class="tslink"><span class="tso">Добавить состояние</span><span class="tsc">Закрыть</span></summary><div class="tschips">${Object.entries(TCOND).filter(([k]) => !on.includes(k)).map(([k, n]) => `<button class="tschip" data-act="tcond" data-arg="${k}" title="${esc(TCOND_INFO[k])}">${n}</button>`).join("")}</div></details>`}`;
};
const resistBox = t => {
  const out = [], list = t.res || [];
  if (pathAt(t, "typemaster", 9) && t.resist && has(TYPES, t.resist)) out.push(`<div class="tscond"><span class="tschip fixed">${types([t.resist])} <span class="tiny">накопление силы</span></span><p class="tiny">Сопротивление урону этого типа от умения Type Master.</p></div>`);
  for (const m of Object.keys(RESKIND)) {
    const mine = list.map((r, i) => [r, i]).filter(([r]) => r.m === m);
    if (mine.length) out.push(`<div class="tscond"><b class="tiny">${RESKIND[m][0]}</b><div class="tschips">${mine.map(([r, i]) => `<button class="tschip" data-act="delres" data-arg="${i}" title="${RESKIND[m][1]} Нажмите, чтобы убрать"${viewMode ? " disabled" : ""}>${DMGTYPES[r.k]}${viewMode ? "" : " ✕"}</button>`).join("")}</div><p class="tiny">${RESKIND[m][1]}</p></div>`);
  }
  return `${out.join("") || '<span class="tiny soft">нет</span>'}
    ${viewMode ? "" : `<details data-key="tres"><summary class="tslink"><span class="tso">Добавить</span><span class="tsc">Закрыть</span></summary><div class="tsadd"><select id="resk" aria-label="Тип урона">${Object.entries(DMGTYPES).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select><select id="resm" aria-label="Вид защиты">${Object.entries(RESKIND).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join("")}</select><button class="btn mini" data-act="addres">Добавить</button></div></details>`}`;
};
const specBox = t => {
  const l = [...new Set(activeSpecs(t))];
  return l.map(s => {
    const v = SPECS[s], r = specRank(t, s);
    const own = v[3] ? `+${r} к ${ABRU[v[3]]} (не выше 20)` : `навык «${skillName(v[2])}»${skillRank(t, v[2]) === 2 ? " (компетентность)" : ""}`;
    const bar = Array.from({length: SPEC_MAX}, (_, n) => `<i${n < r ? ' class="on"' : ""}></i>`).join("");
    return `<div class="tsspec"><div class="tsspech"><b class="tsname">${v[0]}</b>${types([v[1]])}<b class="tsrank" title="Ранг ${r} из ${SPEC_MAX}">${r}<small>/${SPEC_MAX}</small></b></div><div class="tspipbar" role="img" aria-label="Ранг ${r} из ${SPEC_MAX}">${bar}</div><p class="tiny">Ранг ${r}: ${own}; +${r} к навыкам покемонов этого типа.</p></div>`;
  }).join("") || '<span class="tiny soft">нет</span>';
};
const abTiles = t => `<div class="tsabs">${AB.map(a => {
  const sc = score(t, a), r = rollAttr({t, p:null}, "check:" + a);
  return `<button class="tsab roll${r.cls}" data-act="check" data-arg="${esc(t.name)}: проверка ${ABRU[a]}|${mod(sc)}"${r.attr} title="${esc(r.title || "Проверка: бросить d20")}"><span class="tslabel">${ABRU[a]}</span><b>${sign(mod(sc))}</b><small>${sc}</small></button>`;
}).join("")}</div>`;
const senseRow = (name, v, full) => `<div class="prof sense" title="Пассивное: ${full}"><span>${name}</span><b>${v}</b></div>`;
const PATH_RES = ["battle", "skill", "research", "cheer", "catch", "chef", "shadow", "tactic", "spirit"];
function slotsTile(t) {
  const n = SLOTS[t.level - 1], have = t.team.filter(p => !p.boxed).length, ball = DATA.items["poke-ball"]?.[4];
  const dots = Array.from({length:n}, (_, i) => i < have ? `<span class="tsslot on">${ball ? `<img class="pixel" src="${png(ball)}" alt="">` : ""}</span>` : '<span class="tsslot"></span>').join("");
  const inner = `<span class="tslabel">Покеслоты <b>${have} / ${n}</b></span><span class="tsslots-row" aria-hidden="true">${dots}</span>`;
  return gameOn() ? `<button class="tstile small tsslots" data-act="ov" data-arg="party" title="Покеслоты: ${have} из ${n}. Открыть команду" aria-label="Покеслоты ${have} из ${n}, открыть команду">${inner}</button>` : `<div class="tstile small tsslots" title="Покеслоты: ${have} из ${n}">${inner}</div>`;
}
function pathTile(t) {
  const path = has(PATHS, t.path) && t.level >= 2 ? PATHS[t.path] : null;
  const rows = resources(t).filter(r => PATH_RES.includes(r[0])).map(([k, name, max]) => {
    const left = Math.max(0, max - num(t.used[k]));
    return `<div class="tsres"><span>${name}</span>${viewMode ? "" : `<button class="tsminus" data-act="use" data-arg="${k}" aria-label="Потратить" title="Потратить">−</button>`}<b>${left} / ${max}</b>${viewMode ? "" : `<button class="tsplus" data-act="unuse" data-arg="${k}" aria-label="Вернуть" title="Вернуть">+</button>`}</div>`;
  }).join("");
  const hint = !path ? "Путь тренера выбирается со 2 уровня" : rows ? "" : "Ресурсы пути откроются позже, см. «Умения»";
  return `<div class="tstile tspath"><span class="tslabel">Путь тренера${path ? `: ${esc(path[0])}` : ""}</span>${rows}${hint ? `<span class="tiny">${hint}</span>` : ""}</div>`;
}
function trainerSheet(t) {
  const L = t.level, pb = prof(L);
  const saves = AB.map(a => {
    const fixed = a === "cha" || (L >= 10 && t.resolve === a), on = fixed || t.saves.includes(a);
    return profRow(on ? 1 : 0, ABRU[a], tmod(t, a) + (on ? pb : 0), "Спасбросок " + ABRU[a], {t, p:null}, "save:" + a);
  }).join("");
  const skills = [...SKILLS].sort((x, y) => x[1].localeCompare(y[1], "ru")).map(([id, name, a]) => profRow(skillRank(t, id), name, skillBonus(t, id, a), name, {t, p:null}, "skill:" + id)).join("");
  const photo = photoBox('data-up="t"', t.avatar ? `<img class="photo" src="${t.avatar}" alt="Аватар">` : "<span>Аватар персонажа</span>", !!t.avatar, t.avatar ? "" : "empty");
  const hd = Math.max(0, L - num(t.used.hd));
  return `${warnBox(audit(t))}<div class="tsheet">
    <div class="tsstrip">${abTiles(t)}
      <div class="tstiles2">
        <div class="tstile"><span class="tslabel">Уровень</span><b class="tsbig">${L}</b></div>
        <div class="tstile" title="Максимальный SR покемонов, которых вы можете взять"><span class="tslabel">SR</span><b class="tsbig">${srText(maxSr(t))}</b></div>
        <div class="tstile" title="Бонус мастерства"><span class="tslabel">Бонус мастерства</span><b class="tsbig">${sign(pb)}</b></div>
        <div class="tstile tsspd"><span class="tslabel">Скорость</span><b class="tsbig">${dndSpeed(t)}<small> фт.</small></b></div>
      </div></div>
    <aside class="tsside"><div class="art">${viewMode ? "" : bagButton(null)}${photo}${viewMode ? "" : unphoto("t", !!t.avatar)}</div>
      <section class="tspanel"><h3>Спасброски</h3><div class="tsrows two">${saves}</div></section>
      <section class="tspanel"><h3>Пассивные чувства</h3><div class="tsrows sensegrid">${senseRow("Воспр.", 10 + skillBonus(t, "perception", "wis"), "восприятие")}${senseRow("Расслед.", 10 + skillBonus(t, "investigation", "int"), "расследование")}${senseRow("Проницат.", 10 + skillBonus(t, "insight", "wis"), "проницательность")}</div></section></aside>
    <section class="tspanel tsskills"><h3>Навыки</h3><div class="tsrows">${skills}</div></section>
    <div class="tscol">
      <div class="tsvit">
        ${hpTile(t)}${xpTile(t)}
        ${slotsTile(t)}
        ${pathTile(t)}
        <div class="tstile tsini">${viewMode ? `<span class="tslabel">Инициатива</span><b class="tsbig">${sign(initCalc(t, null).bonus)}</b>` : initButton(t, null)}</div>
        <div class="tstile tsac" title="Класс доспеха"><span class="tslabel">Класс доспеха</span><b class="tsbig">${dndAc(t)}</b></div>
        <div class="tstile tsmoney"><label class="tslabel" for="money">Деньги ₽</label>
          <input id="money" class="tsinput" type="number" data-f="t.money" value="${esc(t.money)}" aria-label="Деньги"${viewMode ? " disabled" : ""}>
          ${viewMode ? "" : `<div class="tshpctl"><input class="tsamt" type="number" id="cash" min="0" placeholder="#" aria-label="Сумма денег"><button class="tsminus" data-act="spend" aria-label="Потратить" title="Потратить">−</button><button class="tsplus" data-act="earn" aria-label="Получить" title="Получить">+</button></div>`}</div>
        <div class="tsnav">${trNav}</div>
      </div>
      <div class="tsdef">
        <section class="tspanel"><h3>Сопротивления</h3>${resistBox(t)}</section>
        <section class="tspanel"><h3>Состояния</h3>${condsBox(t)}</section>
        <section class="tspanel"><h3>Специализации</h3>${specBox(t)}</section>
      </div>
      <div class="tshint">${levelHint(t)}</div>
    </div></div>`;
}
/* ---------- лист покемона: те же плитки и панели, что у карты тренера; цвет акцента — тип покемона ---------- */
const monAbTiles = (t, p) => `<div class="tsabs">${AB.map((a, i) => {
  const sc = monScore(t, p, i), r = rollAttr({t, p}, "check:" + a);
  return `<button class="tsab roll${r.cls}" data-act="check" data-arg="${esc(monName(p))}: проверка ${ABRU[a]}|${mod(sc)}"${r.attr} title="${esc(r.title || "Проверка: бросить d20")}"><span class="tslabel">${ABRU[a]}</span><b>${sign(mod(sc))}</b><small>${sc}</small></button>`;
}).join("")}</div>`;
function monHpTile(t, p) {
  const max = maxHp(t, p), cur = curHp(t, p), r = max ? cur / max : 0;
  return `<div class="tstile tshp"><span class="tslabel">Здоровье</span>
    <div class="tshpv"><input class="tsinput" type="number" data-f="p.curHp" value="${cur}" aria-label="Текущие хиты"${viewMode ? " disabled" : ""}><span>/ ${max}</span></div>
    <span class="tsmeter" aria-hidden="true"><i class="${hpClass(r)}" style="width:${Math.max(0, Math.min(1, r)) * 100}%"></i></span>
    ${p.tempHp ? `<span class="tiny">+${p.tempHp} временных</span>` : ""}
    ${viewMode ? "" : `<div class="tshpctl"><input class="tsamt" type="number" id="amt" min="0" placeholder="#" aria-label="Сколько хитов"><button class="tsminus" data-act="hit" data-arg="p" aria-label="Урон" title="Урон">−</button><button class="tsplus" data-act="heal" data-arg="p" aria-label="Лечить" title="Лечить">+</button></div>
    <button class="tslink" data-act="temp" data-arg="p">Временные хиты</button>`}</div>`;
}
function monXpTile(t, p) {
  const next = XP[p.level], from = XP[p.level - 1], ready = next !== undefined && p.xp >= next;
  const left = next === undefined ? "высший уровень" : ready ? "пора повышать уровень" : `до уровня ${p.level + 1}: ещё ${next - p.xp}`;
  const bar = next === undefined ? 1 : Math.max(0, Math.min(1, (p.xp - from) / (next - from)));
  return `<div class="tstile tsxp${ready ? " ready" : ""}"><span class="tslabel">Опыт</span>
    <div class="tshpv"><input class="tsinput wide" type="number" data-f="p.xp" value="${p.xp}" aria-label="Опыт"${viewMode ? " disabled" : ""}>${next === undefined ? "" : `<span>/ ${next}</span>`}</div>
    <span class="tsmeter blue" aria-hidden="true"><i style="width:${bar * 100}%"></i></span>
    <span class="tiny">${left}${isOutsider(t, p) ? " · обменянный ×1,5" : ""}</span>
    ${viewMode || next === undefined ? "" : `<div class="tshpctl"><input class="tsamt" id="xpadd" type="number" min="1" placeholder="+ опыт" aria-label="Сколько опыта начислить"><button class="tsplus" data-act="addxp" aria-label="Начислить опыт" title="Начислить опыт">+</button></div>`}</div>`;
}
function monSheet(t, p) {
  const s = sp(p), pb = prof(p.level), def = defenses(t, p), asi = asiInfo(p), maxD = hdOf(p);
  const saves = AB.map(a => {
    const on = p.saves.includes(a) || (a === "wis" && pathAt(t, "guru", 5));
    return profRow(on ? 1 : 0, ABRU[a], battleMod(t, p, a) + (on ? pb : 0), `${monName(p)}: спасбросок ${ABRU[a]}`, {t, p}, "save:" + a);
  }).join("");
  const skills = [...SKILLS].sort((x, y) => x[1].localeCompare(y[1], "ru")).map(([id, name, a]) => profRow(p.skills.includes(id) ? 1 : 0, name, monSkill(t, p, id, a), `${monName(p)}: ${name}`, {t, p}, "skill:" + id)).join("");
  const bond = `<span class="bondlbl">Дружба</span><div class="pips">${[-3, -2, -1, 0, 1, 2, 3].map(v => `<button data-act="bond" data-arg="${v}" class="${p.bond === v ? "on" : ""}" title="${v}" aria-label="Дружба ${v}"${viewMode ? " disabled" : ""}>${p.bond === v ? "♥" : "♡"}</button>`).join("")}</div>${p.bond <= -2 ? `<div class="tiny warn">${p.bond === -3 ? "d20 на команду: 10 и меньше — не слушается" : "d20 на команду: 10 и меньше — с помехой"}</div>` : ""}`;
  const photo = photoBox('data-up="p"', portrait(p), !!p.avatar);
  const left = Math.max(0, p.level - num(T().used["hd-" + p.id]));
  const extra = (tradeLock(p.id) ? `<p class="tradebar">⇄ Участвует в обмене ${btn("trade", "Открыть", "", "btn mini")}</p>` : "") + megaInfo(t, p);
  return `${warnBox(auditMon(t, p).map(text => ({text})))}<div class="tsheet monsheet">
    <div class="tsstrip">${monAbTiles(t, p)}
      <div class="tstiles2">
        <div class="tstile"><span class="tslabel">Уровень</span><b class="tsbig">${p.level}</b></div>
        <div class="tstile" title="Challenge Rating покемона"><span class="tslabel">SR</span><b class="tsbig">${srText(s.sr)}</b></div>
        <div class="tstile" title="Бонус мастерства"><span class="tslabel">Бонус мастерства</span><b class="tsbig">${sign(pb)}</b></div>
        <div class="tstile tsspd"><span class="tslabel">Скорость</span><b class="tsspdv">${p.speed ? esc(p.speed) : speeds(s.spd) || "—"}</b></div>
      </div></div>
    <aside class="tsside"><div class="art${isMega(p) ? " mega" : ""}${ui.burst === p.id ? " burst" : ""}">${viewMode ? "" : bagButton(p)}${photo}${megaCredit(p)}${unphoto("p", !!p.avatar)}</div>
      <div class="tsbond">${bond}</div>
      <section class="tspanel tssaves"><h3>Спасброски</h3><div class="tsrows two">${saves}</div></section>
      <section class="tspanel tsprotect"><h3>Защиты</h3>${dl([["Уязвимости", def.weak.length ? types(def.weak) : "—"], ["Сопротивления", def.resist.length ? types(def.resist) : "—"], ["Иммунитеты", def.immune.length ? types(def.immune) : "—"]], "one")}</section></aside>
    <div class="tsmid">
      <section class="tspanel tsradar"><h3>Характеристики</h3>${monRadar(t, p)}</section>
      <section class="tspanel tsskills"><h3>Навыки</h3><div class="tsrows two">${skills}</div>${specBonus(t, p) ? `<p class="tiny">В числах уже учтено <b>+${specBonus(t, p)}</b> от специализации тренера.</p>` : ""}</section>
    </div>
    <div class="tscol">
      <div class="tsvit">
        ${monHpTile(t, p)}${monXpTile(t, p)}
        <div class="tstile tsac" title="Класс доспеха"><span class="tslabel">Класс Доспеха</span><b class="tsbig">${monAc(p)}</b>${isMega(p) ? '<span class="tiny">+2 мега</span>' : ""}</div>
        <div class="tstile tsini">${viewMode ? `<span class="tslabel">Инициатива</span><b class="tsbig">${sign(initCalc(t, p).bonus)}</b>` : initButton(t, p)}</div>
        <div class="tstile small tsrest" title="Кости хитов"><span class="tslabel">Кости хитов</span><span class="tshd">${numInput("p.hdLeft", Math.max(0, p.level - num(T().used["hd-" + p.id])), "Кости хитов", `min="0" max="${p.level}"`)} / ${p.level} <small>(d${maxD})</small></span></div>
        <div class="tstile small tsstat"><span class="tslabel">Статус</span>${statusTag(p.status)}${viewMode ? "" : select("p.status", [["", "Нет статуса"], ...Object.entries(STATUS).map(([k, v]) => [k, v[0]])], p.status)}</div>
      </div>
      <div class="tsdef">
        ${has(STATUS, p.status) || p.fx.length ? `<section class="tspanel"><h3>Состояния</h3>${has(STATUS, p.status) ? `<p class="small">${STATUS[p.status][1]}</p>` : ""}${statusFx(p)}</section>` : `<section class="tspanel"><h3>Состояния</h3>${statusFx(p)}</section>`}
        <section class="tspanel"><h3>О покемоне</h3>${dl([["Вид", `${esc(s.n)} ${p.gender === "male" ? "♂" : p.gender === "female" ? "♀" : ""}${p.shiny ? " ✨" : ""}`], ["Характер", esc(natureName(p.nature))], ["Размер", SIZES[p.size || s.size] || esc(p.size || s.size)], ["Тера", p.tera && has(TYPES, p.tera) ? types([p.tera]) : ""], ["Чувства", p.senses ? esc(p.senses) : speeds(s.sen)], ["ОТ", `${esc(otOf(t, p).n)} <span class="soft small">№${otOf(t, p).no}</span>`]], "one")}${extra}</section>
        <section class="tspanel tsroll"><h3>Броски</h3>${rollBox(t, p)}${buffBlock(t, p)}${asi.free > 0 ? `<p>${btn("points", `Распределить очки характеристик: ${asi.free}`, "", "btn success")}</p>` : ""}</section>
      </div>
    </div></div>`;
}
const tsActions = {
  fullheal: () => { const t = T(); t.lost = 0; commit(); },
  addres: () => { const k = $("#resk")?.value, m = $("#resm")?.value; if (!has(DMGTYPES, k) || !has(RESKIND, m)) return; const t = T(); t.res = t.res || []; if (!t.res.some(r => r.k === k && r.m === m)) t.res.push({k, m}); commit(); },
  delres: i => { const t = T(); t.res = (t.res || []).filter((_, j) => j !== +i); commit(); },
  tcond: k => { const t = T(); if (!has(TCOND, k)) return; t.conds = (t.conds || []).includes(k) ? t.conds.filter(x => x !== k) : [...(t.conds || []), k]; commit(); },
};

function ovHtml(t) {
  if (!ui.ov) { ui.ovShown = ""; return ""; }
  const fresh = ui.ovShown !== ui.ov + (ui.dexOpen || ""); ui.ovShown = ui.ov + (ui.dexOpen || "");
  const body = ui.ov === "party" ? partyOv(t) : ui.ov === "bag" ? bagOv(t) : ui.ov === "dex" ? dexOv() : "";
  return `<div class="ov ov-${ui.ov}${ui.ov === "dex" && ui.dexOpen ? " dexd" : ""}${fresh ? " fresh" : ""}" role="dialog" aria-modal="true" aria-label="${ui.ov === "party" ? "Покемоны" : ui.ov === "bag" ? "Сумка" : "Покедекс"}"><div class="ovbg"></div>${body}</div>`;
}

/* картинку справа меняем без полной перерисовки, чтобы наведение было плавным */
function ovPreview(kind, id) {
  const fig = $("#ovart"); if (!fig) return;
  if (kind === "pm") {
    const p = T().team.find(x => x.id === id); if (!p || ui.ovSel === id) return;
    ui.ovSel = id; fig.innerHTML = ovArt(p);
    document.querySelectorAll(".ov-party .pm").forEach(b => b.classList.toggle("sel", b.dataset.pid === id));
  } else if (has(DATA.species, id) && ui.dexSel !== id) {
    ui.dexSel = id; fig.innerHTML = dexArt(id);
    document.querySelectorAll(".dx").forEach(b => b.classList.toggle("sel", b.dataset.sp === id));
  }
}
/* правый щелчок по покемону в списке команды открывает его круговое меню */
document.addEventListener("contextmenu", e => {
  if (!gameOn() || ui.ov !== "party") return;
  const row = e.target.closest?.(".ov-party .pm"), p = row && T().team.find(x => x.id === row.dataset.pid);
  if (!p) return;
  e.preventDefault();
  ui.ovSel = p.id; ui.lastMon = p.id;
  openWheel(row, p);
});
document.addEventListener("pointerover", e => {
  if (e.pointerType === "touch" || !gameOn()) return;
  const pm = e.target.closest?.(".ov-party .pm"), dx = e.target.closest?.(".ov-dex .dx");
  if (pm) ovPreview("pm", pm.dataset.pid); else if (dx) ovPreview("dx", dx.dataset.sp);
});
/* спрайты покедекса подгружаем, когда строка попала на экран: так не держим в странице сотни картинок */
let dexSeen = null;
document.addEventListener("scroll", e => { if (e.target?.id === "dxlist") ui.dexTop = e.target.scrollTop; }, true);
function gameAfter() {
  if (!ui.ov) return;
  if (ui.ov === "dex" && !ui.dexOpen) {
    dexSeen?.disconnect();
    dexSeen = new IntersectionObserver(items => items.forEach(en => {
      if (!en.isIntersecting) return;
      const img = en.target, src = spriteSrc(img.dataset.lazy);
      if (src) img.src = src;
      img.removeAttribute("data-lazy"); dexSeen.unobserve(img);
    }), {root: $("#dxlist"), rootMargin: "300px"});
    document.querySelectorAll("#dxlist img[data-lazy]").forEach(img => dexSeen.observe(img));
    const cur = $("#dxlist .dx.sel"), box = $("#dxlist");
    if (cur && !ui.dexScrolled) { cur.scrollIntoView({block: "center"}); ui.dexScrolled = true; }
    else if (box && ui.dexTop) box.scrollTop = ui.dexTop;          /* перерисовка не должна сбрасывать прокрутку списка */
  }
}
const setOv = name => { ui.ov = name; ui.bagMenu = false; ui.bagAct = ""; ui.dexOpen = ""; ui.dexScrolled = false; ui.dexTop = 0; if (ui.screen === "mon") { ui.screen = "trainer"; ui.edit = false; } render(); };
Object.assign(actions, tsActions, {
  gprofile: () => { ui.ov = ""; ui.screen = "trainer"; ui.edit = false; ui.railOpen = false; if (ui.tab.t === "inv") delete ui.tab.t; render(); },
  ov: name => { ui.railOpen = false; setOv(name); },
  ovclose: () => { ui.ov = ""; render(); },
  railtoggle: () => { ui.railOpen = !ui.railOpen; $(".rail")?.classList.toggle("open", ui.railOpen); },
  ovpm: id => { ui.lastMon = id; ui.ovSel = id; ui.ov = ""; actions.mon(id); },
  bgtab: id => { ui.bagTab = id; ui.bagSel = ""; ui.bagMenu = false; render(); },
  bgitem: key => { ui.bagSel = key; ui.bagMenu = !ui.bagMenu || ui.bagSel !== key ? true : false; ui.bagAct = ""; render(); },
  bgcancel: () => { ui.bagMenu = false; ui.bagAct = ""; render(); },
  bguse: () => { ui.bagAct = "use"; ui.bagMenu = false; render(); },
  bggive: () => { ui.bagAct = "give"; ui.bagMenu = false; render(); },
  bgmon: id => {
    const t = T(), p = t.team.find(x => x.id === id), it = t.inv.find(i => bagKey(i) === ui.bagSel);
    if (!ui.bagAct || !p || !it || it.q < 1) return;
    if (ui.bagAct === "give" && has(DATA.items, it.id)) { p.items.push(it.id); notify(`${monName(p)} теперь держит: ${DATA.items[it.id][0]}.`); }
    else notify(`${it.id ? DATA.items[it.id]?.[0] : it.name} потрачен на ${monName(p)}. Эффект примените вручную.`);
    it.q--; ui.bagAct = ""; ui.bagMenu = false; commit();
  },
  gotrainers: () => { ui.ov = ""; ui.screen = "list"; ui.edit = false; ui.mon = null; ui.mobileList = false; render(); window.scrollTo?.(0, 0); },
  dexopen: id => { ui.dexOpen = id; ui.dexSel = id; render(); },
  dexclose: () => { ui.dexOpen = ""; ui.dexScrolled = false; render(); },
  dexfake: () => { ui.dexFake = !ui.dexFake; ui.dexScrolled = false; render(); },
});
document.addEventListener("input", e => {
  if (e.target.id !== "dexq") return;
  ui.dexQ = e.target.value; ui.dexScrolled = true; ui.dexTop = 0;
  const pos = e.target.selectionStart; render(); const q = $("#dexq"); if (q) { q.focus(); q.setSelectionRange(pos, pos); }
});
document.addEventListener("keydown", e => {
  if (!gameOn() || !ui.ov || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || dlg.open) return;
  if (e.key === "Escape" || e.key === "b" || e.key === "B") { if (ui.ov === "dex" && ui.dexOpen) actions.dexclose(); else if (ui.bagMenu || ui.bagAct) actions.bgcancel(); else actions.ovclose(); }
});
/* атаки в карточке покемона: нажатие раскрывает приём, предыдущий сворачивается */
document.addEventListener("click", e => {
  const head = e.target.closest?.(".gamemon .move > .head");
  if (!head || e.target.closest("input, button, a, select, label")) return;
  const move = head.parentElement, id = move.dataset.mv, wasOpen = move.classList.contains("open");
  document.querySelectorAll(".gamemon .move.open").forEach(m => m.classList.remove("open"));
  if (!wasOpen) move.classList.add("open");
  ui.openMove = wasOpen ? "" : id;
});

/* запуск: всё, что нужно первой отрисовке, к этому месту уже объявлено */
setupMusic();
const link = takeLink();
applyRoute(location.hash);
loadDndsu();
/* Мастер создания открывается сам только у нового посетителя: если хранилище ещё не отдало лист или в браузере есть ключ игрока
   (лист придёт с сервера), пустой экран с мастером не показываем. */
if (!link.view && !link.key && !link.trade && !location.hash.replace(/^#\/?/, "") && state.chars.length === 1 && isBlank(T()) && !needLoad && !readSync()) openBuilder(); else render();
/* хранилище не ответило при старте: пробуем ещё несколько раз и при возвращении на вкладку */
if (needLoad) {
  const again = () => { if (!needLoad) return; adoptStored(); if (!needLoad) render(); };
  [300, 900, 2000, 4500, 9000, 20000].forEach(ms => setTimeout(again, ms));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") again(); });
  addEventListener("pageshow", again); addEventListener("focus", again);
  /* так и не открылось, а лист пуст и ключа нет: это, скорее всего, новый посетитель */
  setTimeout(() => { if (needLoad && state.chars.length === 1 && isBlank(T()) && ui.screen === "trainer" && !viewMode) openBuilder(); }, 21000);
}
startSync(link);
tableResume();
