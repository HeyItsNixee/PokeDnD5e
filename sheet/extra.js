/* ================= русские названия, база dnd.su, вид листа ================= */
const SITE_NAME = "PokéDnD";

/* ---------- названия: в сохранениях остаются английские ключи, переводится только показ ---------- */
const SPEC_RU = {pokefan:"Фанат покемонов", blackbelt:"Чёрный пояс", birdkeeper:"Птицевод", punk:"Панк", camper:"Турист", hiker:"Альпинист", bugmaniac:"Жуколов", mystic:"Мистик", worker:"Рабочий", kindler:"Поджигатель", swimmer:"Пловец", gardener:"Садовник", engineer:"Инженер", psychic:"Экстрасенс", skier:"Лыжник", dragontamer:"Укротитель драконов", delinquent:"Хулиган", actor:"Актёр"};
const PATH_RU = {ace:"Тренер-ас", hobbyist:"Любитель", mentor:"Наставник покемонов", researcher:"Исследователь", collector:"Коллекционер покемонов", nurse:"Медсестра", typemaster:"Мастер типа", commander:"Командир", grunt:"Рядовой", tactician:"Тактик", ranger:"Рейнджер", guru:"Гуру", breeder:"Заводчик покемонов"};
const FEATCAT_RU = {"General":"общая", "Origin":"происхождения", "Fighting Style":"боевой стиль", "Epic Boon":"эпический дар"};
const TFEAT_RU = {"Actor": "Актёр", "Alert": "Бдительный", "Archery": "Стрельба", "Athlete": "Атлет", "Blind Fighting": "Сражение вслепую", "Boon of Combat Prowess": "Дар боевой удали", "Boon of Dimensional Travel": "Дар межпространственного перемещения", "Boon of Energy Resistance": "Дар сопротивления энергии", "Boon of Fate": "Дар судьбы", "Boon of Fortitude": "Дар стойкости", "Boon of Irresistible Offense": "Дар неотразимого нападения", "Boon of Recovery": "Дар восстановления", "Boon of Skill": "Дар умелости", "Boon of Speed": "Дар скорости", "Boon of Spell Recall": "Дар восстановления заклинаний", "Boon of the Night Spirit": "Дар ночного духа", "Boon of Truesight": "Дар истинного зрения", "Charger": "Налётчик", "Chef": "Шеф-повар", "Crafter": "Мастеровой", "Crossbow Expert": "Эксперт по арбалетам", "Crusher": "Крушитель", "Defense": "Оборона", "Defensive Duelist": "Парирующий дуэлянт", "Dual Wielder": "Мастер боя двумя оружиями", "Dueling": "Дуэлянт", "Durable": "Стойкий", "Elemental Adept": "Стихийный адепт", "Fey-Touched": "Затронутый феями", "Grappler": "Борец", "Great Weapon Fighting": "Сражение большим оружием", "Great Weapon Master": "Мастер тяжёлого оружия", "Healer": "Лекарь", "Heavily Armored": "Знаток тяжёлых доспехов", "Heavy Armor Master": "Мастер тяжёлых доспехов", "Inspiring Leader": "Воодушевляющий лидер", "Interception": "Перехват", "Keen Mind": "Острый ум", "Lightly Armored": "Знаток лёгких доспехов", "Lucky": "Везучий", "Mage Slayer": "Убийца магов", "Magic Initiate": "Посвящённый в магию", "Martial Weapon Training": "Обученность воинскому оружию", "Medium Armor Master": "Мастер средних доспехов", "Moderately Armored": "Знаток средних доспехов", "Mounted Combatant": "Верховой боец", "Musician": "Музыкант", "Observant": "Внимательный", "Piercer": "Пронзатель", "Poisoner": "Отравитель", "Polearm Master": "Мастер древкового оружия", "Protection": "Защита", "Resilient": "Устойчивый", "Ritual Caster": "Ритуальный заклинатель", "Savage Attacker": "Неистово атакующий", "Sentinel": "Страж", "Shadow-Touched": "Затронутый тенью", "Sharpshooter": "Меткий стрелок", "Shield Master": "Мастер щита", "Skill Expert": "Эксперт в навыке", "Skilled": "Одарённый", "Skulker": "Проныра", "Slasher": "Рубака", "Speedy": "Быстрый", "Spell Sniper": "Меткий заклинатель", "Tavern Brawler": "Дебошир", "Telekinetic": "Телекинетик", "Telepathic": "Телепат", "Thrown Weapon Fighting": "Сражение метательным оружием", "Tough": "Крепкий", "Two-Weapon Fighting": "Сражение двумя оружиями", "Unarmed Fighting": "Сражение без оружия", "War Caster": "Боевой заклинатель", "Weapon Master": "Мастер оружия"};
const MFEAT_RU = {"Able-Bodied": "Крепкое здоровье", "AC Up": "Усиленная защита", "Ambidextrous": "Амбидекстр", "Combo Master": "Мастер комбо", "Extra Move": "Дополнительный приём", "Gifted": "Талантливый", "Hidden Ability": "Скрытая способность", "Melee Master": "Мастер ближнего боя", "Natural Mount": "Прирождённый скакун", "Power Sculpter": "Ваятель силы", "Ranged Master": "Мастер дальнего боя", "Terrain Adept": "Знаток местности", "Tireless": "Неутомимый", "Wrangler": "Укротитель", "Alert": "Бдительный", "Charger": "Налётчик", "Durable": "Стойкий", "Elemental Adept": "Стихийный адепт", "Observant": "Внимательный", "Resilient": "Устойчивый", "Savage Attacker": "Неистово атакующий", "Sentinel": "Страж", "Skill Expert": "Эксперт в навыке", "Skilled": "Одарённый", "Skulker": "Проныра", "Speedy": "Быстрый", "Tough": "Крепкий"};
const OFEAT_RU = {"A Different Bond":"Особая связь", "Me Mum Hits Me Harder":"Мамка бьёт сильнее", "No Place Like Home":"Нет места лучше дома", "Practiced Strikes":"Отработанные удары", "Bon Chance":"Счастливый случай", "My time to shine":"Мой звёздный час", "Body and Mind":"Тело и разум", "Many Talents":"Множество талантов"};

const SPEC_EN = {}, PATH_EN = {};
for (const [k, v] of Object.entries(SPECS)) { SPEC_EN[k] = v[0]; v[0] = SPEC_RU[k] || v[0]; }
for (const [k, v] of Object.entries(PATHS)) { PATH_EN[k] = v[0]; v[0] = PATH_RU[k] || v[0]; }
/* названия характеров не переводятся */
const natureName = k => k;
/* английское имя рядом с русским, как на dnd.su */
const enTag = (ru, en) => ru === en ? "" : ` <span class="orig">[${esc(en)}]</span>`;
function featRu(name, mon) {
  const own = map => Object.hasOwn(map, name) ? map[name] : "";
  if (mon) return own(MFEAT_RU) || name;
  return dndFind("feats", name)?.name || own(OFEAT_RU) || own(TFEAT_RU) || name;
}
/* игрок может вписать черту по-русски: храним всё равно английский ключ, чтобы работали правила */
function featKey(typed, mon) {
  const list = Object.keys(mon ? DATA.monFeats : DATA.trainerFeats), low = typed.toLowerCase();
  return list.find(n => n.toLowerCase() === low || featRu(n, mon).toLowerCase() === low) || typed;
}

/* ---------- база dnd.su: dndsu-2024.js или dndsu-2024.json (редакция 2024) рядом с index.html ---------- */
let DNDSU = null;
const dndNorm = s => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, "");
function useDndsu(raw) {
  if (!raw || raw.app !== "dnd-sheet-data") return false;
  const index = list => {
    const map = new Map();
    for (const r of Array.isArray(list) ? list : []) {
      if (!r || typeof r.name !== "string") continue;
      r.label = map.has(dndNorm(r.name)) ? `${r.name} (${r.source === "World of Warcraft" ? "Warcraft" : r.source})` : r.name;
      for (const k of [r.label, r.name, r.en]) { const key = dndNorm(k); if (key && !map.has(key)) map.set(key, r); }
    }
    return map;
  };
  DNDSU = {feats:index(raw.feats), races:index(raw.races), backgrounds:index(raw.backgrounds), items:index(raw.items)};
  return true;
}
const dndFind = (kind, name) => (DNDSU && dndNorm(name) && DNDSU[kind].get(dndNorm(name))) || null;
const dndNames = kind => DNDSU ? [...new Set([...DNDSU[kind].values()].map(r => r.name))].sort((a, b) => a.localeCompare(b, "ru")) : [];
const dndList = (kind, id) => `<datalist id="${id}">${dndNames(kind).map(n => `<option value="${esc(n)}">`).join("")}</datalist>`;
function dndText(rec) {
  const body = String(rec.text || "").split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>")}</p>`).join("");
  const link = /^https:\/\//.test(rec.url || "") ? `<a href="${esc(rec.url)}" target="_blank" rel="noopener">Открыть на dnd.su</a> · ` : "";
  return `<div class="dndsu">${body}<p class="tiny soft">${link}из базы dnd.su, редакция 2024${rec.source ? ` · ${esc(rec.source)}` : ""}</p></div>`;
}
function loadDndsu() {
  const viaScript = () => {
    const tag = document.createElement("script");
    tag.src = "dndsu-2024.js";
    tag.onload = () => { if (useDndsu(window.DNDSU_2024)) render(); };
    tag.onerror = () => tag.remove();
    document.head.appendChild(tag);
  };
  if (!/^https?:$/.test(location.protocol)) return viaScript();   // file:// не даёт читать JSON, а скрипт — даёт
  fetch("dndsu-2024.json").then(r => r.ok ? r.json() : null).then(raw => { if (useDndsu(raw)) render(); else viaScript(); }).catch(viaScript);
}

/* ---------- размер и шрифт текста ---------- */
const LOOK_KEY = "poke5e-sheet-look";
const look = {size:"l"};
try { const saved = JSON.parse(localStorage.getItem(LOOK_KEY)); if (["m","l","xl"].includes(saved?.size)) look.size = saved.size; } catch {}
function applyLook() {
  document.documentElement.dataset.size = look.size;
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch {}
}
applyLook();

/* ---------- цвет карточки: фон берётся из темы, обводка и акценты — выбранный игроком ---------- */
const CARD_COLORS = [["#c0392b","Красный"],["#d9711c","Оранжевый"],["#e0b100","Золотой"],["#3f8f3f","Зелёный"],["#12858a","Бирюзовый"],["#2563c9","Синий"],["#6c46c9","Фиолетовый"],["#c2347f","Розовый"],["#7a5238","Коричневый"],["#465162","Графит"]];
const isColor = c => /^#[0-9a-f]{6}$/i.test(c);
/* чёрный или белый текст поверх цвета — что читается лучше */
function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b > .25 ? "#1d1d1f" : "#ffffff";
}
const tintClass = t => isColor(t.color) ? " tinted" : "";
const tintStyle = t => isColor(t.color) ? ` style="--accent:${t.color};--bg:${t.color};--bg-text:${inkOn(t.color)}"` : "";
