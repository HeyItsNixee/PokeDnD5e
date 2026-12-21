/* ================= класс D&D 2024 в конструкторе тренера =================
   Это шаг «Класс DnD» конструктора тренера: уровень, характеристики, навыки и черты берутся из его других шагов.
   Готовое пишется в «Лист DnD». */
function dbClass(b) { return b.cls ? DR.classes[b.cls] : null; }
function dbMod(v) { return Math.floor((v - 10) / 2); }
function dbSubLevel(b) { const c = dbClass(b); return c ? c.sublv[0] : 3; }
function dbIsThird(b) { return !!(b.cls && DR.third[b.cls] && DR.classes[b.cls].subs[DR.third[b.cls].sub] === b.sub && b.lvl >= 3); }
function dbSpeed(b, armorKind) { return 30 + (b.cls === "monk" && armorKind === 0 && !b.shield ? (b.lvl >= 18 ? 30 : b.lvl >= 14 ? 25 : b.lvl >= 10 ? 20 : b.lvl >= 6 ? 15 : b.lvl >= 2 ? 10 : 0) : 0) + (b.cls === "barbarian" && b.lvl >= 5 && armorKind < 3 ? 10 : 0); }
function dbAc(b, sc) {
  const ar = DR.armors[b.armor], dex = dbMod(sc.dex), shield = b.shield ? 2 : 0;
  if (b.armor === "none") {
    if (b.cls === "barbarian") return 10 + dex + dbMod(sc.con) + shield;
    if (b.cls === "monk" && !b.shield) return 10 + dex + dbMod(sc.wis);
    return 10 + dex + shield;
  }
  return ar.base + Math.min(dex, ar.dex) + shield;
}
function dbProf(b, w) { const wp = DR.weapons[w], c = dbClass(b); if (!c) return true; return c.weap === 2 || (!wp.m) || (b.cls === "rogue" && wp.f) || (b.cls === "monk" && /лёгкое/.test(wp.note)); }

/* характеристики берутся у тренера: конструктор уже посчитал их по шагам «Предыстория», «Вид», «Характеристики» и «Уровни» */
let dbSc = null;
function dbScoresOf(t) { return Object.fromEntries(AB.map(a => [a, score(t, a)])); }
/* что не так на шаге «Класс DnD» */
function dbProblems(b) {
  const out = [], bad = (text, hard = true) => out.push({text, hard}), c = dbClass(b), sc = dbSc || {str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10};
  if (!c) return out;
  if (b.lvl >= dbSubLevel(b) && !b.sub) bad(`С ${dbSubLevel(b)} уровня нужен подкласс.`);
  if (b.sub && !c.subs.includes(b.sub)) bad("Подкласс не из этого класса.");
  if (b.armor !== "none") {
    const ar = DR.armors[b.armor];
    if (ar.kind > c.armor) bad("У класса нет владения этим доспехом: помехи на проверки, броски атаки и спасброски СИЛ и ЛОВ, заклинания не работают.", false);
    if (ar.str && sc.str < ar.str) bad(`Нужна СИЛ ${ar.str}: иначе скорость −10 фт.`, false);
  }
  if (b.shield && !c.shield) bad("У класса нет владения щитами.", false);
  for (const w of b.weap) if (!dbProf(b, w)) bad(`Нет владения: ${DR.weapons[w].n}. Бонус мастерства не добавится.`, false);
  const need = drSpellCounts(b.cls, b.sub, b.lvl), top = drSlots(b.cls, b.sub, b.lvl).top, cant = b.spl.filter(x => x.l === 0).length, prep = b.spl.length - cant;
  if (need.ab) {
    if (cant !== need.cantrips) bad(`Заговоры: ${cant} из ${need.cantrips}.`);
    if (prep !== need.prepared) bad(`Заклинания: ${prep} из ${need.prepared}.`);
    if (b.spl.some(x => x.l > Math.max(top, b.cls === "warlock" && b.lvl >= 11 ? 9 : 0))) bad("Есть заклинание выше доступных ячеек.");
  }
  return out;
}
function dbHard(b) { return dbProblems(b).filter(p => p.hard); }
/* для шага конструктора: пустой класс — шаг пропущен */
function dbStepProblem(d) { const b = d.dnd; if (!b || !b.cls || b.adv) return ""; const p = dbHard({...b, lvl: d.level})[0]; return p ? p.text : ""; }

/* ---------- запись в лист ---------- */
function dbApplyTo(t, b0) {
  const c = DR.classes[b0.cls]; if (!c) return false;
  const b = {...b0, lvl: t.level}, d = t.dnd, sc = dbScoresOf(t), kind = DR.armors[b.armor].kind;
  d.cls = b.cls; d.hd = c.die; d.hx = 2 * t.feats.filter(f => f.name === "Tough" || f.name === "Крепкий").length; d.saves = [...c.saves];
  d.title = `${c.n} ${t.level}${b.sub ? " · " + b.sub : ""}`;
  d.ac = dbAc(b, sc); d.speed = dbSpeed(b, kind);
  const slots = drSlots(b.cls, b.sub, b.lvl); d.slots = slots.slots; d.spent = Array(9).fill(0); d.slotsShort = slots.pact ? 1 : 0;
  d.spellAb = drSpellCounts(b.cls, b.sub, b.lvl).ab || "";
  for (const k of ["attacks", "actions", "spells"]) d[k] = d[k].filter(x => !x.built);
  const room = k => Math.max(0, 80 - d[k].length);
  const attacks = b.weap.map(id => {
    const w = DR.weapons[id], dexOk = w.r || (w.f && dbMod(sc.dex) >= dbMod(sc.str));
    return {id: uid(), name: w.n, ab: dexOk ? "dex" : "str", prof: dbProf(b, id) ? 1 : 0, bonus: 0, dmg: w.d, dmgAb: 1, dmgBonus: 0, type: w.type, range: w.range, note: w.note, built: 1};
  });
  if (b.cls === "monk") attacks.push({id: uid(), name: "Безоружный удар", ab: "dex", prof: 1, bonus: 0, dmg: `1d${b.lvl >= 17 ? 12 : b.lvl >= 11 ? 10 : b.lvl >= 5 ? 8 : 6}`, dmgAb: 1, dmgBonus: 0, type: "дробящий", range: "", note: "Боевые искусства", built: 1});
  d.attacks.push(...attacks.slice(0, room("attacks")));
  const mod = Object.fromEntries(AB.map(a => [a, dbMod(sc[a])])), acts = [];
  const row = (name, kind, max, rest, text) => acts.push({id: uid(), name: name.slice(0, 80), kind, max, used: 0, rest, text: String(text || "").slice(0, 2000), built: 1});
  for (const r of drResources(b.cls, b.lvl, mod)) row(r.name, r.kind, r.max, r.rest, r.text);
  for (const [L, name] of c.feats) if (L <= b.lvl) row(name, "feature", 0, "", `Класс: ${c.n}, ${L} уровень.`);
  if (b.sub) for (const L of c.sublv) if (L <= b.lvl) row(`${b.sub}: особенность ${L} уровня`, "feature", 0, "", "Подкласс. Описание — в книге или базе.");
  d.actions.push(...acts.slice(0, room("actions")));
  d.spells.push(...b.spl.slice(0, room("spells")).map(x => ({id: uid(), name: x.n, level: x.l, prep: 1, atk: 0, save: "", dmg: "", text: "", built: 1})));
  d.bld = cleanBuild({...b0, lvl: t.level});
  return true;
}

/* ---------- шаг конструктора тренера «Класс DnD» ---------- */
function dbCard(act, arg, on, title, body) { return `<button class="dbcard${on ? " on" : ""}" data-act="${act}" data-arg="${esc(arg)}"><b>${esc(title)}</b>${body ? `<small>${body}</small>` : ""}</button>`; }
function dbSel(key, cur, list, blank) { return `<select data-db="${key}">${opts([...(blank !== undefined ? [["", blank]] : []), ...list], cur)}</select>`; }
function dbCount(have, need) { return `<span class="dbcount${have === need ? " ok" : have > need ? " over" : ""}">${have} из ${need}</span>`; }
function stepDnd(d) {
  const t = buildTrainer(d).t; dbSc = dbScoresOf(t);
  const b = d.dnd = cleanBuild({...d.dnd, lvl: d.level}), c = dbClass(b), probs = dbProblems(b);
  const intro = `<p class="small">Необязательный шаг: класс из D&D 2024 для вкладки «Лист DnD». Уровень (${d.level}), характеристики, навыки и черты берутся из предыдущих шагов, повторно их вводить не нужно. Хиты по этому листу считаются от кости хитов класса.</p>`;
  const classes = `<div class="dbgrid">${btnNone(!b.cls)}${Object.entries(DR.classes).map(([id, x]) => dbCard("dbcls", id, b.cls === id, x.n, `d${x.die}${x.cast ? " · колдует" : ""}`)).join("")}</div>`;
  if (!c) return `${intro}${classes}<p class="small soft">Без класса: лист DnD остаётся пустым, его можно заполнить вручную.</p>`;
  const feats = c.feats.filter(([L]) => L <= b.lvl).map(([L, n]) => `<li><b>${L}</b> ${esc(n)}</li>`).join("");
  const subs = b.lvl >= dbSubLevel(b) ? `<label class="small">Подкласс ${dbSel("sub", b.sub, c.subs.map(x => [x, x]), "— выберите —")}</label>` : `<p class="small soft">Подкласс выбирается с ${dbSubLevel(b)} уровня.</p>`;
  const kinds = ["нет", "лёгкие", "лёгкие и средние", "любые"];
  const info = `<p class="small">Кость хитов <b>d${c.die}</b> · спасброски <b>${c.saves.map(a => ABRU[a]).join(", ")}</b> · доспехи: <b>${kinds[c.armor]}${c.shield ? " и щиты" : ""}</b> · оружие: <b>${c.weap === 2 ? "простое и воинское" : b.cls === "rogue" ? "простое и воинское с фехтованием" : b.cls === "monk" ? "простое и воинское лёгкое" : "простое"}</b>${c.cast ? ` · заклинания: <b>${ABRU[c.ab]}</b>` : ""}</p>`;
  const armorList = Object.entries(DR.armors).map(([id, x]) => [id, `${x.n}${id === "none" ? "" : ` (КД ${x.base}${x.dex === 99 ? " + ЛОВ" : x.dex ? " + ЛОВ до 2" : ""})`}`]);
  const weapList = Object.entries(DR.weapons).map(([id, x]) => [id, `${x.n} · ${x.d}${x.m ? " · воинское" : ""}`]);
  const gear = `<h3>Снаряжение</h3><div class="row">${btn("dbkit", "Типовой набор класса", "", "btn")}</div>
    <label class="small">Доспех ${dbSel("armor", b.armor, armorList)}</label> <label class="small"><input type="checkbox" data-db="shield"${b.shield ? " checked" : ""}> Щит (+2)</label>
    <p class="small">КД: <b>${dbAc(b, dbSc)}</b>${b.armor === "none" && b.cls === "barbarian" ? " (защита без доспехов: 10 + ЛОВ + ТЕЛ)" : b.armor === "none" && b.cls === "monk" ? " (защита без доспехов: 10 + ЛОВ + МДР)" : ""}</p>
    <div class="row"><select id="dbweap" aria-label="Оружие">${opts(weapList, "")}</select>${btn("dbaddw", "Добавить оружие", "", "btn mini")}</div>
    <ul class="dbweaps">${b.weap.map((id, i) => `<li>${esc(DR.weapons[id].n)} <span class="small soft">${DR.weapons[id].d} ${esc(DR.weapons[id].type)}${dbProf(b, id) ? "" : " · нет владения"}</span> ${btn("dbdelw", "✕", i, "btn subtle mini")}</li>`).join("") || "<li class='soft small'>Оружия пока нет.</li>"}</ul>
    <p class="tiny soft">Бонус атаки и урон посчитаются сами: фехтовальное и дальнобойное берут ЛОВ.</p>`;
  const need = drSpellCounts(b.cls, b.sub, b.lvl), sl = drSlots(b.cls, b.sub, b.lvl);
  let spells = "";
  if (need.ab) {
    const cant = b.spl.filter(x => x.l === 0), prep = b.spl.filter(x => x.l > 0), top = Math.max(1, sl.top, b.cls === "warlock" && b.lvl >= 11 ? 9 : 0), pb = prof(b.lvl), sm = dbMod(dbSc[need.ab]);
    const list = items => items.map(x => `<li>${esc(x.n)} ${btn("dbdelsp", "✕", b.spl.indexOf(x), "btn subtle mini")}</li>`).join("") || "<li class='soft small'>Пусто.</li>";
    spells = `<h3>Заклинания</h3><p class="small">Характеристика <b>${ABRU[need.ab]}</b> · Сл спасброска <b>${8 + pb + sm}</b> · бонус атаки <b>${sign(pb + sm)}</b> · ячейки: <b>${sl.slots.map((n, i) => n ? `${i + 1} кр. × ${n}` : "").filter(Boolean).join(" · ") || "нет"}</b>${sl.pact ? " (возвращаются после короткого отдыха)" : ""}</p>
      <h4>Заговоры ${dbCount(cant.length, need.cantrips)}</h4><ul class="dbweaps">${list(cant)}</ul>
      <h4>Подготовленные ${dbCount(prep.length, need.prepared)}</h4><ul class="dbweaps">${list(prep)}</ul>
      <div class="row"><input id="dbspn" maxlength="60" placeholder="Название заклинания" aria-label="Название заклинания"><select id="dbspl" aria-label="Круг">${opts([[0, "Заговор"], ...Array.from({length: top}, (_, i) => [i + 1, `${i + 1} круг`])], 0)}</select>${btn("dbaddsp", "Добавить", "", "btn mini")}</div>
      <p class="tiny soft">Названия вписываются свободно, количество проверяется. Тексты заклинаний подключаются из отдельной базы.</p>`;
  } else spells = `<p class="small soft">${b.cls === "fighter" || b.cls === "rogue" ? "Заклинания появятся у подкласса «Мистический рыцарь» (Воин) и «Мистический ловкач» (Плут) с 3 уровня." : "Этому классу заклинания не нужны."}</p>`;
  const warn = probs.length ? `<div class="dbwarn${probs.some(p => p.hard) ? " hard" : ""}"><b>${b.adv ? "Не по правилам, но можно сохранить:" : "Нужно поправить:"}</b><ul>${probs.map(p => `<li>${esc(p.text)}</li>`).join("")}</ul></div>` : `<p class="dbok">Всё по правилам.</p>`;
  return `${intro}${classes}${info}${subs}
    <details data-key="dbfeat"><summary>Умения до ${b.lvl} уровня</summary><ul class="dbfeats">${feats}</ul><p class="tiny soft">Названия рабочие: подробности в вашей книге или базе.</p></details>
    ${gear}${spells}${warn}
    <label class="small"><input type="checkbox" data-db="adv"${b.adv ? " checked" : ""}> Свободный режим: разрешить нарушения правил (они только подсвечиваются)</label>`;
}
const btnNone = on => `<button class="dbcard${on ? " on" : ""}" data-act="dbcls" data-arg=""><b>Без класса</b><small>пропустить шаг</small></button>`;

/* ---------- действия ---------- */
function dbEdit(fn) {
  if (!draft) return;
  const b = draft.dnd = cleanBuild({...draft.dnd, lvl: draft.level});
  fn(b); b.lvl = draft.level; draft.dnd = cleanBuild(b); saveDraft(); render();
}
const dndBuildActions = {
  /* из вкладки «Лист DnD»: открываем конструктор сразу на шаге «Класс DnD» */
  dbopen: () => { openEdit(false); if (draft) { draft.step = Math.max(0, stepsOf(draft).findIndex(s => s[0] === "dnd")); render(); } },
  dbcls: id => dbEdit(b => { if (b.cls !== id) { b.cls = id; b.sub = ""; b.spl = []; const k = DR.kits[id]; if (k) { b.armor = k.armor; b.shield = k.shield; b.weap = [...k.weapons]; } else { b.armor = "none"; b.shield = 0; b.weap = []; } } }),
  dbkit: () => dbEdit(b => { const k = DR.kits[b.cls]; if (k) { b.armor = k.armor; b.shield = k.shield; b.weap = [...k.weapons]; } }),
  dbaddw: () => dbEdit(b => { const id = $("#dbweap")?.value; if (id && DR.weapons[id] && b.weap.length < 8) b.weap.push(id); }),
  dbdelw: i => dbEdit(b => { b.weap.splice(num(i), 1); }),
  dbaddsp: () => dbEdit(b => {
    const n = ($("#dbspn")?.value || "").trim().slice(0, 60), l = num($("#dbspl")?.value);
    if (!n) return;
    const need = drSpellCounts(b.cls, b.sub, b.lvl), have = b.spl.filter(x => (l === 0) === (x.l === 0)).length;
    if (!b.adv && have >= (l === 0 ? need.cantrips : need.prepared)) return notify("Столько заклинаний этого вида по правилам не нужно.");
    b.spl.push({n, l});
  }),
  dbdelsp: i => dbEdit(b => { b.spl.splice(num(i), 1); }),
};
Object.assign(actions, dndBuildActions);
function dbChange(el) {
  const path = el.dataset.db, v = el.type === "checkbox" ? (el.checked ? 1 : 0) : el.value;
  dbEdit(b => { if (["sub", "armor"].includes(path)) b[path] = v; else if (["shield", "adv"].includes(path)) b[path] = v ? 1 : 0; });
}
