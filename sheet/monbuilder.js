/* ---------- конструктор покемона ----------
   В отличие от тренера, у покемона всё хранится прямо в нём самом (уровень, кости, очки, приёмы),
   поэтому конструктор правит копию, а при сохранении переносит только «свои» поля. */
let mdraft = null;
const MON_FIELDS = ["nick", "level", "xp", "nature", "abil", "extraAbils", "gender", "shiny", "gains", "imp", "featPts", "feats", "base", "moves", "skills", "saves"];
const copy = o => JSON.parse(JSON.stringify(o));
const ASI_AT = [4,8,12,16,20];
const mdTrainer = () => state.chars.find(c => c.id === mdraft.trainer) || T();
const monSnapshot = p => JSON.stringify(MON_FIELDS.map(k => k === "moves" ? p.moves.map(x => x.id) : p[k]));

function openMonBuilder(spId) {
  const t = T();
  FIND = "";
  mdraft = {trainer:t.id, editId:"", orig:null, p:null, step:0, q:"", onlySr:true, onlyStart:!t.team.length, egg:false, mem:[], gifted:null, start:""};
  if (spId && has(DATA.species, spId)) chooseSpecies(spId);
  ui.section = "trainers"; ui.screen = "monbuilder"; ui.edit = false; ui.mobileList = false; render();
}
function openMonEdit(levelsStep) {
  const t = T(), p = M();
  FIND = "";
  mdraft = {trainer:t.id, editId:p.id, orig:copy(p), p:copy(p), step:0, q:"", onlySr:true, onlyStart:false, egg:p.moves.some(x => (sp(p).mv.egg || []).includes(x.id)), mem:[...p.gains], gifted:null, start:monSnapshot(p)};
  if (levelsStep) mdraft.step = monStepsOf().findIndex(s => s[0] === "level");
  ui.screen = "monbuilder"; ui.edit = false; ui.mobileList = false; render();
}
function chooseSpecies(id) {
  const old = mdraft.p, s = DATA.species[id];
  if (old?.sp === id) return;
  const p = newMon(id), g = genderChoices(s), normal = s.ab.filter(a => !a[1] && DATA.abilities[a[0]]);
  const [m, f] = String(s.gr).split(":").map(Number);
  Object.assign(p, {nick:old?.nick || "", nature:old?.nature || "", shiny:!!old?.shiny, moves:[], abil:normal.length === 1 ? normal[0][0] : "",
    gender:old && g.includes(old.gender) ? old.gender : m + f ? (Math.random() * (m + f) < m ? "male" : "female") : "none"});
  mdraft.p = p; mdraft.mem = [...p.gains]; mdraft.gifted = null; mdraft.egg = false;
}

/* ---------- расчёты ---------- */
const monCapNow = p => monCap(p) + (featCount(p,"Gifted") ? Math.max(0, 22 - monCap(p)) : 0);
const canRaise = p => AB.some((_, i) => monRaw(p, i) < monCapNow(p));
const monSlots = p => maxMoves(p);
const legalNow = p => legalMoves(p, {egg:mdraft.egg});
const unknownMoves = p => { const known = familyMoves(p); return p.moves.filter(x => !known.has(x.id)).map(x => x.id); };
const needMoves = p => Math.min(4, legalMoves(p).filter(([, how]) => how !== "TM").length);
function monSetLevel(level) {
  const p = mdraft.p, o = mdraft.orig;
  p.gains.forEach((v, i) => mdraft.mem[i] = v);
  setLevel(p, level);
  p.gains = p.gains.map((v, i) => mdraft.mem[i] ?? v);
  if (o && o.level === level) p.xp = o.xp;
}
function monAutoMoves() {
  const p = mdraft.p;
  /* сначала самое свежее по уровню, затем стартовые */
  const list = legalMoves(p).filter(([, how]) => how !== "TM").reverse().map(([id]) => id).filter(id => !p.moves.some(x => x.id === id));
  list.sort((a, b) => !!DATA.moves[b].dice - !!DATA.moves[a].dice);
  while (p.moves.length < Math.min(monSlots(p), 4) && list.length) p.moves.push({id:list.shift(), used:0});
}

/* ---------- чего не хватает ---------- */
function monProblem(id) {
  const p = mdraft.p;
  if (!p) return "Выберите вид.";
  if (id === "basics") return has(NATURES, p.nature) ? "" : "Выберите характер.";
  if (id === "stats") {
    const free = asiInfo(p).free;
    if (free < 0) return `Очков потрачено больше положенного на ${-free}: уберите очки или черту.`;
    if (p.featPts > featLimit(p)) return `На черты ушло ${p.featPts} очк., а можно ${featLimit(p)}: уберите черту.`;
    return free > 0 && canRaise(p) ? `Распределите очки: ${free}.` : "";
  }
  if (id === "ability") return p.abil || !sp(p).ab.some(a => DATA.abilities[a[0]]) ? "" : "Выберите способность.";
  if (id === "moves") {
    if (p.moves.length > monSlots(p)) return `Приёмов ${p.moves.length}, а ячеек ${monSlots(p)}.`;
    const bad = unknownMoves(p);
    if (bad.length) return `${DATA.moves[bad[0]].n}: нет в списке этого вида на ${p.level} уровне.`;
    return p.moves.length < needMoves(p) ? `Выберите приёмы: ${p.moves.length} из ${needMoves(p)}.` : "";
  }
  return "";
}
/* при изменении мешают только новые нарушения: то, что мастер разрешил раньше, остаётся */
function monEditBlock() {
  const p = mdraft.p, o = mdraft.orig, free = asiInfo(p).free, was = asiInfo(o).free;
  if (free < Math.min(0, was)) return monProblem("stats");
  if (p.featPts > Math.max(featLimit(p), o.featPts)) return monProblem("stats");
  if (free > Math.max(0, was) && canRaise(p)) return monProblem("stats");
  if (p.moves.length > Math.max(monSlots(p), o.moves.length)) return monProblem("moves");
  const before = unknownMoves(o), bad = unknownMoves(p).find(id => !before.includes(id));
  return bad ? `${DATA.moves[bad].n}: нет в списке этого вида на ${p.level} уровне.` : "";
}

/* ---------- шаги ---------- */
const moveNames = ids => (ids || []).filter(id => DATA.moves[id]).map(id => esc(DATA.moves[id].n)).join(", ");
function speciesPreview(p) {
  const t = mdTrainer(), s = sp(p), def = defenses(t, p), evo = DATA.evo.filter(e => e[0] === p.sp && has(DATA.species, e[1]));
  return `<div class="picked"><div class="side-art"><div class="facts"><h3 style="margin-top:0">№${s.no} ${esc(s.n)} ${types(s.t)}</h3>
      ${s.sr > maxSr(t) ? `<p class="small warn">SR ${srText(s.sr)} выше максимума тренера (${srText(maxSr(t))}): не будет слушаться.</p>` : ""}
      ${dl([["SR", srText(s.sr)], ["Мин. уровень", s.ml], ["Хиты", s.hp], ["КД", s.ac], ["Кость хитов", "d" + s.hd], ["Скорость", speeds(s.spd)], ["Размер", esc(SIZES[s.size] || s.size)], ["Навыки", s.sk.map(skillName).join(", ") || "—"], ["Спасброски", s.sv.map(a => ABRU[a]).join(", ") || "—"]])}
      ${attrBlock(s.a)}</div><div class="art"><div class="frame">${portrait(p)}</div></div></div>
    <p class="small">${def.weak.length ? `<b>Уязвим:</b> ${types(def.weak)} ` : ""}${def.resist.length ? `<b>Сопротивляется:</b> ${types(def.resist)} ` : ""}${def.immune.length ? `<b>Невосприимчив:</b> ${types(def.immune)}` : ""}</p>
    ${s.ab.filter(a => DATA.abilities[a[0]]).map(([id, hidden]) => `<p class="small"><b>${esc(DATA.abilities[id][0])}</b>${hidden ? ' <span class="soft">(скрытая)</span>' : ""}: ${desc("abilities", id, DATA.abilities[id][1])}</p>`).join("")}
    <details data-key="mon-learn"><summary>Что выучит по уровням</summary>${[["Сразу","start"], ["2 уровень","level2"], ["6 уровень","level6"], ["10 уровень","level10"], ["14 уровень","level14"], ["18 уровень","level18"]].filter(([, k]) => s.mv[k]?.length).map(([n, k]) => `<p class="small"><b>${n}:</b> ${moveNames(s.mv[k])}</p>`).join("")}</details>
    ${evo.length ? `<p class="small"><b>Эволюция:</b> ${evo.map(e => `${esc(DATA.species[e[1]].n)} (${e[2].map(([k, v]) => `${COND[k] || esc(k)}: ${esc(v)}`).join(", ")})`).join(" · ")}</p>` : ""}</div>`;
}
function monGrid() {
  const t = mdTrainer(), q = mdraft.q.trim().toLowerCase();
  const found = Object.entries(DATA.species).filter(([id, s]) => (!q || s.n.toLowerCase().includes(q) || s.t.some(x => (TYPES[x]?.[0] || x).toLowerCase().startsWith(q)))
    && (!mdraft.onlySr || s.sr <= maxSr(t)) && (!mdraft.onlyStart || isStarter(id))).sort((a, b) => a[1].no - b[1].no);
  const more = found.length - 60;
  return (found.slice(0, 60).map(([id, s]) => `<button class="tile ${mdraft.p?.sp === id ? "on" : ""}" data-act="mb.species" data-arg="${esc(id)}">${sprite(id)}<b>${esc(s.n)}</b>${types(s.t)}<small>SR ${srText(s.sr)}</small></button>`).join("")
    || '<p class="soft">Никого не найдено. Попробуйте снять галочки.</p>') + (more > 0 ? `<p class="small soft">Ещё ${more}: уточните поиск.</p>` : "");
}
function monStepSpecies() {
  const p = mdraft.p;
  if (mdraft.editId) return `<section>${speciesPreview(p)}<p class="small soft">Вид меняется только эволюцией: кнопка «Эволюция» на листе покемона.</p></section>`;
  const check = (key, label) => `<label class="small"><input type="checkbox" data-mb="${key}"${mdraft[key] ? " checked" : ""}> ${label}</label>`;
  return `<section>${p ? speciesPreview(p) : '<p class="small">Нажмите на покемона: здесь появится всё, что он умеет, прежде чем вы его возьмёте.</p>'}
    <h3>${p ? "Другие варианты" : "Все покемоны"}</h3>
    <input style="width:100%" data-mb="q" type="search" placeholder="Название или тип по-английски: char, fire" value="${esc(mdraft.q)}" autocomplete="off" aria-label="Поиск покемона">
    <div class="row">${check("onlySr", `только по силам тренеру (SR ≤ ${srText(maxSr(mdTrainer()))})`)}${check("onlyStart", "только стартовые")}</div>
    <div class="tiles" id="montiles">${monGrid()}</div></section>`;
}
const totals = (t, p) => AB.map((_, i) => monScore(t, p, i));
function monStepBasics() {
  const p = mdraft.p, s = sp(p);
  return `<section><div class="form"><label>Кличка<input data-mb="nick" value="${esc(p.nick)}" maxlength="40" placeholder="${esc(s.n)}"></label>
      <label>Пол<select data-mb="gender">${opts([...new Set([...genderChoices(s), p.gender])].map(g => [g, GENDERS[g] ?? g]), p.gender)}</select></label></div>
    <label class="small"><input type="checkbox" data-mb="shiny"${p.shiny ? " checked" : ""}> Shiny ✨ (с согласия мастера)</label>
    <h3>Характер ${p.nature ? `<span class="soft small">${esc(natureName(p.nature))}</span>` : ""}</h3>
    <p class="small">+1 к одной характеристике и −1 к другой. Ниже сразу видно, что получится.</p>${attrBlock(totals(mdTrainer(), p))}
    <div class="row">${btn("mb.random","Случайный","","btn mini subtle")}</div>
    <div class="natures">${Object.entries(NATURES).map(([k, v]) => `<button class="${p.nature === k ? "on" : ""}" data-act="mb.nature" data-arg="${k}" aria-pressed="${p.nature === k}"><b>${esc(natureName(k))}</b><small>${v.length ? `+${ABRU[v[0]]} −${ABRU[v[1]]}` : "без изменений"}</small></button>`).join("")}</div></section>`;
}
function monStepLevel() {
  const t = mdTrainer(), p = mdraft.p, die = hdOf(p), min = Math.min(p.minLvl, mdraft.orig?.level ?? p.minLvl);
  const rows = p.gains.map((v, i) => {
    const L = p.minLvl + 1 + i, notes = [ASI_AT.includes(L) && "очки характеристик", (sp(p).mv["level" + L] || []).length && "новые приёмы: " + moveNames(sp(p).mv["level" + L]), [5,10,17].includes(L) && "урон растёт", prof(L) > prof(L - 1) && "мастерство " + sign(prof(L))].filter(Boolean);
    return `<div class="dierow"><b>Ур. ${L}</b><input class="num" type="number" min="1" max="${die}" data-mb="die.${i}" value="${v}" aria-label="Кость хитов за ${L} уровень">${btn("mb.roll","🎲",i,"btn subtle mini")}<span class="small soft grow">${notes.join(" · ")}</span></div>`;
  }).join("");
  return `<section><div class="row levelpick">${btn("mb.level","−","-1","btn")}<b>Уровень ${p.level}</b>${btn("mb.level","+","1","btn")}<span class="small soft">Хиты ${maxHp(t, p)} · мастерство ${sign(prof(p.level))}</span></div>
    <p class="small soft">Вид появляется с ${p.minLvl} уровня${p.level > min ? "" : ": ниже опустить нельзя"}.</p>
    ${mdraft.orig && p.level < mdraft.orig.level ? `<p class="small warn">Уровень понижается с ${mdraft.orig.level}: проверьте очки характеристик и приёмы.</p>` : ""}
    ${rows ? `<h3>Хиты за уровни (d${die} + ТЕЛ)</h3><div class="row">${btn("mb.avg","Всем среднее","","btn mini subtle")}${btn("mb.rollall","Бросить все","","btn mini subtle")}</div>${rows}` : ""}</section>`;
}
function monStepStats() {
  const t = mdTrainer(), p = mdraft.p, asi = asiInfo(p), cap = monCapNow(p), nature = NATURES[p.nature] || [];
  const table = `<table class="scores"><thead><tr><th></th><th>Вид</th><th>Характер</th><th>Очки</th><th>Итог</th></tr></thead><tbody>${AB.map((a, i) => `<tr><th>${ABFULL[a]}</th><td>${p.base[i]}</td><td>${nature[0] === a ? "+1" : nature[1] === a ? "−1" : ""}</td>
      <td><span class="stepper"><button class="btn subtle mini" data-act="mb.minus" data-arg="${i}"${p.imp[i] > 0 ? "" : " disabled"} aria-label="Убрать очко: ${ABFULL[a]}">−</button><b>${p.imp[i]}</b><button class="btn subtle mini" data-act="mb.plus" data-arg="${i}"${asi.free > 0 && monRaw(p, i) < cap ? "" : " disabled"} aria-label="Добавить очко: ${ABFULL[a]}">+</button></span></td>
      <td><b>${monScore(t, p, i)}</b> <span class="soft">${sign(monMod(t, p, a))}</span></td></tr>`).join("")}</tbody></table>`;
  const names = Object.keys(DATA.monFeats).sort((a, b) => featRu(a, true).localeCompare(featRu(b, true), "ru"));
  const card = name => {
    const ru = featRu(name, true), have = featCount(p, name), cost = monFeatCost(t, name), why = monFeatProblem(p, name, p.level), again = !why;
    const rec = Object.hasOwn(DND_MON_FEATS, name) ? dndFind("feats", name) : null;
    const giftedPick = name === "Gifted" && !have ? `<label class="small">+1 к <select data-mb="gifted">${opts([["","— выберите —"], ...AB.map((a, i) => [i, ABFULL[a]]).filter(([i]) => monRaw(p, i) < 22)], mdraft.giftedPick ?? "")}</select></label>` : "";
    const short = asi.free < cost ? "не хватает очков" : p.featPts + cost > featLimit(p) ? "на черты не больше 2 очков за повышение" : "";
    const take = again ? `<button class="btn mini success" data-act="mb.feat" data-arg="${esc(name)}"${short ? " disabled" : ""}>${have ? "Взять ещё раз" : "Взять"} (−${cost})</button>${short ? ` <span class="small soft">${short}</span>` : ""}` : have ? "" : `<span class="small soft">${why}</span>`;
    return `<details class="lore${have ? " on" : ""}" data-key="mf-${esc(name)}" data-q="${esc(`${ru} ${name}`.toLowerCase())}"${findHidden(`${ru} ${name}`)}><summary><span class="grow"><b>${esc(ru)}</b>${enTag(ru, name)}<small>${cost} очка ASI</small></span>${have ? `<em>✓ взята${have > 1 ? " ×" + have : ""}</em>` : ""}</summary>
      <div class="lorebody"><p class="small">${esc(DATA.monFeats[name])}</p>${rec ? dndText(rec) : ""}${giftedPick}<div class="row">${take}${have ? btn("mb.unfeat","Убрать",name,"btn mini subtle") : ""}</div></div></details>`;
  };
  const own = p.feats.filter(f => !has(DATA.monFeats, f.name));
  return `<section><p class="small ${asi.free < 0 ? "warn" : ""}">Свободно очков: <b>${asi.free}</b> из ${asi.earned} (по ${asi.per} на 4, 8, 12, 16 и 20 уровнях плюс эволюции). Потолок ${cap}.</p>${table}
    <h3>Черты вместо очков</h3>${own.length ? `<p class="small">Добавлены вручную: ${own.map(f => esc(f.name)).join(", ")}.</p>` : ""}
    <div class="lorelist">${findBox("Поиск черты")}${names.map(card).join("")}</div>
    ${profManual("Владения вида уже отмечены. Меняйте, только если что-то даёт Мастер или умение тренера.",
      SKILLS.map(([id, name]) => profPick("mb.prof", id, p.skills.includes(id) ? 1 : 0, name)).join(""),
      AB.map(a => { const guru = a === "wis" && pathAt(t,"guru",5); return profPick("mb.save", a, guru || p.saves.includes(a) ? 1 : 0, ABFULL[a], guru); }).join(""))}</section>`;
}
function monStepAbility() {
  const p = mdraft.p, s = sp(p), unlocked = featCount(p, "Hidden Ability") > 0;
  const cards = s.ab.filter(a => DATA.abilities[a[0]]).map(([id, hidden]) => {
    const extra = p.extraAbils.includes(id), on = p.abil === id || extra;
    const off = extra ? "дана чертой «" + featRu("Hidden Ability", true) + "»" : hidden && !on && !unlocked ? "только через черту «" + featRu("Hidden Ability", true) + "»" : "";
    return choice("mb.ability", id, on, `${esc(DATA.abilities[id][0])}${hidden ? ' <span class="soft small">скрытая</span>' : ""}`, desc("abilities", id, DATA.abilities[id][1]), off);
  }).join("");
  const other = p.abil && !s.ab.some(a => a[0] === p.abil) ? `<p class="small">Сейчас записана способность не из списка вида: <b>${esc(DATA.abilities[p.abil]?.[0] || p.abil)}</b>.</p>` : "";
  return `<section>${other}<div class="choices">${cards || '<p class="small">У вида нет способностей.</p>'}</div></section>`;
}
function moveFacts(t, p, id) {
  const c = moveCalc(t, p, id), m = c.m;
  return [m.p.filter(a => AB.includes(a)).map(a => ABRU[a]).join("/"), c.atk !== null && "атака " + sign(c.atk), c.dc !== null && "СЛ " + c.dc, c.dmg && (m.kind === "healing" ? "лечит " : "урон ") + c.dmg, m.pp && "PP " + ppMax(p, id), m.r, m.tm].filter(Boolean).map(esc).join(" · ");
}
function monMoveCard(t, p, id, how, always) {
  const m = DATA.moves[id], on = p.moves.some(x => x.id === id), full = !on && p.moves.length >= monSlots(p), q = `${m.n} ${TYPES[m.t]?.[0] || m.t}`;
  return `<details class="lore${on ? " on" : ""}" data-key="mv-${esc(id)}" data-q="${esc(q.toLowerCase())}"${always ? "" : findHidden(q)}><summary><span class="grow"><b>${esc(m.n)}</b> ${types([m.t])}<small>${how ? esc(how) + " · " : ""}${moveFacts(t, p, id)}</small></span>${on ? "<em>✓ знает</em>" : ""}</summary>
    <div class="lorebody"><div class="row">${on ? btn("mb.move","Забыть",id,"btn mini subtle") : `<button class="btn mini success" data-act="mb.move" data-arg="${esc(id)}"${full ? " disabled" : ""}>Выучить</button>${full ? '<span class="small soft">все ячейки заняты: сначала забудьте приём</span>' : ""}`}</div>
    <p class="small pre">${desc("moves", id, m.d)}</p>${moveTable(m)}${m.hl ? `<p class="small soft">${esc(m.hl)}</p>` : ""}</div></details>`;
}
function monStepMoves() {
  const t = mdTrainer(), p = mdraft.p, legal = legalNow(p), known = new Set(p.moves.map(x => x.id)), how = new Map(legal);
  const rest = legal.filter(([id]) => !known.has(id));
  const group = (title, list) => list.length ? `<div class="loregroup"${FIND.trim() && !list.some(([id]) => !findHidden(`${DATA.moves[id].n} ${TYPES[DATA.moves[id].t]?.[0] || DATA.moves[id].t}`)) ? " hidden" : ""}><h4>${title}</h4>${list.map(([id, h]) => monMoveCard(t, p, id, h)).join("")}</div>` : "";
  return `<section><div class="row"><b>Знает: ${p.moves.length} из ${monSlots(p)}</b>${p.moves.length < Math.min(4, monSlots(p)) ? btn("mb.auto","Подобрать за меня","","btn mini subtle") : ""}</div>
    <label class="small"><input type="checkbox" data-mb="egg"${mdraft.egg ? " checked" : ""}> показать яйцевые приёмы (с согласия мастера)</label>
    <div>${p.moves.map(x => monMoveCard(t, p, x.id, how.get(x.id) || "", true)).join("") || '<p class="small soft">Пока ни одного.</p>'}</div>
    <h3>Что можно выучить</h3><div class="lorelist">
      ${findBox("Поиск: название или тип")}
      ${group("По уровню", rest.filter(([, h]) => h !== "TM" && h !== "яйцо"))}${group("С помощью TM (нужна сама машина)", rest.filter(([, h]) => h === "TM"))}${group("Яйцевые", rest.filter(([, h]) => h === "яйцо"))}</div></section>`;
}
function monStepSummary() {
  const t = mdTrainer(), p = mdraft.p;
  const carried = t.team.filter(x => !x.boxed && x.id !== mdraft.editId).length, boxed = mdraft.editId ? p.boxed : carried >= SLOTS[t.level-1];
  const notes = auditMon(t, {...p, boxed});
  return `<section><div class="side-art"><div class="facts"><h3 style="margin-top:0">${esc(monName(p))} ${types(typesOf(p))}</h3>
        ${dl([["Вид", esc(sp(p).n)], ["Уровень", p.level], ["Хиты", maxHp(t, p)], ["КД", monAc(p)], ["Характер", p.nature ? esc(natureName(p.nature)) : "—"], ["Пол", GENDERS[p.gender] || "—"], ["Способности", [p.abil, ...p.extraAbils].filter(Boolean).map(id => esc(DATA.abilities[id]?.[0] || id)).join(", ") || "—"], ["Черты", p.feats.map(f => esc(featRu(f.name, true))).join(", ") || "—"]])}
      </div><div class="art"><div class="frame">${portrait(p)}</div></div></div>
    ${attrBlock(totals(t, p))}
    <h3>Приёмы</h3>${p.moves.map(x => `<p class="small"><b>${esc(DATA.moves[x.id].n)}</b> ${types([DATA.moves[x.id].t])}<br>${moveFacts(t, p, x.id)}</p>`).join("") || '<p class="small soft">Не выбраны.</p>'}
    ${notes.length ? `<div class="audit"><ul>${notes.map(x => `<li class="small warn">${esc(x)}</li>`).join("")}</ul></div>` : ""}
    ${mdraft.editId ? `<p class="small soft">Владение навыками и спасбросками настраивается на шаге «Характеристики», предметы и заметки — на самом листе.</p><div class="row">${btn("mb.manual","Ручная правка (без правил)","","btn subtle")}</div>`
      : `<p class="small">Покемон попадёт ${boxed ? "<b>в бокс</b>: все покеслоты заняты" : "в команду"}.</p>`}</section>`;
}
const MON_STEPS = [["species", "Вид", monStepSpecies], ["basics", "Характер", monStepBasics], ["level", "Уровень", monStepLevel], ["stats", "Характеристики", monStepStats], ["ability", "Способность", monStepAbility], ["moves", "Приёмы", monStepMoves], ["summary", "Итог", monStepSummary]];
const monStepsOf = () => MON_STEPS;
function monBlock() {
  if (!mdraft.p) return "Выберите вид.";
  if (mdraft.editId) return monEditBlock();
  const bad = MON_STEPS.find(s => monProblem(s[0]));
  return bad ? `${bad[1]}: ${monProblem(bad[0])}` : "";
}
function monFoot() {
  const edit = !!mdraft.editId, last = mdraft.step === MON_STEPS.length - 1, id = MON_STEPS[mdraft.step][0], block = monBlock();
  const hint = edit || last ? block : monProblem(id);
  const back = mdraft.step ? btn("mb.back","Назад","","btn subtle") : "", next = last ? "" : `<button class="btn ${edit ? "subtle" : "success"}" data-act="mb.next"${mdraft.p ? "" : " disabled"}>Далее</button>`;
  const done = edit || last ? `<button class="btn success" data-act="mb.done"${block ? " disabled" : ""}>${edit ? "Сохранить" : "Добавить покемона"}</button>` : "";
  return `${btn("mb.cancel","Отмена","","btn subtle")}<span class="grow small hint">${esc(hint)}</span>${back}${next}${done}`;
}
function monBuilderView() {
  if (!mdraft.p) mdraft.step = 0;
  mdraft.step = clamp(mdraft.step, 0, MON_STEPS.length - 1);
  const [, name, view] = MON_STEPS[mdraft.step];
  const nav = MON_STEPS.map(([id, title], i) => { const todo = !mdraft.p || monProblem(id); return `<button class="${i === mdraft.step ? "on" : ""} ${todo ? "todo" : "done"}" data-act="mb.go" data-arg="${i}"${mdraft.p || !i ? "" : " disabled"}><i>${todo ? i + 1 : "✓"}</i><span>${title}</span></button>`; }).join("");
  return `<div class="wiz"><nav class="steps" aria-label="Шаги">${nav}</nav>
    <article class="card"><header><h2>${mdraft.editId ? "Изменение" : "Новый покемон"} · ${name}</h2><span class="small">шаг ${mdraft.step + 1} из ${MON_STEPS.length}</span></header>
      <div class="body" id="body">${view()}</div><footer class="row" id="wizfoot">${monFoot()}</footer></article></div>`;
}

/* ---------- ввод и действия ---------- */
function monInput(el) {
  const key = el.dataset.mb;
  if (key === "q") { mdraft.q = el.value; $("#montiles").innerHTML = monGrid(); }
  else if (key === "nick") mdraft.p.nick = el.value;
}
function monChange(el) {
  const [key, sub] = el.dataset.mb.split("."), p = mdraft.p;
  if (key === "q" || key === "nick") return;
  if (key === "onlySr" || key === "onlyStart" || key === "egg") mdraft[key] = el.checked;
  else if (key === "shiny") p.shiny = el.checked;
  else if (key === "gender") p.gender = el.value;
  else if (key === "gifted") mdraft.giftedPick = el.value;
  else if (key === "die") p.gains[num(sub)] = mdraft.mem[num(sub)] = clamp(num(el.value, p.gains[num(sub)]), 1, hdOf(p));
  setTimeout(render, 60);
}
const monDo = fn => arg => { fn(arg, mdraft.p); render(); };
function monDone() {
  if (monBlock()) return;
  const t = mdTrainer(), p = mdraft.p;
  if (mdraft.editId) {
    const live = t.team.find(x => x.id === mdraft.editId);
    if (!live) { mdraft = null; ui.screen = "trainer"; return render(); }
    /* потраченные PP берём из листа: пока конструктор был открыт, они могли измениться */
    const used = new Map(live.moves.map(x => [x.id, x.used]));
    p.moves = p.moves.map(x => ({id:x.id, used:used.get(x.id) || 0}));
    MON_FIELDS.forEach(k => live[k] = p[k]);
  } else {
    p.nick = p.nick.trim();
    p.boxed = t.team.filter(x => !x.boxed).length >= SLOTS[t.level-1];
    t.team.push(p);
  }
  state.cur = t.id; ui.mon = p.id; ui.screen = "mon"; ui.edit = false; mdraft = null; commit();
}
function leaveMon(then) {
  const dirty = mdraft.editId ? monSnapshot(mdraft.p) !== mdraft.start : !!mdraft.p;
  if (dirty) ask(mdraft.editId ? "Выйти без сохранения изменений?" : "Выйти без добавления покемона?", then, "Выйти");
  else then();
}
const monBuilderActions = {
  "mb.species": monDo(id => chooseSpecies(id)),
  "mb.go": monDo(i => { mdraft.step = num(i); FIND = ""; }),
  "mb.next": monDo(() => { mdraft.step++; FIND = ""; }),
  "mb.back": monDo(() => { mdraft.step--; FIND = ""; }),
  "mb.cancel": () => leaveMon(() => { const id = mdraft.editId; mdraft = null; ui.screen = id ? "mon" : "trainer"; render(); }),
  "mb.manual": () => leaveMon(() => { ui.mon = mdraft.editId; mdraft = null; ui.screen = "mon"; ui.edit = true; render(); }),
  "mb.done": () => monDone(),
  "mb.nature": monDo((k, p) => p.nature = k),
  "mb.prof": monDo((id, p) => p.skills = p.skills.includes(id) ? p.skills.filter(x => x !== id) : [...p.skills, id]),
  "mb.save": monDo((a, p) => p.saves = p.saves.includes(a) ? p.saves.filter(x => x !== a) : [...p.saves, a]),
  "mb.random": monDo((_, p) => { const all = Object.keys(NATURES); p.nature = all[Math.floor(Math.random() * all.length)]; }),
  "mb.level": monDo((step, p) => monSetLevel(clamp(p.level + num(step), Math.min(p.minLvl, mdraft.orig?.level ?? p.minLvl), 20))),
  "mb.avg": monDo((_, p) => { p.gains = p.gains.map(() => avgDie(hdOf(p))); mdraft.mem = [...p.gains]; }),
  "mb.roll": async i => {
    const d = mdraft, [v] = await rollDice([hdOf(d.p)], {title:"Кость хитов", hue:130});
    if (mdraft !== d) return;
    d.p.gains[num(i)] = d.mem[num(i)] = v; render();
  },
  "mb.rollall": async () => {
    const d = mdraft;
    const rolled = await rollDice(d.p.gains.slice(0, 12).map(() => hdOf(d.p)), {title:"Кости хитов", hue:130});
    if (mdraft !== d) return;
    /* на столе помещается 12 костей, остальные добрасываем без анимации */
    d.p.gains = d.p.gains.map((_, i) => rolled[i] ?? 1 + Math.floor(Math.random() * hdOf(d.p)));
    d.mem = [...d.p.gains]; render();
  },
  "mb.plus": monDo((i, p) => { if (asiInfo(p).free > 0 && monRaw(p, num(i)) < monCapNow(p)) p.imp[num(i)]++; }),
  "mb.minus": monDo((i, p) => { if (p.imp[num(i)] > 0) p.imp[num(i)]--; }),
  "mb.feat": monDo((name, p) => {
    const t = mdTrainer(), cost = monFeatCost(t, name);
    if (monFeatProblem(p, name, p.level) || asiInfo(p).free < cost || p.featPts + cost > featLimit(p)) return;
    if (name === "Gifted") {
      const i = mdraft.giftedPick;
      if (i === undefined || i === "") return dialog(featRu(name, true), "<p>Сначала выберите в карточке, к какой характеристике идёт +1.</p>");
      mdraft.gifted = num(i); p.base[mdraft.gifted]++;
    }
    p.featPts += cost;
    p.feats.push({name, desc:DATA.monFeats[name]});
    const hidden = sp(p).ab.find(a => a[1]);
    if (name === "Hidden Ability" && hidden && p.abil !== hidden[0] && !p.extraAbils.includes(hidden[0])) p.extraAbils.push(hidden[0]);
  }),
  "mb.unfeat": monDo((name, p) => {
    const at = p.feats.map(f => f.name).lastIndexOf(name);
    if (at < 0) return;
    p.feats.splice(at, 1);
    p.featPts = Math.max(0, p.featPts - monFeatCost(mdTrainer(), name));
    if (name === "Gifted") {
      if (mdraft.gifted !== null) { p.base[mdraft.gifted]--; mdraft.gifted = null; }
      else dialog(featRu(name, true), "<p>+1 от этой черты был вписан в значения раньше. Уберите его вручную: «Итог» → «Ручная правка».</p>");
    }
    if (name === "Hidden Ability") {
      const hidden = sp(p).ab.find(a => a[1]);
      p.extraAbils = p.extraAbils.filter(id => id !== hidden?.[0]);
      if (p.abil === hidden?.[0]) p.abil = "";
    }
  }),
  "mb.ability": monDo((id, p) => p.abil = id),
  "mb.move": monDo((id, p) => {
    const at = p.moves.findIndex(x => x.id === id);
    if (at >= 0) p.moves.splice(at, 1);
    else if (p.moves.length < monSlots(p)) p.moves.push({id, used:0});
  }),
  "mb.auto": monDo(() => monAutoMoves()),
};
