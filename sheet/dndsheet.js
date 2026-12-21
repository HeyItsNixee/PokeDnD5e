/* ================= «Лист DnD»: страница карточки тренера =================
 * Всё, что игроку нужно в бою: КД, инициатива, скорость, атаки, заклинания, действия и что с чем восстанавливается.
 * Числа считаются сами; атаки, заклинания и действия вносятся руками и тут же бросаются. */
function dndEditing() { return ui.dndEdit || ""; }
function dndField(key, value, label, extra = "") { return `<input class="num" type="number" data-f="${key}" value="${esc(value)}" aria-label="${esc(label)}" ${extra}>`; }
function dndTxt(key, value, label, wide = "") { return `<input class="${wide}" data-f="${key}" value="${esc(value)}" aria-label="${esc(label)}" maxlength="80" placeholder="${esc(label)}">`; }
function dndYes(key, value, label) { return `<label class="small">${label} <select data-f="${key}">${opts([[1, "да"], [0, "нет"]], value ? 1 : 0)}</select></label>`; }
function dndAbSelect(key, cur, blank) { return `<select data-f="${key}">${opts([...(blank ? [["", blank]] : []), ...AB.map(a => [a, ABRU[a]])], cur)}</select>`; }

function dndAttackRow(t, x, i) {
  const c = dndHit(t, x), open = dndEditing() === x.id, title = `${t.name}: ${x.name || "Атака"}`;
  return `<div class="dndrow"><div class="dndmain"><b>${esc(x.name || "Атака")}</b><span class="small soft">${[x.type, x.range].filter(Boolean).map(esc).join(" · ")}</span></div>
    <button class="btn mini success" data-act="check" data-arg="${esc(title)}: атака|${c.hit}" title="Бросок атаки">Атака ${sign(c.hit)}</button>
    ${c.dmg ? `<button class="btn mini danger" data-act="rolldmg" data-arg="${esc(title)}: урон|${esc(c.dmg)}" title="Бросок урона">Урон ${esc(c.dmg)}</button>` : ""}
    ${viewMode ? "" : `<button class="btn mini subtle" data-act="dndedit" data-arg="${x.id}" aria-label="Править" aria-expanded="${open}">✎</button>`}
    ${x.note ? `<p class="small soft dndnote">${esc(x.note)}</p>` : ""}
    ${open ? `<div class="dndform">${dndTxt(`t.dnd.attacks.${i}.name`, x.name, "Название", "grow")}
      <label class="small">Характеристика ${dndAbSelect(`t.dnd.attacks.${i}.ab`, x.ab)}</label>${dndYes(`t.dnd.attacks.${i}.prof`, x.prof, "Владение")}
      <label class="small">Доп. бонус ${dndField(`t.dnd.attacks.${i}.bonus`, x.bonus, "Дополнительный бонус атаки")}</label>
      <label class="small">Урон ${dndTxt(`t.dnd.attacks.${i}.dmg`, x.dmg, "Кости, например 1d8")}</label>${dndYes(`t.dnd.attacks.${i}.dmgAb`, x.dmgAb, "Мод. к урону")}
      <label class="small">Доп. урон ${dndField(`t.dnd.attacks.${i}.dmgBonus`, x.dmgBonus, "Дополнительный урон")}</label>
      ${dndTxt(`t.dnd.attacks.${i}.type`, x.type, "Тип урона")}${dndTxt(`t.dnd.attacks.${i}.range`, x.range, "Дистанция")}${dndTxt(`t.dnd.attacks.${i}.note`, x.note, "Заметка", "grow")}
      <button class="btn mini danger" data-act="dnddel" data-arg="attacks:${i}">Удалить</button></div>` : ""}</div>`;
}
function dndSpellRow(t, x, i) {
  const d = t.dnd, pb = prof(t.level), sm = dndSpellMod(t), open = dndEditing() === x.id, title = `${t.name}: ${x.name || "Заклинание"}`;
  const free = x.level === 0 || d.slots.some((m, l) => l + 1 >= x.level && m > d.spent[l]);
  return `<div class="dndrow${x.prep ? "" : " off"}"><div class="dndmain"><b>${esc(x.name || "Заклинание")}</b><span class="small soft">${x.level ? x.level + " круг" : "заговор"}${x.prep ? "" : " · не подготовлено"}${x.save ? ` · Сл ${8 + pb + sm} ${ABRU[x.save]}` : ""}</span></div>
    ${viewMode ? "" : `<button class="btn mini" data-act="dndcast" data-arg="${i}"${free ? "" : " disabled"} title="${x.level ? "Потратить ячейку" : "Заговор ячеек не тратит"}">Сотворить</button>`}
    ${x.atk ? `<button class="btn mini success" data-act="check" data-arg="${esc(title)}: атака|${pb + sm}">Атака ${sign(pb + sm)}</button>` : ""}
    ${x.dmg ? `<button class="btn mini danger" data-act="rolldmg" data-arg="${esc(title)}: урон|${esc(x.dmg.replace(/\s+/g, ""))}">Урон ${esc(x.dmg)}</button>` : ""}
    ${viewMode ? "" : `<button class="btn mini subtle" data-act="dndedit" data-arg="${x.id}" aria-label="Править" aria-expanded="${open}">✎</button>`}
    ${x.text ? `<p class="small soft dndnote">${esc(x.text)}</p>` : ""}
    ${open ? `<div class="dndform">${dndTxt(`t.dnd.spells.${i}.name`, x.name, "Название", "grow")}
      <label class="small">Круг (0 — заговор) ${dndField(`t.dnd.spells.${i}.level`, x.level, "Круг заклинания", 'min="0" max="9"')}</label>${dndYes(`t.dnd.spells.${i}.prep`, x.prep, "Подготовлено")}
      ${dndYes(`t.dnd.spells.${i}.atk`, x.atk, "Бросок атаки")}<label class="small">Спасбросок цели ${dndAbSelect(`t.dnd.spells.${i}.save`, x.save, "нет")}</label>
      <label class="small">Урон ${dndTxt(`t.dnd.spells.${i}.dmg`, x.dmg, "Кости, например 8d6")}</label>
      <label class="small grow">Описание <textarea data-f="t.dnd.spells.${i}.text" rows="3">${esc(x.text)}</textarea></label>
      <button class="btn mini danger" data-act="dnddel" data-arg="spells:${i}">Удалить</button></div>` : ""}</div>`;
}
function dndActionRow(t, x, i) {
  const open = dndEditing() === x.id, left = x.max - x.used;
  return `<div class="dndrow"><div class="dndmain"><b>${esc(x.name || DND_KINDS[x.kind])}</b><span class="small soft">${DND_KINDS[x.kind]}${x.max ? ` · восстанавливается: ${DND_REST[x.rest]}` : ""}</span></div>
    ${x.max ? `<span class="dnduses"><button class="btn mini subtle" data-act="dndunuse" data-arg="${i}" aria-label="Вернуть одно использование">+</button><b>${left}/${x.max}</b><button class="btn mini" data-act="dnduse" data-arg="${i}"${left > 0 ? "" : " disabled"}>Использовать</button></span>` : ""}
    ${viewMode ? "" : `<button class="btn mini subtle" data-act="dndedit" data-arg="${x.id}" aria-label="Править" aria-expanded="${open}">✎</button>`}
    ${x.text ? `<p class="small soft dndnote">${esc(x.text)}</p>` : ""}
    ${open ? `<div class="dndform">${dndTxt(`t.dnd.actions.${i}.name`, x.name, "Название", "grow")}
      <label class="small">Вид <select data-f="t.dnd.actions.${i}.kind">${opts(Object.entries(DND_KINDS), x.kind)}</select></label>
      <label class="small">Использований (0 — без счёта) ${dndField(`t.dnd.actions.${i}.max`, x.max, "Сколько использований", 'min="0" max="99"')}</label>
      <label class="small">Восстанавливается <select data-f="t.dnd.actions.${i}.rest">${opts(Object.entries(DND_REST), x.rest)}</select></label>
      <label class="small grow">Описание <textarea data-f="t.dnd.actions.${i}.text" rows="3">${esc(x.text)}</textarea></label>
      <button class="btn mini danger" data-act="dnddel" data-arg="actions:${i}">Удалить</button></div>` : ""}</div>`;
}
function dndView(t) {
  const d = t.dnd, L_ = t.level, pb = prof(L_), max = trainerMaxHp(t), sm = dndSpellMod(t);
  const stat = (label, value, hint = "") => `<div class="dstat"><small>${label}</small><b>${value}</b>${hint ? `<small class="soft">${hint}</small>` : ""}</div>`;
  const saves = AB.map(a => {
    const fixed = a === "cha" || (L_ >= 10 && t.resolve === a), on = d.hd ? d.saves.includes(a) : fixed || t.saves.includes(a);
    return profRow(on ? 1 : 0, ABRU[a], tmod(t, a) + (on ? pb : 0), "Спасбросок " + ABRU[a], {t, p:null}, "save:" + a);
  }).join("");
  const init = initCalc(t, null), group = kind => d.actions.map((x, i) => [x, i]).filter(([x]) => (kind === "action" ? x.kind === "action" || x.kind === "free" : x.kind === kind));
  const rows = (list, make) => list.length ? list.map(([x, i]) => make(t, x, i)).join("") : "";
  const slotRows = d.slots.map((m, l) => m ? `<div class="dndslot"><span>${l + 1} круг</span>
    ${viewMode ? "" : `<button class="btn mini subtle" data-act="dndslot" data-arg="${l}:1" aria-label="Потратить ячейку ${l + 1} круга"${m - d.spent[l] > 0 ? "" : " disabled"}>−</button>`}
    <b>${m - d.spent[l]}/${m}</b>${viewMode ? "" : `<button class="btn mini subtle" data-act="dndslot" data-arg="${l}:-1" aria-label="Вернуть ячейку ${l + 1} круга"${d.spent[l] > 0 ? "" : " disabled"}>+</button>`}</div>` : "").join("");
  /* что восстанавливается и когда: считаем из того, что внесено, плюс собственные ресурсы тренера */
  const builtIn = resources(t).filter(r => r[0] !== "hd");
  const shortList = [...(pathAt(t, "mentor", 9) ? ["Группа поддержки"] : []), ...d.actions.filter(x => x.max && x.rest === "short").map(x => `${x.name || DND_KINDS[x.kind]} (${x.max})`), ...(d.slotsShort && d.slots.some(Boolean) ? ["ячейки заклинаний"] : [])];
  const longList = ["все хиты, PP покемонов", "половина костей хитов нужна по правилам: впишите остаток вручную", ...builtIn.filter(r => r[0] !== "cheer").map(r => `${r[1]} (${r[2]})`), ...d.actions.filter(x => x.max && x.rest === "long").map(x => `${x.name || DND_KINDS[x.kind]} (${x.max})`), ...(!d.slotsShort && d.slots.some(Boolean) ? ["ячейки заклинаний"] : [])];
  const noRest = d.actions.filter(x => x.max && !x.rest).map(x => x.name || DND_KINDS[x.kind]);
  const set = (label, key, value, hint) => `<label class="small dndset">${label} <input class="num" type="number" data-dnd="${key}" value="${value === null ? "" : esc(value)}" placeholder="${esc(hint)}" aria-label="${esc(label)}"></label>`;
  const skillRows = d.hd ? SKILLS.map(([id, name, a]) => { const r = skillRank(t, id); return profRow(r, name, skillBonus(t, id, a), name, {t, p:null}, "skill:" + id); }).join("") : "";
  return `${d.title || !viewMode ? `<section class="dndhead">${d.title ? `<p><b>${esc(d.title)}</b></p>` : ""}${viewMode ? "" : btn("dbopen", d.bld ? "Класс и снаряжение (конструктор)" : "Выбрать класс (конструктор)", "", "btn success")}</section>` : ""}<section class="dndtop">
      <div class="dstats">${stat("КД", dndAc(t), d.ac === null ? "10 + ЛОВ" : "вписан")}${stat("Инициатива", `<button class="initlink" data-act="initroll" data-arg="" title="Бросить инициативу">${sign(init.bonus)}</button>`, init.mode.side === "adv" ? "преимущество" : init.mode.side === "dis" ? "помеха" : "бросить")}
        ${stat("Скорость", dndSpeed(t) + " фт.")}${stat("Мастерство", sign(pb))}${stat("Пассив. восприятие", 10 + skillBonus(t, "perception", "wis"))}</div>
      ${hpBlock("t", Math.max(0, max - t.lost), max, t.tempHp)}${hdBlock("hd", L_, d.hd || 6)}
      <div class="row">${btn("rest", "Отдых…", "t", "btn")}</div></section>
    <section><h3>Характеристики и спасброски</h3>${attrBlock(AB.map(a => score(t, a)), t.name, {t, p:null})}<div class="profs three">${saves}</div></section>${skillRows ? `<section><h3>Навыки</h3><div class="profs skills">${skillRows}</div></section>` : ""}
    <section><h3>Атаки</h3>${rows(d.attacks.map((x, i) => [x, i]), dndAttackRow) || empty("Атак пока нет. Добавьте оружие или приём тренера: бонус и урон посчитаются сами.")}
      ${viewMode ? "" : `<div class="row">${btn("dndadd", "+ Атака", "attacks", "btn mini")}</div>`}</section>
    <section><h3>Заклинания</h3>
      <div class="dndcast">${viewMode ? "" : `<label class="small">Характеристика ${dndAbSelect("t.dnd.spellAb", d.spellAb, "нет")}</label>`}${d.spellAb ? `<span>Сл <b>${8 + pb + sm}</b></span><span>Атака <b>${sign(pb + sm)}</b></span>` : '<span class="small soft">выберите характеристику, и появятся Сл и бонус атаки</span>'}</div>
      ${slotRows ? `<div class="dndslots">${slotRows}</div>` : empty("Ячеек заклинаний нет. Если они есть, впишите их количество в «Параметрах» ниже.")}
      ${rows(d.spells.map((x, i) => [x, i]).sort((a, b) => a[0].level - b[0].level), dndSpellRow)}
      ${viewMode ? "" : `<div class="row">${btn("dndadd", "+ Заклинание", "spells", "btn mini")}</div>`}</section>
    <section><h3>Действия</h3>${rows(group("action"), dndActionRow) || empty("Обычные действия: Атака, Рывок, Отход, Уклонение, Помощь и т. д. Свои — кнопкой ниже.")}</section>
    <section><h3>Бонусные действия</h3>${rows(group("bonus"), dndActionRow) || empty("Пока нет.")}</section>
    <section><h3>Реакции</h3>${rows(group("reaction"), dndActionRow) || empty("Пока нет.")}</section>
    <section><h3>Особенности</h3>${rows(group("feature"), dndActionRow) || empty("Пока нет.")}
      ${viewMode ? "" : `<div class="row">${btn("dndadd", "+ Действие или особенность", "actions", "btn mini")}</div>`}</section>
    <section><h3>Что восстанавливается</h3>
      <p class="small"><b>Короткий отдых:</b> ${shortList.length ? shortList.map(esc).join(", ") : "ничего особенного"}.</p>
      <p class="small"><b>Долгий отдых:</b> ${longList.map(esc).join("; ")}.</p>
      ${noRest.length ? `<p class="small"><b>Не восстанавливается:</b> ${noRest.map(esc).join(", ")}.</p>` : ""}
      ${builtIn.length ? `<div class="dndres">${builtIn.map(([k, name, m]) => `<div class="row"><span class="grow small">${esc(name)}</span>${btn("use", "−", k, "btn subtle mini")}<b>${Math.max(0, m - num(t.used[k]))}/${m}</b>${btn("unuse", "+", k, "btn subtle mini")}</div>`).join("")}</div>` : ""}</section>
    ${viewMode ? "" : `<section><details data-key="dndset"><summary>Параметры листа</summary>
      <p class="small soft">Пустое поле — считается само.</p><div class="dndsets">${set("КД", "ac", d.ac, "авто " + (10 + tmod(t, "dex") + t.acAdj))}${set("Скорость, фт.", "speed", d.speed, "авто " + (30 + (pathAt(t, "ranger", 2) ? 10 : 0)))}${set("Инициатива", "init", d.init, "авто")}</div>
      <p class="small"><b>Ячейки заклинаний</b> (всего)</p><div class="dndsets">${d.slots.map((m, l) => `<label class="small">${l + 1} ${dndField(`t.dnd.slots.${l}`, m, `Ячеек ${l + 1} круга`, 'min="0" max="99"')}</label>`).join("")}</div>
      ${dndYes("t.dnd.slotsShort", d.slotsShort, "Ячейки возвращаются после короткого отдыха")}
      <label class="small grow">Заметки листа <textarea data-f="t.dnd.notes" rows="3">${esc(d.notes)}</textarea></label></details></section>`}
    ${d.notes && viewMode ? section("Заметки", paragraphs(d.notes)) : ""}`;
}
/* отдых: вызывается из окна «Отдых» */
function dndRest(t, kind) {
  const d = t.dnd;
  for (const x of d.actions) if (kind === "long" ? x.rest : x.rest === "short") x.used = 0;
  if (kind === "long" || d.slotsShort) d.spent = d.spent.map(() => 0);
}
/* потратить ячейку: самую низкую из подходящих; возвращает номер круга или -1 */
function dndSpend(t, level) {
  if (!level) return 0;
  const i = t.dnd.slots.findIndex((m, l) => l + 1 >= level && m > t.dnd.spent[l]);
  if (i >= 0) t.dnd.spent[i]++;
  return i + 1 || -1;
}
const dndActions = {
  dndedit: id => { ui.dndEdit = ui.dndEdit === id ? "" : id; render(); },
  dndadd: kind => {
    const made = {attacks:() => ({name:"", ab:"str", prof:1, bonus:0, dmg:"1d6", dmgAb:1, dmgBonus:0, type:"", range:"", note:""}),
      spells:() => ({name:"", level:1, prep:1, atk:0, save:"", dmg:"", text:""}), actions:() => ({name:"", kind:"action", max:0, used:0, rest:"", text:""})}[kind];
    if (!made || T().dnd[kind].length >= 40) return;
    const row = {id:uid(), ...made()};
    T().dnd[kind].push(row);
    ui.dndEdit = row.id;
    commit();
  },
  dnddel: arg => { const [kind, i] = arg.split(":"); if (has(T().dnd, kind) && Array.isArray(T().dnd[kind])) T().dnd[kind].splice(num(i), 1); ui.dndEdit = ""; commit(); },
  dnduse: i => { const x = T().dnd.actions[num(i)]; if (x && x.used < x.max) x.used++; commit(); },
  dndunuse: i => { const x = T().dnd.actions[num(i)]; if (x && x.used > 0) x.used--; commit(); },
  dndslot: arg => { const [l, step] = arg.split(":").map(Number), d = T().dnd; if (l >= 0 && l < 9) d.spent[l] = clamp(d.spent[l] + step, 0, d.slots[l]); commit(); },
  dndcast: i => { const x = T().dnd.spells[num(i)]; if (x && dndSpend(T(), x.level) !== -1) commit(); },
};
Object.assign(actions, dndActions);
/* КД, скорость и инициатива: пустое поле возвращает расчёт */
document.addEventListener("change", e => {
  const el = e.target, key = el.dataset?.dnd;
  if (!key || viewMode) return;
  const t = T(), range = {ac:[0, 40], speed:[0, 999], init:[-20, 40]}[key];
  if (!range) return;
  t.dnd[key] = el.value.trim() === "" ? null : clamp(num(el.value), ...range);
  save(); setTimeout(render, 120);
});
