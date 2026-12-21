/* ================= конструктор персонажа и повышение уровня ================= */
const DRAFT_KEY = KEY + "-draft";
/* 4d6, отбросить меньший: что показать в итоге броска */
function drop4(values) {
  const low = values.indexOf(Math.min(...values));
  return {total:values.reduce((a, c) => a + c, 0) - values[low], chips:values.map((v, i) => [v, i === low]), dropped:[low]};
}
const moneyRoll = values => ({total:"₽" + (1000 + 100 * values.reduce((a, c) => a + c, 0)), chips:values.map(v => [v, false]), note:"<span class='soft'>1000 + 100 × 4d4</span>"});
const setRoll = (d, i, values) => {
  d.rolls = [0,1,2,3,4,5].map(k => d.rolls[k] || 0);
  d.faces = [0,1,2,3,4,5].map(k => d.faces[k] || null);
  d.rolls[i] = drop4(values).total; d.faces[i] = values;
};
/* шесть ячеек бросков, как группа кубиков на D&D Beyond */
function rollSlots(d) {
  const slot = i => {
    const total = d.rolls[i], faces = d.faces[i], low = faces ? faces.indexOf(Math.min(...faces)) : -1;
    const owner = AB.find(a => d.assign[a] === i);
    return `<div class="slot ${total ? "rolled" : ""}">${total ? `<b>${total}</b><span class="chips">${(faces || []).map((v, k) => `<i class="${k === low ? "off" : ""}">${v}</i>`).join("")}</span><small>${owner ? ABRU[owner] : "свободно"}</small>`
      : `<b class="soft">—</b>${btn("b.roll1", "Бросить", i, "btn success mini")}`}</div>`;
  };
  const done = [0,1,2,3,4,5].filter(i => d.rolls[i]).length;
  return `<div class="slots">${[0,1,2,3,4,5].map(slot).join("")}</div><div class="row">${done < 6 ? btn("b.rollall", done ? "Бросить остальные" : "Бросить всё сразу (24d6)", "", "btn") : ""}${done ? btn("b.rollreset", "Сбросить группу", "", "btn danger mini") : ""}</div>`;
}
const natureLabel = k => NATURES[k].length ? `${natureName(k)} (+${ABRU[NATURES[k][0]]} −${ABRU[NATURES[k][1]]})` : `${natureName(k)} (без изменений)`;
const specEffect = k => {
  const v = SPECS[k];
  const own = v[3] ? `${ABFULL[v[3]]} тренера +1 (не выше 20).` : `Тренер получает владение навыком «${skillName(v[2])}», а если оно уже есть, то компетентность.`;
  return `${own} Ваши покемоны типа ${TYPES[v[1]][0]} получают +1 ко всем проверкам навыков.`;
};
/* кликабельный квадрат с фото */
const photoBox = (attr, inner, has_, cls = "") => `<label class="frame pickable ${cls}" title="Нажмите, чтобы ${has_ ? "сменить" : "загрузить"} фото">${inner}<span class="veil">${has_ ? "Сменить фото" : "Загрузить фото"}</span><input type="file" accept="image/*" ${attr} aria-label="Фото"></label>`;
const choice = (act, arg, on, title, body, off = "") => `<button class="choice ${on ? "on" : ""}" data-act="${act}" data-arg="${esc(arg)}" aria-pressed="${on}"${off ? " disabled" : ""}><b>${title}</b><span>${body}</span>${off ? `<span class="why">${off}</span>` : ""}</button>`;

/* ---------- карточки «сначала прочитай, потом выбирай» ---------- */
let FIND = "";
const dndRecords = kind => DNDSU ? [...new Set(DNDSU[kind].values())] : [];
const findHidden = q => FIND.trim() && !q.toLowerCase().includes(FIND.trim().toLowerCase()) ? " hidden" : "";
const findBox = label => `<input class="findbox" data-find="1" type="search" placeholder="${label}" value="${esc(FIND)}" autocomplete="off" aria-label="${label}">`;
function applyFind(input) {
  FIND = input.value;
  const q = FIND.trim().toLowerCase(), root = input.parentElement;
  root.querySelectorAll("details.lore").forEach(e => e.hidden = !!q && !e.dataset.q.includes(q));
  root.querySelectorAll(".loregroup").forEach(g => g.hidden = !g.querySelector("details.lore:not([hidden])"));
}
const featureNames = text => [...new Set([...String(text || "").matchAll(/(?:^|\n\n)\*\*([^*\n]+?)\*\*\./g)].map(m => m[1]))];
const loreCard = ({key, title, sub = "", body, on, act, arg, q}) => `<details class="lore${on ? " on" : ""}" data-key="${esc(key)}" data-q="${esc(q.toLowerCase())}"${findHidden(q)}>
  <summary><span class="grow"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</span>${on ? "<em>✓ выбрано</em>" : ""}</summary>
  <div class="lorebody"><button class="btn mini ${on ? "" : "success"}" data-act="${act}" data-arg="${esc(arg)}">${on ? "Выбрано" : "Выбрать"}</button>${body}</div></details>`;
const sourceRank = r => r.source === "Player's Handbook 2024" ? 0 : r.source === "World of Warcraft" ? 2 : 1;
function bySource(list, card) {
  const groups = new Map();
  [...list].sort((a, b) => sourceRank(a) - sourceRank(b) || a.source.localeCompare(b.source) || a.name.localeCompare(b.name, "ru"))
    .forEach(r => { if (!groups.has(r.source)) groups.set(r.source, []); groups.get(r.source).push(r); });
  return [...groups].map(([source, records]) => `<div class="loregroup"${records.every(r => findHidden(`${r.name} ${r.en}`)) ? " hidden" : ""}><h4>${esc(source)}</h4>${records.map(card).join("")}</div>`).join("");
}
const noBase = '<p class="small warn">База dnd.su не найдена: положите <b>dndsu-2024.js</b> рядом с index.html и обновите страницу.</p>';
function featSummary(name, rec) {
  const asi = FEAT_ASI[name] ? `+1 ${FEAT_ASI[name].map(a => ABRU[a]).join("/")}` : ["General", "Epic Boon"].includes(DATA.trainerFeats[name]?.c) ? "+1 на выбор" : "";
  if (!rec) return asi;
  const names = featureNames(rec.text).filter(n => n !== "Повышение характеристики");
  const plain = String(rec.text).split("\n\n").slice(1).join(" ").replace(/\*\*/g, "");
  return esc([asi, names.length ? names.join(" · ") : plain.length > 110 ? plain.slice(0, 107) + "…" : plain].filter(Boolean).join(" · "));
}
function featPicker(names, current, act, prefix) {
  const cards = names.map(n => {
    const rec = dndFind("feats", n), ru = featRu(n), category = DATA.trainerFeats[n]?.c;
    return loreCard({key:prefix + n, title:`${esc(ru)}${enTag(ru, n)}`, sub:[FEATCAT_RU[category] || category, featSummary(n, rec)].filter(Boolean).join(" · "),
      body:rec ? dndText(rec) : '<p class="small soft">Полное описание появится с базой dnd.su.</p>', on:current === n, act, arg:n, q:`${ru} ${n}`});
  }).join("");
  return `<div class="lorelist">${findBox("Поиск черты")}${cards}</div>`;
}

/* ---------- предыстория из D&D 2024 ---------- */
const bgRec = d => d.origin === "dnd" && d.bg ? dndFind("backgrounds", d.bg) : null;
const bgAbilities = r => AB.filter(a => String(r.fields["Характеристики"]).includes(ABFULL[a]));
const bgSkills = r => SKILLS.filter(s => String(r.fields["Навыки"]).includes(s[1])).map(s => s[0]);
function bgFeat(r) {
  const text = String(r.fields["Черта"] || ""), m = text.match(/^([^(]+?)\s*(?:\((.+)\))?$/);
  const rec = m && dndFind("feats", m[1]);
  return {name:rec?.en || text, note:m?.[2] || "", rec};
}
/* у нескольких предысторий черта не одна, а на выбор (Тёмные дары) */
function bgFeatOptions(r) {
  const text = String(r.fields["Черта"] || "");
  if (!/Тёмного дара/i.test(text)) return [];
  const fixed = dndFind("feats", text.split(" или ")[0].trim());
  return [...(fixed ? [fixed.en] : []), ...dndRecords("feats").filter(f => /Тёмного дара/i.test(f.kind)).map(f => f.en)];
}
function bgFeatOf(d, r) {
  const list = bgFeatOptions(r);
  return list.length ? {name:list.includes(d.bgFeatPick) ? d.bgFeatPick : "", note:""} : bgFeat(r);
}

/* ---------- черновик ---------- */
const freshDraft = () => ({step:0, name:"", avatar:"", race:"", gender:"", age:"", bio:"", origin:"", variant:0, kanto:[], kantoFeat:"", unova:[], env:"", method:"array", assign:{}, buy:{str:8,dex:8,con:8,int:8,wis:8,cha:8}, rolls:[], faces:[], bgTab:"", bg:"", bgSplit:"21", bgTwo:"", bgOne:"", manual:{str:10,dex:10,con:10,int:10,wis:10,cha:10}, skills:[], spec:"", specExtra:{}, sp:"", q:"", match:false, onlyBase:false, kSk:[], nick:"", sgender:"", nature:"", ability:"", moves:[], shiny:false, dice:[], level:1, levels:{}, openL:0, bgFeatPick:"", editId:"", origLevel:1, originKey0:"", baked:false, baked0:false, hpAdj0:0, extraFeats:[], extraSaves:[], dropSaves:[], skillFix:{}, dropped:[], dnd:{}});
let draft = null;
const saveDraft = () => { if (draft.editId) return; try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch {} };
const cleanChoice = raw => {
  const c = raw && typeof raw === "object" ? raw : {}, ab = v => AB.includes(v) ? v : "", spec = v => has(SPECS, v) ? v : "";
  return {die:clamp(num(c.die, 4), 1, 6), path:has(PATHS, c.path) ? c.path : "", hSpec:spec(c.hSpec), hSkills:(Array.isArray(c.hSkills) ? c.hSkills : []).filter(s => SKILLS.some(x => x[0] === s)).slice(0, 2),
    spec:spec(c.spec), mode:c.mode === "feat" ? "feat" : "asi", asi:[0, 1].map(i => ab(c.asi?.[i])), feat:typeof c.feat === "string" ? c.feat : "", featAsi:ab(c.featAsi), fSk:(Array.isArray(c.fSk) ? c.fSk : []).filter(s => SKILLS.some(x => x[0] === s)).slice(0, 3), fEx:SKILLS.some(x => x[0] === c.fEx) ? c.fEx : "", resolve:ab(c.resolve), tactic:ab(c.tactic), resist:has(TYPES, c.resist) ? c.resist : ""};
};
/* черновик и сохранённый «рецепт» персонажа приходят из хранилища или импорта: всё проверяем */
function cleanSheet(raw) {
  const d = clean(freshDraft(), raw), skill = s => SKILLS.some(x => x[0] === s);
  d.avatar = safeImg(d.avatar);
  d.level = clamp(d.level, 1, 20);
  d.rolls = d.rolls.map(v => num(v) ? clamp(num(v), 3, 18) : 0).slice(0, 6);
  d.faces = (Array.isArray(d.faces) ? d.faces : []).slice(0, 6).map(f => Array.isArray(f) && f.length === 4 ? f.map(v => clamp(num(v, 1), 1, 6)) : null);
  d.dice = d.dice.map(v => clamp(num(v, 1), 1, 4)).slice(0, 4);
  d.levels = Object.fromEntries(Object.entries(d.levels).filter(([L]) => num(L) >= 2 && num(L) <= 20).map(([L, c]) => [L, cleanChoice(c)]));
  d.skills = d.skills.filter(skill);
  d.specExtra = cleanRanks(d.specExtra);
  d.kanto = d.kanto.filter(a => AB.includes(a)).slice(0, 2);
  d.extraFeats = cleanFeats(d.extraFeats);
  d.extraSaves = d.extraSaves.filter(a => AB.includes(a));
  d.dropSaves = d.dropSaves.filter(a => AB.includes(a));
  d.dropped = d.dropped.filter(n => typeof n === "string");
  d.dnd = cleanBuild(d.dnd);
  d.skillFix = Object.fromEntries(Object.entries(d.skillFix).filter(([s]) => skill(s)).map(([s, r]) => [s, clamp(num(r), 0, 2)]));
  return d;
}
function loadDraft() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch {}
  const d = cleanSheet(raw);
  d.step = clamp(d.step, 0, 9);
  d.editId = "";
  return d;
}
const originOf = d => DATA.origins.find(o => o.id === d.origin);
const pool = d => d.method === "roll" ? d.rolls : STANDARD;
function rawScore(d, a) {
  if (d.method === "buy") return clamp(num(d.buy[a], 8), 8, 15);
  if (d.method === "manual") return d.editId ? num(d.manual[a], 10) : clamp(num(d.manual[a], 10), 3, 18);
  const i = d.assign[a];
  return i === undefined || !pool(d)[i] ? null : pool(d)[i];
}
function originBonus(d) {
  const o = originOf(d), out = {}, r = bgRec(d);
  if (d.baked) return out;   // у старого персонажа бонус уже внутри значений
  if (r) {
    const list = bgAbilities(r);
    if (d.bgSplit === "111") list.forEach(a => out[a] = 1);
    else { if (list.includes(d.bgTwo)) out[d.bgTwo] = 2; if (list.includes(d.bgOne) && d.bgOne !== d.bgTwo) out[d.bgOne] = 1; }
  }
  if (!o) return out;
  if (o.asi === "any two") d.kanto.forEach(a => out[a] = 1);
  else { const pair = Array.isArray(o.asi[0]) ? o.asi[d.variant] || o.asi[0] : o.asi; out[pair[0]] = 2; out[pair[1]] = 1; }
  return out;
}
const originSkills = d => bgRec(d) ? bgSkills(bgRec(d)) : !originOf(d) ? [] : d.origin === "unovan" ? d.unova : originOf(d).skills;
const spent = d => AB.reduce((n, a) => n + COST[rawScore({...d, method:"buy"}, a)], 0);
function previewTrainer(d) {
  const t = newTrainer(), bonus = originBonus(d), o = originOf(d), r = bgRec(d);
  AB.forEach(a => t.base[a] = (rawScore(d, a) ?? 10) + (bonus[a] || 0));
  [...originSkills(d), ...d.skills, "animal handling"].forEach(s => t.skills[s] = 1);
  t.specs[0] = d.spec;
  t.specExtra = cleanRanks(d.specExtra);
  if (d.origin === "sinnoan") t.saves = ["con"];
  if (o) {
    const env = ENVIRONMENTS.find(e => e[0] === d.env);
    t.feats.push({name:o.feat, desc:o.effect + (d.origin === "hoennian" && env ? ` Выбрано: ${env[1]}.` : "")});
    if (d.kantoFeat) {
      const kc = {fSk:d.kSk || [], fEx:""};
      t.feats.push({name:d.kantoFeat, desc:featSkillText(d.kantoFeat, kc)});
      applyFeatSkills(t, d.kantoFeat, kc.fSk, "");
    }
  }
  if (r) { const feat = bgFeatOf(d, r); if (feat.name) t.feats.push({name:feat.name, desc:feat.note}); }
  t.feats = [...t.feats.filter(f => !d.dropped.includes(f.name)), ...d.extraFeats.map(f => ({...f}))];
  t.saves = [...new Set([...t.saves, ...d.extraSaves])];
  return t;
}

/* ---------- уровни: каждый выбор принадлежит своему уровню ---------- */
const lvlChoice = (d, L) => d.levels[L] || (d.levels[L] = cleanChoice());
function levelPlan(t, c) {
  const L = t.level + 1, path = has(PATHS, t.path) ? t.path : c.path;
  const slot = L > 1 && SPEC_SLOT[L] !== undefined ? SPEC_SLOT[L] : null;
  const specs = [...t.specs];
  if (slot !== null) specs[slot] = c.spec;
  const sim = {...t, level:L, path, specs, base:{...t.base}, skills:{...t.skills}, feats:[...t.feats], saves:[...t.saves]};
  return {L, path, slot, sim, needPath:L === 2, hobby:L === 2 && path === "hobbyist", asi:ASI_LEVELS.includes(L), boon:L === 19,
    resolve:L === 10, tactic:L === 9 && path === "ace", resist:L === 9 && path === "typemaster"};
}
const takesFeat = (plan, c) => (plan.asi && c.mode === "feat") || plan.boon;
function levelProblem(plan, c) {
  const sim = plan.sim;
  if (plan.needPath && !c.path) return "Выберите путь тренера.";
  if (plan.hobby && !c.hSpec) return "Hobbyist: выберите специализацию.";
  if (plan.hobby && c.hSkills.length !== 2) return "Hobbyist: выберите два навыка.";
  if (plan.slot !== null && !c.spec) return "Выберите специализацию.";
  if (plan.asi && c.mode === "asi") {
    if (c.asi.filter(Boolean).length !== 2) return "Распределите два очка характеристик.";
    if (c.asi.some(a => score(sim, a) + c.asi.filter(x => x === a).length > 20)) return "Характеристику нельзя поднять выше 20.";
  }
  if (takesFeat(plan, c)) {
    if (!c.feat) return "Выберите черту.";
    const why = featProblem(sim, c.feat, plan.L);
    if (why) return `Черта «${featRu(c.feat)}»: ${why}.`;
    const plus = featAsiOptions(sim, c.feat);
    if (c.featAsi && !plus.includes(c.featAsi)) return `+1 ${ABRU[c.featAsi]} эта черта не даёт: выберите заново.`;
    if (!c.featAsi && plus.length) return "Выберите, куда идёт +1 от черты.";
    const fs = featSkillProblem(sim, c.feat, c); if (fs) return fs;
  }
  if (plan.resolve && !c.resolve) return "Выберите спасбросок.";
  if (plan.tactic && !c.tactic) return "Выберите характеристику для покемонов.";
  if (plan.resist && !c.resist) return "Выберите тип сопротивления.";
  return "";
}
/* черты, которые дают владение или экспертность в навыках (правила 2024): выбор делается здесь, а не вручную в листе */
const FEAT_SKILL = {
  "Skilled":{n:3},
  "Skill Expert":{n:1, ex:true},
  "Keen Mind":{n:1, from:["history","nature","investigation","religion","arcana"], up:true},
  "Observant":{n:1, from:["perception","insight","investigation"], up:true},
  "Boon of Skill":{n:0, ex:true, all:true}
};
function applyFeatSkills(t, feat, sk, ex) {
  const f = FEAT_SKILL[feat]; if (!f) return;
  if (f.all) SKILLS.forEach(([id]) => { t.skills[id] = Math.max(num(t.skills[id]), 1); });
  for (const s of sk) t.skills[s] = f.up && skillRank(t, s) >= 1 ? 2 : Math.max(num(t.skills[s]), 1);
  if (f.ex && ex) t.skills[ex] = 2;
}
const skillsAfter = (sim, feat, sk) => { const t = {...sim, skills:{...sim.skills}}; applyFeatSkills(t, feat, sk, ""); return t; };
function featSkillProblem(sim, feat, c) {
  const f = FEAT_SKILL[feat]; if (!f) return "";
  if (f.n && c.fSk.length !== f.n) return f.n > 1 ? `Выберите навыки для черты: ${c.fSk.length} из ${f.n}.` : "Выберите навык для черты.";
  if (c.fSk.some(s => (f.from && !f.from.includes(s)) || (!f.up && skillRank(sim, s) >= 1))) return "Выбранный навык не подходит (уже есть или не из списка): выберите заново.";
  if (f.ex) {
    const after = skillsAfter(sim, feat, c.fSk);
    if (!c.fEx) return "Выберите навык для экспертности.";
    if (skillRank(after, c.fEx) < 1 || skillRank(after, c.fEx) >= 2) return "Экспертность: выберите навык, которым владеете и в котором её ещё нет.";
  }
  return "";
}
function featSkillBox(sim, c, L) {
  const f = FEAT_SKILL[c.feat]; if (!f) return "";
  const after = skillsAfter(sim, c.feat, c.fSk);
  const item = (act, id, name, a, on, off, note) => `<button class="skill ${on ? "on" : ""}" data-act="b.lv" data-arg="${L}|${act}|${id}" aria-pressed="${on}"${off ? " disabled" : ""}><i>${on ? "●" : "○"}</i><span class="grow">${name}<small>${ABRU[a]}${note ? " · " + note : ""}</small></span></button>`;
  let html = "";
  if (f.n) {
    const list = SKILLS.filter(s => !f.from || f.from.includes(s[0]));
    html += `<h4>${f.up ? "Навык (если он уже есть, будет экспертность)" : f.n > 1 ? `Навыки: выбрано ${c.fSk.length} из ${f.n}` : "Навык: владение"}</h4><div class="skillgrid">${list.map(([id, name, a]) => {
      const have = skillRank(sim, id) >= 1, on = c.fSk.includes(id);
      return item("fsk", id, name, a, on, (!f.up && have) || (!on && c.fSk.length >= f.n), have ? (f.up ? "уже есть: станет экспертностью" : "уже есть") : "");
    }).join("")}</div>`;
  }
  if (f.ex) html += `<h4>Экспертность</h4><p class="tiny soft">Навык, которым вы владеете и в котором ещё нет экспертности.</p><div class="skillgrid">${SKILLS.map(([id, name, a]) => {
    const r = skillRank(after, id);
    return item("fex", id, name, a, c.fEx === id, r < 1 || r >= 2, r >= 2 ? "уже экспертность" : r < 1 ? "нет владения" : "");
  }).join("")}</div>`;
  return html;
}
const featSkillText = (feat, c) => FEAT_SKILL[feat] ? [...c.fSk.map(s => SKILLS.find(x => x[0] === s)[1]), c.fEx ? "эксп.: " + SKILLS.find(x => x[0] === c.fEx)[1] : ""].filter(Boolean).join(", ") : "";
function applyChoices(t, plan, c) {
  t.level = plan.L;
  t.hpAdj += c.die - 4;
  if (plan.needPath) t.path = c.path;
  if (plan.hobby) { t.specs[3] = c.hSpec; c.hSkills.forEach(s => t.skills[s] = 1); }
  if (plan.slot !== null) t.specs[plan.slot] = c.spec;
  if (plan.asi && c.mode === "asi") c.asi.filter(Boolean).forEach(a => t.base[a]++);
  else if (takesFeat(plan, c) && c.feat) {
    t.feats.push({name:c.feat, desc:[c.featAsi ? "+1 " + ABRU[c.featAsi] : "", featSkillText(c.feat, c)].filter(Boolean).join("; ")});
    if (c.featAsi) t.base[c.featAsi]++;
    applyFeatSkills(t, c.feat, c.fSk, c.fEx);
    if (c.feat === "Resilient" && c.featAsi && !t.saves.includes(c.featAsi)) t.saves.push(c.featAsi);
  }
  if (plan.resolve) t.resolve = c.resolve;
  if (plan.tactic) t.tactic = c.tactic;
  if (plan.resist) t.resist = c.resist;
}
/* персонаж целиком, собранный из выборов; steps — что происходит на каждом уровне */
function buildTrainer(d) {
  const t = previewTrainer(d), steps = [];
  t.hpAdj = d.hpAdj0;
  for (let L = 2; L <= d.level; L++) {
    const c = lvlChoice(d, L), plan = levelPlan(t, c);
    steps.push({L, c, plan, problem:levelProblem(plan, c)});
    applyChoices(t, plan, c);
  }
  Object.entries(d.skillFix).forEach(([id, rank]) => { if (rank) t.skills[id] = rank; else delete t.skills[id]; });
  t.saves = t.saves.filter(a => !d.dropSaves.includes(a));
  return {t, steps};
}

/* убирает выборы, которые перестали быть законными после изменения ранних шагов */
function tidy(d) {
  d.unova = d.unova.filter(s => SKILLS.some(x => x[0] === s)).slice(0, 2);
  d.skills = d.skills.filter(s => CLASS_SKILLS.includes(s) && !originSkills(d).includes(s)).slice(0, 2);
  if (d.kantoFeat && (d.origin !== "kantoan" || (!d.editId && featProblem(previewTrainer(d), d.kantoFeat, 1)))) d.kantoFeat = "";
  if (d.bgOne && d.bgOne === d.bgTwo) d.bgOne = "";
  if (!has(SPECS, d.spec)) d.spec = "";
  if (!has(DATA.species, d.sp) || !starterOk(d, d.sp)) d.sp = "";
  if (d.sp) {
    const s = DATA.species[d.sp];
    if (!s.ab.some(a => a[0] === d.ability && !a[1])) d.ability = (s.ab.find(a => !a[1]) || [""])[0];
    d.moves = d.moves.filter(m => s.mv.start.includes(m)).slice(0, 4);
    const g = genderChoices(s);
    if (!g.includes(d.sgender)) d.sgender = g[0];
  }
  if (!has(NATURES, d.nature)) d.nature = "";
}
function genderChoices(s) {
  const [m, f] = String(s.gr).split(":").map(Number);
  return !(m + f) ? ["none"] : [m && "male", f && "female"].filter(Boolean);
}

/* ---------- чего не хватает на каждом шаге ---------- */
function stepProblem(id, d) {
  if (id === "basics") return d.name.trim() ? "" : "Впишите имя тренера.";
  if (id === "bg") {
    if (d.baked || d.origin === "keep") return "";
    if (!d.origin) return "Выберите предысторию, регион или «Без предыстории».";
    if (d.origin === "dnd") {
      const r = bgRec(d);
      if (!r) return DNDSU ? "Выберите предысторию." : "База dnd.su не загружена.";
      if (d.bgSplit !== "111" && !(d.bgTwo && d.bgOne)) return "Распределите +2 и +1 от предыстории.";
      if (!bgFeatOf(d, r).name) return "Выберите черту предыстории.";
    }
    if (d.origin === "kantoan" && d.kanto.length !== 2) return "Канто: отметьте две характеристики.";
    if (d.origin === "kantoan" && !d.kantoFeat) return "Канто: выберите черту.";
    if (d.origin === "kantoan" && FEAT_SKILL[d.kantoFeat]) { const why = featSkillProblem(previewTrainer({...d, kantoFeat:""}), d.kantoFeat, {fSk:d.kSk || [], fEx:""}); if (why) return "Канто: " + why.charAt(0).toLowerCase() + why.slice(1); }
    if (d.origin === "unovan" && d.unova.length !== 2) return "Юнова: отметьте два навыка.";
    if (d.origin === "hoennian" && !d.env) return "Хоэнн: выберите знакомую среду.";
    return "";
  }
  if (id === "species") return d.race.trim() ? "" : "Выберите вид или впишите свой.";
  if (id === "scores") {
    if (AB.some(a => rawScore(d, a) === null)) return d.method === "roll" && d.rolls.filter(Boolean).length < 6 ? "Бросьте все шесть групп." : "Расставьте все шесть значений.";
    if (d.method === "buy" && spent(d) > BUDGET) return `Перерасход очков: ${spent(d) - BUDGET}.`;
    return "";
  }
  if (id === "skills") return d.skills.length === 2 ? "" : `Выберите ещё навыков: ${2 - d.skills.length}.`;
  if (id === "spec") return d.spec ? "" : "Выберите специализацию.";
  if (id === "levels") { const s = buildTrainer(d).steps.find(x => x.problem); return s ? `Уровень ${s.L}: ${s.problem}` : ""; }
  if (id === "dnd") return dbStepProblem(d);
  if (id === "starter") {
    if (!d.sp) return "Выберите стартового покемона.";
    if (!d.nature) return "Выберите характер.";
    const need = Math.min(4, DATA.species[d.sp].mv.start.length);
    return d.moves.length === need ? "" : `Отметьте приёмы: ${d.moves.length} из ${need}.`;
  }
  return d.editId || d.dice.length === 4 ? "" : "Бросьте 4d4 на деньги (или впишите свои кости).";
}
/* что мешает сохранить изменения: старые пробелы не мешают, новые выборы обязательны */
function editBlock(d) {
  const first = stepProblem("basics", d) || stepProblem("scores", d);
  if (first) return first;
  if (d.origin + "|" + d.bg !== d.originKey0 && stepProblem("bg", d)) return stepProblem("bg", d);
  const s = buildTrainer(d).steps.find(x => x.L > d.origLevel && x.problem);
  return s ? `Уровень ${s.L}: ${s.problem}` : "";
}

/* ---------- шаги ---------- */
const input = (key, label, value, extra = "") => `<label>${label}<input data-b="${key}" value="${esc(value)}" ${extra}></label>`;
function stepBasics(d) {
  return `<section><div class="side-art"><div class="facts"><div class="form one">
      ${input("name", "Имя *", d.name, 'maxlength="60" autocomplete="off"')}${input("gender", "Пол", d.gender)}${input("age", "Возраст", d.age)}
      <label>О персонаже<textarea data-b="bio">${esc(d.bio)}</textarea></label></div></div>
    <div class="art">${photoBox('data-bup="1"', d.avatar ? `<img class="photo" src="${d.avatar}" alt="">` : "<span>Аватар</span>", !!d.avatar, d.avatar ? "" : "empty")}</div></div>
    <p class="small soft">Класс всегда «Тренер»: кость хитов d6, спасбросок Харизмы, навык «Обращение с животными». Главная характеристика — Харизма.</p></section>`;
}
const regionBonus = x => x.asi === "any two" ? "+1 к двум на выбор" : Array.isArray(x.asi[0]) ? `+2/+1: ${x.asi[0].map(a => ABRU[a]).join(" и ")} в любом порядке` : `+2 ${ABRU[x.asi[0]]}, +1 ${ABRU[x.asi[1]]}`;
function regionDetails(d) {
  const o = originOf(d);
  if (!o) return "";
  let extra = `<div class="chosen"><h3>${o.ru} · «${esc(featRu(o.feat))}»${enTag(featRu(o.feat), o.feat)}</h3><p class="small">${o.effect}</p><p class="small soft">Языки: ${o.langs.map(esc).join(", ")}.</p>`;
  if (Array.isArray(o.asi?.[0])) extra += `<div class="row">${o.asi.map((p, i) => btn("b.variant", `+2 ${ABRU[p[0]]}, +1 ${ABRU[p[1]]}`, i, "btn " + (d.variant === i ? "" : "subtle"))).join("")}</div>`;
  if (o.asi === "any two") extra += `<h3>Две характеристики +1</h3><div class="row">${AB.map(a => btn("b.kanto", ABRU[a], a, "btn " + (d.kanto.includes(a) ? "" : "subtle"))).join("")}</div>
    <h3>Черта <span class="soft small">${d.kantoFeat ? "выбрана: " + esc(featRu(d.kantoFeat)) : "откройте и прочитайте"}</span></h3>${featSkillBox(previewTrainer({...d, kantoFeat:""}), {feat:d.kantoFeat, fSk:d.kSk || [], fEx:""}, "k")}${featPicker(eligibleFeats(previewTrainer({...d, kantoFeat:""}), 1).sort((a, b) => featRu(a).localeCompare(featRu(b), "ru")), d.kantoFeat, "b.kfeat", "kf-")}`;
  if (d.origin === "unovan") extra += `<h3>Два навыка</h3><div class="row">${SKILLS.map(([id, n]) => `<button class="btn mini ${d.unova.includes(id) ? "" : "subtle"}" data-act="b.unova" data-arg="${id}"${!d.unova.includes(id) && (d.unova.length >= 2 || id === "animal handling") ? " disabled" : ""}>${n}</button>`).join("")}</div>`;
  if (d.origin === "hoennian") extra += `<h3>Знакомая среда</h3><div class="row">${ENVIRONMENTS.map(([k, n]) => btn("b.env", n, k, "btn " + (d.env === k ? "" : "subtle"))).join("")}</div>`;
  return extra + "</div>";
}
function backgroundDetails(d) {
  const r = bgRec(d);
  if (!r) return "";
  const list = bgAbilities(r), feat = bgFeat(r), bonus = originBonus(d), choices = bgFeatOptions(r);
  const pick = (key, label) => `<label class="small">${label} <select data-b="${key}">${opts([["","—"], ...list.filter(a => key === "bgTwo" || a !== d.bgTwo).map(a => [a, ABFULL[a]])], d[key])}</select></label>`;
  return `<div class="chosen"><h3>${esc(r.name)}${enTag(r.name, r.en)}</h3>
    <p class="small"><b>1. Характеристики</b> (${list.map(a => ABFULL[a]).join(", ")}):</p>
    <div class="row">${btn("b.split", "+2 и +1", "21", "btn mini " + (d.bgSplit !== "111" ? "" : "subtle"))}${btn("b.split", "+1 ко всем трём", "111", "btn mini " + (d.bgSplit === "111" ? "" : "subtle"))}
      ${d.bgSplit !== "111" ? pick("bgTwo", "+2 в") + pick("bgOne", "+1 в") : ""}</div>
    ${Object.keys(bonus).length ? `<p class="small">Получаете: ${AB.filter(a => bonus[a]).map(a => `${ABRU[a]} +${bonus[a]}`).join(", ")}.</p>` : ""}
    <p class="small"><b>2. Навыки:</b> ${esc(r.fields["Навыки"])}. <b>Инструменты:</b> ${esc(r.fields["Инструменты"])}.</p>
    ${choices.length ? `<p class="small"><b>3. Черта:</b> ${esc(r.fields["Черта"])}. ${d.bgFeatPick ? "Выбрана: <b>" + esc(featRu(d.bgFeatPick)) + "</b>." : ""}</p>${featPicker(choices, d.bgFeatPick, "b.bgfeat", "bf-")}`
      : `<details data-key="bg-feat"><summary><b>3. Черта:</b> ${esc(r.fields["Черта"])}</summary>${feat.rec ? dndText(feat.rec) : ""}</details>`}
    <p class="tiny soft">Снаряжение и деньги тренер всегда получает по правилам poke5e (шаг «Итог»), поэтому набор предыстории не добавляется.</p></div>`;
}
function stepOrigin(d) {
  const tab = d.origin === "none" ? "none" : d.bgTab || (d.origin === "keep" ? "keep" : d.origin === "dnd" ? "dnd" : d.origin ? "region" : DNDSU ? "dnd" : "region");
  const tabs = [...(d.originKey0.startsWith("keep|") ? [["keep", "Как сейчас"]] : []), ["dnd", "Предыстории D&D 2024"], ["region", "Регионы покемонов"], ["none", "Без предыстории"]];
  const warn = d.baked0 && d.origin + "|" + d.bg !== d.originKey0 ? '<p class="small warn">Бонусы прежней предыстории уже внутри значений характеристик: проверьте шаг «Характеристики».</p>' : "";
  let body = "";
  if (tab === "dnd") body = !DNDSU ? noBase : `${backgroundDetails(d)}<div class="lorelist">${findBox("Поиск предыстории")}${bySource(dndRecords("backgrounds"), r => loreCard({
      key:"bg-" + r.slug, title:`${esc(r.name)}${enTag(r.name, r.en)}`, sub:esc(`${bgAbilities(r).map(a => ABRU[a]).join("/")} · ${r.fields["Навыки"]} · черта «${r.fields["Черта"]}»`),
      body:dndText(r), on:d.origin === "dnd" && d.bg === r.label, act:"b.bg", arg:r.label, q:`${r.name} ${r.en}`}))}</div>`;
  else if (tab === "region") body = `<div class="choices">${DATA.origins.map(x => choice("b.origin", x.id, d.origin === x.id, x.ru, `${x.about}<br><em>${regionBonus(x)} · ${x.id === "unovan" ? "два навыка на выбор" : x.skills.map(skillName).join(", ")}</em><br>«${esc(featRu(x.feat))}»: ${x.effect}`)).join("")}</div>${regionDetails(d)}`;
  else if (tab === "keep") body = '<p class="small">Предыстория, черты и числа остаются такими, как в листе.</p>';
  else body = '<p class="small">Бонусы характеристик и навыки вы впишете в листе сами, по решению мастера.</p>';
  return `<section><p class="small">Берётся что-то одно: предыстория D&amp;D <b>или</b> регион poke5e. Оба дают характеристики, навыки и черту и вместе не складываются.</p>
    <div class="row">${tabs.map(([k, n]) => btn("b.bgtab", n, k, "btn " + (tab === k ? "" : "subtle"))).join("")}</div>${warn}${body}</section>`;
}
function stepSpecies(d) {
  const size = r => String(r.fields["Размер"] || "").replace(/\s*\([^)]*\)/g, "").split(";")[0];
  return `<section><p class="small">Вид даёт особенности, но не характеристики. ${d.race ? `Выбрано: <b>${esc(d.race)}</b>.` : "Откройте карточку, прочитайте и нажмите «Выбрать»."}</p>
    ${DNDSU ? `<div class="lorelist">${findBox("Поиск вида")}${bySource(dndRecords("races"), r => loreCard({
      key:"race-" + r.slug, title:`${esc(r.name)}${enTag(r.name, r.en)}`, sub:esc([size(r), r.fields["Скорость"], featureNames(r.text).join(", ")].filter(Boolean).join(" · ")),
      body:dndText(r), on:d.race === r.label, act:"b.race", arg:r.label, q:`${r.name} ${r.en}`}))}</div>` : noBase}
    <div class="form one">${input("race", "Нет в списке? Впишите свой вид", d.race, 'maxlength="60"')}</div></section>`;
}
const ABHINT = {str:"Атлетика, переноска грузов, удары тренера", dex:"КД, инициатива, Акробатика, Скрытность", con:"хиты на каждом уровне, выносливость", int:"Расследование, Природа, История, Тайная магия", wis:"Восприятие, Выживание, Обращение с животными", cha:"главная для тренера: спасбросок, Убеждение, Обман"};
function stepScores(d) {
  const bonus = originBonus(d), methods = [["array","Стандартный набор"],["buy","Покупка очков"],["roll","Бросок 4d6"],["manual","Свои числа"]];
  const control = a => {
    if (d.method === "buy") { const v = rawScore(d, a); return `<span class="stepper">${btn("b.minus","−",a,"btn subtle mini")}<b>${v}</b>${btn("b.plus","+",a,"btn subtle mini")}<span class="tiny soft">${COST[v]} оч.</span></span>`; }
    if (d.method === "manual") return `<input class="num" type="number" min="${d.editId ? 1 : 3}" max="${d.editId ? 30 : 18}" data-b="manual.${a}" value="${rawScore(d, a)}" aria-label="${ABFULL[a]}">`;
    const taken = new Set(AB.filter(x => x !== a).map(x => d.assign[x]));
    const free = pool(d).map((v, i) => [i, v]).filter(([i, v]) => v && !taken.has(i));
    return `<select data-b="assign.${a}" aria-label="${ABFULL[a]}">${opts([["","—"], ...free], d.assign[a] ?? "")}</select>`;
  };
  const from = d.origin === "dnd" ? "предыстория" : "регион";
  const cards = AB.map(a => { const raw = rawScore(d, a), total = raw === null ? null : raw + (bonus[a] || 0); return `<div class="abcard"><h4>${ABFULL[a]}${a === "cha" ? " ★" : ""}</h4>
    <div class="total"><b>${total ?? "—"}</b><span>${total === null ? "" : sign(mod(total))}</span></div><div class="base">${control(a)}</div>
    <small>${bonus[a] ? `включая +${bonus[a]}: ${from}` : "без бонуса"}</small><p>${ABHINT[a]}</p></div>`; }).join("");
  const head = d.method === "buy" ? `<p class="small ${spent(d) > BUDGET ? "warn" : ""}">Осталось очков: <b>${BUDGET - spent(d)}</b> из ${BUDGET}. Значения от 8 до 15.</p>`
    : d.method === "roll" ? rollSlots(d)
    : d.method === "manual" ? `<p class="small">По решению мастера, от 3 до 18.</p>` : `<p class="small">Расставьте 15, 14, 13, 12, 10, 8. Занятые значения пропадают из списков; чтобы освободить значение, выберите «—».</p>`;
  return `<section><div class="row">${methods.map(([k, n]) => btn("b.method", n, k, "btn " + (d.method === k ? "" : "subtle"))).join("")}</div>${head}
    ${d.method === "array" || (d.method === "roll" && d.rolls.filter(Boolean).length === 6) ? btn("b.auto","Расставить за меня","","btn mini subtle") : ""}
    <div class="abcards">${cards}</div>
    <p class="tiny soft">★ главная характеристика тренера. Способы набора взяты из D&amp;D: правила poke5e их не задают.</p></section>`;
}
/* ручная настройка владения: дары Мастера и домашние правила */
const profPick = (act, arg, rank, name, locked) => `<button class="skill ${rank ? "on" : ""}" data-act="${act}" data-arg="${arg}" aria-pressed="${!!rank}"${locked ? " disabled" : ""}><i>${rank === 2 ? "★" : rank ? "●" : "○"}</i><span class="grow">${name}</span></button>`;
const profManual = (note, skills, saves) => `<details data-key="prof-manual"><summary>Настроить владение вручную</summary><p class="small soft">${note}</p><h4>Навыки</h4><div class="skillgrid">${skills}</div><h4>Спасброски</h4><div class="skillgrid">${saves}</div></details>`;
function trainerProfManual(d) {
  const t = buildTrainer(d).t, fixed = a => a === "cha" || (t.level >= 10 && t.resolve === a);
  return profManual("Нажатие на навык: нет → ● владение → ★ двойной бонус → нет. Нужно для даров Мастера и домашних правил.",
    SKILLS.map(([id, name]) => profPick("b.prof", id, num(t.skills[id]), name)).join(""),
    AB.map(a => profPick("b.tsave", a, fixed(a) || t.saves.includes(a) ? 1 : 0, ABFULL[a], fixed(a))).join(""));
}
function stepSkills(d) {
  const t = previewTrainer(d), from = originSkills(d);
  Object.entries(d.skillFix).forEach(([id, rank]) => rank ? t.skills[id] = rank : delete t.skills[id]);
  const item = ([id, name, a]) => {
    const fixed = id === "animal handling" || from.includes(id) || d.skillFix[id] > 0, mine = d.skills.includes(id), allowed = CLASS_SKILLS.includes(id);
    const off = fixed || !allowed || (!mine && d.skills.length >= 2);
    const why = d.skillFix[id] === 0 && (mine || fixed) ? "убрано вручную" : id === "animal handling" ? "класс" : from.includes(id) ? "предыстория" : d.skillFix[id] > 0 ? "вручную" : allowed ? "" : "не для тренера";
    const rank = d.skillFix[id] ?? (mine || fixed ? 1 : 0);
    return `<button class="skill ${mine ? "on" : ""} ${fixed ? "fixed" : ""}" data-act="b.skill" data-arg="${id}" aria-pressed="${mine || fixed}"${off ? " disabled" : ""}><i>${rank === 2 ? "★" : rank ? "●" : "○"}</i><span class="grow">${name}<small>${ABRU[a]}${why ? " · " + why : ""}</small></span><b>${sign(tmod(t, a) + 2 * rank)}</b></button>`;
  };
  return `<section><p class="small">Выберите два навыка класса. Выбрано <b>${d.skills.length}</b> из 2.</p><div class="skillgrid">${SKILLS.map(item).join("")}</div>${trainerProfManual(d)}</section>`;
}
function stepSpec(d) {
  /* здесь только выбор 1 уровня; новые выборы (7 и 18 уровни, Hobbyist) идут в шаге «Уровни», там же растёт ранг при повторном выборе */
  return `<section><p class="small">Выберите специализацию 1 уровня. Новые специализации даются на 7 и 18 уровнях: их выбирают в шаге «Уровни», и повторный выбор той же специализации повышает её ранг (до ${SPEC_MAX}).</p>
    <div class="choices">${Object.entries(SPECS).map(([k, v]) => choice("b.spec", k, d.spec === k, `${v[0]} ${types([v[1]])}`, specEffect(k))).join("")}</div></section>`;
}
/* у персонажа выше 1 уровня стартовым может быть любой покемон до предела SR его уровня; «только стартовые» возвращает правило 1 уровня */
const starterWide = d => d.level > 1 && !d.onlyBase;
const starterLimit = d => MAXSR[clamp(d.level, 1, 20) - 1] + (d.levels?.[2]?.path === "guru" ? 1 : 0);
const starterOk = (d, id) => starterWide(d) ? DATA.species[id].sr <= starterLimit(d) : isStarter(id);
function starterGrid(d) {
  const q = d.q.trim().toLowerCase(), type = d.spec && SPECS[d.spec][1], lim = starterWide(d) ? starterLimit(d) : 0;
  const found = Object.entries(DATA.species).filter(([id, s]) => (lim ? s.sr <= lim : isStarter(id)) && s.n.toLowerCase().includes(q) && (!d.match || s.t.includes(type)));
  return found.map(([id, s]) => `<button class="tile ${d.sp === id ? "on" : ""}" data-act="b.starter" data-arg="${esc(id)}">${sprite(id)}<b>${esc(s.n)}</b>${types(s.t)}<small>SR ${srText(s.sr)}</small></button>`).join("") || '<p class="soft">Никого не найдено.</p>';
}
function stepStarter(d) {
  let picked = "";
  if (d.sp) {
    const s = DATA.species[d.sp], p = {...newMon(d.sp), nature:d.nature || "Hardy", shiny:d.shiny};
    const need = Math.min(4, s.mv.start.length);
    picked = `<div class="picked"><div class="side-art"><div class="facts"><h3 style="margin-top:0">${esc(s.n)} ${types(s.t)}</h3>
        ${dl([["Хиты", s.hp], ["КД", s.ac], ["Кость", "d" + s.hd], ["Скорость", speeds(s.spd)]])}${attrBlock(AB.map((_, i) => monRaw(p, i)))}
        <div class="form">${input("nick", "Кличка", d.nick, 'maxlength="40"')}
          <label>Характер *<select data-b="nature">${opts([["","— выберите —"], ...Object.keys(NATURES).map(k => [k, natureLabel(k)])], d.nature)}</select></label>
          <label>Пол<select data-b="sgender">${opts(genderChoices(s).map(g => [g, GENDERS[g]]), d.sgender)}</select></label></div>
        <label class="small"><input type="checkbox" data-b="shiny"${d.shiny ? " checked" : ""}> Shiny ✨ (с согласия мастера)</label></div>
        <div class="art"><div class="frame">${portrait(p)}</div></div></div>
      <h3>Способность</h3><div class="choices">${s.ab.filter(a => !a[1] && DATA.abilities[a[0]]).map(([id]) => choice("b.ability", id, d.ability === id, esc(DATA.abilities[id][0]), desc("abilities", id, DATA.abilities[id][1]))).join("")}</div>
      <h3>Приёмы <span class="soft small">${d.moves.length} из ${need}</span></h3><div class="choices">${s.mv.start.filter(id => DATA.moves[id]).map(id => { const m = DATA.moves[id], on = d.moves.includes(id); return choice("b.move", id, on, `${esc(m.n)} ${types([m.t])}`, desc("moves", id, m.d) + moveTable(m), !on && d.moves.length >= need ? "уже выбрано максимум" : ""); }).join("")}</div></div>`;
  }
  return `<section>${picked}<h3>${d.sp ? "Другие варианты" : starterWide(d) ? `Любой покемон с SR не выше ${srText(starterLimit(d))} (предел для ${d.level} уровня)` : "Только неэволюционировавшие с SR не выше 1/2"}</h3>
    <div class="row"><input class="grow" data-b="q" id="starterq" placeholder="Поиск по английскому названию" value="${esc(d.q)}" autocomplete="off">${d.level > 1 ? `<label class="small"><input type="checkbox" data-b="onlyBase"${d.onlyBase ? " checked" : ""}> только стартовые (SR ≤ 1/2, без эволюций)</label>` : ""}${d.spec ? `<label class="small"><input type="checkbox" data-b="match"${d.match ? " checked" : ""}> только тип «${TYPES[SPECS[d.spec][1]][0]}»</label>` : ""}</div>
    <div class="tiles" id="tiles">${starterGrid(d)}</div></section>`;
}
function levelSummary(s) {
  const {c, plan} = s, parts = [];
  if (plan.needPath && c.path) parts.push(PATHS[c.path][0]);
  if (plan.hobby && c.hSpec) parts.push(SPECS[c.hSpec][0]);
  if (plan.slot !== null && c.spec) parts.push(SPECS[c.spec][0]);
  if (plan.asi && c.mode === "asi") parts.push(c.asi.filter(Boolean).map(a => "+1 " + ABRU[a]).join(", "));
  else if (takesFeat(plan, c) && c.feat) parts.push(`${featRu(c.feat)}${c.featAsi ? " (+1 " + ABRU[c.featAsi] + ")" : ""}${featSkillText(c.feat, c) ? " (" + featSkillText(c.feat, c) + ")" : ""}`);
  if (plan.resolve && c.resolve) parts.push("спасбросок " + ABRU[c.resolve]);
  if (plan.tactic && c.tactic) parts.push("тактика " + ABRU[c.tactic]);
  if (plan.resist && c.resist) parts.push("сопротивление: " + TYPES[c.resist][0]);
  return parts.filter(Boolean).join(" · ");
}
function levelGains(plan) {
  const L = plan.L, gains = CLASS_F.filter(f => f[0] === L).map(f => f[1]);
  if (has(PATHS, plan.path)) gains.push(...PATHS[plan.path][1].filter(f => f[0] === L).map(f => f[1]));
  if (plan.slot !== null) gains.push("новая специализация");
  if (SLOTS[L-1] > SLOTS[L-2]) gains.push("+1 покеслот");
  if (MAXSR[L-1] > MAXSR[L-2]) gains.push("макс. SR " + MAXSR[L-1]);
  if (prof(L) > prof(L-1)) gains.push("бонус мастерства " + sign(prof(L)));
  return [...new Set(gains)];
}
const specCards = (L, field, current, exclude, had = []) => `<div class="choices">${Object.entries(SPECS).filter(([k]) => !exclude.includes(k)).map(([k, v]) => {
  const rank = had.filter(s => s === k).length;
  return choice("b.lv", `${L}|${field}|${k}`, current === k, `${v[0]} ${types([v[1]])}`, specEffect(k) + (rank ? ` · ранг ${rank} → ${rank + 1}` : ""));
}).join("")}</div>`;
function levelBody(d, s) {
  const {L, c, plan} = s, sim = plan.sim;
  const sel = (key, label, list, cur) => `<label class="small">${label} <select data-b="lv.${L}.${key}">${opts([["","— выберите —"], ...list], cur)}</select></label>`;
  let html = `<p class="small soft">${levelGains(plan).join(" · ") || "Новых умений класса нет."}</p>
    <div class="row"><b class="small">Хиты (d6 + ТЕЛ):</b>${btn("b.lv","Среднее (4)",`${L}|die|4`,`btn mini ${c.die === 4 ? "" : "subtle"}`)}${btn("b.lvroll","Бросить d6",L,"btn mini subtle")}<input class="num" type="number" min="1" max="6" data-b="lv.${L}.die" value="${c.die}" aria-label="Результат d6"><span class="small">+${Math.max(0, c.die + tmod(sim,"con"))}</span></div>`;
  if (plan.needPath) html += `<h4>Путь тренера</h4>${Object.entries(PATHS).map(([k, v]) => loreCard({key:"path-" + k, title:`${v[0]}${enTag(v[0], PATH_EN[k])}`, sub:esc(v[1].map(f => f[1]).join(" · ")),
    body:v[1].map(([lvl, name, text]) => `<p class="small"><b>${name}</b> <span class="soft">${lvl} ур.</span><br>${text}</p>`).join(""), on:c.path === k, act:"b.lv", arg:`${L}|path|${k}`, q:v[0]})).join("")}`;
  const pathNow = has(PATHS, plan.path) ? PATHS[plan.path][1].filter(f => f[0] === L) : [];
  if (pathNow.length && !plan.needPath) html += `<h4>Умения пути</h4>${pathNow.map(f => `<p class="small"><b>${f[1]}</b>: ${f[2]}</p>`).join("")}`;
  if (plan.hobby) html += `<h4>Дополнительная специализация</h4>${specCards(L, "hSpec", c.hSpec, activeSpecs({...sim, specs:[sim.specs[0], "", "", ""]}))}<p class="small">Два новых навыка (${c.hSkills.length}/2):</p><div class="row">${SKILLS.filter(([id]) => c.hSkills.includes(id) || !skillRank(sim, id)).map(([id, n]) => `<button class="btn mini ${c.hSkills.includes(id) ? "" : "subtle"}" data-act="b.lv" data-arg="${L}|hskill|${id}"${!c.hSkills.includes(id) && c.hSkills.length >= 2 ? " disabled" : ""}>${n}</button>`).join("")}</div>`;
  if (plan.slot !== null) {
    /* по правилам специализацию можно взять повторно: ранг растёт, выше 5 нельзя */
    const had = activeSpecs({...sim, specs:sim.specs.map((s, i) => i === plan.slot ? "" : s)});
    html += `<h4>Новая специализация</h4>${specCards(L, "spec", c.spec, Object.keys(SPECS).filter(k => had.filter(s => s === k).length >= SPEC_MAX), had)}`;
  }
  if (plan.asi) html += `<h4>Характеристики или черта</h4><div class="row">${btn("b.lv","+2 к характеристикам",`${L}|mode|asi`,`btn mini ${c.mode === "asi" ? "" : "subtle"}`)}${btn("b.lv","Черта",`${L}|mode|feat`,`btn mini ${c.mode === "feat" ? "" : "subtle"}`)}</div>`;
  if (plan.asi && c.mode === "asi") html += `<div class="row">${[0, 1].map(i => `<select data-b="lv.${L}.asi${i}" aria-label="Очко ${i+1}">${opts([["",`очко ${i+1}`], ...AB.filter(a => a === c.asi[i] || score(sim, a) + (c.asi[1 - i] === a ? 1 : 0) < 20).map(a => [a, `${ABFULL[a]} (${score(sim,a)})`])], c.asi[i])}</select>`).join("")}</div><p class="tiny soft">Можно оба в одну. Не выше 20.</p>`;
  if (takesFeat(plan, c)) {
    if (plan.boon) html += "<h4>Эпический дар</h4>";
    const names = eligibleFeats(sim, L).sort((a, b) => (DATA.trainerFeats[b].c === "Epic Boon") - (DATA.trainerFeats[a].c === "Epic Boon") || featRu(a).localeCompare(featRu(b), "ru"));
    if (c.feat && !names.includes(c.feat)) names.unshift(c.feat);
    const plus = featAsiOptions(sim, c.feat);
    html += `<p class="small">${c.feat ? `Выбрано: <b>${esc(featRu(c.feat))}</b>` : "Откройте черту, прочитайте и нажмите «Выбрать»."} ${plus.length || c.featAsi ? `<label>· +1 от черты <select data-b="lv.${L}.featAsi">${opts([["","— куда —"], ...(c.featAsi && !plus.includes(c.featAsi) ? [[c.featAsi, `${ABFULL[c.featAsi]} (нельзя)`]] : []), ...plus.map(a => [a, `${ABFULL[a]} ${score(sim,a)} → ${score(sim,a)+1}`])], c.featAsi)}</select></label>` : ""}</p>
      ${featSkillBox(sim, c, L)}<p class="tiny soft">Показаны только черты, требования которых выполнены (по правилам 2024).</p>${featPicker(names, c.feat, "b.lvfeat", "lf-")}`;
  }
  if (plan.resolve) html += `<h4>Решимость тренера</h4>${sel("resolve", "Второй спасбросок", AB.filter(a => a !== "cha" && !sim.saves.includes(a)).map(a => [a, ABFULL[a]]), c.resolve)}`;
  if (plan.tactic) html += `<h4>Тактическое мастерство</h4>${sel("tactic", "Характеристика для покемонов", AB.map(a => [a, ABFULL[a]]), c.tactic)}`;
  if (plan.resist) html += `<h4>Накопление силы</h4>${sel("resist", "Тип сопротивления", [...new Set(activeSpecs(sim))].map(k => [SPECS[k][1], TYPES[SPECS[k][1]][0]]), c.resist)}`;
  return html;
}
/* уровень уже сыгран, а выбор в листе не сохранён (старый или ручной персонаж) */
const isGap = (d, s) => !!d.editId && s.L <= d.origLevel && /^(Выберите|Распределите|Hobbyist)/.test(s.problem);
function stepLevels(d) {
  const {t, steps} = buildTrainer(d);
  if (d.openL === 0) d.openL = steps.find(s => s.problem)?.L || -1;
  const list = steps.map(s => { const open = d.openL === s.L, fresh = d.editId && s.L > d.origLevel, gap = isGap(d, s); return `<div class="lvl${open ? " open" : ""}">
    <button class="lvlhead" data-act="b.lvlopen" data-arg="${s.L}" aria-expanded="${open}"><b>Уровень ${s.L}</b><span class="grow small">${fresh ? '<i class="fresh">новый</i> ' : ""}${esc(levelSummary(s) || levelGains(s.plan).join(" · "))}</span><em class="${gap ? "gap" : s.problem ? "todo" : "ok"}">${gap ? "не записано" : s.problem ? "! выбрать" : "✓"}</em></button>
    ${open ? `<div class="lvlbody">${gap ? '<p class="small warn">Этот выбор не записан в листе. Если прибавка уже вписана в характеристики вручную, оставьте уровень как есть: иначе она посчитается дважды.</p>' : s.problem ? `<p class="small warn">${esc(s.problem)}</p>` : ""}${levelBody(d, s)}</div>` : ""}</div>`; }).join("");
  return `<section><div class="row levelpick">${btn("b.level","−","-1","btn")}<b>Уровень ${d.level}</b>${btn("b.level","+","1","btn")}<span class="small soft">Хиты ${trainerMaxHp(t)} · мастерство ${sign(prof(t.level))} · покеслоты ${SLOTS[t.level-1]} · макс. SR ${srText(maxSr(t))}</span></div>
    ${d.editId && d.level < d.origLevel ? `<p class="small warn">Уровень понижается с ${d.origLevel}: всё, что дано выше ${d.level}, после сохранения пропадёт из листа.</p>` : ""}
    ${list || '<p class="small">На 1 уровне выбирать здесь нечего. Нажмите «+», чтобы поднять уровень.</p>'}</section>`;
}
function stepSummary(d) {
  const {t} = buildTrainer(d), o = originOf(d), money = d.dice.length === 4 ? 1000 + 100 * d.dice.reduce((a, b) => a + b, 0) : null;
  const background = bgRec(d)?.name || (o ? o.ru : d.origin === "keep" ? T().background || "—" : "—");
  const extras = d.extraFeats.length ? `<h3>Черты, добавленные вручную</h3>${d.extraFeats.map((f, i) => `<div class="row"><span class="grow small"><b>${esc(featRu(f.name))}</b>${f.desc ? ": " + esc(f.desc) : ""}</span>${btn("b.rmfeat","✕",i,"btn subtle mini")}</div>`).join("")}` : "";
  return `<section><h3 style="margin-top:0">${esc(d.name)}</h3>
    ${dl([["Уровень", t.level], ["Вид", esc(d.race) || "—"], ["Предыстория", esc(background)], ["Специализации", [...new Set(activeSpecs(t))].map(k => SPECS[k][0] + (specRank(t, k) > 1 ? " ×" + specRank(t, k) : "")).join(", ") || "—"], ["Путь", t.level >= 2 && has(PATHS, t.path) ? PATHS[t.path][0] : "—"], ["Хиты", trainerMaxHp(t)], ["КД", 10 + tmod(t,"dex")], ["Спасброски", [...new Set(["cha", ...t.saves, t.resolve])].filter(Boolean).map(a => ABRU[a]).join(", ")], ["Навыки", SKILLS.filter(s => skillRank(t, s[0])).map(s => s[1]).join(", ")]], "one")}
    ${attrBlock(AB.map(a => score(t, a)))}
    ${t.feats.length ? `<p class="small"><b>Черты:</b> ${t.feats.map(f => esc(featRu(f.name))).join(", ")}</p>` : ""}
    ${extras}
    ${d.editId ? `<p class="small soft">Покемоны, деньги, инвентарь и заметки меняются на самом листе и здесь не трогаются.</p><div class="row">${btn("b.manual","Ручная правка (без правил)","","btn subtle")}</div>`
      : `${d.sp ? `<p class="row">${sprite(d.sp, d.shiny)}<span><b>${esc(d.nick || DATA.species[d.sp].n)}</b>: ${d.moves.map(m => esc(DATA.moves[m].n)).join(", ")}</span></p>` : ""}
    <h3>Снаряжение</h3><p class="small">5 Poké Ball, 1 Potion, Pokédex, лицензия тренера и стартовый покемон.</p>
    <div class="row">${btn("b.money", d.dice.length ? "Перебросить" : "Бросить 4d4", "", "btn")}${[0,1,2,3].map(i => `<input class="num" style="width:3.5em" type="number" min="1" max="4" data-b="dice.${i}" value="${d.dice[i] ?? ""}" aria-label="Кость ${i+1}">`).join("")}<b>${money === null ? "" : "₽" + money}</b></div>`}</section>`;
}
const STEPS = [["basics", "Персонаж", stepBasics], ["bg", "Предыстория", stepOrigin], ["species", "Вид", stepSpecies], ["scores", "Характеристики", stepScores], ["skills", "Навыки", stepSkills], ["spec", "Специализация", stepSpec], ["levels", "Уровни", stepLevels], ["dnd", "Класс DnD", stepDnd], ["starter", "Покемон", stepStarter], ["summary", "Итог", stepSummary]];
/* при изменении готового персонажа стартовый покемон уже не выбирается */
/* классы D&D пока не нужны: шаг и вкладка «Лист DnD» спрятаны, данные в листах не трогаем. Вернуть: localStorage["poke5e-dnd"] = "1" (или SHOW_DND = true) */
const SHOW_DND = (() => { try { return localStorage.getItem("poke5e-dnd") === "1"; } catch (e) { return false; } })();
const stepsOf = d => STEPS.filter(s => (SHOW_DND || s[0] !== "dnd") && !(d.editId && s[0] === "starter"));
/* ходить по шагам можно свободно: сначала посмотреть, потом решить */
function builderFoot(d) {
  const steps = stepsOf(d), id = steps[d.step][0], last = d.step === steps.length - 1;
  const missing = steps.find(s => stepProblem(s[0], d));
  const block = d.editId ? editBlock(d) : missing ? `${missing[1]}: ${stepProblem(missing[0], d)}` : "";
  const hint = d.editId ? block : last ? block : stepProblem(id, d);
  const back = d.step ? btn("b.back","Назад","","btn subtle") : "", next = last ? "" : btn("b.next","Далее","","btn " + (d.editId ? "subtle" : "success"));
  const done = d.editId ? `<button class="btn success" data-act="b.save"${block ? " disabled" : ""}>Сохранить</button>` : last ? `<button class="btn success" data-act="b.create"${block ? " disabled" : ""}>Создать тренера</button>` : "";
  return `${btn("b.cancel", d.editId ? "Отмена" : "Закрыть", "", "btn subtle")}<span class="grow small hint">${esc(hint)}</span>${back}${next}${done}`;
}
function builderView() {
  const d = draft, steps = stepsOf(d);
  tidy(d);
  d.step = clamp(d.step, 0, steps.length - 1);
  const join = API && !d.editId && !d.step && !readSync() && state.chars.every(isBlank) ? `<p class="join small">Уже есть тренеры на другом устройстве? <button class="linkish" data-act="connectopen">Подключить это устройство</button></p>` : "";
  const body = join + steps[d.step][2](d);
  return `<div class="wiz"><nav class="steps" aria-label="Шаги">${steps.map(([id, name], i) => { const todo = stepProblem(id, d); return `<button class="${i === d.step ? "on" : ""} ${todo ? "todo" : "done"}" data-act="b.go" data-arg="${i}" title="${esc(todo || name + ": готово")}"><i>${todo ? i + 1 : "✓"}</i><span>${name}</span></button>`; }).join("")}</nav>
    <article class="card"><header><h2>${d.editId ? "Изменение · " : ""}${steps[d.step][1]}</h2><span class="small">шаг ${d.step + 1} из ${steps.length}</span></header>
      <div class="body" id="body">${body}</div><footer class="row" id="wizfoot">${builderFoot(d)}</footer></article></div>`;
}

/* ---------- изменение готового персонажа ---------- */
const ownDraft = d => JSON.stringify({...d, step:0, openL:0, bgTab:""});
let draftStart = "";
/* восстанавливает выборы по числам персонажа, если «рецепта» нет (старые и ручные листы) */
function guessSheet(t) {
  const picks = t.build.picks || {};
  const region = DATA.origins.find(o => o.id === t.build.origin) || DATA.origins.find(o => o.ru === t.background);
  const d = {...freshDraft(), method:"manual", level:t.level, spec:t.specs[0], levels:{}, bg:t.build.bg || "",
    origin:region ? region.id : t.build.origin === "dnd" && t.build.bg ? "dnd" : t.build.origin === "none" && !t.background ? "none" : "keep"};
  d.baked = d.origin === "dnd" || (!!region && (region.asi === "any two" || Array.isArray(region.asi[0])));
  for (let L = 2; L <= t.level; L++) {
    const c = cleanChoice(), pick = String(picks[L] || "");
    if (pick.startsWith("+1 ")) c.asi = [0, 1].map(i => AB.find(a => "+1 " + ABRU[a] === pick.split(", ")[i]) || "");
    else if (pick) {
      const feat = t.feats.find(f => f.name === pick);
      Object.assign(c, {mode:"feat", feat:pick, featAsi:AB.find(a => String(feat?.desc).startsWith("+1 " + ABRU[a])) || ""});
    }
    d.levels[L] = c;
  }
  d.skills = CLASS_SKILLS.filter(s => t.skills[s] && !originSkills(d).includes(s)).slice(0, 2);
  return d;
}
/* подгоняет «рецепт» под то, что сейчас в листе: правки вручную не должны теряться */
function syncSheet(d, t) {
  d.spec = has(SPECS, t.specs[0]) ? t.specs[0] : "";
  d.specExtra = cleanRanks(t.specExtra);
  const set = (L, key, value) => { if (L <= t.level) lvlChoice(d, L)[key] = value; };
  set(2, "path", has(PATHS, t.path) ? t.path : ""); set(2, "hSpec", has(SPECS, t.specs[3]) ? t.specs[3] : "");
  set(7, "spec", has(SPECS, t.specs[1]) ? t.specs[1] : ""); set(18, "spec", has(SPECS, t.specs[2]) ? t.specs[2] : "");
  set(9, "tactic", t.tactic); set(9, "resist", t.resist); set(10, "resolve", t.resolve);
  d.skills = d.skills.filter(s => t.skills[s]);
  const have = name => t.feats.filter(f => f.name === name).length, used = {};
  let hp = 0;
  for (let L = 2; L <= t.level; L++) {
    const c = lvlChoice(d, L);
    hp += c.die - 4;
    if (c.mode === "feat" && c.feat) { used[c.feat] = (used[c.feat] || 0) + 1; if (used[c.feat] > have(c.feat)) c.feat = c.featAsi = ""; }
  }
  Object.assign(d, {hpAdj0:t.hpAdj - hp, extraFeats:[], extraSaves:[], dropSaves:[], skillFix:{}, dropped:[]});
  d.dropped = [...new Set(buildTrainer(d).t.feats.map(f => f.name))].filter(n => !have(n));
  const known = buildTrainer(d).t.feats.map(f => f.name);
  d.extraFeats = t.feats.filter(f => { const i = known.indexOf(f.name); if (i < 0) return true; known.splice(i, 1); return false; }).map(f => ({...f}));
  const saved = buildTrainer(d).t.saves;
  d.extraSaves = t.saves.filter(a => !saved.includes(a));
  d.dropSaves = saved.filter(a => !t.saves.includes(a));
  const built = buildTrainer(d).t;
  new Set([...Object.keys(built.skills), ...Object.keys(t.skills)]).forEach(id => { if (num(built.skills[id]) !== num(t.skills[id])) d.skillFix[id] = num(t.skills[id]); });
  const added = AB.map(a => built.base[a] - (rawScore(d, a) ?? 10));
  if (AB.some((a, i) => rawScore(d, a) === null || rawScore(d, a) + added[i] !== t.base[a])) {
    d.method = "manual";
    AB.forEach((a, i) => d.manual[a] = t.base[a] - added[i]);
  }
}
function importSheet(t) {
  const d = cleanSheet(t.build.sheet && typeof t.build.sheet === "object" ? t.build.sheet : guessSheet(t));
  Object.assign(d, {step:0, openL:0, editId:t.id, origLevel:t.level, level:t.level, name:t.name, avatar:t.avatar, race:t.race, gender:t.gender, age:t.age, bio:t.bio});
  if (!d.origin || (d.origin === "dnd" && !bgRec(d))) Object.assign(d, {origin:"keep", bg:"", baked:false});
  syncSheet(d, t);
  if (!d.dnd.cls && t.dnd && t.dnd.bld) d.dnd = cleanBuild(t.dnd.bld);
  d.originKey0 = d.origin + "|" + d.bg;
  d.baked0 = d.baked;
  return d;
}
function openEdit(levelUp) {
  const t = T();
  FIND = "";
  draft = importSheet(t);
  draftStart = ownDraft(draft);
  if (levelUp && draft.level < 20) { draft.level++; draft.openL = draft.level; draft.step = stepsOf(draft).findIndex(s => s[0] === "levels"); }
  ui.screen = "builder"; ui.edit = false; ui.mobileList = false; render();
}
const picksOf = steps => Object.fromEntries(steps.map(({L, c, plan}) => [L, plan.asi && c.mode === "asi" ? c.asi.filter(Boolean).map(a => "+1 " + ABRU[a]).join(", ") : takesFeat(plan, c) ? c.feat : ""]).filter(([, v]) => v));
const packSheet = d => ({...d, avatar:"", bio:"", q:"", editId:"", openL:0, step:0});
/* предыстория → тексты листа */
function applyOrigin(t, d) {
  const o = originOf(d), r = bgRec(d);
  if (o) { t.background = o.ru; t.region = o.ru; t.languages = o.langs.join(", "); }
  if (r) { t.background = r.label; t.region = ""; }
  if (d.origin === "none") { t.background = ""; t.region = ""; }
}
function saveEdit() {
  const d = draft, index = state.chars.findIndex(c => c.id === d.editId), orig = state.chars[index];
  if (!orig || editBlock(d)) return;
  const {t, steps} = buildTrainer(d), same = d.level === d.origLevel;
  /* на прежнем уровне не стираем то, что нельзя было выбрать в конструкторе */
  const keep = (value, old) => value || (same ? old : "");
  const old = orig.feats.map((f, i) => ({...f, i}));
  const feats = t.feats.map(f => {
    let j = old.findIndex(o => o.name === f.name && o.desc === f.desc);
    if (j < 0) j = old.findIndex(o => o.name === f.name);
    if (j < 0) return {...f, i:1000};
    const [was] = old.splice(j, 1);
    const mine = !was.desc.startsWith("+1 ") && !f.desc.startsWith("+1 ") ? was.desc || f.desc : was.desc.startsWith(f.desc) && f.desc ? was.desc : f.desc;
    return {name:f.name, desc:mine, i:was.i};
  }).sort((a, b) => a.i - b.i).map(({name, desc}) => ({name, desc}));
  const next = {...orig, name:d.name.trim(), avatar:d.avatar, race:d.race, gender:d.gender, age:d.age, bio:d.bio,
    level:t.level, base:t.base, skills:t.skills, specs:t.specs.map((s, i) => s || (slotOpen(t, i) && has(SPECS, orig.specs[i]) ? "" : keep(s, orig.specs[i]))), specExtra:t.specExtra, path:keep(t.path, orig.path),
    resolve:keep(t.resolve, orig.resolve), tactic:keep(t.tactic, orig.tactic), resist:keep(t.resist, orig.resist), hpAdj:t.hpAdj, saves:t.saves, feats, history:[],
    build:{...orig.build, origin:d.origin === "keep" ? orig.build.origin : d.origin, bg:d.bg, method:d.method, picks:picksOf(steps), sheet:packSheet(d)}};
  if (d.origin + "|" + d.bg !== d.originKey0) applyOrigin(next, d);
  if (d.dnd.cls) dbApplyTo(next, d.dnd);
  state.chars[index] = next;
  draft = null; ui.screen = "trainer"; commit();
}
function leaveEdit(then) {
  if (draft.editId && ownDraft(draft) !== draftStart) ask("Выйти без сохранения изменений?", then, "Выйти");
  else then();
}
const isBlank = t => t.name === "Новый тренер" && !t.team.length && !t.avatar && !t.inv.length;
function openBuilder() {
  draft = loadDraft(); ui.screen = "builder"; ui.edit = false; ui.mobileList = false; render();
}
function createTrainer() {
  const d = draft, {t, steps} = buildTrainer(d);
  t.name = d.name.trim(); t.avatar = d.avatar; t.race = d.race; t.gender = d.gender; t.age = d.age; t.bio = d.bio;
  applyOrigin(t, d);
  if (d.dnd.cls) dbApplyTo(t, d.dnd);
  const r = bgRec(d);
  if (r?.fields["Инструменты"]) t.notes = `Инструменты от предыстории: ${r.fields["Инструменты"]}`;
  const p = newMon(d.sp);
  Object.assign(p, {nick:d.nick.trim(), nature:d.nature, abil:d.ability, gender:d.sgender, shiny:d.shiny, moves:d.moves.map(id => ({id, used:0}))});
  t.team = [p];
  t.money = 1000 + 100 * d.dice.reduce((a, b) => a + b, 0);
  t.inv = [{id:"poke-ball", name:"", q:5}, {id:"potion", name:"", q:1}, {id:"pokedex", name:"", q:1}, {id:"", name:"Лицензия тренера", q:1}];
  t.build = {origin:d.origin, bg:d.bg, method:d.method, picks:picksOf(steps), sheet:packSheet(d)};
  state.chars = state.chars.filter(c => !isBlank(c));
  state.chars.push(t); state.cur = t.id;
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
  draft = null; ui.screen = "trainer"; commit();
}
function builderChange(el) {
  const d = draft, [key, sub, field] = el.dataset.b.split(".");
  if (key === "lv") {
    const c = lvlChoice(d, num(sub));
    if (field === "die") c.die = clamp(num(el.value, c.die), 1, 6);
    else if (field.startsWith("asi")) c.asi[num(field.slice(3))] = el.value;
    else c[field] = el.value;
  }
  else if (el.type === "checkbox") d[key] = el.checked;
  else if (key === "assign") {
    if (el.value === "") delete d.assign[sub]; else d.assign[sub] = num(el.value);
  }
  else if (key === "manual") d.manual[sub] = d.editId ? clamp(num(el.value, 10), 1, 30) : clamp(num(el.value, 10), 3, 18);
  else if (key === "dice") { d.dice = [0,1,2,3].map(i => d.dice[i] || 1); d.dice[num(sub)] = clamp(num(el.value, 1), 1, 4); }
  else d[key] = el.value;
  saveDraft(); setTimeout(render, 80);
}
/* тексты сохраняем на лету, обновляя только подвал и сетку, чтобы не терять курсор */
function builderInput(el) {
  const key = el.dataset.b;
  if (!["name","race","gender","age","bio","nick","q"].includes(key)) return;
  draft[key] = el.value; saveDraft();
  if (key === "q") $("#tiles").innerHTML = starterGrid(draft);
  $("#wizfoot").innerHTML = builderFoot(draft);
}
/* смена предыстории отменяет ручные поправки, привязанные к прежней */
function setOrigin(d, origin, bg) {
  d.origin = origin; d.bg = bg;
  d.baked = d.origin + "|" + d.bg === d.originKey0 && d.baked0;
  d.skillFix = {}; d.dropped = []; d.dropSaves = [];
}
const draftDo = fn => arg => { fn(draft, arg); saveDraft(); render(); };
const toggle = (list, v, max) => list.includes(v) ? list.filter(x => x !== v) : list.length < max ? [...list, v] : list;
const builderActions = {
  "b.go": draftDo((d, i) => { d.step = num(i); FIND = ""; }),
  "b.back": draftDo(d => { d.step--; FIND = ""; }),
  "b.next": draftDo(d => { d.step++; FIND = ""; }),
  "b.bgtab": draftDo((d, v) => { d.bgTab = v; FIND = ""; if (v === "none") setOrigin(d, "none", ""); else if (v === "keep") setOrigin(d, "keep", ""); else if (d.origin === "none" || d.origin === "keep") setOrigin(d, "", ""); }),
  "b.bg": draftDo((d, v) => { if (d.origin !== "dnd" || d.bg !== v) { setOrigin(d, "dnd", v); d.bgTwo = d.bgOne = d.bgFeatPick = ""; } }),
  "b.origin": draftDo((d, v) => { if (d.origin !== v) { setOrigin(d, v, ""); d.variant = 0; } }),
  "b.split": draftDo((d, v) => d.bgSplit = v),
  "b.race": draftDo((d, v) => d.race = v),
  "b.kfeat": draftDo((d, v) => { if (d.kantoFeat !== v) d.kSk = []; d.kantoFeat = v; }),
  "b.cancel": () => leaveEdit(() => { saveDraft(); if (draft.editId) draft = null; ui.screen = "trainer"; render(); }),
  "b.save": () => saveEdit(),
  "b.manual": () => leaveEdit(() => { draft = null; ui.screen = "trainer"; ui.edit = true; render(); }),
  "b.rmfeat": draftDo((d, i) => d.extraFeats.splice(num(i), 1)),
  "b.level": draftDo((d, step) => { d.level = clamp(d.level + num(step), 1, 20); d.openL = num(step) > 0 ? d.level : 0; FIND = ""; }),
  "b.lvlopen": draftDo((d, L) => { d.openL = d.openL === num(L) ? -1 : num(L); FIND = ""; }),
  "b.lv": draftDo((d, arg) => {
    const [L, field, value] = arg.split("|");
    if (L === "k") { d.kSk = toggle(d.kSk || [], value, FEAT_SKILL[d.kantoFeat]?.n || 0); return; }
    const c = lvlChoice(d, num(L));
    if (field === "die") c.die = num(value);
    else if (field === "hskill") c.hSkills = toggle(c.hSkills, value, 2);
    else if (field === "path") { if (c.path !== value) { c.path = value; c.hSpec = ""; c.hSkills = []; } }
    else if (field === "fsk") c.fSk = toggle(c.fSk, value, FEAT_SKILL[c.feat]?.n || 0);
    else if (field === "fex") c.fEx = c.fEx === value ? "" : value;
    else if (field === "mode") { c.mode = value; c.fSk = []; c.fEx = ""; if (value === "asi") c.feat = c.featAsi = ""; else c.asi = ["", ""]; }
    else c[field] = value;
  }),
  "b.lvfeat": draftDo((d, name) => { const c = lvlChoice(d, d.openL); if (c.feat !== name) { c.feat = name; c.featAsi = ""; c.fSk = []; c.fEx = ""; } }),
  "b.lvroll": async L => {
    const d = draft, [v] = await rollDice([6], {title:"Кость хитов", hue:130});
    if (draft !== d) return;
    lvlChoice(d, num(L)).die = v; saveDraft(); render();
  },
  "b.bgfeat": draftDo((d, name) => d.bgFeatPick = name),
  "b.variant": draftDo((d, v) => d.variant = num(v)),
  "b.kanto": draftDo((d, a) => d.kanto = toggle(d.kanto, a, 2)),
  "b.unova": draftDo((d, s) => d.unova = toggle(d.unova, s, 2)),
  "b.env": draftDo((d, v) => d.env = v),
  "b.method": draftDo((d, v) => { d.method = v; d.assign = {}; }),
  "b.plus": draftDo((d, a) => { const v = d.buy[a]; if (v < 15 && spent(d) - COST[v] + COST[v+1] <= BUDGET) d.buy[a] = v + 1; }),
  "b.minus": draftDo((d, a) => d.buy[a] = Math.max(8, d.buy[a] - 1)),
  "b.roll1": async i => {
    const n = num(i), d = draft;
    if (d.rolls[n]) return;
    const values = await rollDice([6,6,6,6], {title:`Характеристика ${n + 1} из 6`, summary:drop4});
    if (draft !== d || d.rolls[n]) return;
    setRoll(d, n, values); saveDraft(); render();
  },
  "b.rollall": async () => {
    const d = draft, todo = [0,1,2,3,4,5].filter(i => !d.rolls[i]), hues = [355, 210, 130, 275, 35, 180];
    const groups = values => todo.map((_, g) => values.slice(g*4, g*4 + 4));
    const values = await rollDice(todo.flatMap(() => [6,6,6,6]), {title:"Характеристики", hues:todo.flatMap(i => Array(4).fill(hues[i])),
      summary:v => ({total:groups(v).map(g => drop4(g).total).join(" · "), chips:[], dropped:groups(v).map((g, k) => k*4 + drop4(g).dropped[0])})});
    if (draft !== d) return;
    groups(values).forEach((g, k) => { if (!d.rolls[todo[k]]) setRoll(d, todo[k], g); });
    saveDraft(); render();
  },
  "b.rollreset": draftDo(d => { d.rolls = []; d.faces = []; d.assign = {}; }),
  "b.auto": draftDo(d => { const order = pool(d).map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]); ["cha","con","dex","wis","int","str"].forEach((a, i) => d.assign[a] = order[i][1]); }),
  "b.spec": draftDo((d, k) => { if (has(SPECS, k)) d.spec = d.spec === k ? "" : k; }),
  "b.skill": draftDo((d, s) => { d.skills = toggle(d.skills, s, 2); delete d.skillFix[s]; }),
  "b.prof": draftDo((d, id) => {
    const rule = num(buildTrainer({...d, skillFix:{}}).t.skills[id]), next = (num(buildTrainer(d).t.skills[id]) + 1) % 3;
    if (next === rule) delete d.skillFix[id]; else d.skillFix[id] = next;
  }),
  "b.tsave": draftDo((d, a) => {
    const on = buildTrainer(d).t.saves.includes(a), rule = buildTrainer({...d, extraSaves:[], dropSaves:[]}).t.saves.includes(a);
    d.extraSaves = d.extraSaves.filter(x => x !== a); d.dropSaves = d.dropSaves.filter(x => x !== a);
    if (on && rule) d.dropSaves.push(a);
    if (!on && !rule) d.extraSaves.push(a);
  }),
  "b.starter": id => { if (draft.sp !== id) { draft.sp = id; draft.ability = ""; draft.moves = DATA.species[id].mv.start.slice(0, 4); } saveDraft(); render(); $("#body").scrollTop = 0; },
  "b.ability": draftDo((d, v) => d.ability = v),
  "b.move": draftDo((d, v) => d.moves = toggle(d.moves, v, 4)),
  "b.money": async () => {
    const d = draft, values = await rollDice([4,4,4,4], {title:"Стартовые деньги", hue:45, summary:moneyRoll});
    if (draft !== d) return;
    d.dice = values; saveDraft(); render();
  },
  "b.create": () => { if (stepsOf(draft).every(s => !stepProblem(s[0], draft))) createTrainer(); },
};

/* ---------- общее для окон повышения ---------- */
let flow = null; /* открытое окно: {kind, redraw, ...} */
function redraw(title, html) {
  const top = dlg.open ? dlg.scrollTop : 0;
  const open = new Set(dlg.open ? [...dlg.querySelectorAll("details[open]")].map(e => e.dataset.key) : []);
  dialog(title, html);
  dlg.querySelectorAll("details[data-key]").forEach(e => { if (open.has(e.dataset.key)) e.open = true; });
  dlg.scrollTop = top;
}
const confirmRow = (problem, act, label) => `<div class="row sticky">${btn("close","Отмена","","btn subtle")}<span class="grow small hint">${esc(problem)}</span><button class="btn success" data-act="${act}"${problem ? " disabled" : ""}>${label}</button></div>`;
const pickSelect = (key, list, cur, label) => `<label class="small">${label} <select data-l="${key}">${opts([["","— выберите —"], ...list], cur)}</select></label>`;

/* ---------- уровни ---------- */
function stepperRows(t, p) {
  const used = flow.pts.reduce((a, b) => a + b, 0) + (flow.featCost?.() || 0);
  return `<p class="small">Осталось очков: <b>${flow.total - used}</b> из ${flow.total}. Потолок ${flow.cap}${flow.perStat < 99 ? `, не больше ${flow.perStat} в одну` : ""}.</p>
    <table class="scores"><tbody>${AB.map((a, i) => { const now = monScore(t, p, i), canUp = used < flow.total && flow.pts[i] < flow.perStat && monRaw(p, i) + flow.pts[i] < flow.cap;
      return `<tr><th>${ABFULL[a]}</th><td>${now}</td><td><span class="stepper"><button class="btn subtle mini" data-act="l.minus" data-arg="${i}"${flow.pts[i] ? "" : " disabled"}>−</button><b>${flow.pts[i]}</b><button class="btn subtle mini" data-act="l.plus" data-arg="${i}"${canUp ? "" : " disabled"}>+</button></span></td><td><b>${now + flow.pts[i]}</b> <span class="soft">(${sign(mod(now + flow.pts[i]))})</span></td></tr>`; }).join("")}</tbody></table>`;
}
/* можно ли ещё хоть куда-то вложить очко */
const canStillSpend = p => AB.some((_, i) => flow.pts[i] < flow.perStat && monRaw(p, i) + flow.pts[i] < flow.cap);
const pointsLeft = () => flow.total - flow.pts.reduce((a, b) => a + b, 0) - (flow.featCost?.() || 0);

/* ---------- повышение уровня покемона ---------- */
function openMonLevel() {
  const p = M(), L = p.level + 1;
  const asiHere = [4,8,12,16,20].includes(L) && L > p.minLvl;
  flow = {kind:"mon", die:avgDie(hdOf(p)), pts:[0,0,0,0,0,0], feats:[], gifted:"", learn:"", forget:"", total:asiHere ? asiInfo(p).per : 0, perStat:99, cap:monCap(p, L), redraw:drawMonLevel};
  flow.featCost = () => flow.feats.reduce((n, f) => n + monFeatCost(T(), f), 0);
  drawMonLevel();
}
const slotsAfter = p => Math.min(6, maxMoves(p) + flow.feats.filter(f => f === "Extra Move").length);
function monLevelProblem(p) {
  if (flow.total && pointsLeft() > 0 && canStillSpend(p)) return `Распределите очки: ${pointsLeft()}.`;
  if (flow.feats.includes("Gifted") && !flow.gifted) return "Gifted: выберите характеристику.";
  if (flow.learn && p.moves.length >= slotsAfter(p) && flow.forget === "") return "Выберите, какой приём забыть.";
  return "";
}
function drawMonLevel() {
  const t = T(), p = M(), L = p.level + 1;
  const legal = legalMoves(p, {level:L}).filter(([id]) => !p.moves.some(x => x.id === id));
  const fresh = new Set(sp(p).mv["level" + L] || []);
  legal.sort((a, b) => fresh.has(b[0]) - fresh.has(a[0]));
  const notes = [[5,10,17].includes(L) && "урон приёмов растёт", prof(L) > prof(p.level) && "бонус мастерства " + sign(prof(L)), fresh.size && "открылись новые приёмы"].filter(Boolean);
  let body = `<p class="small">${notes.join(" · ") || "Новых умений нет."}</p>
    <h3>Хиты: d${hdOf(p)} + ТЕЛ</h3><div class="row">${btn("l.avg",`Среднее (${avgDie(hdOf(p))})`,"",`btn mini ${flow.die === avgDie(hdOf(p)) ? "" : "subtle"}`)}${btn("l.roll",`Бросить d${hdOf(p)}`,"","btn mini subtle")}<input class="num" type="number" min="1" max="${hdOf(p)}" data-l="die" value="${flow.die}" aria-label="Результат кости"></div>`;
  if (flow.total) {
    const featNames = Object.keys(DATA.monFeats).sort();
    body += `<h3>${L === 20 ? "Peak Power" : "Характеристики"}</h3>${stepperRows(t, p)}
      <div class="row">${flow.feats.map((f, i) => btn("l.unfeat", `${esc(featRu(f, true))} (−${monFeatCost(t, f)}) ✕`, i, "btn mini")).join("")}
      <select data-l="addfeat" aria-label="Взять черту вместо очков"><option value="">Взять черту вместо очков…</option>${featNames.map(n => { const why = flow.feats.includes(n) && n !== "Extra Move" ? "уже выбрана" : n === "Extra Move" && slotsAfter(p) >= 6 ? "максимум" : monFeatProblem(p, n, L) || (monFeatCost(t, n) > pointsLeft() ? "не хватает очков" : flow.featCost() + monFeatCost(t, n) > 2 ? "на черты не больше 2 очков" : ""); return `<option value="${esc(n)}"${why ? " disabled" : ""}>${esc(featRu(n, true))} — ${monFeatCost(t, n)} оч.${why ? " · " + why : ""}</option>`; }).join("")}</select></div>
      ${flow.feats.map(f => `<p class="tiny"><b>${esc(featRu(f, true))}</b>: ${esc(DATA.monFeats[f])}</p>`).join("")}
      ${flow.feats.includes("Gifted") ? pickSelect("gifted", AB.map((a, i) => [i, ABFULL[a]]).filter(([i]) => monRaw(p, i) + flow.pts[i] < 22), flow.gifted, "Талантливый: +1 к") : ""}`;
  }
  body += `<h3>Приёмы <span class="soft small">${p.moves.length} из ${slotsAfter(p)}</span></h3><p class="small">При повышении уровня можно выучить один новый приём или заменить старый.</p>
    <label class="small">Выучить <select data-l="learn"><option value="">ничего</option>${opts(legal.map(([id, how]) => [id, `${fresh.has(id) ? "★ " : ""}${DATA.moves[id].n} · ${TYPES[DATA.moves[id].t]?.[0] || DATA.moves[id].t} · ${how}`]), flow.learn)}</select></label>
    ${flow.learn ? `<p class="small pre">${desc("moves", flow.learn, DATA.moves[flow.learn].d)}</p>${moveTable(DATA.moves[flow.learn])}${p.moves.length >= slotsAfter(p) ? pickSelect("forget", p.moves.map((x, i) => [i, DATA.moves[x.id].n]), flow.forget, "Вместо") : ""}` : ""}`;
  redraw(`${esc(monName(p))}: уровень ${L}`, body + confirmRow(monLevelProblem(p), "l.apply", "Повысить"));
}
function applyMonLevel() {
  const t = T(), p = M();
  if (monLevelProblem(p)) return;
  setLevel(p, p.level + 1, clamp(flow.die, 1, hdOf(p)));
  flow.pts.forEach((n, i) => p.imp[i] += n);
  flow.feats.forEach(name => {
    p.featPts += monFeatCost(t, name);
    p.feats.push({name, desc:DATA.monFeats[name]});
    if (name === "Hidden Ability") { const h = sp(p).ab.find(a => a[1]); if (h && !p.extraAbils.includes(h[0])) p.extraAbils.push(h[0]); }
    if (name === "Gifted") p.base[num(flow.gifted)]++;
  });
  if (flow.learn) {
    const entry = {id:flow.learn, used:0};
    if (p.moves.length >= maxMoves(p)) p.moves[num(flow.forget)] = entry; else p.moves.push(entry);
  }
  dlg.close(); commit();
}

/* ---------- свободные очки и эволюция ---------- */
function openPoints() {
  const p = M();
  flow = {kind:"points", pts:[0,0,0,0,0,0], total:asiInfo(p).free, perStat:99, cap:monCap(p), redraw:drawPoints};
  drawPoints();
}
function drawPoints() {
  const p = M(), any = flow.pts.some(Boolean);
  redraw(`${esc(monName(p))}: очки характеристик`, stepperRows(T(), p) + confirmRow(any ? "" : "Нажмите «+».", "l.apply", "Применить"));
}
function openEvolve() {
  const p = M();
  const list = DATA.evo.filter(e => e[0] === p.sp && has(DATA.species, e[1]));
  dialog("Эволюция", `<div class="list">${list.map(e => {
    const low = e[2].find(([k, v]) => k === "level" && p.level < v);
    return `<button data-act="doevolve" data-arg="${esc(e[1])}"${low ? " disabled" : ""}>${sprite(e[1], p.shiny)}<span class="grow"><b>${esc(DATA.species[e[1]].n)}</b><br><span class="tiny">${e[2].map(([k, v]) => `${COND[k] || esc(k)}: ${esc(v)}`).join(", ")}${low ? ` — пока ${p.level} уровень` : ""} · +${e[3]} очков · +${p.level * 2} хитов</span></span></button>`;
  }).join("")}</div><p class="small soft">Уровень проверяется сам. Остальные условия (предмет, лояльность, время) — под вашу ответственность.</p>`);
}
function openEvolvePoints(to) {
  const p = M(), e = DATA.evo.find(x => x[0] === p.sp && x[1] === to);
  flow = {kind:"evolve", to, pts:[0,0,0,0,0,0], total:e[3], perStat:4, cap:20, redraw:drawEvolve};
  drawEvolve();
}
function drawEvolve() {
  const p = M();
  const problem = pointsLeft() > 0 && canStillSpend(p) ? `Распределите очки: ${pointsLeft()}.` : "";
  redraw(`${esc(monName(p))} → ${esc(DATA.species[flow.to].n)}`, `<p class="row">${sprite(p.sp, p.shiny)} → ${sprite(flow.to, p.shiny)}<span class="small">Приёмы сохраняются, хиты +${p.level * 2}.</span></p>${stepperRows(T(), p)}` + confirmRow(problem, "l.apply", "Эволюционировать"));
}
function applyEvolve() {
  const p = M(), e = DATA.evo.find(x => x[0] === p.sp && x[1] === flow.to), s = DATA.species[flow.to];
  const had = DATA.species[p.sp].ab.find(a => a[0] === p.abil);
  p.sp = flow.to;
  p.evoHp += p.level * 2; p.evoAsi += e[3];
  flow.pts.forEach((n, i) => p.imp[i] += n);
  if (p.gains.length) p.gains[p.gains.length - 1] = avgDie(hdOf(p));
  p.skills = [...new Set([...p.skills, ...s.sk])];
  p.saves = [...new Set([...p.saves, ...s.sv])];
  if (!s.ab.some(a => a[0] === p.abil)) p.abil = (s.ab.find(a => a[1] === (had?.[1] || 0)) || s.ab[0] || [""])[0];
  p.extraAbils = p.extraAbils.filter(id => s.ab.some(a => a[0] === id));
  dlg.close(); commit();
}

/* ---------- события окон ---------- */
function levelChange(el) {
  const [key, i] = el.dataset.l.split(".");
  if (key === "asi") flow.asi[num(i)] = el.value;
  else if (key === "die") flow.die = clamp(num(el.value, flow.die), 1, hdOf(M()));
  else if (key === "addfeat") { if (el.value) flow.feats.push(el.value); }
  else flow[key] = el.value;
  flow.redraw();
}
const flowDo = fn => arg => { fn(arg); flow.redraw(); };
Object.assign(builderActions, {
  "l.avg": flowDo(() => flow.die = avgDie(hdOf(M()))),
  "l.roll": async () => {
    const f = flow, sides = hdOf(M());
    const [v] = await rollDice([sides], {title:"Кость хитов", hue:130});
    if (flow !== f) return;
    f.die = v; f.redraw();
  },
  "l.plus": flowDo(i => flow.pts[num(i)]++),
  "l.minus": flowDo(i => flow.pts[num(i)] = Math.max(0, flow.pts[num(i)] - 1)),
  "l.unfeat": flowDo(i => flow.feats.splice(num(i), 1)),
  "l.apply": () => {
    if (flow.kind === "mon") applyMonLevel();
    else if (flow.kind === "evolve") applyEvolve();
    else { const p = M(); flow.pts.forEach((n, i) => p.imp[i] += n); dlg.close(); commit(); }
  },
});
