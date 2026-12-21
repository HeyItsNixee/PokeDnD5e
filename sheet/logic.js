const DATA = /*__DATA__*/null;
const KEY = "poke5e-sheet-v1";

/* ---------- справочники правил (редакция 2024) ---------- */
const AB = ["str","dex","con","int","wis","cha"];
const ABRU = {str:"СИЛ",dex:"ЛОВ",con:"ТЕЛ",int:"ИНТ",wis:"МДР",cha:"ХАР"};
const SKILLS = [["acrobatics","Акробатика","dex"],["investigation","Расследование","int"],["athletics","Атлетика","str"],["perception","Восприятие","wis"],["survival","Выживание","wis"],["performance","Выступление","cha"],["intimidation","Запугивание","cha"],["history","История","int"],["sleight of hand","Ловкость рук","dex"],["arcana","Магия","int"],["medicine","Медицина","wis"],["deception","Обман","cha"],["nature","Природа","int"],["insight","Проницательность","wis"],["religion","Религия","int"],["stealth","Скрытность","dex"],["persuasion","Убеждение","cha"],["animal handling","Обращение с животными","wis"]];
const TYPES = {normal:["Normal","#8a8a6a"],fire:["Fire","#e2712c"],water:["Water","#4f7fe0"],electric:["Electric","#c9a514"],grass:["Grass","#5da63c"],ice:["Ice","#55b3ae"],fighting:["Fighting","#b3312a"],poison:["Poison","#8f3f93"],ground:["Ground","#b8933f"],flying:["Flying","#7f6fd0"],psychic:["Psychic","#e24f7c"],bug:["Bug","#8a9a18"],rock:["Rock","#9c8a32"],ghost:["Ghost","#5f4c85"],dragon:["Dragon","#5c35d6"],dark:["Dark","#5a4a40"],steel:["Steel","#8284a0"],fairy:["Fairy","#cf6f9f"]};
/* атакующий тип: [×2, ×0.5, ×0] */
const CHART = {normal:["","rock steel","ghost"],fire:["grass ice bug steel","fire water rock dragon",""],water:["fire ground rock","water grass dragon",""],electric:["water flying","electric grass dragon","ground"],grass:["water ground rock","fire grass poison flying bug dragon steel",""],ice:["grass ground flying dragon","fire water ice steel",""],fighting:["normal ice rock dark steel","poison flying psychic bug fairy","ghost"],poison:["grass fairy","poison ground rock ghost","steel"],ground:["fire electric poison rock steel","grass bug","flying"],flying:["grass fighting bug","electric rock steel",""],psychic:["fighting poison","psychic steel","dark"],bug:["grass psychic dark","fire fighting poison flying ghost steel fairy",""],rock:["fire ice flying bug","fighting ground steel",""],ghost:["psychic ghost","dark","normal"],dragon:["dragon","steel","fairy"],dark:["psychic ghost","fighting dark fairy",""],steel:["ice rock fairy","fire water electric steel",""],fairy:["fighting dragon dark","fire poison steel",""]};
const SLOTS = [3,3,3,3,4,4,4,4,4,5,5,5,5,5,6,6,6,6,6,6];
/* сумма уровней лучших покемонов (по числу покеслотов), нужная для уровня тренера 2…20 — таблица из справочника */
const LEVEL_SUM = [0,3,6,9,12,20,24,28,32,36,50,55,60,65,70,90,96,102,108,114];
const teamSum = (t, slots) => t.team.map(p => p.level).sort((a, b) => b - a).slice(0, slots).reduce((a, b) => a + b, 0);
/* что говорит таблица про этого тренера: текущая сумма, до чего хватает, сколько не хватает до следующего уровня */
function trainerLevelInfo(t) {
  let L = t.level;
  while (L < 20 && teamSum(t, SLOTS[L - 1]) >= LEVEL_SUM[L]) L++;
  const sum = teamSum(t, SLOTS[t.level - 1]);
  return {sum, slots:SLOTS[t.level - 1], target:L, next:t.level < 20 ? LEVEL_SUM[t.level] : null, missing:t.level < 20 ? Math.max(0, LEVEL_SUM[t.level] - sum) : 0};
}
const MAXSR = [2,2,5,5,5,8,8,10,10,10,12,12,12,14,14,14,15,15,15,15];
const XP = [0,200,800,2000,6000,12000,20000,30000,44000,62000,82000,104000,128000,158000,194000,234000,278000,326000,382000,450000];
const NATURES = {Hardy:[],Lonely:["str","con"],Brave:["str","dex"],Adamant:["str","wis"],Naughty:["str","cha"],Bold:["con","str"],Docile:[],Relaxed:["con","dex"],Impish:["con","wis"],Lax:["con","cha"],Timid:["dex","str"],Hasty:["dex","con"],Serious:[],Jolly:["dex","wis"],Naive:["dex","cha"],Modest:["wis","str"],Mild:["wis","con"],Quiet:["wis","dex"],Bashful:[],Rash:["wis","cha"],Calm:["cha","str"],Gentle:["cha","con"],Sassy:["cha","dex"],Careful:["cha","wis"],Quirky:[]};
const SPECS = {pokefan:["Poké Fan","normal",null,"cha"],blackbelt:["Black Belt","fighting","athletics"],birdkeeper:["Bird Keeper","flying","perception"],punk:["Punk","poison","sleight of hand"],camper:["Camper","ground","survival"],hiker:["Hiker","rock",null,"con"],bugmaniac:["Bug Maniac","bug","nature"],mystic:["Mystic","ghost","religion"],worker:["Worker","steel",null,"str"],kindler:["Kindler","fire","intimidation"],swimmer:["Swimmer","water",null,"dex"],gardener:["Gardener","grass","medicine"],engineer:["Engineer","electric",null,"int"],psychic:["Psychic","psychic","arcana"],skier:["Skier","ice","acrobatics"],dragontamer:["Dragon Tamer","dragon",null,"wis"],delinquent:["Delinquent","dark","stealth"],actor:["Actor","fairy","performance"]};
const CLASS_F = [[1,"Лицензия тренера","Только лицензированный тренер может ловить покемонов; даёт доступ к Покецентрам и Покемартам. Могут отозвать за нападение на тренеров и их покемонов или за небрежность к своим."],[1,"Стартовый покемон","Неэволюционировавший покемон с SR не выше 1/2. Вы выбираете характер и нескрытую способность."],[1,"Покедекс","Бонусным действием опознать покемона в пределах 60 фт.: базовый SR и основные сведения."],[1,"Специализация","Выбор на 1, 7 и 18 уровнях. Повторный выбор складывается."],[2,"Путь тренера","Умения пути на 2, 5, 9 и 15 уровнях."],[3,"Улучшение контроля","Покемоны с SR выше вашего максимума не слушаются. Максимум растёт на 3, 6, 8, 11, 14, 17 уровнях."],[4,"Увеличение характеристик","На 4, 8, 12, 16 уровнях. +2 к характеристикам или черта."],[5,"Покеслоты","+1 слот на 5, 10 и 15 уровнях."],[10,"Решимость тренера","Иммунитет к испугу и владение вторым спасброском на выбор."],[13,"Следопыт покемонов","Раз за продолжительный отдых узнать, какие дикие покемоны живут рядом. Экспертиза в Обращении с животными."],[19,"Эпический дар","Черта Epic Boon или другая подходящая (рекомендуется Boon of Fate)."],[20,"Мастер-тренер","Вы или покемон при провале спасброска можете вместо этого преуспеть. 2 раза за продолжительный отдых."]];
const PATHS = {
 ace:["Ace Trainer",[[2,"Ас","Все ваши покемоны получают +1 к броскам атаки и урона. (учтено)"],[5,"Мастер боя","Боевые кости: 1 + мод. ЛОВ (мин. 1). Добавьте к атаке или урону покемона после броска."],[9,"Тактическое мастерство","Выберите характеристику: все покемоны получают +1 к ней (учтено). Боевые кости становятся d8."],[15,"Быстрая замена","Выпущенный покемон может сделать действие или перемещение. Боевые кости d10."]]],
 hobbyist:["Hobbyist",[[2,"Увлечённый","Ещё одна специализация (не из уже взятых) и два новых навыка."],[5,"Разносторонний","Кости навыков: 1 + мод. МДР (мин. 1). К проверке навыка или спасброску после броска."],[9,"Универсал","Половина бонуса мастерства к проверкам без владения (учтено, и для покемонов). Кости d8."],[15,"Многогранный","Каждый покемон получает владение ещё одним навыком. Кости d10."]]],
 mentor:["Poké Mentor",[[2,"Наставник","TM можно использовать дважды."],[5,"Запоминание","Extra Move стоит 1 очко ASI вместо 2."],[9,"Группа поддержки","Раз за короткий отдых бонусным действием: до вашего следующего хода союзники добавляют мод. ХАР к атаке, урону или КД."],[15,"Великий учитель","Покемоны меняют приёмы на каждом продолжительном отдыхе."]]],
 researcher:["Researcher",[[2,"Исследователь","Добавьте мод. ИНТ (мин. 1) к проверке навыка покемона; раз = бонус мастерства за продолжительный отдых."],[5,"Аналитик","Действием: Расследование против Обмана покемона. Успех: узнаёте способность и случайный приём."],[9,"Знаток эволюции","При эволюции можно потратить 2 очка на черту."],[15,"Профессор","Аналитик бонусным действием, открывает ещё одну способность или приём."]]],
 collector:["Pokémon Collector",[[2,"Коллекционер","Экспертиза в Обращении с животными (учтено)."],[5,"Поймать их всех","Раз за продолжительный отдых проверка Ухода за животными с преимуществом."],[9,"Бережные удары","Вместо потери сознания цель можно оставить с 1 HP."],[15,"Опытный следопыт","Расследование или Природа Сл 11: встретить любого покемона из списка местности. Следопыт 2 раза."]]],
 nurse:["Nurse",[[2,"Медсестра","Владение Медициной (учтено). Лечение восстанавливает дополнительно мод. МДР (мин. 1)."],[5,"Покешеф","Лакомство на 2d4+2 HP; раз = бонус мастерства за продолжительный отдых."],[9,"Полевой медик","Действием Медицина Сл 12: снять один статус. Лакомство 3d10+6."],[15,"В отличной форме","Преимущество покемонов на спасброски от статусов. Лакомство 4d12+10."]]],
 typemaster:["Type Master",[[2,"Мастер типа","+1 к STAB покемонам типов ваших специализаций (+2, если двойной тип совпал с двумя). (учтено)"],[5,"Притяжение силы","+2 к атаке покемонам ваших типов. (учтено)"],[9,"Накопление силы","Выберите тип специализации: ваши покемоны этих типов получают к нему сопротивление."],[15,"Высвобождение силы","STAB на любой урон у покемонов ваших типов. (учтено)"]]],
 commander:["Commander",[[2,"Командир","Нужно дополнение Bonds. Уровень связи стартового +2; +1 очко связи при положительной связи."],[5,"За мной","Новые покемоны +1 уровень связи (макс. +2); поражение не снижает связь."],[9,"Покажи, что умеешь","За очко связи приём на ступень выше. Раз за продолжительный отдых на покемона."],[15,"Мы команда","Реакцией передать бонус очка связи союзному покемону."]]],
 grunt:["Grunt",[[2,"Саботаж","Очки тени = уровень. Реакцией потратить их, снизив чужую атаку до промаха (кроме нат. 20)."],[5,"Тёмное преимущество","3 очка: преимущество на проверку, атаку или спасбросок."],[9,"Зловещее уклонение","4 очка реакцией: сопротивление покемона на ступень лучше."],[15,"Коварное оглушение","2 очка: Flinch превращается в Stun."]]],
 tactician:["Tactician",[[2,"Тактик","Очки тактики = уровень. При лечении покемона 1 очко = +1d4."],[5,"Направленный удар","2 очка: урон бросить дважды, взять лучший."],[9,"Поднять защиту","Реакцией до 5 очков к КД или спасброску, если это меняет исход."],[15,"Не в этот раз","1 очко = +1 к Сл (макс. +5) после чужого спасброска, если это даст провал."]]],
 ranger:["Ranger",[[2,"Рейнджер","Владение Природой и Выживанием (учтено). Скорость +10 фт., лазание и плавание = половина."],[5,"Стайлер захвата","Замкнутый круг вокруг покемона: +10 к поимке."],[9,"Партнёр","После отдыха выберите партнёра: +мод. МДР к навыкам и атакам по диким."],[15,"Покепомощь","Преимущество на атаки приёмами типа партнёра и на поимку таких типов."]]],
 guru:["Guru",[[2,"Гуру","Максимальный SR +1 (учтено)."],[5,"Разум","Покемоны владеют спасбросками МДР (учтено)."],[9,"Тело","Покемонам доступны две способности; Tireless за 1 очко ASI."],[15,"Дух","В начале хода +мод. МДР к атакам или урону покемона; раз = 1 + мод. МДР."]]],
 breeder:["Pokémon Breeder",[[2,"Селекционер","Нужно дополнение Breeding. +мод. МДР к d20 при разведении."],[5,"Забота","Преимущество на броски инкубации."],[9,"Хорошие гены","Вылупившиеся получают 2 очка на способности или черты."],[15,"Разнообразие","Потомок может унаследовать приём родителя (если SR родителя ниже 15)."]]]};
const STATUS = {Asleep:["Сон","Недееспособен и опутан, спасброски с помехой. 3 раунда. При принудительном перемещении и в конце хода d20: 11+ снимает."],Burned:["Ожог","Урон бросается дважды, берётся меньший. В конце хода урон = бонусу мастерства. Огненные невосприимчивы."],Frozen:["Заморозка","Недееспособен и опутан до 1 часа. В конце хода спас СИЛ Сл 10 + мастерство наложившего. Снимается огнём. Ледяные невосприимчивы."],Paralysis:["Паралич","Помеха на спасы СИЛ и ЛОВ, половина скорости. В начале хода d4: на 1 недееспособен. Электрические невосприимчивы."],Poisoned:["Отравление","Помеха на проверки и атаки. В конце хода урон = бонусу мастерства. Ядовитые и стальные невосприимчивы."],BadlyPoisoned:["Сильное отравление","Помеха на проверки и атаки. В конце хода урон = двойному бонусу мастерства. Ядовитые и стальные невосприимчивы."]};
const MOVEKIND = {walking:"ходьба",flying:"полёт",swimming:"плавание",climbing:"лазание",burrowing:"копание",hovering:"парение",darkvision:"тёмное зрение",blindsight:"слепое зрение",tremorsense:"чувство вибрации",truesight:"истинное зрение"};
const COND = {level:"уровень",item:"предмет",loyalty:"лояльность",time:"время",gender:"пол",move:"знает приём","move-type":"приём типа",special:"особое"};

/* ---------- мелочи ---------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = (v, d = 0) => Number.isFinite(Number(v)) && v !== "" && v !== null ? Math.trunc(Number(v)) : d;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = s => Math.floor((s - 10) / 2);
const sign = n => (n >= 0 ? "+" : "") + n;
const prof = lvl => 2 + Math.floor((lvl - 1) / 4);
const uid = () => Math.random().toString(36).slice(2, 10);
const avgDie = d => d / 2 + 1;
const srText = sr => ({0.125:"1/8",0.25:"1/4",0.5:"1/2"}[sr] || sr);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const tag = t => `<span class="tag" style="background:${TYPES[t]?.[1] || "#666"}">${esc(TYPES[t]?.[0] || t)}</span>`;
const skillName = id => SKILLS.find(s => s[0] === id)?.[1] || id;
const opts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("");
const btn = (act, label, arg = "", cls = "") => `<button class="${cls}" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
const field = (key, value, type = "text", extra = "") => `<input type="${type}" data-f="${key}" value="${esc(value)}" ${extra}>`;

/* ---------- состояние ---------- */
/* ---------- «Лист DnD»: второй вид карточки тренера ----------
 * Обычные числа (КД, скорость, инициатива) считаются сами, пока не вписано своё. Атаки, заклинания и действия вносятся руками.
 * Логические значения хранятся числами 0 и 1, чтобы поля листа работали одинаково. */
const DND_KINDS = {action:"Действие", bonus:"Бонусное действие", reaction:"Реакция", free:"Свободное действие", feature:"Особенность"};
const DND_REST = {"":"не восстанавливается", short:"короткий отдых", long:"долгий отдых"};
const newDnd = () => ({hd:0, hx:0, cls:"", title:"", saves:[], skills:{}, bld:null, ac:null, speed:null, init:null, spellAb:"", slotsShort:0, slots:Array(9).fill(0), spent:Array(9).fill(0), attacks:[], actions:[], spells:[], notes:""});
function cleanDnd(raw) {
  const d = clean(newDnd(), raw), r = raw && typeof raw === "object" ? raw : {};
  const str = (v, n) => typeof v === "string" ? v.slice(0, n) : "";
  const flag = (v, def) => v === undefined ? def : (v === true || v === 1 || v === "1" ? 1 : 0);
  const nine = v => Array.from({length:9}, (_, i) => clamp(num(Array.isArray(v) ? v[i] : 0), 0, 99));
  d.ac = d.ac === null ? null : clamp(num(d.ac, 10), 0, 40);
  d.speed = d.speed === null ? null : clamp(num(d.speed, 30), 0, 999);
  d.init = d.init === null ? null : clamp(num(d.init), -20, 40);
  d.spellAb = AB.includes(d.spellAb) ? d.spellAb : "";
  d.slotsShort = flag(r.slotsShort, 0);
  d.slots = nine(r.slots);
  d.spent = nine(r.spent).map((x, i) => Math.min(x, d.slots[i]));
  d.notes = str(r.notes, 4000);
  d.hd = [6, 8, 10, 12].includes(num(r.hd)) ? num(r.hd) : 0;
  d.hx = clamp(num(r.hx), 0, 10);
  d.cls = typeof r.cls === "string" && /^[a-z]{0,12}$/.test(r.cls) ? r.cls : "";
  d.title = str(r.title, 160);
  d.saves = (Array.isArray(r.saves) ? r.saves : []).filter(a => AB.includes(a)).slice(0, 6);
  d.skills = {}; for (const [id] of SKILLS) { const v = num(r.skills && r.skills[id]); if (v === 1 || v === 2) d.skills[id] = v; }
  d.bld = r.bld ? cleanBuild(r.bld) : null;
  const rows = (list, make) => (Array.isArray(list) ? list : []).slice(0, 80).filter(x => x && typeof x === "object").map(x => ({id:typeof x.id === "string" && /^[a-z0-9]{1,32}$/.test(x.id) ? x.id : uid(), ...make(x)}));
  d.attacks = rows(r.attacks, x => ({name:str(x.name, 80), ab:AB.includes(x.ab) ? x.ab : "str", prof:flag(x.prof, 1), bonus:clamp(num(x.bonus), -20, 40), dmg:str(x.dmg, 40).replace(/[^0-9dD+\-\s]/g, ""), dmgAb:flag(x.dmgAb, 1), dmgBonus:clamp(num(x.dmgBonus), -50, 100), type:str(x.type, 40), range:str(x.range, 40), note:str(x.note, 400), built:flag(x.built, 0)}));
  d.actions = rows(r.actions, x => { const max = clamp(num(x.max), 0, 99); return {name:str(x.name, 80), kind:has(DND_KINDS, x.kind) ? x.kind : "action", max, used:clamp(num(x.used), 0, max), rest:x.rest === "short" || x.rest === "long" ? x.rest : "", text:str(x.text, 2000), built:flag(x.built, 0)}; });
  d.spells = rows(r.spells, x => ({name:str(x.name, 80), level:clamp(num(x.level), 0, 9), prep:flag(x.prep, 1), atk:flag(x.atk, 0), save:AB.includes(x.save) ? x.save : "", dmg:str(x.dmg, 40).replace(/[^0-9dD+\-\s]/g, ""), text:str(x.text, 2000), built:flag(x.built, 0)}));
  return d;
}
const dndAc = t => t.dnd.ac !== null ? t.dnd.ac : 10 + tmod(t, "dex") + t.acAdj;
const dndSpeed = t => t.dnd.speed !== null ? t.dnd.speed : 30 + (pathAt(t, "ranger", 2) ? 10 : 0);
const dndSpellMod = t => t.dnd.spellAb ? tmod(t, t.dnd.spellAb) : 0;
function dndHit(t, x) {
  const m = tmod(t, x.ab), flat = (x.dmgAb ? m : 0) + x.dmgBonus, dice = x.dmg.replace(/\s+/g, "");
  return {hit:m + (x.prof ? prof(t.level) : 0) + x.bonus, dmg:dice ? `${dice}${flat ? (flat > 0 ? "+" : "") + flat : ""}` : ""};
}
/* то, что тренер может сделать в бою: для окна боя на столе */
function dndAttacks(t) {
  const out = [], d = t.dnd, sm = dndSpellMod(t), pb = prof(t.level);
  for (const x of d.attacks) { const c = dndHit(t, x); out.push({id:"a:" + x.id, name:x.name || "Атака", kind:"Атака", line:`атака ${sign(c.hit)}${c.dmg ? " · " + c.dmg : ""}${x.range ? " · " + x.range : ""}`}); }
  for (const x of d.spells.filter(s => s.prep)) out.push({id:"s:" + x.id, name:x.name || "Заклинание", kind:x.level ? `${x.level} круг` : "Заговор",
    line:[x.atk ? `атака ${sign(pb + sm)}` : "", x.save ? `Сл ${8 + pb + sm} ${ABRU[x.save]}` : "", x.dmg || ""].filter(Boolean).join(" · ") || "применить"});
  for (const x of d.actions.filter(a => a.kind !== "feature")) out.push({id:"f:" + x.id, name:x.name || DND_KINDS[x.kind], kind:DND_KINDS[x.kind], line:x.max ? `${x.max - x.used}/${x.max} · ${DND_REST[x.rest]}` : "применить"});
  return out;
}
function newTrainer() {
  return {id:uid(), name:"Новый тренер", level:1, base:{str:10,dex:10,con:10,int:10,wis:10,cha:10}, skills:{}, specs:["","","",""], specExtra:{}, path:"", resolve:"", partner:"", tactic:"", resist:"", lost:0, tempHp:0, hpAdj:0, acAdj:0, used:{}, money:0, inv:[], notes:"", bio:"", team:[], avatar:"", race:"", gender:"", age:"", region:"", background:"", feats:[], tags:"", saves:[], build:{}, history:[], languages:"", color:"", grants:[], conds:[], res:[], dnd:newDnd()};
}
function newMon(spId, level) {
  const s = DATA.species[spId], lvl = clamp(level || s.ml, 1, 20);
  return {id:uid(), sp:spId, minLvl:s.ml, nick:"", level:lvl, xp:XP[lvl-1], nature:"Hardy", abil:(s.ab.find(a => !a[1]) || s.ab[0] || [""])[0], base:[...s.a], imp:[0,0,0,0,0,0], baseHp:s.hp, baseCon:mod(s.a[2]), gains:Array(Math.max(0, lvl - s.ml)).fill(avgDie(s.hd)), evoHp:0, evoAsi:0, hpAdj:0, acAdj:0, lost:0, tempHp:0, status:"", skills:[...s.sk], saves:[...s.sv], moves:s.mv.start.slice(0,4).map(id => ({id, used:0})), item:"", notes:"", boxed:false, avatar:"", gender:"", shiny:false, bond:0, tera:"", feats:[], tags:"", items:[], extraAbils:[], types:[], size:"", hd:0, speed:"", senses:"", stabAdj:0, featPts:0, mega:"", dyn:"", megaTypes:[], fx:[]};
}
const safeImg = v => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : "";
const cleanFeats = list => list.filter(f => f && typeof f.name === "string").map(f => ({name:f.name.slice(0, 200), desc:typeof f.desc === "string" ? f.desc.slice(0, 20000) : ""}));
/* чужой JSON не доверяем: берём только известные поля нужного типа */
function clean(def, raw) {
  const out = {...def};
  if (!raw || typeof raw !== "object") return out;
  for (const k of Object.keys(def)) {
    const d = def[k], v = raw[k];
    if (v === undefined) continue;
    if (d === null) out[k] = v === null ? null : num(v);
    else if (Array.isArray(d)) out[k] = Array.isArray(v) ? v : d;
    else if (typeof d === "number") out[k] = num(v, d);
    else if (typeof d === "object") out[k] = v && typeof v === "object" ? v : d;
    else if (typeof d === typeof v) out[k] = v;
  }
  return out;
}
/* числа из чужого листа не должны подвешивать вкладку, а строки — раздувать страницу */
const within = (obj, limits) => { for (const [k, [a, b]] of Object.entries(limits)) obj[k] = clamp(num(obj[k]), a, b); };
const shorten = obj => { for (const k of Object.keys(obj)) if (typeof obj[k] === "string" && k !== "avatar") obj[k] = obj[k].slice(0, k === "notes" || k === "bio" ? 20000 : 300); };
const abil = v => clamp(num(v, 10), 1, 40);
/* Оригинальный тренер (ОТ): имя и пятизначный номер, как в играх. Пока покемон никуда не уходил,
   p.ot не записан и первым тренером считается нынешний */
function trainerNo(t) {
  let h = 2166136261;
  for (const c of String(t.id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return String((h >>> 0) % 100000).padStart(5, "0");
}
const otOf = (t, p) => p.ot || {n:String(t.name).slice(0, 60), no:trainerNo(t)};
const isOutsider = (t, p) => !!p.ot && p.ot.no !== trainerNo(t);

/* объявлено до загрузки сохранения: cleanTrainer вызывает это сразу при старте */
/* Ранг специализации (0–5) = сколько раз она взята. Выборы за уровни лежат в t.specs
   (1, 7, 18 уровни и Hobbyist), всё сверх них (подарок мастера, домашнее правило) — в t.specExtra */
const SPEC_MAX = 5;
/* состояния тренера (правила D&D 2024): отмечаются на карте, чтобы не забывать о них */
const TCOND = {blinded:"Ослеплён", charmed:"Очарован", deafened:"Оглох", frightened:"Испуган", grappled:"Схвачен", incapacitated:"Недееспособен", invisible:"Невидим", paralyzed:"Парализован", petrified:"Окаменел", poisoned:"Отравлен", prone:"Лежит", restrained:"Опутан", stunned:"Ошеломлён", unconscious:"Без сознания", exhaustion:"Истощение"};
const TCOND_INFO = {blinded:"Ничего не видите, проваливаете проверки, где нужно зрение. Атаки по вам с преимуществом, ваши атаки с помехой.", charmed:"Нельзя атаковать очаровавшего и вредить ему способностями. У него преимущество в общении с вами.", deafened:"Ничего не слышите, проваливаете проверки, где нужен слух.", frightened:"Помеха на проверки и атаки, пока виден источник страха. Нельзя добровольно приближаться к нему.", grappled:"Скорость 0. Проходит, если схватившего вывели из строя или вас оттащили за пределы его досягаемости.", incapacitated:"Нельзя совершать действия и реакции.", invisible:"Вас не видно без магии или особых чувств. Ваши атаки с преимуществом, атаки по вам с помехой.", paralyzed:"Недееспособны, не двигаетесь и не говорите. Проваливаете спасброски СИЛ и ЛОВ. Атаки по вам с преимуществом, вблизи это критические попадания.", petrified:"Превращены в камень: недееспособны, не двигаетесь, не замечаете мира. Сопротивление всему урону, иммунитет к яду и болезням.", poisoned:"Помеха на броски атаки и проверки характеристик.", prone:"Можете только ползти или встать, потратив половину скорости. Помеха на ваши атаки. Вблизи по вам атаки с преимуществом, издалека с помехой.", restrained:"Скорость 0. Атаки по вам с преимуществом, ваши с помехой. Помеха на спасброски ЛОВ.", stunned:"Недееспособны, не двигаетесь, говорите с трудом. Проваливаете спасброски СИЛ и ЛОВ. Атаки по вам с преимуществом.", unconscious:"Недееспособны, роняете всё, падаете. Проваливаете спасброски СИЛ и ЛОВ. Вблизи попадания по вам критические.", exhaustion:"Уровни накапливаются: 1 помеха на проверки, 2 скорость вдвое меньше, 3 помеха на атаки и спасброски, 4 максимум хитов вдвое меньше, 5 скорость 0, 6 смерть."};
const DMGTYPES = {acid:"Кислота", bludgeoning:"Дробящий", cold:"Холод", fire:"Огонь", force:"Силовое поле", lightning:"Электричество", necrotic:"Некротический", piercing:"Колющий", poison:"Яд", psychic:"Психический", radiant:"Излучение", slashing:"Рубящий", thunder:"Звук"};
const RESKIND = {r:["Сопротивление", "Урон этого типа уменьшается вдвое."], i:["Иммунитет", "Урон этого типа не проходит."], v:["Уязвимость", "Урон этого типа удваивается."]};
const slotOpen = (t, i) => i === 0 || (i === 1 && t.level >= 7) || (i === 2 && t.level >= 18) || (i === 3 && t.path === "hobbyist" && t.level >= 2);
const slotSpecs = t => t.specs.filter((s, i) => has(SPECS, s) && slotOpen(t, i));
const extraRank = (t, k) => clamp(num(t.specExtra?.[k]), 0, SPEC_MAX);
const cleanRanks = raw => Object.fromEntries(Object.keys(SPECS).map(k => [k, extraRank({specExtra:raw}, k)]).filter(([, n]) => n > 0));
function activeSpecs(t) {
  const out = slotSpecs(t);
  for (const k of Object.keys(SPECS)) {
    let rank = out.filter(s => s === k).length;
    for (let n = extraRank(t, k); n > 0 && rank < SPEC_MAX; n--, rank++) out.push(k);
  }
  return out;
}
const specRank = (t, k) => activeSpecs(t).filter(s => s === k).length;
const specAllowed = t => [0, 1, 2, 3].filter(i => slotOpen(t, i)).length;
/* слайдер: прибавка сначала занимает пустые выборы за уровни, убавка сначала снимает лишнее */
function setSpecRank(t, k, value) {
  if (!has(SPECS, k)) return;
  const want = clamp(num(value), 0, SPEC_MAX);
  const extra = Object.fromEntries(Object.keys(SPECS).map(s => [s, extraRank(t, s)]));
  let rank = specRank(t, k);
  for (; rank < want; rank++) {
    const free = [0, 1, 2, 3].find(i => slotOpen(t, i) && !has(SPECS, t.specs[i]) && (i < 3 || t.specs[0] !== k));
    free === undefined ? extra[k]++ : t.specs[free] = k;
  }
  for (; rank > want; rank--) {
    if (extra[k]) { extra[k]--; continue; }
    const i = [3, 2, 1, 0].find(i => slotOpen(t, i) && t.specs[i] === k);
    if (i !== undefined) t.specs[i] = "";
  }
  /* освободившийся выбор за уровень занимает один из лишних рангов, чтобы выборы не пустовали */
  for (const i of [0, 1, 2, 3]) {
    if (!slotOpen(t, i) || has(SPECS, t.specs[i])) continue;
    const s = Object.keys(extra).find(s => extra[s] > 0 && (i < 3 || t.specs[0] !== s));
    if (s) { t.specs[i] = s; extra[s]--; }
  }
  t.specExtra = Object.fromEntries(Object.entries(extra).filter(([, n]) => n > 0));
}
function cleanTrainer(raw) {
  const t = clean(newTrainer(), raw);
  t.id = /^[a-z0-9]{1,32}$/.test(t.id) ? t.id : uid();
  shorten(t);
  within(t, {money:[0, 1e9], lost:[0, 9999], tempHp:[0, 9999], hpAdj:[-9999, 9999], acAdj:[-999, 999]});
  t.inv = t.inv.slice(0, 500);
  t.conds = [...new Set((Array.isArray(raw?.conds) ? raw.conds : []).filter(k => typeof k === "string" && has(TCOND, k)))];
  t.res = (Array.isArray(raw?.res) ? raw.res : []).filter(r => r && has(DMGTYPES, r.k) && has(RESKIND, r.m)).map(r => ({k:r.k, m:r.m})).filter((r, i, a) => a.findIndex(x => x.k === r.k && x.m === r.m) === i).slice(0, 40);
  t.dnd = cleanDnd(raw?.dnd);
  t.team = t.team.slice(0, 80);
  t.feats = t.feats.slice(0, 100);
  t.level = clamp(t.level, 1, 20);
  t.specExtra = cleanRanks(t.specExtra);
  t.base = clean(newTrainer().base, t.base);
  AB.forEach(a => t.base[a] = abil(t.base[a]));
  t.inv = t.inv.map(i => clean({id:"", name:"", q:1}, i)).map(i => { shorten(i); i.q = clamp(i.q, 0, 99999); return i.id && !has(DATA.items, i.id) ? {...i, name:i.name || i.id, id:""} : i; });
  t.history = t.history.filter(h => h && typeof h === "object").slice(-25);
  t.grants = t.grants.filter(x => typeof x === "string" && x.length <= 24).slice(-80);
  t.avatar = safeImg(t.avatar);
  t.color = /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : "";
  t.feats = cleanFeats(t.feats);
  t.saves = t.saves.filter(a => AB.includes(a));
  const done = Array.isArray(raw?.trades) ? raw.trades.filter(c => typeof c === "string" && /^[A-Z0-9]{8}$/.test(c)).slice(-100) : [];
  if (done.length) t.trades = done;
  t.team = t.team.filter(m => m && has(DATA.species, m.sp)).map(m => {
    const p = clean(newMon(m.sp), m);
    p.id = /^[a-z0-9]{1,32}$/.test(p.id) ? p.id : uid();
    p.level = clamp(p.level, 1, 20);
    shorten(p);
    within(p, {minLvl:[1, 20], xp:[0, 1e7], lost:[0, 9999], tempHp:[0, 9999], hpAdj:[-9999, 9999], acAdj:[-999, 999], baseHp:[1, 9999], baseCon:[-10, 15],
      evoHp:[0, 999], evoAsi:[0, 200], featPts:[0, 200], bond:[-3, 3], hd:[0, 20], stabAdj:[-99, 99]});
    p.base = AB.map((_, i) => abil(p.base[i]));
    p.imp = AB.map((_, i) => clamp(num(p.imp[i]), -40, 40));
    p.gains = p.gains.slice(0, 20).map(g => clamp(num(g), 0, 99));
    p.fx = p.fx.filter(x => has(FX, x)).slice(0, 20);
    /* поля обмена есть только у тех, кто менял тренера: старые листы не меняются */
    if (m.ot && typeof m.ot.n === "string" && /^\d{5}$/.test(m.ot.no)) p.ot = {n:m.ot.n.slice(0, 60), no:m.ot.no};
    if (Number.isInteger(m.otBond)) p.otBond = clamp(m.otBond, -3, 3);
    p.moves = p.moves.filter(x => x && has(DATA.moves, x.id)).slice(0, 20).map(x => ({id:x.id, used:clamp(num(x.used), 0, 999)}));
    p.feats = p.feats.slice(0, 60);
    p.items = p.items.slice(0, 20);
    p.extraAbils = p.extraAbils.slice(0, 20);
    p.skills = p.skills.slice(0, 40);
    p.avatar = safeImg(p.avatar);
    p.feats = cleanFeats(p.feats);
    p.items = p.items.filter(i => has(DATA.items, i));
    if (has(DATA.items, p.item)) { p.items.push(p.item); p.item = ""; }
    p.extraAbils = p.extraAbils.filter(i => has(DATA.abilities, i));
    p.types = p.types.filter(x => has(TYPES, x)).slice(0, 2);
    p.skills = p.skills.filter(x => typeof x === "string");
    p.saves = p.saves.filter(x => AB.includes(x));
    if (!isMega(p)) p.mega = "";
    if (p.dyn !== "d" && p.dyn !== "g") p.dyn = "";
    p.dynT = p.dyn ? Math.max(0, Math.min(99, Math.floor(Number(p.dynT) || 0))) : 0;
    p.megaTypes = p.megaTypes.filter(x => has(TYPES, x)).slice(0, 2);
    return p;
  });
  return t;
}
/* Чтение сохранённого. Браузер (особенно на телефоне, пока вкладка просыпается) иногда не отдаёт localStorage в первые секунды,
   а повреждённый лист не должен стирать остальных: что не прочиталось, откладывается в запасной ключ, а не затирается. */
function loadStored() {
  let text = null;
  try { text = localStorage.getItem(KEY); } catch { return {ok:false, state:null, broken:""}; }
  if (text === null) return {ok:true, state:null, broken:""};
  let raw;
  try { raw = JSON.parse(text); } catch { return {ok:true, state:null, broken:text}; }
  if (!raw || !Array.isArray(raw.chars) || !raw.chars.length) return {ok:true, state:null, broken:""};
  const chars = []; let lost = 0;
  for (const c of raw.chars) { try { chars.push(cleanTrainer(c)); } catch { lost++; } }
  return {ok:true, state:chars.length ? {cur:raw.cur, chars} : null, broken:lost ? text : ""};
}
const keepBroken = text => { try { if (text) localStorage.setItem(KEY + "-broken", text); } catch {} };
let state, storageOk = true, needLoad = false;
{
  const r = loadStored();
  storageOk = r.ok; needLoad = !r.ok; keepBroken(r.broken);
  state = r.state;
}
if (!state) { const t = newTrainer(); state = {cur:t.id, chars:[t]}; }
const ui = {screen:"trainer", mon:null, edit:false, mobileList:false, search:"", section:"trainers", entry:"", q:"", type:"", kind:"", sort:"", desc:false, shiny:false, more:false, tray:false, tab:{}, slide:""};
let viewMode = false, onSave = () => {}, onTableSave = () => {};   /* viewMode: открыт чужой лист по ссылке, ничего не записываем */
/* Запоздалое чтение: хранилище заработало после старта страницы. Сохранённые тренеры дописываются к тем, что уже на экране. */
function adoptStored() {
  if (!needLoad) return false;
  const r = loadStored();
  if (!r.ok) return false;
  needLoad = false; storageOk = true; keepBroken(r.broken);
  if (r.state) {
    if (state.chars.every(c => isBlank(c))) state = r.state;
    else {
      for (const c of r.state.chars) if (!state.chars.some(x => x.id === c.id)) state.chars.push(c);
    }
  }
  return !!r.state;
}
const save = () => { if (viewMode) return; if (needLoad) { adoptStored(); if (needLoad) return; } try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch { storageOk = false; } onSave(); onTableSave(); };
const T = () => state.chars.find(c => c.id === state.cur) || state.chars[0];
const M = () => T().team.find(p => p.id === ui.mon);

/* ---------- расчёты тренера ---------- */
const pathAt = (t, path, lvl) => t.path === path && t.level >= lvl;
const score = (t, a) => {
  const bonus = activeSpecs(t).filter(s => SPECS[s][3] === a).length;
  return bonus ? Math.max(t.base[a], Math.min(20, t.base[a] + bonus)) : t.base[a];
};
const tmod = (t, a) => mod(score(t, a));
function skillRank(t, id) {
  let r = num(t.skills[id]);
  if (id === "animal handling") r = Math.max(r, 1);
  if (pathAt(t,"nurse",2) && id === "medicine") r = Math.max(r, 1);
  if (pathAt(t,"ranger",2) && (id === "nature" || id === "survival")) r = Math.max(r, 1);
  r += activeSpecs(t).filter(s => SPECS[s][2] === id).length;
  if (id === "animal handling" && (pathAt(t,"collector",2) || t.level >= 13)) r = 2;
  return Math.min(2, r);
}
function skillBonus(t, id, ab) {
  const r = skillRank(t, id), pb = prof(t.level);
  return tmod(t, ab) + (r ? r * pb : pathAt(t,"hobbyist",9) ? Math.floor(pb / 2) : 0);
}
const trainerMaxHp = t => t.dnd && t.dnd.hd ? Math.max(1, t.dnd.hd + tmod(t,"con") + (t.level - 1) * (Math.floor(t.dnd.hd / 2) + 1 + tmod(t,"con")) + t.level * t.dnd.hx + t.hpAdj) : Math.max(1, 6 + tmod(t,"con") + (t.level - 1) * (4 + tmod(t,"con")) + t.hpAdj + 2 * t.level * t.feats.filter(f => f.name === "Tough").length);
const maxSr = t => MAXSR[t.level-1] + (pathAt(t,"guru",2) ? 1 : 0);
function resources(t) {
  const L = t.level, pb = prof(L), die = L >= 15 ? "d10" : L >= 9 ? "d8" : "d6", one = a => Math.max(1, 1 + tmod(t,a));
  const r = [["hd", "Кости хитов тренера (d6)", L]];
  if (pathAt(t,"ace",5)) r.push(["battle", `Боевые кости (${die})`, one("dex")]);
  if (pathAt(t,"hobbyist",5)) r.push(["skill", `Кости навыков (${die})`, one("wis")]);
  if (pathAt(t,"researcher",2)) r.push(["research", "Подсказка исследователя", pb]);
  if (pathAt(t,"mentor",9)) r.push(["cheer", "Группа поддержки (короткий отдых)", 1]);
  if (pathAt(t,"collector",5)) r.push(["catch", "Поймать их всех", 1]);
  if (pathAt(t,"nurse",5)) r.push(["chef", `Лакомство (${L >= 15 ? "4d12+10" : L >= 9 ? "3d10+6" : "2d4+2"})`, pb]);
  if (pathAt(t,"grunt",2)) r.push(["shadow", "Очки тени", L]);
  if (pathAt(t,"tactician",2)) r.push(["tactic", "Очки тактики", L]);
  if (pathAt(t,"guru",15)) r.push(["spirit", "Дух", one("wis")]);
  if (L >= 13) r.push(["tracker", "Следопыт покемонов", pathAt(t,"collector",15) ? 2 : 1]);
  if (L >= 20) r.push(["master", "Мастер-тренер", 2]);
  return r;
}

/* ---------- расчёты покемона ---------- */
const sp = p => DATA.species[p.sp];
const typesOf = p => megaForm(p)?.t || (p.mega === "own" && p.megaTypes.length ? p.megaTypes : p.types.length ? p.types : sp(p).t);
const hdOf = p => p.hd || sp(p).hd;
const monName = p => p.nick || sp(p).n;
function monScore(t, p, i) {
  const n = NATURES[p.nature] || [];
  return p.base[i] + p.imp[i] + (n[0] === AB[i] ? 1 : 0) - (n[1] === AB[i] ? 1 : 0) + (pathAt(t,"ace",9) && t.tactic === AB[i] ? 1 : 0);
}
const monMod = (t, p, a) => mod(monScore(t, p, AB.indexOf(a)));
/* модификатор для атак, урона, спасбросков и Сл: в мега-форме удваивается */
const battleMod = (t, p, a) => monMod(t, p, a) * (isMega(p) ? 2 : 1);
function maxHp(t, p) {
  const con = monMod(t, p, "con"), lv = p.gains.length;
  return Math.max(1, p.baseHp + p.gains.reduce((a, b) => a + b, 0) + lv * con + (con - p.baseCon) * p.minLvl + p.evoHp + p.hpAdj + 2 * p.level * p.feats.filter(f => f.name === "Tough").length);
}
const curHp = (t, p) => Math.max(0, maxHp(t, p) - p.lost);
const typeMatches = (t, p) => typesOf(p).filter(type => activeSpecs(t).some(s => SPECS[s][1] === type));
function monSkill(t, p, id, ab) {
  const pb = prof(p.level);
  const base = monMod(t, p, ab) + (p.skills.includes(id) ? pb : pathAt(t,"hobbyist",9) ? Math.floor(pb / 2) : 0);
  return base + activeSpecs(t).filter(s => typesOf(p).includes(SPECS[s][1])).length;
}
/* variant: "z" — Z-Move (Сл +5, кости и MOVE ×2), "max" — Max-приём (MOVE ×2); кубики урона Max-приёма не меняются */
function moveCalc(t, p, id, variant = "") {
  const m = DATA.moves[id], pb = prof(p.level);
  const power = m.p.filter(a => AB.includes(a));
  const mm = power.length ? Math.max(...power.map(a => monMod(t, p, a))) : 0;
  const mine = typeMatches(t, p), bm = mm * (isMega(p) ? 2 : 1);
  const out = {m, atk:null, dc:null, dmg:null, stab:0};
  if (m.atk) out.atk = bm + pb + (pathAt(t,"ace",2) ? 1 : 0) + (pathAt(t,"typemaster",5) && mine.length ? 2 : 0);
  if (m.sv) out.dc = 8 + pb + bm + (variant === "z" ? 5 : 0);
  if (m.dice) {
    const tier = Object.keys(m.dice).map(Number).filter(l => l <= p.level).sort((a, b) => b - a)[0] ?? Math.min(...Object.keys(m.dice).map(Number));
    let dice = m.dice[tier];
    const md = String(m.mod ?? "");
    if (variant === "z") dice = String(dice).replace(/(\d+)d(\d+)/g, (_, n, s) => `${n * 2}d${s}`);
    let flat = 0;
    if (md.includes("MOVE")) flat += (m.kind === "healing" ? mm : bm) * (variant ? 2 : 1);
    if (md.includes("LEVEL")) flat += p.level;
    flat += num(md.split("+")[1]?.trim());
    if (typesOf(p).includes(m.t) || (pathAt(t,"typemaster",15) && mine.length)) {
      out.stab = Math.max(0, pb + p.stabAdj + (pathAt(t,"typemaster",2) ? Math.min(2, mine.length) : 0));
    }
    flat += out.stab + (pathAt(t,"ace",2) ? 1 : 0);
    out.dmg = dice + (flat ? " " + sign(flat) : "");
  }
  return out;
}
function defenses(t, p) {
  const out = {weak:[], resist:[], immune:[]};
  const extra = pathAt(t,"typemaster",9) && typeMatches(t, p).length ? t.resist : "";
  for (const [atk, [two, half, zero]] of Object.entries(CHART)) {
    let x = 1;
    for (const d of typesOf(p)) x *= zero.split(" ").includes(d) ? 0 : two.split(" ").includes(d) ? 2 : half.split(" ").includes(d) ? .5 : 1;
    if (atk === extra && x) x = x > 1 ? 1 : x * .5;
    if (x === 0) out.immune.push(atk); else if (x > 1) out.weak.push(atk); else if (x < 1) out.resist.push(atk);
  }
  return out;
}
function stages(id) {
  const up = (x, seen) => 1 + Math.max(0, ...DATA.evo.filter(e => e[1] === x && !seen.has(e[0])).map(e => up(e[0], new Set([...seen, x]))));
  const down = (x, seen) => 1 + Math.max(0, ...DATA.evo.filter(e => e[0] === x && !seen.has(e[1])).map(e => down(e[1], new Set([...seen, x]))));
  return Math.min(3, up(id, new Set()) + down(id, new Set()) - 1);
}
function asiInfo(p) {
  const per = {1:4, 2:3, 3:2}[stages(p.sp)];
  const earned = [4,8,12,16,20].filter(l => l > p.minLvl && l <= p.level).length * per + p.evoAsi;
  return {per, earned, free: earned - p.imp.reduce((a, b) => a + b, 0) - p.featPts};
}
/* на черты — не больше 2 очков за каждое повышение по уровню; очки за эволюцию на черты не идут */
const featLimit = p => 2 * [4,8,12,16,20].filter(l => l > p.minLvl && l <= p.level).length;
