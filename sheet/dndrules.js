/* ================= правила D&D 2024 для мастера создания персонажа =================
   Здесь только числа и названия механик, описания своими словами и без текстов с dnd.su.
   Подробные тексты (заклинания, умения) подключаются из отдельной базы, этот файл их не содержит. */
const DR_SKILLS_ALL = SKILLS.map(s => s[0]);
const dr = (n, die, saves, pick, skills, armor, shield, weap, cast, ab, subs, feats, asi, sublv) => ({n, die, saves, pick, skills: skills || DR_SKILLS_ALL, armor, shield, weap, cast, ab, subs, feats, asi: asi || [4, 8, 12, 16], sublv});
/* feats: «уровень Название;Название|уровень …» */
const drFeats = s => s.split("|").flatMap(p => { const [l, rest] = [p.slice(0, p.indexOf(" ")), p.slice(p.indexOf(" ") + 1)]; return rest.split(";").map(n => [Number(l), n.trim()]); });
const DR = {};
DR.classes = {
  barbarian: dr("Варвар", 12, ["str", "con"], 2, ["animal handling", "athletics", "intimidation", "nature", "perception", "survival"], 2, true, 2, null, "",
    ["Путь берсерка", "Путь дикого сердца", "Путь мирового древа", "Путь фанатика"],
    drFeats("1 Ярость;Защита без доспехов;Мастерство оружия|2 Безрассудная атака;Чувство опасности|3 Знание первобытных тайн|5 Дополнительная атака;Быстрое перемещение|7 Звериный инстинкт;Безудержный рывок|9 Жестокий критический удар|11 Неослабевающая ярость|15 Постоянная ярость|18 Несокрушимая мощь|20 Первозданный чемпион"), 0, [3, 6, 10, 14]),
  bard: dr("Бард", 8, ["dex", "cha"], 3, null, 1, false, 1, "full", "cha",
    ["Коллегия танца", "Коллегия очарования", "Коллегия знаний", "Коллегия доблести"],
    drFeats("1 Бардовское вдохновение;Использование заклинаний|2 Мастер на все руки;Знаток|5 Источник вдохновения|7 Контрчары|9 Знаток (ещё два навыка)|10 Магические тайны|18 Превосходное вдохновение|20 Слова созидания"), 0, [3, 6, 14]),
  cleric: dr("Жрец", 8, ["wis", "cha"], 2, ["history", "insight", "medicine", "persuasion", "religion"], 2, true, 1, "full", "wis",
    ["Домен жизни", "Домен света", "Домен обмана", "Домен войны"],
    drFeats("1 Использование заклинаний;Божественный порядок|2 Божественный канал;Божественная искра;Изгнание нежити|5 Кара нежити|7 Благословенные удары|10 Божественное вмешательство|14 Улучшенные благословенные удары|20 Великое божественное вмешательство"), 0, [3, 6, 17]),
  druid: dr("Друид", 8, ["int", "wis"], 2, ["arcana", "animal handling", "insight", "medicine", "nature", "perception", "religion", "survival"], 1, true, 1, "full", "wis",
    ["Круг земли", "Круг луны", "Круг моря", "Круг звёзд"],
    drFeats("1 Использование заклинаний;Друидический язык;Первобытный порядок|2 Дикий облик;Спутник дикой природы|5 Возрождение дикой природы|7 Стихийная ярость|15 Звериные заклинания|20 Архидруид"), 0, [3, 6, 10, 14]),
  fighter: dr("Воин", 10, ["str", "con"], 2, ["acrobatics", "animal handling", "athletics", "history", "insight", "intimidation", "persuasion", "perception", "survival"], 3, true, 2, null, "",
    ["Мастер боевых искусств", "Чемпион", "Мистический рыцарь", "Псионический воин"],
    drFeats("1 Боевой стиль;Второе дыхание;Мастерство оружия|2 Всплеск действий;Тактический ум|5 Дополнительная атака;Тактический сдвиг|9 Неукротимый;Мастер тактики|11 Две дополнительные атаки|13 Изученные атаки|17 Второй всплеск действий|20 Три дополнительные атаки"), [4, 6, 8, 12, 14, 16], [3, 7, 10, 15, 18]),
  monk: dr("Монах", 8, ["str", "dex"], 2, ["acrobatics", "athletics", "history", "insight", "religion", "stealth"], 0, false, 1, null, "wis",
    ["Воин милосердия", "Воин тени", "Воин стихий", "Воин открытой ладони"],
    drFeats("1 Боевые искусства;Защита без доспехов|2 Очки концентрации;Метаболизм;Неприкрытая скорость|3 Отражение атак|4 Замедление падения|5 Дополнительная атака;Ошеломляющий удар|6 Усиленные удары|7 Увёртливость|9 Акробатическое движение|10 Сосредоточенность;Самовосстановление|13 Отражение энергии|14 Дисциплинированность|15 Совершенный фокус|18 Превосходная защита|20 Тело и разум"), 0, [3, 6, 11, 17]),
  paladin: dr("Паладин", 10, ["wis", "cha"], 2, ["athletics", "insight", "intimidation", "medicine", "persuasion", "religion"], 3, true, 2, "half", "cha",
    ["Клятва преданности", "Клятва славы", "Клятва древних", "Клятва мщения"],
    drFeats("1 Возложение рук;Использование заклинаний;Мастерство оружия|2 Боевой стиль;Божественная кара паладина|3 Божественный канал|5 Дополнительная атака;Верный скакун|6 Аура защиты|9 Отвращение к врагам|10 Аура отваги|11 Сияющие удары|14 Очищающее касание|18 Расширение аур"), 0, [3, 7, 15, 20]),
  ranger: dr("Следопыт", 10, ["str", "dex"], 3, ["animal handling", "athletics", "insight", "investigation", "nature", "perception", "stealth", "survival"], 2, true, 2, "half", "wis",
    ["Повелитель зверей", "Странник фей", "Страж мрака", "Охотник"],
    drFeats("1 Использование заклинаний;Избранный враг;Мастерство оружия|2 Умелый исследователь;Боевой стиль|5 Дополнительная атака|6 Странствующий|9 Знаток|10 Охотничье чутьё|13 Родственная природа|14 Исчезновение|17 Точный охотник|18 Чувство зверя|20 Убийца врагов"), 0, [3, 7, 11, 15]),
  rogue: dr("Плут", 8, ["dex", "int"], 4, ["acrobatics", "athletics", "deception", "insight", "intimidation", "investigation", "perception", "persuasion", "sleight of hand", "stealth"], 1, false, 1, null, "",
    ["Мистический ловкач", "Убийца", "Клинок разума", "Вор"],
    drFeats("1 Скрытая атака;Воровской жаргон;Знаток;Мастерство оружия|2 Хитрое действие|3 Стальной глаз|5 Сверхъестественное уклонение|6 Знаток (ещё два навыка)|7 Увёртливость;Надёжный талант|11 Улучшенная надёжность|14 Слепое чутьё|15 Скользкий разум|18 Неуловимый|20 Удача"), [4, 8, 10, 12, 16], [3, 9, 13, 17]),
  sorcerer: dr("Чародей", 6, ["con", "cha"], 2, ["arcana", "deception", "insight", "intimidation", "persuasion", "religion"], 0, false, 1, "full", "cha",
    ["Аберрантный разум", "Заводная душа", "Драконья кровь", "Дикая магия"],
    drFeats("1 Использование заклинаний;Врождённая магия|2 Источник чародейства;Метамагия|5 Чародейское восстановление|7 Воплощение чародейства|20 Чародейское великолепие"), 0, [3, 6, 14, 18]),
  warlock: dr("Колдун", 8, ["wis", "cha"], 2, ["arcana", "deception", "history", "intimidation", "investigation", "nature", "religion"], 1, false, 1, "pact", "cha",
    ["Покровитель-архифея", "Покровитель-небожитель", "Покровитель-исчадие", "Великий древний"],
    drFeats("1 Магия договора;Таинственные воззвания|2 Магическая хитрость|9 Связь с покровителем|11 Тайный арканум 6 круга|13 Тайный арканум 7 круга|15 Тайный арканум 8 круга|17 Тайный арканум 9 круга|20 Мастер воззваний"), 0, [3, 6, 10, 14]),
  wizard: dr("Волшебник", 6, ["int", "wis"], 2, ["arcana", "history", "insight", "investigation", "medicine", "nature", "religion"], 0, false, 1, "full", "int",
    ["Школа ограждения", "Школа прорицания", "Школа воплощения", "Школа иллюзий"],
    drFeats("1 Использование заклинаний;Ритуальная магия;Восстановление магии|2 Учёный|5 Запоминание заклинания|18 Мастерство заклинаний|20 Подпись заклинаний"), 0, [3, 6, 10, 14]),
};
/* третьи заклинатели: подклассы Воина и Плута */
DR.third = {fighter: {sub: 2, ab: "int", n: "Мистический рыцарь"}, rogue: {sub: 0, ab: "int", n: "Мистический ловкач"}};
/* заговоры и подготовленные заклинания: индекс = уровень − 1 */
const drSeq = s => s.split(" ").map(Number);
DR.cantrips = {
  bard: drSeq("2 2 2 3 3 3 3 3 3 4 4 4 4 4 4 4 4 4 4 4"), cleric: drSeq("3 3 3 4 4 4 4 4 4 5 5 5 5 5 5 5 5 5 5 5"), druid: drSeq("2 2 2 3 3 3 3 3 3 4 4 4 4 4 4 4 4 4 4 4"),
  sorcerer: drSeq("4 4 4 5 5 5 5 5 5 6 6 6 6 6 6 6 6 6 6 6"), warlock: drSeq("2 2 2 3 3 3 3 3 3 4 4 4 4 4 4 4 4 4 4 4"), wizard: drSeq("3 3 3 4 4 4 4 4 4 5 5 5 5 5 5 5 5 5 5 5"),
  paladin: Array(20).fill(0), ranger: Array(20).fill(0)};
DR.prepared = {
  bard: drSeq("4 5 6 7 9 10 11 12 14 15 16 16 17 17 18 18 19 20 21 22"), cleric: drSeq("4 5 6 7 9 10 11 12 14 15 16 16 17 17 18 18 19 20 21 22"), druid: drSeq("4 5 6 7 9 10 11 12 14 15 16 16 17 17 18 18 19 20 21 22"),
  paladin: drSeq("2 3 4 5 6 6 7 7 9 9 10 10 11 11 12 12 14 14 15 15"), ranger: drSeq("2 3 4 5 6 6 7 7 9 9 10 10 11 11 12 12 14 14 15 15"), sorcerer: drSeq("2 4 6 7 9 10 11 12 14 15 16 16 17 17 18 18 19 20 21 22"),
  warlock: drSeq("2 3 4 5 6 7 8 9 10 10 11 11 12 12 13 13 14 14 15 15"), wizard: drSeq("4 5 6 7 9 10 11 12 14 15 16 16 17 18 19 21 22 23 24 25")};
DR.thirdPrepared = drSeq("0 0 3 4 4 4 5 6 6 7 8 8 9 10 10 11 11 11 12 13");
DR.fullSlots = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
DR.thirdIdx = [0, 0, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7];
const drNine = a => Array.from({length: 9}, (_, i) => a[i] || 0);
/* ячейки заклинаний: {slots:[9], pact:bool, top:высший круг} */
function drSlots(cls, sub, L) {
  const c = DR.classes[cls], third = DR.third[cls] && DR.classes[cls].subs[DR.third[cls].sub] === sub && L >= 3;
  if (c.cast === "pact") { const n = L === 1 ? 1 : L < 11 ? 2 : L < 17 ? 3 : 4, lv = Math.min(5, Math.ceil(L / 2)); const a = Array(9).fill(0); a[lv - 1] = n; return {slots: a, pact: true, top: lv}; }
  if (c.cast === "full") { const r = drNine(DR.fullSlots[L - 1]); return {slots: r, pact: false, top: r.filter(Boolean).length}; }
  if (c.cast === "half") { const r = drNine(DR.fullSlots[Math.ceil(L / 2) - 1]); return {slots: r, pact: false, top: r.filter(Boolean).length}; }
  if (third) { const i = DR.thirdIdx[L - 1]; const r = drNine(i ? DR.fullSlots[i - 1] : []); return {slots: r, pact: false, top: r.filter(Boolean).length}; }
  return {slots: Array(9).fill(0), pact: false, top: 0};
}
/* сколько заговоров и заклинаний нужно выбрать */
function drSpellCounts(cls, sub, L) {
  const c = DR.classes[cls], third = DR.third[cls] && c.subs[DR.third[cls].sub] === sub && L >= 3;
  if (c.cast) return {cantrips: DR.cantrips[cls][L - 1], prepared: DR.prepared[cls][L - 1], ab: c.ab};
  if (third) return {cantrips: L >= 10 ? 3 : 2, prepared: DR.thirdPrepared[L - 1], ab: DR.third[cls].ab};
  return {cantrips: 0, prepared: 0, ab: ""};
}
/* ресурсы класса, которые превращаются в строки «Действий» с отметками использований */
function drResources(cls, L, mod) {
  const pb = 2 + Math.floor((L - 1) / 4), out = [], r = (name, kind, max, rest, text) => out.push({name, kind, max, rest, text});
  const at = (a, l) => a.filter(x => x <= l).length;
  if (cls === "barbarian") r(`Ярость (+${L >= 16 ? 4 : L >= 9 ? 3 : 2} к урону)`, "bonus", [2, 2, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6][L - 1], "long", "Входите в ярость: сопротивление дробящему, колющему и рубящему урону, бонус к урону силой.");
  if (cls === "bard") r(`Бардовское вдохновение (d${L >= 15 ? 12 : L >= 10 ? 10 : L >= 5 ? 8 : 6})`, "bonus", Math.max(1, mod.cha), L >= 5 ? "short" : "long", "Дайте союзнику кость вдохновения.");
  if (cls === "cleric" && L >= 2) r("Божественный канал", "action", L >= 18 ? 4 : L >= 6 ? 3 : 2, "long", "Изгнание нежити, божественная искра, способности домена.");
  if (cls === "druid" && L >= 2) r("Дикий облик", "bonus", L >= 17 ? 4 : L >= 6 ? 3 : 2, "long", "Превращение в зверя; восстанавливается 1 использование на коротком отдыхе.");
  if (cls === "fighter") { r("Второе дыхание", "bonus", L >= 10 ? 4 : L >= 4 ? 3 : 2, "long", "Лечение 1d10 + уровень воина."); if (L >= 2) r("Всплеск действий", "free", L >= 17 ? 2 : 1, "short", "Одно дополнительное действие."); if (L >= 9) r("Неукротимый", "free", at([9, 13, 17], L), "long", "Перебросить проваленный спасбросок с бонусом."); }
  if (cls === "monk" && L >= 2) r("Очки концентрации", "free", L, "short", "Ци: град ударов, терпеливая защита, шаг ветра.");
  if (cls === "paladin") { r("Возложение рук (запас хитов)", "action", 5 * L, "long", "Лечите касанием: тратится запас хитов."); if (L >= 3) r("Божественный канал", "action", L >= 11 ? 3 : 2, "long", "Способности клятвы."); }
  if (cls === "ranger" && L >= 1) r("Избранный враг (Метка охотника)", "bonus", Math.min(6, 2 + Math.floor((L - 1) / 4) + (L >= 17 ? 1 : 0)), "long", "Метка охотника без траты ячейки.");
  if (cls === "rogue") r(`Скрытая атака (${Math.ceil(L / 2)}d6)`, "free", 1, "", "Раз в ход, если есть преимущество или союзник рядом с целью.");
  if (cls === "sorcerer" && L >= 2) r("Очки чародейства", "free", L, "long", "Метамагия и преобразование ячеек.");
  if (cls === "warlock") r("Тайный арканум", "action", at([11, 13, 15, 17], L), "long", "Заклинание 6–9 круга раз в долгий отдых.");
  if (cls === "wizard") r("Восстановление магии", "free", 1, "long", `Раз в день на коротком отдыхе вернуть ячейки суммой кругов до ${Math.ceil(L / 2)}.`);
  return out.filter(x => x.max > 0);
}
/* виды: скорость, размер, особенности (названия), добавки */
DR.species = {
  aasimar: {n: "Аасимар", speed: 30, size: "Средний", traits: ["Небесное сопротивление", "Тёмное зрение 60 фт.", "Целительные руки", "Носитель света", "Небесное откровение (с 3 уровня)"]},
  dragonborn: {n: "Драконорождённый", speed: 30, size: "Средний", traits: ["Драконье наследие", "Дыхательное оружие", "Сопротивление урону", "Тёмное зрение 60 фт.", "Драконий полёт (с 5 уровня)"]},
  dwarf: {n: "Дварф", speed: 30, size: "Средний", hx: 1, traits: ["Тёмное зрение 120 фт.", "Устойчивость к яду", "Дварфийская стойкость (+1 хит за уровень)", "Знание камня"]},
  elf: {n: "Эльф", speed: 30, size: "Средний", skill: ["insight", "perception", "survival"], traits: ["Тёмное зрение 60 фт.", "Чувства эльфа", "Наследие эльфов", "Происхождение фей", "Транс"]},
  gnome: {n: "Гном", speed: 30, size: "Маленький", traits: ["Тёмное зрение 60 фт.", "Гномья хитрость", "Наследие гномов"]},
  goliath: {n: "Голиаф", speed: 35, size: "Средний", traits: ["Происхождение великанов", "Крупное телосложение", "Могучее телосложение"]},
  halfling: {n: "Полурослик", speed: 30, size: "Маленький", traits: ["Храбрость", "Проворство полурослика", "Удачливый", "Природная скрытность"]},
  human: {n: "Человек", speed: 30, size: "Средний", skill: "any", feat: true, traits: ["Находчивость", "Умелый", "Универсальный (ещё одна черта происхождения)"]},
  orc: {n: "Орк", speed: 30, size: "Средний", traits: ["Прилив адреналина", "Тёмное зрение 120 фт.", "Неудержимая выносливость"]},
  tiefling: {n: "Тифлинг", speed: 30, size: "Средний", traits: ["Тёмное зрение 60 фт.", "Адское наследие", "Потусторонняя наследственность"]},
};
/* предыстории: три характеристики, черта происхождения, два навыка, инструмент */
DR.backgrounds = {
  acolyte: {n: "Послушник", ab: ["int", "wis", "cha"], feat: "Посвящённый в магию (жрец)", skills: ["insight", "religion"], tool: "каллиграфические принадлежности"},
  artisan: {n: "Ремесленник", ab: ["str", "dex", "int"], feat: "Мастеровой", skills: ["investigation", "persuasion"], tool: "инструменты ремесленника"},
  charlatan: {n: "Шарлатан", ab: ["dex", "con", "cha"], feat: "Умелец", skills: ["deception", "sleight of hand"], tool: "набор для подделки"},
  criminal: {n: "Преступник", ab: ["dex", "con", "int"], feat: "Бдительный", skills: ["sleight of hand", "stealth"], tool: "воровские инструменты"},
  entertainer: {n: "Артист", ab: ["str", "dex", "cha"], feat: "Музыкант", skills: ["acrobatics", "performance"], tool: "музыкальный инструмент"},
  farmer: {n: "Фермер", ab: ["str", "con", "wis"], feat: "Крепкий", skills: ["animal handling", "nature"], tool: "плотницкие инструменты"},
  guard: {n: "Стражник", ab: ["str", "int", "wis"], feat: "Бдительный", skills: ["athletics", "perception"], tool: "игровой набор"},
  guide: {n: "Проводник", ab: ["dex", "con", "wis"], feat: "Посвящённый в магию (друид)", skills: ["stealth", "survival"], tool: "инструменты картографа"},
  hermit: {n: "Отшельник", ab: ["con", "wis", "cha"], feat: "Целитель", skills: ["medicine", "religion"], tool: "набор травника"},
  merchant: {n: "Торговец", ab: ["con", "int", "cha"], feat: "Везунчик", skills: ["animal handling", "persuasion"], tool: "навигационные инструменты"},
  noble: {n: "Благородный", ab: ["str", "int", "cha"], feat: "Умелец", skills: ["history", "persuasion"], tool: "игровой набор"},
  sage: {n: "Мудрец", ab: ["con", "int", "wis"], feat: "Посвящённый в магию (волшебник)", skills: ["arcana", "history"], tool: "каллиграфические принадлежности"},
  sailor: {n: "Моряк", ab: ["str", "dex", "wis"], feat: "Трактирный драчун", skills: ["acrobatics", "perception"], tool: "навигационные инструменты"},
  scribe: {n: "Писарь", ab: ["dex", "int", "wis"], feat: "Умелец", skills: ["investigation", "perception"], tool: "каллиграфические принадлежности"},
  soldier: {n: "Солдат", ab: ["str", "dex", "con"], feat: "Свирепый атакующий", skills: ["athletics", "intimidation"], tool: "игровой набор"},
  wayfarer: {n: "Странник", ab: ["dex", "wis", "cha"], feat: "Везунчик", skills: ["insight", "stealth"], tool: "воровские инструменты"},
};
/* черты: h — характеристики, к которым даётся +1 (пусто — черта их не повышает) */
DR.origin = ["Бдительный", "Мастеровой", "Целитель", "Везунчик", "Посвящённый в магию (жрец)", "Посвящённый в магию (друид)", "Посвящённый в магию (волшебник)", "Музыкант", "Свирепый атакующий", "Умелец", "Трактирный драчун", "Крепкий"];
const drH = (n, h) => [n, h ? h.split(",") : []];
DR.general = Object.fromEntries([
  drH("Актёр", "cha"), drH("Атлет", "str,dex"), drH("Штурмовик", "str,dex"), drH("Эксперт по арбалетам", "dex"), drH("Дробитель", "str,con"), drH("Защитный дуэлянт", "dex"),
  drH("Боец с двумя оружиями", "str,dex"), drH("Выносливый", "con"), drH("Стихийный адепт", "int,wis,cha"), drH("Фейское прикосновение", "int,wis,cha"), drH("Борец", "str,dex"),
  drH("Мастер большого оружия", "str"), drH("Носитель тяжёлых доспехов", "str,con"), drH("Мастер тяжёлых доспехов", "str,con"), drH("Вдохновляющий лидер", "wis,cha"), drH("Острый ум", "int"),
  drH("Носитель лёгких доспехов", "str,dex"), drH("Убийца магов", "str,dex"), drH("Владение воинским оружием", "str,dex"), drH("Мастер средних доспехов", "str,dex"),
  drH("Носитель средних доспехов", "str,dex"), drH("Конный боец", "str,dex,con"), drH("Наблюдательный", "int,wis"), drH("Пронзатель", "str,dex"), drH("Отравитель", "dex,int"),
  drH("Мастер древкового оружия", "str,dex"), drH("Стойкий", "str,dex,con,int,wis,cha"), drH("Ритуалист", "int,wis,cha"), drH("Страж", "str,dex"), drH("Теневое прикосновение", "int,wis,cha"),
  drH("Меткий стрелок", "dex"), drH("Мастер щита", "str"), drH("Эксперт по навыкам", "str,dex,con,int,wis,cha"), drH("Скрытник", "dex"), drH("Рубака", "str,dex"), drH("Проворный", "dex,con"),
  drH("Снайпер заклинаний", "int,wis,cha"), drH("Телекинетик", "int,wis,cha"), drH("Телепат", "int,wis,cha"), drH("Боевой маг", "int,wis,cha"), drH("Мастер оружия", "str,dex"),
]);
DR.boons = ["Дар боевого мастерства", "Дар измерений", "Дар судьбы", "Дар неотразимого нападения", "Дар восстановления", "Дар мастерства", "Дар скорости", "Дар воспоминания заклинаний", "Дар ночного духа", "Дар истинного зрения"];
/* снаряжение */
DR.armors = {
  none: {n: "Без доспехов", base: 10, dex: 99, kind: 0}, padded: {n: "Стёганый", base: 11, dex: 99, kind: 1}, leather: {n: "Кожаный", base: 11, dex: 99, kind: 1}, studded: {n: "Проклёпанная кожа", base: 12, dex: 99, kind: 1},
  hide: {n: "Шкурный", base: 12, dex: 2, kind: 2}, chain_shirt: {n: "Кольчужная рубаха", base: 13, dex: 2, kind: 2}, scale: {n: "Чешуйчатый", base: 14, dex: 2, kind: 2},
  breastplate: {n: "Кираса", base: 14, dex: 2, kind: 2}, half_plate: {n: "Полулаты", base: 15, dex: 2, kind: 2}, ring: {n: "Кольчатый", base: 14, dex: 0, kind: 3},
  chain: {n: "Кольчуга", base: 16, dex: 0, kind: 3, str: 13}, splint: {n: "Пластинчатый", base: 17, dex: 0, kind: 3, str: 15}, plate: {n: "Латы", base: 18, dex: 0, kind: 3, str: 15},
};
/* оружие: d — кость, f — фехтовальное (СИЛ или ЛОВ), r — дальнобойное, m — воинское */
const drW = (n, d, type, f, r, m, range, note) => ({n, d, type, f: !!f, r: !!r, m: !!m, range: range || "", note: note || ""});
DR.weapons = {
  club: drW("Дубинка", "1d4", "дробящий"), dagger: drW("Кинжал", "1d4", "колющий", 1, 0, 0, "20/60 фт.", "лёгкое, метательное"), greatclub: drW("Палица", "1d8", "дробящий"), handaxe: drW("Ручной топор", "1d6", "рубящий", 0, 0, 0, "20/60 фт.", "лёгкое, метательное"),
  javelin: drW("Метательное копьё", "1d6", "колющий", 0, 0, 0, "30/120 фт."), light_hammer: drW("Лёгкий молот", "1d4", "дробящий", 0, 0, 0, "20/60 фт."), mace: drW("Булава", "1d6", "дробящий"), quarterstaff: drW("Боевой посох", "1d6", "дробящий", 0, 0, 0, "", "универсальное d8"),
  sickle: drW("Серп", "1d4", "рубящий"), spear: drW("Копьё", "1d6", "колющий", 0, 0, 0, "20/60 фт.", "универсальное d8"),
  dart: drW("Дротик", "1d4", "колющий", 1, 1, 0, "20/60 фт."), light_crossbow: drW("Лёгкий арбалет", "1d8", "колющий", 0, 1, 0, "80/320 фт."), shortbow: drW("Короткий лук", "1d6", "колющий", 0, 1, 0, "80/320 фт."), sling: drW("Праща", "1d4", "дробящий", 0, 1, 0, "30/120 фт."),
  battleaxe: drW("Боевой топор", "1d8", "рубящий", 0, 0, 1, "", "универсальное d10"), flail: drW("Цеп", "1d8", "дробящий", 0, 0, 1), glaive: drW("Глефа", "1d10", "рубящий", 0, 0, 1, "", "двуручное, досягаемость"),
  greataxe: drW("Секира", "1d12", "рубящий", 0, 0, 1, "", "двуручное"), greatsword: drW("Двуручный меч", "2d6", "рубящий", 0, 0, 1, "", "двуручное"), halberd: drW("Алебарда", "1d10", "рубящий", 0, 0, 1, "", "двуручное, досягаемость"),
  longsword: drW("Длинный меч", "1d8", "рубящий", 0, 0, 1, "", "универсальное d10"), maul: drW("Молот", "2d6", "дробящий", 0, 0, 1, "", "двуручное"), morningstar: drW("Моргенштерн", "1d8", "колющий", 0, 0, 1),
  pike: drW("Пика", "1d10", "колющий", 0, 0, 1, "", "двуручное, досягаемость"), rapier: drW("Рапира", "1d8", "колющий", 1, 0, 1), scimitar: drW("Скимитар", "1d6", "рубящий", 1, 0, 1, "", "лёгкое"),
  shortsword: drW("Короткий меч", "1d6", "колющий", 1, 0, 1, "", "лёгкое"), trident: drW("Трезубец", "1d8", "колющий", 0, 0, 1, "20/60 фт.", "универсальное d10"), warhammer: drW("Боевой молот", "1d8", "дробящий", 0, 0, 1, "", "универсальное d10"),
  war_pick: drW("Боевая кирка", "1d8", "колющий", 0, 0, 1), whip: drW("Кнут", "1d4", "рубящий", 1, 0, 1, "", "досягаемость"),
  hand_crossbow: drW("Ручной арбалет", "1d6", "колющий", 0, 1, 1, "30/120 фт."), heavy_crossbow: drW("Тяжёлый арбалет", "1d10", "колющий", 0, 1, 1, "100/400 фт.", "двуручное"), longbow: drW("Длинный лук", "1d8", "колющий", 0, 1, 1, "150/600 фт.", "двуручное"),
};
/* обычный набор для быстрого старта: вариант А из книги, упрощённо */
DR.kits = {
  barbarian: {armor: "none", shield: 0, weapons: ["greataxe", "handaxe"]}, bard: {armor: "leather", shield: 0, weapons: ["dagger", "dagger"]}, cleric: {armor: "chain_shirt", shield: 1, weapons: ["mace"]},
  druid: {armor: "leather", shield: 1, weapons: ["quarterstaff", "sickle"]}, fighter: {armor: "chain", shield: 0, weapons: ["greatsword", "javelin"]}, monk: {armor: "none", shield: 0, weapons: ["spear", "dagger"]},
  paladin: {armor: "chain", shield: 1, weapons: ["longsword", "javelin"]}, ranger: {armor: "studded", shield: 0, weapons: ["shortsword", "longbow"]}, rogue: {armor: "leather", shield: 0, weapons: ["shortsword", "dagger", "shortbow"]},
  sorcerer: {armor: "none", shield: 0, weapons: ["spear", "dagger"]}, warlock: {armor: "leather", shield: 0, weapons: ["sickle", "dagger"]}, wizard: {armor: "none", shield: 0, weapons: ["quarterstaff", "dagger"]},
};
DR.steps = ["Класс и уровень", "Происхождение", "Характеристики", "Навыки", "Рост по уровням", "Снаряжение", "Заклинания", "Итог"];
DR.pointCost = {8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9};
DR.std = [15, 14, 13, 12, 10, 8];

/* ---------- черновик мастера: всё, что хранится в t.dnd.bld ---------- */
function cleanBuild(r) {
  r = r && typeof r === "object" ? r : {};
  const str = (v, n) => typeof v === "string" ? v.slice(0, n) : "";
  const pickKey = (v, o) => typeof v === "string" && Object.prototype.hasOwnProperty.call(o, v) ? v : "";
  const pair = v => [0, 1].map(i => Array.isArray(v) && AB.includes(v[i]) ? v[i] : "");
  const ids = (v, n) => [...new Set((Array.isArray(v) ? v : []).filter(x => DR_SKILLS_ALL.includes(x)))].slice(0, n);
  const b = {step: Math.min(7, Math.max(0, Math.floor(Number(r.step)) || 0)), adv: r.adv ? 1 : 0, cls: pickKey(r.cls, DR.classes), sub: str(r.sub, 60), lvl: Math.min(20, Math.max(1, Math.floor(Number(r.lvl)) || 1)),
    sp: pickKey(r.sp, DR.species), bg: pickKey(r.bg, DR.backgrounds), bgm: r.bgm === "111" ? "111" : "21", bga: pair(r.bga),
    method: ["std", "buy", "roll", "manual"].includes(r.method) ? r.method : "std", pool: (Array.isArray(r.pool) ? r.pool : []).slice(0, 6).map(n => Math.min(18, Math.max(3, Math.floor(Number(n)) || 8))),
    as: {}, sc: {}, sk: ids(r.sk, 18), ex: ids(r.ex, 18), xs: ids(r.xs, 1), sf: ids(r.sf, 3), xf: DR.origin.includes(r.xf) ? r.xf : "", lv: {},
    armor: pickKey(r.armor, DR.armors) || "none", shield: r.shield ? 1 : 0, weap: (Array.isArray(r.weap) ? r.weap : []).filter(w => Object.prototype.hasOwnProperty.call(DR.weapons, w)).slice(0, 8), spl: []};
  for (const a of AB) {
    const i = Math.floor(Number(r.as && r.as[a])); b.as[a] = Number.isInteger(i) && i >= 0 && i < 6 ? i : -1;
    b.sc[a] = Math.min(20, Math.max(1, Math.floor(Number(r.sc && r.sc[a])) || 8));
  }
  for (const L of [4, 6, 8, 10, 12, 14, 16, 19]) {
    const x = r.lv && r.lv[L]; if (!x || typeof x !== "object") continue;
    b.lv[L] = {k: ["asi", "feat", "boon"].includes(x.k) ? x.k : "asi", a: pair(x.a), f: str(x.f, 60), fa: AB.includes(x.fa) ? x.fa : ""};
  }
  b.spl = (Array.isArray(r.spl) ? r.spl : []).slice(0, 60).filter(x => x && typeof x === "object" && str(x.n, 60).trim()).map(x => ({n: str(x.n, 60), l: Math.min(9, Math.max(0, Math.floor(Number(x.l)) || 0))}));
  return b;
}
