/* ================= преимущество, помеха и бонусы тренера для покемона ================= */

/* Всё, что в бою включают руками; лежит в p.fx. once — тратится на подходящем броске.
   Объявлено до загрузки сохранения: cleanTrainer проверяет по этому списку. */
const FX = {
  flinched:{}, confused:{}, ally:{}, slow:{}, sun:{}, terrain:{}, grapple:{}, partner:{},
  hustle:{once:true}, miss:{once:true}, trigger:{once:true}, reaction:{once:true}, xacc:{once:true},
  dark:{once:true}, hesitate:{once:true}, aimed:{once:true},
};

const partnerTypes = t => { const p = t.partner && t.team.find(x => x.id === t.partner); return p ? typesOf(p) : []; };
const hasAb = (p, id) => p.abil === id || p.extraAbils.includes(id);
const hasFeat = (p, name) => p.feats.some(f => f.name === name);
const abName = id => DATA.abilities[id]?.[0] || id;
const D20 = r => r.kind !== "dmg";
const ATK = r => r.kind === "atk";
const CHECK = r => r.kind === "atk" || r.kind === "check" || r.kind === "skill";
const SAVE = (...abs) => r => r.kind === "save" && (!abs.length || abs.includes(r.ab));
const lowHp = (t, p) => curHp(t, p) < maxHp(t, p) / 4;
const poisonHurts = p => /Poisoned$/.test(p.status) && !hasAb(p, "guts") && !hasAb(p, "poison-heal");
const statusRu = p => STATUS[p.status]?.[0] || "";

/* Источники: has — есть ли у этого покемона, fx — нужен ли переключатель (без него действует сам),
   side — adv или dis, test — на какие броски, to — то же словами, name — причина */
function rollRules(t, p) {
  const rule = (has_, side, test, to, name, fx = "") => has_ ? {side, test, to, name, fx} : null;
  const ab = (id, side, test, to, fx, note = "") => rule(hasAb(p, id), side, test, to, note ? `${note} (${abName(id)})` : abName(id), fx);
  const melee = r => r.kind === "atk" && r.melee;
  const power = (...abs) => r => r.kind === "atk" && r.power.some(a => abs.includes(a));
  return [
    rule(poisonHurts(p), "dis", CHECK, "атаки и проверки", statusRu(p)),
    rule(p.status === "Paralysis", "dis", SAVE("str", "dex"), "спасброски СИЛ и ЛОВ", "Паралич"),
    rule(p.status === "Asleep", "dis", r => r.kind === "save" || r.kind === "atk", "спасброски и атаки", "Сон"),
    rule(p.status === "Frozen", "dis", r => ATK(r) || SAVE("dex")(r), "атаки и спасбросок ЛОВ", "Заморозка"),
    rule(p.status === "Burned" && !hasAb(p, "guts"), "dis", r => r.kind === "dmg", "урон (бросается дважды, берётся меньший)", "Ожог"),
    rule(true, "dis", D20, "атаки, проверки и спасброски", "Вздрогнул", "flinched"),

    ab("intrepid-sword", "adv", melee, "атаки ближнего боя", ""),
    ab("no-guard", "adv", ATK, "атаки", ""),
    rule(hasAb(p, "defeatist") && lowHp(t, p), "dis", ATK, "атаки", `${abName("defeatist")}: меньше четверти HP`),
    rule(hasAb(p, "berserk") && lowHp(t, p), "dis", ATK, "атаки (урон ×2)", `${abName("berserk")}: меньше четверти HP`),
    ab("costar", "adv", ATK, "атаки", "ally", "Союзник в 5 фт."),
    ab("slow-start", "dis", ATK, "атаки", "slow", "Первые 2 раунда боя"),
    ab("orichalcum-pulse", "adv", power("str", "con"), "атаки на СИЛ и ТЕЛ", "sun", "Яркое солнце"),
    ab("protosynthesis", "adv", SAVE("str", "con"), "спасброски СИЛ и ТЕЛ", "sun", "Яркое солнце"),
    ab("hadron-engine", "adv", power("dex", "wis"), "атаки на ЛОВ и МДР", "terrain", "Электрическое поле"),
    ab("quark-drive", "adv", SAVE("dex", "wis"), "спасброски ЛОВ и МДР", "terrain", "Электрическое поле"),
    ab("hustle", "dis", ATK, "следующая атака", "hustle", "Доп. действие"),
    ab("analytic", "adv", ATK, "следующая атака", "miss", "После промаха"),
    ...["justified", "rattled", "sap-sipper", "thermal-exchange", "toxic-boost"].map(id => ab(id, "adv", ATK, "следующая атака", "trigger", "Сработала")),

    rule(hasFeat(p, "Melee Master"), "adv", melee, "атака по возможности", "Атака по возможности", "reaction"),
    rule(hasFeat(p, "Wrangler"), "adv", ATK, "атаки по схваченной цели", "Цель схвачена им", "grapple"),
    rule(pathAt(t, "ranger", 15) && partnerTypes(t).length > 0, "adv", r => ATK(r) && partnerTypes(t).includes(DATA.moves[r.move]?.t), "атаки приёмом типа партнёра", "Приём типа партнёра (Poké Assist)"),
    rule(pathAt(t, "ranger", 15) && !partnerTypes(t).length, "adv", ATK, "атаки приёмом типа партнёра", "Приём типа партнёра", "partner"),
    rule(p.fx.includes("xacc"), "adv", ATK, "следующие атаки", "X Accuracy", "xacc"),
    rule(p.fx.includes("dark"), "adv", D20, "следующий бросок d20", "Тёмное преимущество", "dark"),
    rule(p.fx.includes("hesitate"), "dis", D20, "следующий бросок d20", "Колеблется (связь)", "hesitate"),
    rule(p.fx.includes("aimed"), "adv", r => r.kind === "dmg", "следующий урон (дважды, лучший)", "Направленный удар", "aimed"),
    rule(isDyn(p), "adv", r => r.kind === "dmg", "весь урон (дважды, лучший)", "Dynamax: урон дважды"),
  ].filter(Boolean);
}
const active = (p, r) => !r.fx || p.fx.includes(r.fx);

/* что за бросок: kind atk | save | check | skill | dmg, key — приём, характеристика или навык */
function rollOf(t, p, ref) {
  const [kind, key] = String(ref).split(":");
  const r = {kind, ab:key, melee:false, power:[]};
  if (kind === "atk" || kind === "dmg") {
    const m = has(DATA.moves, key) ? DATA.moves[key] : null;
    const abs = m ? m.p.filter(a => AB.includes(a)) : [];
    const best = Math.max(...abs.map(a => monMod(t, p, a)));
    r.move = key; r.ab = "";
    r.power = abs.filter(a => monMod(t, p, a) === best);
    r.melee = !!m && String(m.r).startsWith("ближний бой");
  }
  return r;
}
/* выбор вручную действует на один следующий бросок d20 этого покемона */
const manualFor = who => ui.manual?.id === who.id ? ui.manual.side : "";
/* по правилам D&D преимущество и помеха гасят друг друга, сколько бы их ни было */
/* p === null — бросок самого тренера: действует только выбор вручную */
function rollMode(t, p, ref) {
  const r = p ? rollOf(t, p, ref) : {kind:"check"}, out = {adv:[], dis:[], side:"", r};
  if (p) for (const rule of rollRules(t, p)) if (active(p, rule) && rule.test(r)) out[rule.side].push(rule.name);
  const manual = manualFor(p || t);
  if (r.kind !== "dmg" && manual) out[manual].push("выбрано вручную");
  out.side = out.adv.length && !out.dis.length ? "adv" : out.dis.length && !out.adv.length ? "dis" : "";
  return out;
}
/* потратить разовые эффекты, подошедшие к броску */
function spendOnce(t, p, mode) {
  if (viewMode) return false;
  let changed = false;
  for (const rule of p ? rollRules(t, p) : []) {
    if (!rule.fx || !FX[rule.fx].once || !rule.test(mode.r)) continue;
    const i = p.fx.indexOf(rule.fx);
    if (i >= 0) { p.fx.splice(i, 1); changed = true; }
  }
  if (mode.r.kind !== "dmg" && manualFor(p || t)) { ui.manual = null; changed = true; }
  return changed;
}
const whyHtml = m => {
  if (!m || (!m.adv.length && !m.dis.length)) return "";
  const list = [...new Set(m.side === "adv" ? m.adv : m.side === "dis" ? m.dis : [...m.adv, ...m.dis])].map(esc).join(", ");
  return `<span class="why">${m.side === "adv" ? "▲ преимущество" : m.side === "dis" ? "▼ помеха" : "преимущество и помеха гасят друг друга"}: ${list}</span>`;
};
const markOf = (t, p, ref) => { const m = rollMode(t, p, ref); return m.side ? {cls:" " + m.side, title:(m.side === "adv" ? "С преимуществом: " : "С помехой: ") + [...new Set(m[m.side])].join(", ")} : {cls:"", title:""}; };

/* ---------- инициатива ---------- */
/* это проверка ЛОВ: черта Alert добавляет бонус мастерства, Quick Claw даёт +3, Quick Draw — преимущество */
function initCalc(t, p) {
  const alert = (p ? p.feats : t.feats).some(f => f.name === "Alert");
  const claw = !!p && p.items.includes("quick-claw");
  const manual = !p && t.dnd && t.dnd.init !== null;
  const bonus = manual ? t.dnd.init : (p ? monMod(t, p, "dex") : tmod(t, "dex")) + (alert ? prof(p ? p.level : t.level) : 0) + (claw ? 3 : 0);
  const mode = rollMode(t, p, "check:dex");
  if (p && hasAb(p, "quick-draw")) mode.adv.push(abName("quick-draw"));
  mode.side = mode.adv.length && !mode.dis.length ? "adv" : mode.dis.length && !mode.adv.length ? "dis" : "";
  const why = [alert ? "Alert: бонус мастерства" : "", claw ? "Quick Claw +3" : "", p && hasAb(p, "stall") ? "Stall: всегда ходит последним" : ""].filter(Boolean);
  mode.extra = why.length ? `<span class="why">${why.map(esc).join(", ")}</span>` : "";
  return {bonus, mode};
}
const initButton = (t, p) => {
  const {bonus, mode} = initCalc(t, p);
  return `<button class="btn initbtn" data-act="initroll" data-arg="${p ? esc(p.id) : ""}">Инициатива <b>${sign(bonus)}</b>${mode.side === "adv" ? " ▲" : mode.side === "dis" ? " ▼" : ""}</button>`;
};

/* ---------- бонусы тренера ---------- */
const specMatches = (t, p) => [...new Set(activeSpecs(t))].filter(s => typesOf(p).includes(SPECS[s][1])).map(s => ({id:s, rank:specRank(t, s), type:SPECS[s][1]}));
const specBonus = (t, p) => specMatches(t, p).reduce((sum, x) => sum + x.rank, 0);
function trainerBuffs(t, p) {
  const out = [], mine = typeMatches(t, p);
  for (const x of specMatches(t, p)) out.push(`<b>${SPECS[x.id][0]}</b> ${types([x.type])} ранг ${x.rank}: <b>+${x.rank}</b> ко всем проверкам навыков`);
  if (pathAt(t, "ace", 2)) out.push("<b>Ас</b>: +1 к атакам и урону");
  if (pathAt(t, "ace", 9) && AB.includes(t.tactic)) out.push(`<b>Тактическое мастерство</b>: +1 ${ABRU[t.tactic]}`);
  if (mine.length) {
    if (pathAt(t, "typemaster", 2)) out.push(`<b>Мастер типа</b>: +${Math.min(2, mine.length)} к STAB`);
    if (pathAt(t, "typemaster", 5)) out.push("<b>Притяжение силы</b>: +2 к атакам");
    if (pathAt(t, "typemaster", 9) && has(TYPES, t.resist)) out.push(`<b>Накопление силы</b>: сопротивление ${types([t.resist])}`);
    if (pathAt(t, "typemaster", 15)) out.push("<b>Высвобождение силы</b>: STAB на любой урон");
  }
  if (pathAt(t, "guru", 5)) out.push("<b>Разум</b>: владение спасбросками МДР");
  if (pathAt(t, "hobbyist", 9)) out.push("<b>Универсал</b>: половина мастерства к навыкам без владения");
  return out;
}
function buffBlock(t, p) {
  const list = trainerBuffs(t, p), specs = activeSpecs(t).length;
  const none = specs && !specMatches(t, p).length ? `<p class="tiny soft">Специализации тренера не совпадают с типом покемона, поэтому бонуса к навыкам от них нет.</p>` : "";
  if (!list.length && !none) return "";
  return `<div class="buffs">${list.length ? `<h3>Бонусы от тренера <span class="tiny soft">уже в числах</span></h3><ul>${list.map(x => `<li>${x}</li>`).join("")}</ul>` : ""}${none}</div>`;
}

/* ---------- блок на листе покемона ---------- */
const segHtml = who => `<div class="rollhead"><b>Следующий d20</b><div class="seg" role="group" aria-label="Преимущество или помеха на следующий бросок">${[["dis", "Помеха"], ["", "Авто"], ["adv", "Преимущество"]]
  .map(([v, label]) => `<button data-act="manual" data-arg="${v}" class="${v || "auto"}${manualFor(who) === v ? " on" : ""}" aria-pressed="${manualFor(who) === v}">${label}</button>`).join("")}</div></div>`;
function rollHints(t, p) {
  const hint = (id, text) => hasAb(p, id) ? `<b>${esc(abName(id))}</b>: ${text}` : "";
  return [
    pathAt(t, "nurse", 15) ? "<b>В отличной форме</b>: преимущество на спасброски от статусов." : "",
    hint("wonder-skin", "преимущество на спасброски против ожога, заморозки, отравления, паралича и сна."),
    hint("early-bird", "преимущество на d20, чтобы проснуться."),
    hint("quick-draw", "преимущество на инициативу."),
    hint("ball-fetch", "преимущество, чтобы поймать брошенный или падающий предмет."),
    hint("keen-eye", "помеха, связанная со зрением, не действует."),
    hint("minds-eye", "помеха на атаки по видимым целям не действует."),
    hint("no-guard", "атаки по нему тоже с преимуществом."),
    hint("dauntless-shield", "атаки ближнего боя по нему с помехой."),
    hint("tangled-feet", "пока сбит с толку, атаки по нему с помехой."),
    hasFeat(p, "Ranged Master") ? "<b>Мастер дальнего боя</b>: враг в 5 фт. не даёт помехи дальним атакам." : "",
    p.status === "Asleep" || p.status === "Frozen" ? `<b>${statusRu(p)}</b>: покемон недееспособен и не может действовать, атаки по нему с преимуществом.` : "",
  ].filter(Boolean);
}
const fxChip = (id, label, on, side = "") => `<button class="fx ${side}${on ? " on" : ""}" data-act="fx" data-arg="${id}" aria-pressed="${on}">${label}</button>`;
/* что значит «сбит с толку»: одна подсказка и для листа, и для стола */
/* урон Struggle при самоударе: 2 + лучший из модификаторов ЛОВ и СИЛ; приём не усиливается ничем (мега, тип, STAB не в счёт) */
const confusedHit = (t, p) => p ? Math.max(0, 2 + Math.max(monMod(t, p, "str"), monMod(t, p, "dex"))) : null;
const confusedHelp = hit => `<div class="chelp"><b>Сбит с толку</b>: 3 раунда, реакции недоступны. В начале каждого своего хода бросается d8:
  <ul>
    <li><b>1</b> — бьёт себя: Struggle по самому себе, попадает автоматически. Урон = <b>2 + модификатор ЛОВ/СИЛ (что выше)</b>, без типа. ${hit === null || hit === undefined ? "Текущий урон считает лист покемона." : `Текущий урон: <b>${hit}</b>.`}</li>
    <li><b>2</b> — бьёт ближайшего <b>покемона</b>: своего, союзника или чужого, не обязательно соперника. Тренеры не считаются. Struggle с обычным броском атаки против КД, урон тот же. Если рядом никого нет, бьёт себя, как при 1.</li>
    <li><b>3</b> — стоит: не двигается и ничего не делает.</li>
    <li><b>4–7</b> — действует как обычно.</li>
    <li><b>8</b> — состояние снимается.</li>
  </ul>
  <span class="small">Если несколько покемонов стоят на одном расстоянии, правила молчат: выбирает мастер (честнее всего бросить кость между ними). Паралич проверяется раньше, чем сбитость с толку.</span></div>`;
const FLINCHED_HELP = `<div class="chelp"><b>Вздрогнул</b>: помеха на все атаки, проверки и спасброски до конца его следующего хода. Если он использует действие со спасброском, цели бросают с преимуществом.</div>`;
function statusFx(p) {
  const text = {flinched:FLINCHED_HELP, confused:confusedHelp(confusedHit(T(), p))};
  return `<div class="fxrow">${fxChip("flinched", "Вздрогнул", p.fx.includes("flinched"), "dis")}${fxChip("confused", "Сбит с толку", p.fx.includes("confused"))}</div>${["flinched", "confused"].filter(id => p.fx.includes(id)).map(id => text[id]).join("")}`;
}
function rollBox(t, p, withInit = false) {
  const rules = rollRules(t, p), on = rules.filter(r => active(p, r));
  const now = [...new Map(on.map(r => [r.side + r.name + r.to, r])).values()]
    .map(r => `<li class="${r.side}"><b>${r.side === "adv" ? "▲ Преимущество" : "▼ Помеха"}</b> на ${esc(r.to)}: ${esc(r.name)}</li>`).join("");
  /* переключатели ситуации: по одному на эффект, даже если он нужен двум способностям */
  const switches = [...new Map(rules.filter(r => r.fx && !["flinched", "xacc", "dark", "hesitate", "aimed"].includes(r.fx)).map(r => [r.fx, r])).values()]
    .map(r => fxChip(r.fx, esc(r.name), p.fx.includes(r.fx), r.side)).join("");
  const spend = [];
  const left = (key, max) => max - num(t.used[key]);
  if (pathAt(t, "grunt", 5)) spend.push(p.fx.includes("dark") ? fxChip("dark", "Тёмное преимущество: отменить", true, "adv")
    : `<button class="fx adv" data-act="fx" data-arg="dark" ${left("shadow", t.level) < 3 ? "disabled" : ""}>Тёмное преимущество · 3 из ${Math.max(0, left("shadow", t.level))} очков тени</button>`);
  if (pathAt(t, "tactician", 5)) spend.push(p.fx.includes("aimed") ? fxChip("aimed", "Направленный удар: отменить", true, "adv")
    : `<button class="fx adv" data-act="fx" data-arg="aimed" ${left("tactic", t.level) < 2 ? "disabled" : ""}>Направленный удар · 2 из ${Math.max(0, left("tactic", t.level))} очков тактики</button>`);
  const shots = p.fx.filter(x => x === "xacc").length, bag = t.inv.filter(i => i.id === "x-accuracy").reduce((s, i) => s + i.q, 0);
  if (shots) spend.push(fxChip("xacc", `X Accuracy: ещё ${shots} · убрать одну`, true, "adv"));
  if (bag > 0) spend.push(`<button class="fx adv" data-act="usexacc">Дать X Accuracy (в сумке ${bag})</button>`);
  if (p.bond <= -2) spend.push(p.fx.includes("hesitate") ? fxChip("hesitate", "Колеблется: отменить", true, "dis") : `<button class="fx" data-act="command">d20 на команду</button>`);
  const hints = rollHints(t, p);
  return `<div class="rollbox">${withInit ? initButton(t, p) : ""}${segHtml(p)}
    ${now ? `<ul class="rollnow">${now}</ul>` : ""}${switches || spend.length ? `<div class="fxrow">${switches}${spend.join("")}</div>` : ""}
    ${hints.length ? `<details data-key="rollhints"><summary class="small">Помнить за столом</summary><ul class="small">${hints.map(h => `<li>${h}</li>`).join("")}</ul></details>` : ""}</div>`;
}

const rollActions = {
  manual: side => { const who = ui.screen === "mon" ? M() : T(); ui.manual = side === "adv" || side === "dis" ? {id:who.id, side} : null; render(); },
  fx: id => {
    const t = T(), p = M();
    if (!has(FX, id)) return;
    const cost = {dark:["shadow", 3], aimed:["tactic", 2]}[id], i = p.fx.indexOf(id);
    if (i >= 0) {
      p.fx.splice(i, 1);
      if (cost) t.used[cost[0]] = Math.max(0, num(t.used[cost[0]]) - cost[1]);   /* отменили — очки вернулись */
    } else if (id !== "xacc") {
      if (cost) { if (t.level - num(t.used[cost[0]]) < cost[1]) return; t.used[cost[0]] = num(t.used[cost[0]]) + cost[1]; }
      p.fx.push(id);
    }
    commit();
  },
  usexacc: () => {
    const t = T(), item = t.inv.find(i => i.id === "x-accuracy" && i.q > 0);
    if (!item) return;
    item.q--;
    M().fx.push("xacc", "xacc", "xacc");
    commit();
  },
  command: async () => {
    const p = M(), bad = p.bond === -3;
    const [v] = await rollDice([20], {title:`${monName(p)}: команда тренера`, hue:45, summary:([n]) => ({total:n, chips:[[n, false]], note:`<span class="why">${n > 10 ? "слушается" : bad ? "не слушается" : "колеблется: следующий бросок с помехой"}</span>`})});
    if (v <= 10 && !bad && !p.fx.includes("hesitate")) { p.fx.push("hesitate"); commit(); }
  },
};
