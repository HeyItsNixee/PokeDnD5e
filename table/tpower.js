/* ================= умения тренера за столом: пулы, реакции, добавки к броскам =================
   Пулы (кости, очки тени и тактики) лежат в листе тренера (t.used), стол их не считает. Стол лишь принимает уже решённые
   добавки (op boost, react, heal, buff) и сам проверяет, что они что-то меняют: если нет, очки в листе не тратятся. */

const tp = {open:false, chips:[], last:null, gone:new Set()};
const left_ = (t, key) => { const r = resources(t).find(x => x[0] === key); return r ? Math.max(0, r[2] - num(t.used[key])) : 0; };
const poolOf = (t, key) => { const r = resources(t).find(x => x[0] === key); return r ? {name:r[1], max:r[2], left:Math.max(0, r[2] - num(t.used[key]))} : null; };
function takePool(t, key, n) { t.used[key] = Math.min(resources(t).find(x => x[0] === key)?.[2] ?? 0, num(t.used[key]) + n); commit(); }

/* чьи пулы: лист тренера того, кто ходит или выбран, иначе первый свой лист с путём */
function tpCtx() {
  if (!tb?.view || viewMode) return null;
  const v = tb.view, mine = v.tokens.filter(k => k.owner === v.you && k.ref?.sid && sheetOf(k.ref));
  if (!mine.length) return null;
  const pick = mine.find(k => k.id === tb.hero) || mine.find(k => k.id === tb.sel) || mine.find(k => k.kind === "trainer") || mine[0];
  const t = sheetOf(pick.ref).t;
  if (!has(PATHS, t.path) || t.level < 2) return null;
  const own = mine.filter(k => k.ref.sid === t.id);
  return {t, k:own.find(k => k.kind === "trainer") || pick, own, team:t.team.filter(p => !p.boxed)};
}
const dieOf = t => t.level >= 15 ? 10 : t.level >= 9 ? 8 : 6;
const modWis = t => Math.max(1, tmod(t, "wis"));

/* ---------- запоминаем, что только что случилось с приёмом: для добавок ---------- */
function tpNoteFire(c, outcome, dealt) {
  tp.last = {id:c.k.id, sid:c.t.id, at:Date.now(), missed:outcome ? outcome.hit === 0 : false, dealt:!!dealt};
}

/* ---------- чипы над карточкой героя ---------- */
function tpChips(ctx) {
  const t = ctx.t, v = tb.view, out = [];
  const chip = (id, label, title, run, cls = "") => out.push(`<button class="tpchip ${cls}" data-act="tprun" data-arg="${id}" title="${esc(title)}">${label}</button>`);
  const runs = tp.runs = {};
  const reg = (id, fn) => { runs[id] = fn; return id; };
  /* боевая кость Аса: к броску атаки после промаха или к урону */
  const bd = pathAt(t, "ace", 5) ? poolOf(t, "battle") : null;
  const l = tp.last;
  if (bd && bd.left && l && l.sid === t.id && Date.now() - l.at < 90000 && v.tokens.some(k => k.id === l.id)) {
    const who = v.tokens.find(k => k.id === l.id), side = dieOf(t);
    const boost = kind => async () => {
      const [val] = await rollDice([side], {title:`${who.name}: боевая кость (d${side})`, hue:35, silent:true, summary:x => ({total:x[0], chips:[[x[0], false]]})});
      try {
        const r = await tableApi("POST", `/tables/${tb.code}/op`, {op:"boost", id:who.id, kind, die:side, value:val, label:"Боевая кость"}, tb.key);
        takePool(t, "battle", 1);
        if (kind === "atk") {
          if (r.hit) { tp.last = {...l, missed:false, at:Date.now()}; await tpDamage(who, t, r); } else tableToast("Кость не помогла: всё ещё мимо.");
        } else tp.last = {...l, at:Date.now()};
        await tableRefresh(); tableDraw();
      } catch (e) { tableToast(tableProblem(e)); }
    };
    if (l.missed) chip(reg("bd-atk", boost("atk")), `Кость к атаке · ${bd.left}`, `Боевая кость d${side}: добавить к броску атаки`, null, "ace");
    if (l.dealt) chip(reg("bd-dmg", boost("dmg")), `Кость к урону · ${bd.left}`, `Боевая кость d${side}: добавить к урону`, null, "ace");
  }
  /* реакции на попадания: по своей фишке или по врагу, которого бил мой покемон */
  const shadow = pathAt(t, "grunt", 2) ? poolOf(t, "shadow") : null, tact = pathAt(t, "tactician", 2) ? poolOf(t, "tactic") : null;
  for (const k of v.tokens) {
    const h = k.hit;
    if (!h || tp.gone.has(k.id + "|" + h.at)) continue;
    const mineHit = k.owner === v.you && ctx.own.some(x => x.id === k.id), myAttack = h.by === v.you && k.owner !== v.you;
    const react = (kind, n, label) => reg(`r-${kind}-${k.id}`, async () => {
      try { await tableApi("POST", `/tables/${tb.code}/op`, {op:"react", id:k.id, kind, n, label}, tb.key); takePool(t, kind === "sabotage" || kind === "dodge" ? "shadow" : "tactic", n); tp.gone.add(k.id + "|" + h.at); tableRefresh(); }
      catch (e) { tableToast(e.code === "no-effect" ? "Это ничего не изменит: очки не потрачены." : tableProblem(e)); }
    });
    if (mineHit && h.mode === "attack" && h.natural !== 20) {
      const need = h.total - k.ac + 1;
      if (shadow && need >= 1 && need <= shadow.left) chip(react("sabotage", need, `Саботаж: −${need} к атаке`), `Саботаж −${need} · ${k.name}`, `Очки тени: ${need}. Атака ${h.name === "?" ? "" : h.name + " "}станет промахом`, null, "shadow");
      const up = h.total - k.ac + 1;
      if (tact && pathAt(t, "tactician", 9) && up >= 1 && up <= Math.min(5, tact.left)) chip(react("defense", up, `Поднять защиту: КД +${up}`), `КД +${up} · ${k.name}`, `Очки тактики: ${up}. Атака станет промахом`, null, "tact");
    }
    if (mineHit && h.mode === "save" && h.save && !h.save.ok && tact && pathAt(t, "tactician", 9)) {
      const up = h.dc - h.save.total;
      if (up >= 1 && up <= Math.min(5, tact.left)) chip(react("defense", up, `Поднять защиту: спасбросок +${up}`), `Спасбросок +${up} · ${k.name}`, `Очки тактики: ${up}. Спасбросок станет успешным`, null, "tact");
    }
    if (mineHit && shadow && pathAt(t, "grunt", 9) && shadow.left >= 4 && (h.mode === "attack" || h.mode === "save") && h.type) chip(react("dodge", 4, "Sinister Dodge"), `Sinister Dodge · ${k.name}`, "4 очка тени: сопротивление на ступень лучше", null, "shadow");
    if (myAttack && h.mode === "save" && h.save?.ok && tact && pathAt(t, "tactician", 15)) {
      const up = h.save.total - h.dc + 1;
      if (up >= 1 && up <= Math.min(5, tact.left)) chip(react("notthis", up, `Не в этот раз: Сл +${up}`), `Сл +${up} · ${k.name}`, `Очки тактики: ${up}. Цель провалит спасбросок`, null, "tact");
    }
  }
  return out.join("");
}
/* после добавки к атаке, которая теперь попала, бросаем урон тем же ходом, что и обычно */
async function tpDamage(who, t, outcome) {
  const lastMove = tp.moveOf?.[who.id];
  if (!lastMove) return tableToast("Попадание! Бросьте урон приёмом ещё раз нельзя: используйте кнопку урона в панели.");
  const c = {k:who, t, p:sheetOf(who.ref)?.p, own:true, move:lastMove.move};
  const m = DATA.moves[c.move], calc = moveCalc(t, c.p, c.move), {spec, flat} = parseDice(calc.dmg);
  await damageStep(c, {hit:true, crit:outcome.crit}, {code:tb.code, key:tb.key, spec, flat, times:1, dmg:null, name:m.n});
  tp.last = {id:who.id, sid:t.id, at:Date.now(), missed:false, dealt:true};
}

/* ---------- панель умений ---------- */
function tpRoll(spec, title, hue = 100) {
  return rollDice(spec, {title, hue, silent:true, summary:v => ({total:v.reduce((a, b) => a + b, 0), chips:v.map(x => [x, false])})});
}
const tpTargets = ctx => tb.view.tokens.filter(k => !isFoe(k) && k.hp !== undefined).map(k => [k.id, `${k.name}${k.owner === tb.view.you ? "" : " ·чужой"}`]);
function tpBody(ctx) {
  const t = ctx.t, v = tb.view, rows = [];
  const pool = (key, extra = "") => { const p = poolOf(t, key); return p ? `<span class="tppool">${esc(p.name)}: <b>${p.left}/${p.max}</b>${extra}</span>` : ""; };
  const btn_ = (id, label, fn, off) => { tp.runs[id] = fn; return `<button class="btn mini" data-act="tprun" data-arg="${id}"${off ? " disabled" : ""}>${label}</button>`; };
  const pick = (id, list) => `<select id="${id}" class="tpsel">${list.map(([a, b]) => `<option value="${esc(a)}">${esc(b)}</option>`).join("")}</select>`;
  const selVal = id => document.getElementById(id)?.value || "";
  const mons = ctx.team.map(p => [p.id, monName(p)]);
  const sel = (id, tv) => tp.sel?.[id] ?? tv;
  const useBtn = (key, n) => (poolOf(t, key)?.left ?? 0) < n;
  const say = text => act("roll", {title:text});
  const L = t.level;
  /* Группа поддержки (Mentor) и Дух (Guru): бонус всем или своим покемонам до начала моего следующего хода */
  const buff = async (src, key, kind, bonus, targets) => {
    try {
      await tableOp("buff", {until:ctx.k.id, src, targets, [kind]:bonus});
      takePool(t, key, 1);
    } catch {}
  };
  if (pathAt(t, "ace", 5)) rows.push(`<p class="small">${pool("battle", ` (d${dieOf(t)})`)}<br>Появляется кнопкой над картой после атаки покемона.</p>`);
  if (pathAt(t, "hobbyist", 5)) rows.push(`<div class="tprow">${pool("skill", ` (d${dieOf(t)})`)}${btn_("skilldie", "Бросить кость навыка", async () => {
    const [x] = await tpRoll([dieOf(t)], `${t.name}: кость навыка (d${dieOf(t)})`, 210); takePool(t, "skill", 1); say(`${t.name}: кость навыка +${x} к навыку или спасброску покемона`);
  }, useBtn("skill", 1))}</div>`);
  if (pathAt(t, "researcher", 2)) rows.push(`<div class="tprow">${pool("research")}${btn_("research", `+${Math.max(1, tmod(t, "int"))} к навыку покемона`, () => { takePool(t, "research", 1); say(`${t.name}: «Исследователь» +${Math.max(1, tmod(t, "int"))} к проверке навыка покемона`); }, useBtn("research", 1))}</div>`);
  if (pathAt(t, "mentor", 9)) {
    const cm = Math.max(1, tmod(t, "cha")), ids = v.tokens.filter(k => !isFoe(k)).map(k => k.id);
    rows.push(`<div class="tprow">${pool("cheer")}${[["atk", "к атаке"], ["dmg", "к урону"], ["ac", "к КД"]].map(([kind, label]) => btn_("cheer-" + kind, `+${cm} ${label}`, () => buff("Группа поддержки", "cheer", kind, cm, ids), useBtn("cheer", 1))).join("")}</div>`);
  }
  if (pathAt(t, "guru", 15)) {
    const wm = Math.max(1, tmod(t, "wis")), ids = ctx.own.filter(k => k.kind === "mon").map(k => k.id);
    rows.push(`<div class="tprow">${pool("spirit")}${[["atk", "к атаке"], ["dmg", "к урону"]].map(([kind, label]) => btn_("spirit-" + kind, `Дух +${wm} ${label}`, () => buff("Дух", "spirit", kind, wm, ids), useBtn("spirit", 1))).join("")}</div>`);
  }
  if (pathAt(t, "nurse", 5)) {
    const spec = L >= 15 ? [12, 12, 12, 12] : L >= 9 ? [10, 10, 10] : [4, 4], flat = L >= 15 ? 10 : L >= 9 ? 6 : 2, extra = modWis(t);
    rows.push(`<div class="tprow">${pool("chef", ` (${spec.length}d${spec[0]}+${flat + extra})`)}${pick("tp-chef", tpTargets(ctx))}${btn_("chef", "Дать лакомство", async () => {
      const target = selVal("tp-chef"); if (!target) return;
      const vals = await tpRoll(spec, `${t.name}: лакомство`, 100);
      try { await tableOp("heal", {id:ctx.k.id, target, dice:vals.map((x, i) => [spec[i], x]), flat:flat + extra, label:"Лакомство (Pokéchef)"}); takePool(t, "chef", 1); tableRefresh(); } catch {}
    }, useBtn("chef", 1))}</div>`);
  }
  if (pathAt(t, "grunt", 2)) {
    const adv = pathAt(t, "grunt", 5);
    rows.push(`<div class="tprow">${pool("shadow")}<span class="small">Саботаж и Sinister Dodge появляются кнопками после попадания по вашему покемону.</span></div>`);
    if (adv) rows.push(`<div class="tprow">${pick("tp-dark", mons)}${btn_("dark", "Тёмное преимущество (3)", () => {
      const p = t.team.find(x => x.id === selVal("tp-dark")); if (!p) return;
      if (!p.fx.includes("dark")) p.fx.push("dark");
      takePool(t, "shadow", 3); say(`${t.name}: «Тёмное преимущество» для ${monName(p)}: преимущество на следующий d20`);
    }, useBtn("shadow", 3))}</div>`);
    if (pathAt(t, "grunt", 15)) rows.push(`<div class="tprow">${pick("tp-stag", v.tokens.filter(k => isFoe(k) && k.cond?.includes("flinched")).map(k => [k.id, k.name]))}${btn_("stag", "Вздрогнул → Оглушён (2)", async () => {
      const id = selVal("tp-stag"); if (!id) return tableToast("Нет цели, которая вздрогнула.");
      const k = v.tokens.find(x => x.id === id);
      await act("edit", {id, patch:{cond:[...k.cond.filter(c => c !== "flinched"), "stunned"]}}); takePool(t, "shadow", 2); say(`${k.name}: Вздрогнул → Оглушён (Nefarious Stagger, ${t.name})`); tableRefresh();
    }, useBtn("shadow", 2))}</div>`);
  }
  if (pathAt(t, "tactician", 2)) {
    rows.push(`<div class="tprow">${pool("tactic")}${pick("tp-heal", tpTargets(ctx))}<input id="tp-n" class="num tpn" type="number" min="1" max="${Math.max(1, poolOf(t, "tactic").left)}" value="1" aria-label="Сколько очков">${btn_("theal", "+1d4 к лечению за очко", async () => {
      const target = selVal("tp-heal"), n = Math.max(1, Math.min(poolOf(t, "tactic").left, num(document.getElementById("tp-n")?.value, 1)));
      if (!target) return;
      const spec = Array(n).fill(4), vals = await tpRoll(spec, `${t.name}: тактика, лечение`, 100);
      try { await tableOp("heal", {id:ctx.k.id, target, dice:vals.map(x => [4, x]), label:`Лечение тактика (${n} оч.)`}); takePool(t, "tactic", n); tableRefresh(); } catch {}
    }, useBtn("tactic", 1))}</div>`);
    if (pathAt(t, "tactician", 5)) rows.push(`<div class="tprow">${pick("tp-aim", mons)}${btn_("aimed", "Направленный удар (2)", () => {
      const p = t.team.find(x => x.id === selVal("tp-aim")); if (!p) return;
      if (!p.fx.includes("aimed")) p.fx.push("aimed");
      takePool(t, "tactic", 2); say(`${t.name}: «Направленный удар» для ${monName(p)}: урон бросается дважды, берётся лучший`);
    }, useBtn("tactic", 2))}</div>`);
  }
  if (pathAt(t, "ranger", 9)) rows.push(`<div class="tprow"><span class="small">Партнёр дня${pathAt(t, "ranger", 15) ? " (преимущество приёмами его типа)" : ""}:</span>${t.team.filter(p => !p.boxed).map(p => btn_("partner-" + p.id, `${t.partner === p.id ? "✓ " : ""}${esc(monName(p))}`, () => { t.partner = t.partner === p.id ? "" : p.id; commit(); })).join("")}</div>`);
  if (!rows.length) rows.push('<p class="small">Умения этого пути помечены в листе: отдельных кнопок на столе у них нет.</p>');
  return rows.join("");
}
function drawPower() {
  const box = $("#tbpow");
  if (!box) return;
  const ctx = tpCtx();
  if (!ctx) { box.innerHTML = ""; return; }
  const chips = tpChips(ctx);
  const hasPools = resources(ctx.t).some(r => r[0] !== "hd" && ["battle", "skill", "research", "cheer", "chef", "shadow", "tactic", "spirit"].includes(r[0]));
  const open = tp.open && hasPools;
  const body = open ? (tp.runs ||= {}, `<div class="tpwin"><b>${esc(PATHS[ctx.t.path][0])} · ${esc(ctx.t.name)}</b>${tpBody(ctx)}<button class="btn mini subtle" data-act="tptoggle">Свернуть</button></div>`) : "";
  const sig = chips + body + hasPools + open;
  if (box.dataset.sig === sig) return;
  const typing = document.activeElement && box.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (typing) return;
  box.dataset.sig = sig;
  box.innerHTML = `${chips ? `<div class="tpchips">${chips}</div>` : ""}${body}${hasPools && !open ? '<button class="tpopen" data-act="tptoggle">Умения тренера</button>' : ""}`;
}
const tpActions = {
  tptoggle:() => { tp.open = !tp.open; const b = $("#tbpow"); if (b) b.dataset.sig = ""; drawPower(); },
  tprun:async id => { const fn = tp.runs?.[id]; if (!fn) return; try { await fn(); } finally { const b = $("#tbpow"); if (b) b.dataset.sig = ""; drawPower(); } },
};
