/* ---------- мега-эволюция: формы и типы мега-эволюций ----------
   строка: вид(ы)|номер-форма|типы|название. Картинки лежат отдельно в img/mega/ (их скачивает deploy/fetch-mega.py). */
const MEGAS = {};
`venusaur|003-m|grass poison|Mega Venusaur
charizard|006-mx|fire dragon|Mega Charizard X
charizard|006-my|fire flying|Mega Charizard Y
blastoise|009-m|water|Mega Blastoise
beedrill|015-m|bug poison|Mega Beedrill
pidgeot|018-m|normal flying|Mega Pidgeot
raichu|026-mx|electric|Mega Raichu X
raichu|026-my|electric|Mega Raichu Y
clefable|036-m|fairy flying|Mega Clefable
alakazam|065-m|psychic|Mega Alakazam
victreebel|071-m|grass poison|Mega Victreebel
slowbro|080-m|water psychic|Mega Slowbro
gengar|094-m|ghost poison|Mega Gengar
kangaskhan|115-m|normal|Mega Kangaskhan
starmie|121-m|water psychic|Mega Starmie
pinsir|127-m|bug flying|Mega Pinsir
gyarados|130-m|water dark|Mega Gyarados
aerodactyl|142-m|rock flying|Mega Aerodactyl
dragonite|149-m|dragon flying|Mega Dragonite
mewtwo|150-mx|psychic fighting|Mega Mewtwo X
mewtwo|150-my|psychic|Mega Mewtwo Y
meganium|154-m|grass fairy|Mega Meganium
feraligatr|160-m|water dragon|Mega Feraligatr
ampharos|181-m|electric dragon|Mega Ampharos
steelix|208-m|steel ground|Mega Steelix
scizor|212-m|bug steel|Mega Scizor
heracross|214-m|bug fighting|Mega Heracross
skarmory|227-m|steel flying|Mega Skarmory
houndoom|229-m|dark fire|Mega Houndoom
tyranitar|248-m|rock dark|Mega Tyranitar
sceptile|254-m|grass dragon|Mega Sceptile
blaziken|257-m|fire fighting|Mega Blaziken
swampert|260-m|water ground|Mega Swampert
gardevoir|282-m|psychic fairy|Mega Gardevoir
sableye|302-m|dark ghost|Mega Sableye
mawile|303-m|steel fairy|Mega Mawile
aggron|306-m|steel|Mega Aggron
medicham|308-m|fighting psychic|Mega Medicham
manectric|310-m|electric|Mega Manectric
sharpedo|319-m|water dark|Mega Sharpedo
camerupt|323-m|fire ground|Mega Camerupt
altaria|334-m|dragon fairy|Mega Altaria
banette|354-m|ghost|Mega Banette
chimecho|358-m|psychic steel|Mega Chimecho
absol|359-m|dark|Mega Absol
absol|359-mz|dark ghost|Mega Absol Z
glalie|362-m|ice|Mega Glalie
salamence|373-m|dragon flying|Mega Salamence
metagross|376-m|steel psychic|Mega Metagross
latias|380-m|dragon psychic|Mega Latias
latios|381-m|dragon psychic|Mega Latios
rayquaza|384-m|dragon flying|Mega Rayquaza
staraptor|398-m|fighting flying|Mega Staraptor
lopunny|428-m|normal fighting|Mega Lopunny
garchomp|445-m|dragon ground|Mega Garchomp
garchomp|445-mz|dragon|Mega Garchomp Z
lucario|448-m|fighting steel|Mega Lucario
lucario|448-mz|fighting steel|Mega Lucario Z
abomasnow|460-m|grass ice|Mega Abomasnow
gallade|475-m|psychic fighting|Mega Gallade
froslass|478-m|ice ghost|Mega Froslass
heatran|485-m|fire steel|Mega Heatran
darkrai|491-m|dark|Mega Darkrai
emboar|500-m|fire fighting|Mega Emboar
excadrill|530-m|ground steel|Mega Excadrill
audino|531-m|normal fairy|Mega Audino
scolipede|545-m|bug poison|Mega Scolipede
scrafty|560-m|fighting dark|Mega Scrafty
eelektross|604-m|electric|Mega Eelektross
chandelure|609-m|fire ghost|Mega Chandelure
golurk|623-m|ground ghost|Mega Golurk
chesnaught|652-m|grass fighting|Mega Chesnaught
delphox|655-m|fire psychic|Mega Delphox
greninja|658-m|water dark|Mega Greninja
pyroar|668-m|fire normal|Mega Pyroar
floette-eternal|670-m|fairy|Mega Floette
meowstic-m,meowstic-f|678-m|psychic|Mega Meowstic
malamar|687-m|dark psychic|Mega Malamar
barbaracle|689-m|rock fighting|Mega Barbaracle
dragalge|691-m|poison dragon|Mega Dragalge
hawlucha|701-m|fighting flying|Mega Hawlucha
zygarde-10-forme,zygarde-50-forme,zygarde-complete-forme|718-m|dragon ground|Mega Zygarde
diancie|719-m|rock fairy|Mega Diancie
crabominable|740-m|fighting ice|Mega Crabominable
golisopod|768-m|bug steel|Mega Golisopod
drampa|780-m|normal dragon|Mega Drampa
magearna|801-m|steel fairy|Mega Magearna
magearna|801-mo|steel fairy|Mega Magearna (Original Color)
zeraora|807-m|electric|Mega Zeraora
falinks|870-m|fighting|Mega Falinks
scovillain|952-m|grass fire|Mega Scovillain
glimmora|970-m|rock poison|Mega Glimmora
tatsugiri|978-m|dragon water|Mega Tatsugiri (Curly)
tatsugiri|978-md|dragon water|Mega Tatsugiri (Droopy)
tatsugiri|978-ms|dragon water|Mega Tatsugiri (Stretchy)
baxcalibur|998-m|dragon ice|Mega Baxcalibur`.split("\n").forEach(line => {
  const [species, file, types, name] = line.split("|");
  species.split(",").forEach(id => (MEGAS[id] ||= []).push({k:file.split("-")[1], f:file, t:types.split(" "), n:name}));
});

const megaForm = p => Object.prototype.hasOwnProperty.call(MEGAS, p.sp) ? MEGAS[p.sp].find(f => f.k === p.mega) : undefined;
const isMega = p => p.mega === "own" || !!megaForm(p);
const isFinalStage = p => !DATA.evo.some(e => e[0] === p.sp);
const canShowMega = p => isMega(p) || isFinalStage(p) || Object.prototype.hasOwnProperty.call(MEGAS, p.sp);
const hasKeyStone = t => t.inv.some(i => i.id === "key-stone" && i.q > 0);
const megaChecks = (t, p) => [
  ["Последняя стадия эволюции", isFinalStage(p)],
  ["Уровень покемона 10 или выше", p.level >= 10],
  ["Покемон держит Megalite Stone", p.items.includes("megalite-stone")],
  ["У тренера есть Key Stone", hasKeyStone(t)],
  ["Заряд Key Stone не потрачен", !t.used.keystone],
  ["Заряд Megalite Stone не потрачен", !t.used["mega-" + p.id]],
  ["Покемон не превращался с долгого отдыха (Z-Move, Dynamax)", !t.used["z-" + p.id] && !t.used["dyn-" + p.id]],
  ["Покемон в сознании", curHp(t, p) > 0],
];
const megaReady = (t, p) => megaChecks(t, p).every(c => c[1]);
/* без Megalite Stone у покемона или Key Stone у тренера форма не держится */
const megaStones = (t, p) => p.items.includes("megalite-stone") && hasKeyStone(t);

/* картинка мега-формы есть, только если её скачали на сервер; иначе остаётся обычная с подсветкой */
const megaPics = {};
function megaPic(file) {
  const src = `img/mega/${file}.png`;
  if (!megaPics[file]) {
    megaPics[file] = "wait";
    const img = new Image();
    img.onload = () => { megaPics[file] = "ok"; render(); fillMegaDialog(); };
    img.onerror = () => { megaPics[file] = "no"; render(); };
    img.src = src;
  }
  return megaPics[file] === "ok" ? src : "";
}
function fillMegaDialog() {
  document.querySelectorAll("#dlg [data-megapic]").forEach(el => {
    if (megaPics[el.dataset.megapic] === "ok" && !el.firstElementChild) el.innerHTML = `<img src="img/mega/${esc(el.dataset.megapic)}.png" alt="">`;
  });
}
/* значок мега-эволюции: img/mega/symbol.png (его скачивает deploy/fetch-mega.py), а пока файла нет — спрайт Key Stone из репозитория */
function megaBadge(p) {
  if (!isMega(p)) return "";
  const own = megaPic("symbol");
  return ` <img class="megabadge${own ? "" : " stone"}" src="${own || png(DATA.items["key-stone"][4])}" alt="МЕГА" title="Мега-эволюция">`;
}
function megaInfo(t, p) {
  if (!isMega(p)) return "";
  const f = megaForm(p);
  return `<div class="megainfo"><b>${esc(f ? f.n : "Мега-форма (своя)")}</b>
    <div class="tiny">КД +2. Модификаторы характеристик удвоены для атак, урона, спасбросков и их сложности.</div>
    <div class="tiny soft">Спадает в конце боя (вне боя через 10 минут), при потере сознания, без Key Stone или Megalite Stone.</div></div>`;
}
function megaCredit(p) {
  if (p.dyn === "g") return gmaxPic(gmaxFileOf(p.sp)) ? '<div class="tiny soft">Картинка: Serebii.net · © Nintendo</div>' : "";
  const f = isMega(p) && megaForm(p);
  if (!f) return "";
  return megaPics[f.f] === "ok" ? '<div class="tiny soft">Картинка: Serebii.net · © Nintendo</div>'
    : megaPics[f.f] === "no" ? '<div class="tiny soft">Картинка этой мега-формы не загружена на сайт.</div>' : "";
}
function megaDialog() {
  const t = T(), p = M(), checks = megaChecks(t, p), ready = megaReady(t, p), lock = ready ? "" : " disabled";
  const forms = MEGAS[p.sp] || [];
  forms.forEach(f => megaPic(f.f));
  const now = typesOf(p), list = Object.entries(TYPES).map(([k, v]) => [k, v[0]]);
  dialog("Мега-эволюция: " + esc(monName(p)), `<ul class="megachecks">${checks.map(([label, ok]) => `<li class="${ok ? "yes" : "no"}">${ok ? "✓" : "✗"} ${label}</li>`).join("")}</ul>
    ${ready ? "" : '<p class="small warn">Мега-эволюция недоступна: выполните условия, отмеченные крестиком.</p>'}
    ${forms.length ? `<div class="megaforms">${forms.map(f => `<button class="megaform" data-act="megago" data-arg="${f.k}"${lock}><span class="shot" data-megapic="${f.f}"></span><b>${esc(f.n)}</b>${types(f.t)}</button>`).join("")}</div>` : '<p class="small">Канонической мега-формы у этого вида нет.</p>'}
    <details ${forms.length ? "" : "open"}><summary>Своя форма (по договорённости с мастером)</summary>
      <div class="row"><label>Тип 1 <select id="mega1">${opts(list, now[0])}</select></label><label>Тип 2 <select id="mega2">${opts([["", "—"], ...list], now[1] || "")}</select></label></div>
      <p><button class="btn mega" data-act="megago" data-arg="own"${lock}>Эволюционировать в свою форму</button></p></details>
    <p class="tiny soft">Тратится по одному заряду Key Stone и Megalite Stone, оба восстанавливаются на рассвете (в листе: долгий отдых команды).</p>`);
  fillMegaDialog();
}
/* превращение в мега-форму: общее для листа и стола. types — типы своей формы (k === "own") */
function megaApply(t, p, k, types = []) {
  if (!megaReady(t, p)) return false;
  if (k === "own") p.megaTypes = [...new Set(types.filter(x => has(TYPES, x)))].slice(0, 2);
  p.mega = k;
  if (!isMega(p)) { p.mega = ""; return false; }
  t.used.keystone = 1;
  t.used["mega-" + p.id] = 1;
  return true;
}
const megaActions = {
  mega: () => megaDialog(),
  megago: k => {
    const t = T(), p = M();
    if (!megaReady(t, p)) return megaDialog();
    if (!megaApply(t, p, k, k === "own" ? [$("#mega1").value, $("#mega2").value] : [])) return;
    ui.burst = p.id;
    ui.tab.p = "main";
    setTimeout(() => { ui.burst = null; document.querySelector(".art.burst")?.classList.remove("burst"); }, 1500);
    dlg.close();
    commit();
    $("#body")?.scrollTo({top:0});
  },
  megaend: () => { M().mega = ""; commit(); },
};
/* форма спадает сама, когда покемон потерял сознание или сменил вид */
const settleMegas = () => state.chars.forEach(t => t.team.forEach(p => {
  if (p.mega && (!isMega(p) || curHp(t, p) <= 0 || !megaStones(t, p))) p.mega = "";
  /* Dynamax кончается без временных хитов, без сознания и если Dynamax Band потерян */
  if (p.dyn && (!isDyn(p) || curHp(t, p) <= 0 || p.tempHp <= 0 || !hasGear(t, "dynamax-band"))) p.dyn = "";
}));

/* ---------- Z-Move и Dynamax/Gigantamax ----------
   Правила (Pokémon Transformations): покемон превращается один раз за долгий отдых, а тренер вызывает каждый вид
   превращения тоже раз за отдых. Заряды лежат в t.used: ringz (Z-Ring), ringd (Dynamax Band), z-<id> и dyn-<id> (покемон).
   Z-Move не расходует состояние листа: он разовый и применяется за столом кнопкой «Z» у приёма.
   Dynamax держится в p.dyn ("d" — Dynamax, "g" — Gigantamax: в книге его нет, по правилам он такой же), пока не кончатся
   временные хиты, не закончится бой или мастер не снимет. Max-приёмы в книге не описаны: их правила (без промаха, MOVE ×2,
   добавка по типу) придуманы для нашего стола и собраны ниже, чтобы их было легко поправить. */
const Z_CRYSTALS = {normalium:"normal", fightinium:"fighting", flyinium:"flying", poisonium:"poison", groundium:"ground", rockium:"rock", buginium:"bug", ghostium:"ghost", steelium:"steel",
  firium:"fire", waterium:"water", grassium:"grass", electrium:"electric", psychium:"psychic", icium:"ice", dragonium:"dragon", darkinium:"dark", fairium:"fairy"};
const zTypeOf = id => Object.prototype.hasOwnProperty.call(Z_CRYSTALS, String(id).toLowerCase().replace(/-z$/, "")) ? Z_CRYSTALS[String(id).toLowerCase().replace(/-z$/, "")] : "";
const heldZTypes = p => [...new Set(p.items.map(zTypeOf).filter(Boolean))];
const hasGear = (t, id) => t.inv.some(i => i.id === id && i.q > 0);
const isDyn = p => p.dyn === "d" || p.dyn === "g";
const transUsed = (t, p) => !!(t.used["mega-" + p.id] || t.used["z-" + p.id] || t.used["dyn-" + p.id]);
const zChecks = (t, p, id) => [
  ["Уровень покемона 6 или выше", p.level >= 6],
  ["Покемон держит Z-Crystal", heldZTypes(p).length > 0],
  ["Тип кристалла совпадает с типом приёма", !!DATA.moves[id] && heldZTypes(p).includes(DATA.moves[id].t)],
  ["У тренера есть Z-Ring", hasGear(t, "z-ring")],
  ["Заряд Z-Ring не потрачен", !t.used.ringz],
  ["Заряд Z-Crystal не потрачен", !t.used["z-" + p.id]],
  ["Покемон не превращался с долгого отдыха", !transUsed(t, p)],
  ["Покемон не в мега-форме и не в Dynamax", !isMega(p) && !isDyn(p)],
  ["Покемон в сознании", curHp(t, p) > 0],
];
const zWhy = (t, p, id) => (zChecks(t, p, id).find(c => !c[1]) || [""])[0];
const dynChecks = (t, p) => [
  ["Уровень покемона 10 или выше", p.level >= 10],
  ["У тренера есть Dynamax Band", hasGear(t, "dynamax-band")],
  ["Заряд Dynamax Band не потрачен", !t.used.ringd],
  ["Покемон не превращался с долгого отдыха", !transUsed(t, p)],
  ["Покемон не в мега-форме", !isMega(p)],
  ["Покемон в сознании", curHp(t, p) > 0],
];
const dynReady = (t, p) => dynChecks(t, p).every(c => c[1]);
const dynLeft = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "ход" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "хода" : "ходов"}`;
const dynBadge = p => isDyn(p) ? ` <span class="dynbadge" title="${p.dyn === "g" ? "Gigantamax" : "Dynamax"}: Gargantuan, временные хиты, урон дважды${p.dynT ? `. Осталось: ${dynLeft(p.dynT)}` : ""}">${p.dyn === "g" ? "G-MAX" : "DYNAMAX"}${p.dynT ? ` · ${p.dynT}` : ""}</span>` : "";
/* Max-приёмы: имена по типу приёма; урон — только у приёмов с уроном, остальные становятся Max Guard */
const MAX_NAMES = {normal:"Max Strike", fighting:"Max Knuckle", flying:"Max Airstream", poison:"Max Ooze", ground:"Max Quake", rock:"Max Rockfall", bug:"Max Flutterby", ghost:"Max Phantasm", steel:"Max Steelspike",
  fire:"Max Flare", water:"Max Geyser", grass:"Max Overgrowth", electric:"Max Lightning", psychic:"Max Mindstorm", ice:"Max Hailstorm", dragon:"Max Wyrmwind", dark:"Max Darkness", fairy:"Max Starfall"};
const MAX_RIDER = {
  normal:"цель: скорость −10 фт. до конца её следующего хода", fighting:"союзники в 30 фт.: +1 к урону до конца следующего раунда",
  flying:"союзники в 30 фт.: скорость +10 фт. до конца следующего раунда", poison:"союзники в 30 фт.: +1 к атакам до конца следующего раунда",
  ground:"союзники в 30 фт.: +1 к спасброскам до конца следующего раунда", rock:"песчаная буря до конца следующего раунда", bug:"цель: Сл её приёмов −1 до конца следующего раунда",
  ghost:"цель: КД −1 до конца следующего раунда", steel:"союзники в 30 фт.: КД +1 до конца следующего раунда", fire:"яркое солнце до конца следующего раунда", water:"дождь до конца следующего раунда",
  grass:"травяное поле до конца следующего раунда", electric:"электрическое поле до конца следующего раунда", psychic:"психическое поле до конца следующего раунда", ice:"град до конца следующего раунда",
  dragon:"цель: урон −1 до конца следующего раунда", dark:"цель: спасброски −1 до конца следующего раунда", fairy:"туманное поле до конца следующего раунда"};
/* Z-Move: у каждого типа свой общий Z-приём; у приёмов без урона остаётся имя «Z-…» */
const Z_NAMES = {normal:"Breakneck Blitz", fighting:"All-Out Pummeling", flying:"Supersonic Skystrike", poison:"Acid Downpour", ground:"Tectonic Rage", rock:"Continental Crush", bug:"Savage Spin-Out", ghost:"Never-Ending Nightmare",
  steel:"Corkscrew Crash", fire:"Inferno Overdrive", water:"Hydro Vortex", grass:"Bloom Doom", electric:"Gigavolt Havoc", psychic:"Shattered Psyche", ice:"Subzero Slammer", dragon:"Devastating Drake", dark:"Black Hole Eclipse", fairy:"Twinkle Tackle"};
const zName = m => m.dice && m.kind !== "healing" ? Z_NAMES[m.t] || "Z-Move" : `Z-${m.n}`;
const MAX_GUARD = "до начала своего следующего хода атаки по нему идут с помехой";
const maxDamaging = m => !!m.dice && m.kind !== "healing";
/* Gigantamax: у каждого вида свой сигнатурный G-Max приём, он заменяет Max-приём своего типа. Данных о них в книге нет:
   список по играм, действие описано коротко и применяется мастером. Ключ — вид (или начало id вида) */
const GMAX = {
  venusaur:["G-Max Vine Lash", "grass", "цели без типа Grass: урон травой в конце хода 4 раунда"], charizard:["G-Max Wildfire", "fire", "цели без типа Fire: урон огнём в конце хода 4 раунда"],
  blastoise:["G-Max Cannonade", "water", "цели без типа Water: урон водой в конце хода 4 раунда"], butterfree:["G-Max Befuddle", "bug", "цели: случайно сон, паралич или отравление"],
  pikachu:["G-Max Volt Crash", "electric", "цели: паралич"], meowth:["G-Max Gold Rush", "normal", "цели: сбиты с толку; после боя монеты"],
  machamp:["G-Max Chi Strike", "fighting", "союзники: шанс крита выше до конца боя"], gengar:["G-Max Terror", "ghost", "цели не могут сменить покемона"],
  kingler:["G-Max Foam Burst", "water", "цели: скорость резко падает"], lapras:["G-Max Resonance", "ice", "союзники: Aurora Veil на 5 раундов"],
  eevee:["G-Max Cuddle", "normal", "цели: влюблены"], snorlax:["G-Max Replenish", "normal", "может вернуть съеденную ягоду"],
  garbodor:["G-Max Malodor", "poison", "цели: отравление"], melmetal:["G-Max Meltdown", "steel", "цели не могут подряд повторять приём"],
  corviknight:["G-Max Wind Rage", "flying", "снимает барьеры и поля на стороне целей"], orbeetle:["G-Max Gravitas", "psychic", "усиливает гравитацию на 5 раундов"],
  drednaw:["G-Max Stonesurge", "water", "острые камни на стороне целей"], coalossal:["G-Max Volcalith", "rock", "цели без типа Rock: урон камнем в конце хода 4 раунда"],
  flapple:["G-Max Tartness", "grass", "цели: уклонение падает"], appletun:["G-Max Sweetness", "grass", "союзники: снимает состояния"],
  sandaconda:["G-Max Sandblast", "ground", "песчаный вихрь на 4–5 раундов"], "toxtricity":["G-Max Stun Shock", "electric", "цели: паралич или отравление"],
  centiskorch:["G-Max Centiferno", "fire", "цели схвачены огнём на 4–5 раундов"], hatterene:["G-Max Smite", "fairy", "цели: сбиты с толку"],
  grimmsnarl:["G-Max Snooze", "dark", "цели: могут уснуть"], alcremie:["G-Max Finale", "fairy", "союзники: лечение"],
  copperajah:["G-Max Steelsurge", "steel", "стальные шипы на стороне целей"], duraludon:["G-Max Depletion", "dragon", "цели: последний приём теряет PP"],
  "urshifu-single":["G-Max One Blow", "dark", "пробивает защиту Max Guard"], "urshifu-rapid":["G-Max Rapid Flow", "water", "пробивает защиту Max Guard"],
  rillaboom:["G-Max Drum Solo", "grass", "ничто не мешает приёму"], cinderace:["G-Max Fireball", "fire", "ничто не мешает приёму"], inteleon:["G-Max Hydrosnipe", "water", "ничто не мешает приёму"]};
const gmaxOf = p => { const sp = String(p.sp); const key = Object.keys(GMAX).find(x => sp === x || sp.startsWith(x + "-")); return key ? GMAX[key] : null; };
/* картинки Gigantamax лежат в img/gmax/<номер>-gi.png (их скачивает deploy/fetch-gmax.py); пока файла нет, фишка показывает обычную картинку с красной подсветкой */
const GMAX_NUM = {venusaur:"003", charizard:"006", blastoise:"009", butterfree:"012", pikachu:"025", meowth:"052", machamp:"068", gengar:"094", kingler:"099", lapras:"131", eevee:"133", snorlax:"143", garbodor:"569",
  melmetal:"809", rillaboom:"812", cinderace:"815", inteleon:"818", corviknight:"823", orbeetle:"826", drednaw:"834", coalossal:"839", flapple:"841", appletun:"842", sandaconda:"844", toxtricity:"849",
  centiskorch:"851", hatterene:"858", grimmsnarl:"861", alcremie:"869", copperajah:"879", duraludon:"884", "urshifu-single":"892", "urshifu-rapid":"892-r"};
const gmaxFileOf = sp => { const id = String(sp), key = Object.keys(GMAX_NUM).find(x => id === x || id.startsWith(x + "-")); return key ? GMAX_NUM[key].replace(/^(\d{3})-r$/, "$1-rgi").replace(/^(\d{3})$/, "$1-gi") : ""; };
const gmaxPics = {};
function gmaxPic(file) {
  if (!file) return "";
  const src = `img/gmax/${file}.png`;
  if (!gmaxPics[file]) {
    gmaxPics[file] = "wait";
    const img = new Image();
    img.onload = () => { gmaxPics[file] = "ok"; render(); };
    img.onerror = () => { gmaxPics[file] = "no"; };
    img.src = src;
  }
  return gmaxPics[file] === "ok" ? src : "";
}
/* картинка формы покемона: мега или Gigantamax (пустая строка — рисуется обычная) */
const formShot = p => isMega(p) ? {shot:megaForm(p) ? megaPic(megaForm(p).f) : ""} : p.dyn === "g" && gmaxPic(gmaxFileOf(p.sp)) ? {shot:gmaxPic(gmaxFileOf(p.sp))} : null;
/* вид с G-Max переходит в Gigantamax ("g"), остальные — в Dynamax ("d") */
const dynKind = p => gmaxOf(p) ? "g" : "d";
const signature = (m, p) => { const g = gmaxOf(p); return g && (p.dyn === "g" || (!p.dyn && dynKind(p) === "g")) && g[1] === m.t ? g : null; };
const maxName = (m, p) => maxDamaging(m) ? (p && signature(m, p)?.[0]) || MAX_NAMES[m.t] || "Max Move" : "Max Guard";
const maxNote = (m, p) => {
  const sig = maxDamaging(m) && p && signature(m, p);
  return maxDamaging(m) ? `${sig ? "G-Max приём" : "Max-приём"}: не промахивается, бонус MOVE ×2. Добавка: ${sig ? sig[2] : MAX_RIDER[m.t] || "по договорённости с мастером"} (применяет мастер)` : `Max Guard: ${MAX_GUARD} (учитывает мастер)`;
};
function zNote(id) {
  const m = DATA.moves[id], stack = /stack/i.test(String(m?.d || ""));
  return `Z-Move: не промахивается, Сл +5, кости и бонус MOVE ×2${stack ? ". Эффект, который складывается: +2 стака (применяет мастер)" : m && !m.dice && !m.sv ? ". Эффект придумайте вместе с мастером" : ""}`;
}
/* Dynamax: временные хиты равны текущим, тратится заряд Dynamax Band; размер Gargantuan фишке за столом ставит стол */
function dynApply(t, p, kind) {
  if (!dynReady(t, p)) return false;
  p.dyn = kind === "g" ? "g" : "d";
  t.used.ringd = 1;
  t.used["dyn-" + p.id] = 1;
  p.tempHp = Math.max(p.tempHp, curHp(t, p));
  return true;
}
function dynDialog() {
  const t = T(), p = M(), checks = dynChecks(t, p), ready = dynReady(t, p), lock = ready ? "" : " disabled";
  dialog("Dynamax: " + esc(monName(p)), isDyn(p)
    ? `<p>Покемон сейчас ${p.dyn === "g" ? "в Gigantamax" : "в Dynamax"}${p.dynT ? `, осталось ${dynLeft(p.dynT)}` : ""}. Он спадёт сам, когда закончатся временные хиты, при потере сознания и в конце боя; вне боя — через 1 минуту (снимите вручную).</p>
      <p><button class="btn" data-act="dynend">Завершить Dynamax</button></p>`
    : `<ul class="megachecks">${checks.map(([label, ok]) => `<li class="${ok ? "yes" : "no"}">${ok ? "✓" : "✗"} ${label}</li>`).join("")}</ul>
      ${ready ? "" : '<p class="small warn">Dynamax недоступен: выполните условия, отмеченные крестиком.</p>'}
      <p class="small">Рядом должно хватать места для Gargantuan (4×4 клетки): это проверяет мастер. Покемон получает временные хиты, равные текущим, становится Gargantuan, невосприимчив к летучим состояниям (flinch, confusion, prone), его нельзя сменить, а урон он бросает дважды и берёт лучший. Все его приёмы становятся Max-приёмами и не промахиваются.</p>
      <div class="row"><button class="btn mega" data-act="dynstart" data-arg="d"${lock}>Dynamax</button>${gmaxOf(p) ? `<button class="btn mega" data-act="dynstart" data-arg="g"${lock}>Gigantamax (${esc(gmaxOf(p)[0])})</button>` : ""}</div>
      <p class="tiny soft">Gigantamax в книге правил не описан: механика та же, что у Dynamax, а сигнатурный G-Max приём заменяет Max-приём своего типа (список по играм). Тратится заряд Dynamax Band (восстанавливается на рассвете, в листе: долгий отдых команды). Правила Max-приёмов придуманы для нашего стола.</p>`);
}
function zDialog() {
  const t = T(), p = M(), types = heldZTypes(p), moves = p.moves.map(x => DATA.moves[x.id]).filter(Boolean);
  const general = [["Уровень покемона 6 или выше", p.level >= 6], ["Покемон держит Z-Crystal", types.length > 0], ["У тренера есть Z-Ring", hasGear(t, "z-ring")],
    ["Заряд Z-Ring не потрачен", !t.used.ringz], ["Заряд Z-Crystal не потрачен", !t.used["z-" + p.id]], ["Покемон не превращался с долгого отдыха", !transUsed(t, p)],
    ["Покемон не в мега-форме и не в Dynamax", !isMega(p) && !isDyn(p)]];
  const rows = p.moves.filter(x => DATA.moves[x.id] && types.includes(DATA.moves[x.id].t)).map(x => { const m = DATA.moves[x.id], bad = zWhy(t, p, x.id); return `<li class="${bad ? "no" : "yes"}">${bad ? "✗" : "✓"} <b>${esc(m.n)}</b>${bad ? ` — ${esc(bad)}` : " — готов, кнопка «Z» за столом"}</li>`; });
  dialog("Z-Move: " + esc(monName(p)), `<ul class="megachecks">${general.map(([label, ok]) => `<li class="${ok ? "yes" : "no"}">${ok ? "✓" : "✗"} ${label}</li>`).join("")}</ul>
    ${types.length ? (rows.length ? `<h3>Приёмы под кристалл</h3><ul class="megachecks">${rows.join("")}</ul>` : '<p class="small warn">Среди приёмов нет ни одного типа вашего Z-Crystal.</p>') : ""}
    <p class="small">За столом у такого приёма появляется кнопка «Z». Z-Move не промахивается, Сл спасброска +5, кости и бонус MOVE удваиваются, складывающийся эффект получает 2 лишних стака. Тратятся заряды Z-Ring и Z-Crystal (восстанавливаются на рассвете).</p>`);
}
Object.assign(megaActions, {
  dyn: () => dynDialog(),
  zinfo: () => zDialog(),
  dynstart: k => {
    const t = T(), p = M();
    if (!dynApply(t, p, k === "g" && gmaxOf(p) ? "g" : "d")) return dynDialog();
    ui.burst = p.id;
    setTimeout(() => { ui.burst = null; document.querySelector(".art.burst")?.classList.remove("burst"); }, 1500);
    dlg.close();
    commit();
  },
  dynend: () => { M().dyn = ""; M().dynT = 0; dlg.close(); commit(); },
});
