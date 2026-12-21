/* ================= обмен покемонами между листами на сервере =================
   Сервер только сводит двух игроков и отмечает подтверждения. Свой лист каждый браузер меняет сам:
   когда подтвердили оба, отданный покемон заменяется полученным. Повторное применение невозможно —
   лист помнит коды применённых обменов (t.trades), а номер нового покемона выводится из кода,
   поэтому два устройства одного игрока получают одинаковый результат. */
const TRADE_RE = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;
const TRADES_KEY = KEY + "-trades";
const POLL_MS = 3000;

/* ---------- что запомнено об обменах (нужно, чтобы помнить о них и без сети) ---------- */
const readTrades = () => {
  try {
    const list = JSON.parse(localStorage.getItem(TRADES_KEY));
    return Array.isArray(list) ? list.filter(x => x && TRADE_RE.test(x.code) && SID_RE.test(x.sid) && SID_RE.test(x.mon)) : [];
  } catch { return []; }
};
const writeTrades = list => { try { localStorage.setItem(TRADES_KEY, JSON.stringify(list)); } catch {} };
const tradeLock = (monId, sid = T().id) => API && !viewMode ? readTrades().find(x => x.sid === sid && x.mon === monId) : null;
const openTradeOf = sid => readTrades().find(x => x.sid === sid);

const SIDES = ["a", "b"];
const otherSide = k => k === "a" ? "b" : "a";
/* моя сторона: сервер сообщает номер листа только владельцу этой стороны */
const mySide = (v, sid) => SIDES.find(k => v?.[k]?.sid === sid) || SIDES.find(k => v?.[k]?.sid);

/* запомнить незавершённые обмены из ответа сервера */
function noteTrades(views, replace) {
  const touched = new Set(views.map(v => v.code));
  const kept = replace ? [] : readTrades().filter(x => !touched.has(x.code));
  for (const v of views) {
    if (v.state !== "open") continue;
    for (const k of SIDES) {
      const x = v[k];
      if (x?.sid && SID_RE.test(x.sid) && SID_RE.test(x.mon?.id)) kept.push({code:v.code, sid:x.sid, mon:x.mon.id, rev:v.rev, joined:!!v.b});
    }
  }
  writeTrades(kept);
}
function dropNoted(code) {
  const before = readTrades(), left = before.filter(x => x.code !== code);
  if (left.length !== before.length) writeTrades(left);
}

/* ---------- покемон в пути ---------- */
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(n => [n, x[n]])) : x);
/* чужие данные проходят ту же чистку, что и любой загружаемый лист */
function cleanMon(raw) {
  try { return cleanTrainer({...newTrainer(), team:[JSON.parse(JSON.stringify(raw))]}).team[0] || null; } catch { return null; }
}
/* как покемон уходит из листа: с отметкой первого тренера, без мега-формы и разовых отметок боя.
   Если отдаёт сам первый тренер, запоминается связь: вернувшись, покемон получит её обратно */
function offerMon(t, p) {
  const m = JSON.parse(JSON.stringify(p));
  if (!isOutsider(t, p)) m.otBond = p.bond;
  m.ot = otOf(t, p);
  m.mega = "";
  m.fx = [];
  m.boxed = false;
  return cleanMon(m);
}
const offerBody = (t, p) => ({sid:t.id, name:String(t.name).slice(0, 60), no:trainerNo(t), mon:offerMon(t, p)});
/* каким покемон станет у тренера t */
function arriving(t, raw) {
  const m = cleanMon(raw);
  if (!m) return null;
  const home = !!m.ot && m.ot.no === trainerNo(t);
  m.bond = home ? m.otBond ?? 0 : 0;
  if (home) delete m.otBond;
  return m;
}

/* перенести состоявшийся обмен в свой лист */
function applyTrade(v, k) {
  const mine = v[k], theirs = v[otherSide(k)], t = localOf(mine.sid);
  if (!t || t.trades?.includes(v.code)) return false;
  const got = arriving(t, theirs.mon);
  if (!got) return false;
  got.id = "t" + v.code.toLowerCase();
  const i = t.team.findIndex(p => p.id === mine.mon.id);
  if (i >= 0) {
    got.boxed = t.team[i].boxed;                     /* новый покемон встаёт на место отданного */
    t.team[i] = got;
  } else {
    got.boxed = t.team.filter(p => !p.boxed).length >= SLOTS[t.level-1];
    t.team.push(got);
  }
  t.trades = [...(t.trades || []), v.code].slice(-100);
  if (ui.screen === "mon" && T() === t && ui.mon === mine.mon.id) ui.mon = got.id;
  commit();
  const given = cleanMon(mine.mon);
  notify(`Обмен состоялся: «${t.name}» отдал ${given ? monName(given) : "покемона"} и получил ${monName(got)}`);
  if (tradeOpenNow() && swap.code === v.code && !swap.busy) drawTrade();
  return true;
}
/* лист отправлен на сервер (или не должен туда отправляться) — серверу можно сказать, что покемон получен */
function mayAck(sid) {
  const t = localOf(sid), m = metaOf(readSync(), sid);
  return !m || !!m.gone || m.auto === false || !dirty(t, m);
}
/* можно ли сейчас менять лист: не поверх конфликта и не поверх версии с сервера, которой тут ещё не видели */
function mayApply(sid) {
  const m = metaOf(readSync(), sid);
  if (m && !m.gone && (m.conflict || (syncInfo.remote?.get(sid) || 0) > (m.rev || 0))) return false;
  return !uiBusy();
}
/* вызывается после каждой синхронизации */
async function tradeCheck(key) {
  let list;
  try { list = (await api("GET", "/trades", null, key)).trades; }
  catch (e) { if (e.status === 404) return; throw e; }         /* сервер ещё без обменов */
  if (!Array.isArray(list)) return;
  const before = new Map(readTrades().map(x => [x.code + x.sid, x]));
  noteTrades(list, true);
  let redraw = before.size !== readTrades().length;
  for (const v of list) {
    if (!TRADE_RE.test(v.code)) continue;
    for (const k of SIDES) {
      const x = v[k];
      if (!x?.sid || !localOf(x.sid)) continue;
      if (v.state === "open") {
        const old = before.get(v.code + x.sid), partner = v[otherSide(k)];
        if (partner && !x.ok && old && old.rev !== v.rev) {
          const theirs = cleanMon(partner.mon);
          notify(`Обмен: ${partner.name} предлагает ${theirs ? monName(theirs) : "покемона"}. Откройте «Обмен» у тренера «${localOf(x.sid).name}».`);
          redraw = true;
        }
        continue;
      }
      if (!localOf(x.sid).trades?.includes(v.code) && (!mayApply(x.sid) || !applyTrade(v, k))) continue;
      if (!x.applied && mayAck(x.sid)) await api("POST", `/trades/${v.code}/applied`, {sid:x.sid}, key);
    }
  }
  if (redraw && !uiBusy()) render();
}

/* ---------- окно ---------- */
const swap = {code:null, view:null, error:"", note:"", busy:false, qr:false, picking:false, tmp:"", sid:""};
let swapTimer = 0;
const tradeKey = () => readSync()?.key || (swap.tmp ||= newKey());
const tradeProblem = e => ({
  "no-trade":"такого обмена нет: код неверный, обмен отменён, истёк или уже занят другим игроком",
  "taken":"к этому обмену уже присоединился другой игрок",
  "same-sheet":"нельзя меняться с самим собой тем же тренером",
  "already":"у этого тренера уже есть незавершённый обмен",
  "too-many-trades":"слишком много незавершённых обменов",
  "done":"обмен уже состоялся",
  "changed":"предложение успело измениться, проверьте карточки ещё раз",
  "not-found":"сервер ещё не обновлён: обмен на нём не поддерживается",
  "too-big":"покемон слишком большой: уменьшите картинку или заметки",
}[e.code] || apiProblem(e));

function monCard(p, from, title) {
  if (!p) return `<div class="tradecard"><h4>${title}</h4><p class="small warn">Эти данные не получилось прочитать.</p></div>`;
  const s = sp(p), ot = p.ot || {n:from.name, no:from.no};
  return `<div class="tradecard"><h4>${title}</h4>
    <div class="tradeart">${portrait(p)}</div>
    <p><b>${esc(monName(p))}</b>${p.shiny ? " ✨" : ""} ${p.gender === "male" ? "♂" : p.gender === "female" ? "♀" : ""}<br><span class="small">${esc(s.n)} · ур. ${p.level} · SR ${srText(s.sr)}</span></p>
    ${types(typesOf(p))}
    <p class="small"><b>ОТ:</b> ${esc(ot.n)} · №${ot.no}</p>
    <p class="small"><b>Приёмы:</b> ${p.moves.map(x => esc(DATA.moves[x.id].n)).join(", ") || "нет"}</p>
    <p class="small"><b>Держит:</b> ${p.items.map(id => esc(DATA.items[id][0])).join(", ") || "ничего"}</p>
    <p class="small"><b>Характер:</b> ${esc(natureName(p.nature))}${DATA.abilities[p.abil] ? ` · <b>Способность:</b> ${esc(DATA.abilities[p.abil][0])}` : ""}</p></div>`;
}
/* что будет с полученным покемоном у этого тренера */
function arrivalNotes(t, raw) {
  const m = arriving(t, raw);
  if (!m) return "";
  const home = !!m.ot && m.ot.no === trainerNo(t);
  return `<ul class="small mdl">${home ? `<li>Покемон возвращается к своему первому тренеру: связь станет <b>${sign(m.bond)}</b>, как была.</li>`
    : "<li>Связь у нового тренера начнётся с <b>0</b>.</li><li>Опыт, начисленный кнопкой «+ опыт», идёт <b>×1,5</b>.</li>"}
    ${sp(m).sr > maxSr(t) ? `<li class="warn">SR ${srText(sp(m).sr)} выше вашего максимума (${srText(maxSr(t))}): слушаться не будет.</li>` : ""}</ul>`;
}
const foot = (...buttons) => `<div class="addrow dlgfoot">${buttons.join("")}</div>`;
const swapButton = (act, label, cls = "btn", arg = "") => `<button class="${cls}" data-act="${act}" data-arg="${esc(arg)}"${swap.busy ? " disabled" : ""}>${label}</button>`;

function monPicker(t) {
  if (!t.team.length) return '<p class="warn small">У этого тренера нет покемонов.</p>';
  return `<div class="list">${t.team.map(p => swapButton("tradepick", `${sprite(p.sp, p.shiny, p.items[0])}<b class="grow">${esc(monName(p))}</b><span class="small">ур. ${p.level}</span>`, "tradepick", p.id)).join("")}</div>`;
}
const trainerSelect = sid => {
  const list = state.chars.filter(c => !isBlank(c));
  return list.length > 1 ? `<label class="small">Тренер: <select id="tradetrainer">${list.map(c => `<option value="${esc(c.id)}"${c.id === sid ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>` : "";
};
const needServer = t => { const m = metaOf(readSync(), t.id); return !m || !m.rev || !!m.gone; };
const serverNote = t => needServer(t) ? `<p class="small soft">Лист «${esc(t.name)}» при этом сохранится на сервер: без этого обменяться нельзя.</p>` : "";

function tradeBody() {
  const error = swap.error ? `<p class="warn small" role="alert">Не получилось: ${esc(swap.error)}.</p>` : "";
  const note = swap.note ? `<p class="small" role="status"><b>${esc(swap.note)}</b></p>` : "";
  const v = swap.view;
  if (!swap.code) {
    return `<p class="small">Чтобы <b>предложить</b> обмен, откройте покемона, нажмите рюкзачок и «Обмен».</p>
      <p class="small">Получили код от другого игрока? Введите его:</p>
      <div class="addrow"><input id="tradecode" autocomplete="off" autocapitalize="characters" maxlength="200" placeholder="Код или ссылка" aria-label="Код обмена">${swapButton("tradego","Открыть")}</div>${error}${foot(btn("close","Закрыть","","btn subtle"))}`;
  }
  if (!v) return `${error || '<p class="small">Загружаю обмен…</p>'}${foot(btn("close","Закрыть","","btn subtle"))}`;
  const k = mySide(v, swap.sid);

  if (!k) {                                          /* меня здесь ещё нет: это приглашение */
    const t = localOf(swap.sid) || T(), a = v.a, theirs = cleanMon(a.mon);
    const ready = !isBlank(t) && t.team.length;
    return `<p><b>${esc(a.name)}</b> предлагает обмен.</p><div class="tradecards">${monCard(theirs, a, "Вам предлагают")}</div>
      ${arrivalNotes(t, a.mon)}<h4>Кого отдаёте взамен?</h4>${trainerSelect(t.id)}
      ${ready ? monPicker(t) + serverNote(t) : '<p class="warn small">Сначала создайте тренера с покемоном, а потом снова откройте эту ссылку или введите код ' + esc(v.code) + ".</p>"}${error}${foot(btn("close","Не сейчас","","btn subtle"))}`;
  }
  const t = localOf(v[k].sid), me = v[k], them = v[otherSide(k)];
  const mine = cleanMon(me.mon);
  if (v.state === "done") {
    const got = them && t ? arriving(t, them.mon) : null, here = t?.trades?.includes(v.code);
    return `<p><b>Обмен состоялся!</b> ${here ? "Новый покемон уже в вашем листе." : "Покемон появится в листе, как только синхронизация это позволит."}</p>
      <div class="tradecards">${monCard(got, them, "Получен")}</div>${foot(here ? btn("tradeshow","Открыть покемона", v.code, "btn success") : "", btn("close","Готово","","btn"))}`;
  }
  if (!t) return `<p class="warn small">Тренера из этого обмена на этом устройстве нет.</p>${foot(swapButton("tradecancel","Отменить обмен","btn subtle"), btn("close","Закрыть","","btn"))}`;
  if (swap.picking) return `<h4>Кого отдаёте?</h4><p class="small soft">После замены обоим придётся подтвердить заново.</p>${monPicker(t)}${error}${foot(swapButton("tradeback","Назад","btn subtle"))}`;
  if (!them) {
    const url = pageUrl() + "#/trade/" + v.code;
    return `<p class="small">Отправьте другу код или ссылку. Они дают доступ только к этому обмену, а не к вашему листу.</p>
      <p class="paircode">${esc(v.code)}</p>${copyRow("tradelink", url, "Ссылка на обмен")}
      <div class="addrow">${swapButton("tradeqr", swap.qr ? "Скрыть QR-код" : "Показать QR-код", "btn subtle")}</div>
      ${swap.qr ? `<div class="qrbox">${qrSvg(url)}</div>` : ""}
      <div class="tradecards">${monCard(mine, me, "Вы отдаёте")}</div>
      <p class="small soft">Жду второго игрока… Окно можно закрыть: обмен подождёт двое суток.</p>${note}${error}
      ${foot(swapButton("tradeswap","Другой покемон","btn subtle"), swapButton("tradecancel","Отменить обмен","btn subtle"), btn("close","Закрыть","","btn"))}`;
  }
  const mark = (ok, yes, no) => `<span class="tradeok${ok ? " on" : ""}">${ok ? "✓ " + yes : "… " + no}</span>`;
  return `<p class="small">Обмен с тренером <b>${esc(them.name)}</b>. Меняется только после двух подтверждений.</p>
    <div class="tradecards">${monCard(mine, me, "Вы отдаёте")}${monCard(cleanMon(them.mon), them, "Вы получаете")}</div>
    ${arrivalNotes(t, them.mon)}
    <p class="tradeoks">${mark(me.ok, "Вы подтвердили", "Вы ещё не подтвердили")}${mark(them.ok, esc(them.name) + " подтвердил(а)", "Ждём: " + esc(them.name))}</p>
    ${note}${error}
    ${foot(swapButton("tradeok", me.ok ? "Снять подтверждение" : "Подтвердить обмен", me.ok ? "btn subtle" : "btn success"),
      swapButton("tradeswap","Другой покемон","btn subtle"), swapButton("tradecancel","Отменить обмен","btn subtle"), btn("close","Закрыть","","btn"))}`;
}
function drawTrade() {
  const was = dlg.open && dlg.dataset.win === "trade";
  const top = was ? dlg.scrollTop : 0, typed = was ? $("#tradecode")?.value : "";
  dialog("Обмен покемонами", tradeBody());
  dlg.dataset.win = "trade";
  swap.drawn = lookOf(swap.view);
  dlg.scrollTop = top;
  if (typed && $("#tradecode")) $("#tradecode").value = typed;
}
const tradeOpenNow = () => dlg.open && dlg.dataset.win === "trade";
const lookOf = v => v ? stable([v.state, v.rev, v.a?.ok, v.b?.ok, !!v.b, localOf(swap.sid)?.trades?.includes(v.code), SIDES.map(k => has(DATA.species, v[k]?.mon?.sp) && !!artOf(v[k].mon.sp))]) : "";

async function loadTrade(quiet) {
  const code = swap.code;
  if (!code) return;
  const error = swap.error;
  try {
    const v = await api("GET", "/trades/" + code, null, tradeKey());
    if (swap.code !== code || swap.busy) return;
    swap.view = v;
    swap.error = "";
    noteTrades([v]);
    if (v.state === "done" && v[mySide(v, swap.sid)]?.sid) await syncNow();
  } catch (e) {
    if (swap.code !== code || swap.busy) return;
    if (e.status === 404) { dropNoted(code); swap.view = null; }
    if (!quiet || e.status === 404) swap.error = tradeProblem(e);
  }
  if (tradeOpenNow() && (lookOf(swap.view) !== swap.drawn || swap.error !== error)) { drawTrade(); render(); }
}
function openTrade(code, sid = T().id) {
  closeMenu();
  Object.assign(swap, {code:code || null, view:null, error:"", note:"", busy:false, qr:false, picking:false, sid});
  drawTrade();
  pollTrade();
  if (code) loadTrade();
}
/* пока окно открыто, спрашиваем сервер, не сделал ли что-то другой игрок */
function pollTrade() {
  clearInterval(swapTimer);
  swapTimer = setInterval(() => {
    if (!tradeOpenNow() || !swap.code || swap.view?.state === "done") return clearInterval(swapTimer);
    if (!swap.busy && document.visibilityState === "visible" && !/^(INPUT|SELECT)$/.test(document.activeElement?.tagName)) loadTrade(true);
  }, POLL_MS);
}
/* действие в окне: кнопки заперты, ошибка показывается там же */
async function inTrade(work) {
  if (swap.busy) return;
  swap.busy = true;
  swap.error = swap.note = "";
  drawTrade();
  let failed = null;
  try { await work(); }
  catch (e) { if (!e.stale) { failed = e; swap.error = tradeProblem(e); } }
  swap.busy = false;
  if (failed && ["changed", "done", "no-trade"].includes(failed.code)) { const text = swap.error; await loadTrade(true); swap.error = text; }
  drawBadge();
  render();
  if (tradeOpenNow()) drawTrade();
}
function seen(v) {
  swap.view = v;
  swap.picking = false;
  noteTrades([v]);
}
/* лист должен лежать на сервере; заодно отправляем его свежим */
async function onServer(id) {
  if (needServer(localOf(id))) await uploadSheet(id);
  else await syncNow();
  if (needServer(localOf(id))) throw {code:"", status:0};
}

const tradeActions = {
  trade:() => { const mine = openTradeOf(T().id); openTrade(mine?.code); },
  tradeenter:() => openTrade(null),
  tradego:() => {
    const text = $("#tradecode").value.trim(), code = (/#\/trade\/(\w+)/.exec(text)?.[1] || text).toUpperCase().replace(/[\s-]/g, "");
    if (!TRADE_RE.test(code)) { swap.error = "это не похоже на код обмена (8 знаков)"; return drawTrade(); }
    openTrade(code);
  },
  /* из окна «Обмен» у покемона */
  tradenew:() => {
    const t = T(), p = M(), mine = openTradeOf(t.id);
    if (mine) { openTrade(mine.code); swap.note = "У этого тренера уже есть незавершённый обмен: сначала закончите или отмените его."; return drawTrade(); }
    openTrade(null, t.id);
    inTrade(async () => {
      await onServer(t.id);
      const key = readSync().key;
      try { seen(await api("POST", "/trades", offerBody(localOf(t.id), localOf(t.id).team.find(x => x.id === p.id)), key)); }
      catch (e) { if (e.code !== "already") throw e; seen(await api("GET", "/trades/" + e.data.code, null, key)); swap.note = "У этого тренера уже есть незавершённый обмен."; }
      swap.code = swap.view.code;
      pollTrade();
    });
  },
  tradepick:monId => {
    const v = swap.view, k = mySide(v, swap.sid), sid = k ? v[k].sid : swap.sid, t = localOf(sid), p = t?.team.find(x => x.id === monId);
    if (!p) return;
    inTrade(async () => {
      await onServer(sid);
      swap.sid = sid;
      seen(await api("PUT", "/trades/" + v.code, offerBody(localOf(sid), localOf(sid).team.find(x => x.id === monId)), readSync().key));
      swap.note = "Предложение отправлено. Проверьте карточки и подтвердите обмен.";
    });
  },
  tradeok:() => {
    const v = swap.view, k = mySide(v, swap.sid), me = v[k], t = localOf(me.sid);
    const p = t.team.find(x => x.id === me.mon.id);
    inTrade(async () => {
      const key = readSync().key;
      if (!me.ok) {
        if (!p) { swap.note = "Этого покемона больше нет в вашей команде: выберите другого или отмените обмен."; return; }
        /* покемон изменился с тех пор, как его предложили: сначала показываем нынешнего */
        if (stable(offerMon(t, p)) !== stable(cleanMon(me.mon))) {
          seen(await api("PUT", "/trades/" + v.code, offerBody(t, p), key));
          swap.note = "Ваш покемон изменился после предложения, поэтому карточка обновлена. Проверьте и подтвердите ещё раз.";
          return;
        }
        await syncNow();
      }
      seen(await api("POST", `/trades/${v.code}/ok`, {sid:me.sid, rev:v.rev, ok:!me.ok}, key));
      if (swap.view.state === "done") await syncNow();
    });
  },
  tradeswap:() => { swap.picking = true; swap.error = swap.note = ""; drawTrade(); },
  tradeback:() => { swap.picking = false; drawTrade(); },
  tradeqr:() => { swap.qr = !swap.qr; drawTrade(); },
  tradecancel:() => inTrade(async () => {
    const code = swap.code;
    try { await api("DELETE", "/trades/" + code, null, readSync().key); }
    catch (e) { if (e.status !== 404) throw e; }
    dropNoted(code);
    clearInterval(swapTimer);
    dlg.close();
    notify("Обмен отменён, покемоны остались у своих тренеров");
  }),
  tradeshow:code => {
    const t = localOf(swap.view?.[mySide(swap.view, swap.sid)]?.sid);
    const p = t?.team.find(x => x.id === "t" + code.toLowerCase());
    dlg.close();
    if (!p) return;
    state.cur = t.id;
    Object.assign(ui, {section:"trainers", screen:"mon", mon:p.id, edit:false, mobileList:false});
    commit();
  },
};
