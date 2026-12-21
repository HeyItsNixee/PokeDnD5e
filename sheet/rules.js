/* ================= правила сборки (редакция 2024, источник: исходники poke5e) ================= */
const ABFULL = {str:"Сила",dex:"Ловкость",con:"Телосложение",int:"Интеллект",wis:"Мудрость",cha:"Харизма"};
const CLASS_SKILLS = ["acrobatics","athletics","insight","intimidation","investigation","medicine","nature","perception","performance","persuasion","sleight of hand","stealth","survival"];
/* методы характеристик — обычные из D&D: сам poke5e их не задаёт */
const STANDARD = [15,14,13,12,10,8];
const COST = {8:0,9:1,10:2,11:3,12:4,13:5,14:7,15:9};
const BUDGET = 27;
const ASI_LEVELS = [4,8,12,16];
const SPEC_SLOT = {1:0, 7:1, 18:2};
const REPEATABLE = ["Magic Initiate","Skilled","Elemental Adept"];
const ENVIRONMENTS = [["coast","Побережье"],["desert","Пустыня"],["forest","Лес"],["mountain","Горы"]];

const featCount = (owner, name) => owner.feats.filter(f => f.name === name).length;

/* можно ли тренеру взять черту D&D на этом уровне с этими характеристиками */
function featProblem(t, name, level = t.level) {
  const f = DATA.trainerFeats[name];
  if (!f) return "неизвестная черта";
  if (f.c === "Fighting Style") return "нужен боевой стиль, у тренера его нет";
  if (level < f.lv) return `с ${f.lv} уровня`;
  if (f.need && !f.need[0].some(a => score(t, a) >= f.need[1])) return `нужно ${f.need[0].map(a => ABRU[a]).join(" или ")} ${f.need[1]}+`;
  return "";
}
const eligibleFeats = (t, level = t.level) => Object.keys(DATA.trainerFeats)
  .filter(n => !featProblem(t, n, level) && (REPEATABLE.includes(n) || !featCount(t, n)));

/* куда черта даёт +1 (правила 2024, сверено с базой dnd.su); черты не из списка — в любую характеристику */
const FEAT_ASI = {"Actor":["cha"],"Athlete":["str","dex"],"Boon of Irresistible Offense":["str","dex"],"Boon of Spell Recall":["int","wis","cha"],"Charger":["str","dex"],"Chef":["con","wis"],"Crossbow Expert":["dex"],"Crusher":["str","con"],"Defensive Duelist":["dex"],"Dual Wielder":["str","dex"],"Durable":["con"],"Elemental Adept":["int","wis","cha"],"Fey-Touched":["int","wis","cha"],"Grappler":["str","dex"],"Great Weapon Master":["str"],"Heavily Armored":["str","con"],"Heavy Armor Master":["str","con"],"Inspiring Leader":["wis","cha"],"Keen Mind":["int"],"Lightly Armored":["str","dex"],"Mage Slayer":["str","dex"],"Martial Weapon Training":["str","dex"],"Medium Armor Master":["str","dex"],"Moderately Armored":["str","dex"],"Mounted Combatant":["str","dex","wis"],"Observant":["int","wis"],"Piercer":["str","dex"],"Poisoner":["dex","int"],"Polearm Master":["str","dex"],"Ritual Caster":["int","wis","cha"],"Sentinel":["str","dex"],"Shadow-Touched":["int","wis","cha"],"Sharpshooter":["dex"],"Shield Master":["str"],"Skulker":["dex"],"Slasher":["str","dex"],"Speedy":["dex","con"],"Spell Sniper":["int","wis","cha"],"Telekinetic":["int","wis","cha"],"Telepathic":["int","wis","cha"],"War Caster":["int","wis","cha"],"Weapon Master":["str","dex"]};
/* +1 дают только общие черты и эпические дары; «Устойчивый» — лишь туда, где ещё нет владения спасброском */
function featAsiOptions(t, name) {
  const f = DATA.trainerFeats[name];
  if (!f || (f.c !== "General" && f.c !== "Epic Boon")) return [];
  const cap = f.c === "Epic Boon" ? 30 : 20;
  const hasSave = a => a === "cha" || t.saves.includes(a) || t.resolve === a;
  return (FEAT_ASI[name] || AB).filter(a => score(t, a) < cap && !(name === "Resilient" && hasSave(a)));
}

const isStarter = id => DATA.species[id].sr <= .5 && !DATA.evo.some(e => e[1] === id);

/* ---------- покемон ---------- */
const maxMoves = p => Math.min(6, 4 + featCount(p, "Extra Move"));
const ppMax = (p, id) => DATA.moves[id].pp ? DATA.moves[id].pp + featCount(p, "Tireless") : 0;
const monAc = p => sp(p).ac + p.acAdj + 2 * featCount(p, "AC Up") + (isMega(p) ? 2 : 0);
const maxAbilities = p => 1 + featCount(p, "Hidden Ability");

/* [id, откуда] — всё, что этот вид может выучить на своём уровне */
function legalMoves(p, {egg = false, species = p.sp, level = p.level} = {}) {
  const mv = DATA.species[species].mv, out = new Map();
  const add = (ids, how) => (ids || []).forEach(id => { if (has(DATA.moves, id) && !out.has(id)) out.set(id, how); });
  add(mv.start, "старт");
  [2,6,10,14,18].filter(l => l <= level).forEach(l => add(mv["level"+l], l + " ур."));
  add((mv.tm || []).map(n => DATA.tms[n]), "TM");
  if (egg) add(mv.egg, "яйцо");
  return [...out];
}
/* после эволюции старые приёмы остаются, поэтому при проверке смотрим и предков */
function familyMoves(p) {
  const out = new Set(), seen = new Set();
  const walk = id => {
    if (seen.has(id)) return;
    seen.add(id);
    legalMoves(p, {egg:true, species:id}).forEach(([m]) => out.add(m));
    DATA.evo.filter(e => e[1] === id && has(DATA.species, e[0])).forEach(e => walk(e[0]));
  };
  walk(p.sp);
  return out;
}
/* потолок характеристики: 20; Peak Power на 20 уровне — 22 (30 при SR 15+); Gifted — 22 */
const monCap = (p, level = p.level) => level >= 20 ? (sp(p).sr >= 15 ? 30 : 22) : 20;
const monRaw = (p, i) => {
  const n = NATURES[p.nature] || [];
  return p.base[i] + p.imp[i] + (n[0] === AB[i] ? 1 : 0) - (n[1] === AB[i] ? 1 : 0);
};
/* цена черты покемона в очках ASI */
function monFeatCost(t, name) {
  if (name === "Extra Move" && pathAt(t,"mentor",5)) return 1;
  if (name === "Tireless" && pathAt(t,"guru",9)) return 1;
  return 2;
}
function monFeatProblem(p, name, level) {
  const n = featCount(p, name);
  if (name === "Extra Move") return n >= 2 ? "уже взята дважды" : "";
  if (n && name !== "Elemental Adept" && name !== "Skilled") return "уже есть";
  if (name === "Gifted" && level < 10) return "с 10 уровня";
  if (name === "Hidden Ability" && !sp(p).ab.some(a => a[1])) return "у вида нет скрытой способности";
  return "";
}

/* ---------- проверка листа ---------- */
function audit(t) {
  const out = [], add = (text, mon) => out.push({text, mon});
  const L = t.level;
  if (L >= 2 && !has(PATHS, t.path)) add("Не выбран путь тренера (2 уровень).");
  [[1,0],[7,1],[18,2]].forEach(([lvl, i]) => { if (L >= lvl && !has(SPECS, t.specs[i])) add(`Не выбрана специализация ${lvl} уровня.`); });
  if (pathAt(t,"hobbyist",2) && !has(SPECS, t.specs[3])) add("Hobbyist: не выбрана дополнительная специализация.");
  if (pathAt(t,"hobbyist",2) && has(SPECS, t.specs[3]) && t.specs[3] === t.specs[0]) add("Hobbyist: дополнительная специализация должна отличаться от уже взятой.");
  if (activeSpecs(t).length > specAllowed(t)) add(`Рангов специализаций больше, чем даёт уровень: ${activeSpecs(t).length} из ${specAllowed(t)}.`);
  if (L >= 10 && !t.resolve) add("Решимость тренера: не выбран второй спасбросок.");
  if (pathAt(t,"ace",9) && !t.tactic) add("Тактическое мастерство: не выбрана характеристика.");
  if (pathAt(t,"typemaster",9) && !t.resist) add("Накопление силы: не выбран тип сопротивления.");
  const boon = t.feats.some(f => DATA.trainerFeats[f.name]?.c === "Epic Boon");
  AB.forEach(a => { if (score(t,a) > (boon ? 30 : 20)) add(`${ABFULL[a]} выше ${boon ? 30 : 20}.`); });
  t.feats.forEach(f => {
    if (!DATA.trainerFeats[f.name]) return;
    const why = featProblem(t, f.name);
    if (why) add(`Черта ${featRu(f.name)}: ${why}.`);
    const taken = AB.find(a => String(f.desc).startsWith("+1 " + ABRU[a])), allowed = FEAT_ASI[f.name];
    if (taken && allowed && !allowed.includes(taken)) add(`Черта ${featRu(f.name)}: +1 можно только в ${allowed.map(a => ABRU[a]).join(" / ")}, а записан в ${ABRU[taken]}.`);
  });
  const carried = t.team.filter(p => !p.boxed);
  if (carried.length > SLOTS[L-1]) add(`В команде ${carried.length} покемонов, а покеслотов ${SLOTS[L-1]}.`);
  t.team.forEach(p => auditMon(t, p).forEach(text => add(`${monName(p)}: ${text}`, p.id)));
  return out;
}
function auditMon(t, p) {
  const out = [], s = sp(p);
  if (!p.boxed && s.sr > maxSr(t)) out.push(`SR ${srText(s.sr)} выше вашего максимума ${srText(maxSr(t))}, не будет слушаться.`);
  if (p.moves.length > maxMoves(p)) out.push(`приёмов ${p.moves.length}, а можно ${maxMoves(p)}.`);
  const known = familyMoves(p);
  p.moves.filter(x => !known.has(x.id)).forEach(x => out.push(`${DATA.moves[x.id].n} нет в списке этого вида на ${p.level} уровне.`));
  const free = asiInfo(p).free;
  if (free > 0) out.push(`не распределены очки характеристик: ${free}.`);
  if (free < 0) out.push(`потрачено на ${-free} очков характеристик больше положенного.`);
  if (p.featPts > featLimit(p)) out.push(`на черты ушло очков: ${p.featPts}, а можно ${featLimit(p)} (по 2 за повышение).`);
  const hands = 1 + featCount(p, "Ambidextrous");
  if (p.items.length > hands) out.push(`держит предметов: ${p.items.length}, а можно ${hands}.`);
  AB.forEach((a, i) => { const cap = monCap(p) + (featCount(p,"Gifted") ? Math.max(0, 22 - monCap(p)) : 0); if (p.imp[i] > 0 && monRaw(p, i) > cap) out.push(`${ABRU[a]} выше ${cap}.`); });
  const abils = [p.abil, ...p.extraAbils].filter(Boolean).length;
  if (abils > maxAbilities(p) + (pathAt(t,"guru",9) ? 1 : 0)) out.push(`способностей ${abils}, вторая нужна через черту Hidden Ability.`);
  return out;
}
