/* ================= музыка стола =================
 * Это не плеер листа: ставит мастер, слышат все, кто за столом. Громкость у каждого своя.
 * Сам звук играет YouTube в браузере каждого участника; стол рассылает только «что и с какого места». */
const TMUSIC_KEY = "poke5e-table-music-v1";
const tmusic = {cur:NaN, curAt:0, vid:"", idx:NaN, jumpAt:0, reportAt:0, showVideo:false, key:"", playing:false, ready:false, state:-1, stable:-1, timer:0, check:0, length:0, pos:0, got:0, open:false, mini:false, blocked:false, volume:35, muted:false, tracks:[]};
try {
  const saved = JSON.parse(localStorage.getItem(TMUSIC_KEY)) || {};
  if (Number.isFinite(saved.volume)) tmusic.volume = volumeOf(saved.volume);
  tmusic.muted = saved.muted === true;
  tmusic.showVideo = saved.showVideo === true;
  tmusic.tracks = (Array.isArray(saved.tracks) ? saved.tracks : []).filter(x => x && typeof x.url === "string" && typeof x.name === "string").slice(0, 60);
} catch {}
const saveTmusic = () => { try { localStorage.setItem(TMUSIC_KEY, JSON.stringify({volume:tmusic.volume, muted:tmusic.muted, showVideo:tmusic.showVideo, tracks:tmusic.tracks})); } catch {} };
const tFrame = () => document.querySelector("#tbm-player iframe");
const tTell = message => tFrame()?.contentWindow?.postMessage(JSON.stringify(message), PLAYER);
const tCommand = (func, ...args) => tTell({event:"command", func, args});
const tVolume = () => { tCommand("setVolume", tmusic.volume); tCommand(tmusic.muted || !tmusic.volume ? "mute" : "unMute"); };
/* с какой секунды должна звучать дорожка прямо сейчас */
const tNow = () => tmusic.pos + (tmusic.playing ? (performance.now() - tmusic.got) / 1000 : 0);
const tSeek = () => { if (tmusic.length > 0 && tb?.view?.music && !tb.view.music.list) tCommand("seekTo", tNow() % tmusic.length, true); };

function tBox() {
  let box = document.getElementById("tbmusic");
  if (box) return box;
  box = document.createElement("aside");
  box.id = "tbmusic";
  box.innerHTML = `<button class="m-toggle" data-act="tbm" aria-label="Музыка стола" title="Музыка стола">♫</button>
    <div class="music-panel"><div class="music-head"><b id="tbm-title"></b><button data-act="tbmmini" aria-label="Свернуть (музыка продолжит играть)" title="Свернуть (музыка продолжит играть)">▁</button></div>
      <div id="tbm-player"></div><div id="tbm-ask"></div>
      <div class="m-bar" id="tbm-bar" hidden><span id="tbm-time">0:00</span><input id="tbm-seek" type="range" min="0" max="1" step="1" value="0" aria-label="Место в дорожке"><button class="btn mini subtle" data-act="tbmvideo" id="tbm-vidtoggle"></button></div>
      <div class="m-vol"><button id="tbm-mute" data-act="tbmmute"></button><input id="tbm-volume" type="range" min="0" max="100" step="1" aria-label="Громкость у вас"><output id="tbm-volnum" for="tbm-volume"></output></div>
      <div id="tbm-list"></div></div>`;
  box.addEventListener("input", e => {
    if (e.target.id !== "tbm-volume") return e.target.setCustomValidity?.("");
    tmusic.volume = volumeOf(e.target.value); tmusic.muted = false; tVolume(); tDrawVolume();
  });
  box.addEventListener("change", e => {
    if (e.target.id === "tbm-volume") saveTmusic();
    /* мастер двигает ползунок — все догоняют */
    if (e.target.id === "tbm-seek" && tb?.view?.gm && tb.view.music) {
      const pos = Math.max(0, Math.round(Number(e.target.value) || 0));
      tCommand("seekTo", pos, true); tmusic.cur = pos; tmusic.curAt = performance.now();
      tReport(true);
    }
  });
  document.body.appendChild(box);
  return box;
}
function tDrawVolume() {
  const off = tmusic.muted || !tmusic.volume, mute = document.getElementById("tbm-mute");
  if (!mute) return;
  document.getElementById("tbm-volume").value = tmusic.volume;
  document.getElementById("tbm-volnum").textContent = off ? "выкл" : tmusic.volume + "%";
  mute.textContent = off ? "🔇" : tmusic.volume < 50 ? "🔉" : "🔊";
  mute.setAttribute("aria-label", off ? "Включить звук у себя" : "Выключить звук у себя");
}
/* браузер может не дать звук без нажатия: тогда показываем кнопку */
function tWatch() {
  clearTimeout(tmusic.check);
  tmusic.check = setTimeout(() => {
    if (!tFrame() || !tmusic.playing || tmusic.state === 1 || tmusic.state === 3) return;
    tmusic.blocked = true; tmusic.open = true; tmusic.mini = false; tDraw();
  }, 4000);
}
const tDrop = () => { document.getElementById("tbm-player")?.replaceChildren(); tmusic.ready = false; };
function tMount() {
  const m = tb?.view?.music;
  if (!m) return;
  tmusic.state = tmusic.stable = -1; tmusic.length = 0; tmusic.blocked = false; tmusic.ready = false; tmusic.cur = NaN; tmusic.vid = ""; tmusic.idx = NaN;
  if (!canEmbed()) return;
  const frame = document.createElement("iframe");
  /* у игроков кнопок самого YouTube нет: музыкой управляет мастер */
  Object.assign(frame, {src:embedUrl(m) + (tb.view.gm ? "" : "&controls=0&disablekb=1"), title:"Музыка стола (YouTube)", allow:"autoplay; encrypted-media; picture-in-picture", referrerPolicy:"strict-origin-when-cross-origin"});
  frame.addEventListener("load", () => { tTell({event:"listening", id:"pokednd-table"}); [200, 1000, 2500].forEach(ms => setTimeout(tVolume, ms)); });
  document.getElementById("tbm-player").replaceChildren(frame);
  tWatch();
}
/* новую дорожку грузим в тот же плеер: iPhone и iPad, раз разрешив ему звук, не спрашивают снова */
function tStart(m) {
  if (!tFrame() || !tmusic.ready || (m.video && m.list)) return tMount();
  tmusic.state = tmusic.stable = -1; tmusic.length = 0; tmusic.blocked = false; tmusic.cur = NaN; tmusic.vid = ""; tmusic.idx = NaN;
  tCommand("loadPlaylist", m.list ? {list:m.list, listType:"playlist"} : [m.video]);
  [300, 1500].forEach(ms => setTimeout(() => { tCommand("setLoop", true); tVolume(); }, ms));
  tWatch();
}
/* Мастер нажал паузу или пуск прямо на видео — это действует на всех. У игрока своя пауза отменяется. */
function tState(now) {
  if (now !== 1 && now !== 2) return;                            // буферизация и прочее — не нажатия
  const gm = tb?.view?.gm, was = tmusic.stable;
  tmusic.stable = now;
  if (now === 1 && tmusic.blocked) { tmusic.blocked = false; tDraw(); }
  if (now === 1 && !tmusic.playing && !(gm && was === 2)) return tCommand("pauseVideo");
  const paused = now === 2 && was === 1, resumed = now === 1 && was === 2;
  if (!paused && !resumed) return;
  clearTimeout(tmusic.timer);
  tmusic.timer = setTimeout(() => {                              // перемотка и смена дорожки мигают паузой — ждём
    const m = tb?.view?.music;
    if (!m || document.visibilityState !== "visible") return;     // телефон сам останавливает видео в свёрнутой вкладке
    if (paused && tmusic.state === 2 && m.playing) { if (gm) act("music", {do:"pause"}).then(tableRefresh); else { tCommand("playVideo"); tWatch(); } }
    else if (resumed && gm && tmusic.state === 1 && !m.playing) act("music", {do:"resume"}).then(tableRefresh);
  }, 700);
}
/* вернулись во вкладку: если мастерская музыка играет, а у нас встала — запускаем */
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && tmusic.playing && tmusic.state === 2) tCommand("playVideo"); });
/* звук не пустили без нажатия — тогда подойдёт любое нажатие на странице */
document.addEventListener("pointerdown", e => { if (tmusic.blocked && tmusic.playing && !e.target.closest?.("#tbm-ask")) tCommand("playVideo"); }, true);
window.addEventListener("message", e => {
  const frame = tFrame();
  if (!frame || e.origin !== PLAYER || e.source !== frame.contentWindow) return;
  let data;
  try { data = JSON.parse(e.data); } catch { return; }
  tmusic.ready = true;
  if (data?.event === "onReady") tVolume();
  const info = data?.info;
  if (!info || typeof info !== "object") return;
  if (Number.isFinite(info.playerState) && info.playerState !== tmusic.state) {
    tmusic.state = info.playerState;
    tState(info.playerState);
  }
  if (Number.isFinite(info.currentTime)) { tmusic.cur = info.currentTime; tmusic.curAt = performance.now(); }
  if (typeof info.videoData?.video_id === "string") tmusic.vid = info.videoData.video_id;
  if (Number.isFinite(info.playlistIndex)) tmusic.idx = info.playlistIndex;
  tFollow();
  /* длина стала известна — догоняем тех, кто слушает давно */
  if (info.duration > 0 && !tmusic.length) { tmusic.length = info.duration; tVolume(); if (tNow() > 3) tSeek(); }
});
/* ---- синхронность ----
 * Мастер сообщает столу, на каком месте он слушает (раз в 12 с, а также сразу, когда он перемотал или сменилась дорожка списка).
 * Остальные сверяются с этим местом и подтягиваются, если разошлись больше чем на 3,5 секунды. */
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function tReport(force) {
  const m = tb?.view?.music;
  if (!m || !tb.view.gm || !Number.isFinite(tmusic.cur) || (!force && (!tmusic.playing || tmusic.state !== 1 || document.visibilityState !== "visible"))) return;
  const now = performance.now(), want = tNow(), span = tmusic.length || 1e9;
  const moved = Math.abs(tmusic.cur - (want % span)) > 2.5;
  const trackChanged = (tmusic.vid && tmusic.vid !== m.vid) || (Number.isFinite(tmusic.idx) && tmusic.idx !== m.idx);
  if (!force && !(moved || trackChanged) && now - tmusic.reportAt < 12000) return;
  if (!force && now - tmusic.reportAt < 1200) return;
  tmusic.reportAt = now;
  act("music", {do:"sync", pos:Math.round(tmusic.cur * 10) / 10, vid:tmusic.vid, ...(Number.isFinite(tmusic.idx) ? {idx:tmusic.idx} : {})});
}
function tFollow() {
  const m = tb?.view?.music;
  if (!m || !tmusic.playing || tmusic.state !== 1) return tDrawBar();
  if (tb.view.gm) tReport();
  else {
    const now = performance.now();
    if (m.list && Number.isFinite(m.idx) && Number.isFinite(tmusic.idx) && m.idx !== tmusic.idx && now - tmusic.jumpAt > 5000) { tmusic.jumpAt = now; tCommand("playVideoAt", m.idx); }
    else if (tmusic.length > 0 && Number.isFinite(tmusic.cur) && (!m.list || m.idx === undefined || m.idx === tmusic.idx)) {
      const want = tNow() % tmusic.length, here = tmusic.cur + (now - tmusic.curAt) / 1000;
      if (Math.abs(want - here) > 3.5 && now - tmusic.jumpAt > 4000) { tmusic.jumpAt = now; tCommand("seekTo", want, true); }
    }
  }
  tDrawBar();
}
let barAt = 0;
function tDrawBar() {
  const bar = document.getElementById("tbm-bar"), m = tb?.view?.music;
  if (!bar) return;
  bar.hidden = !m;
  if (!m) return;
  const now = performance.now(), seek = document.getElementById("tbm-seek"), gm = tb.view.gm;
  if (now - barAt < 500 && document.activeElement !== seek) return;
  barAt = now;
  const here = tmusic.playing && tmusic.state === 1 && Number.isFinite(tmusic.cur) ? tmusic.cur + (now - tmusic.curAt) / 1000 : Number.isFinite(tmusic.cur) ? tmusic.cur : tNow();
  seek.disabled = !gm;
  seek.max = Math.max(1, Math.round(tmusic.length || here + 1));
  if (document.activeElement !== seek) seek.value = Math.min(here, +seek.max);
  document.getElementById("tbm-time").textContent = `${fmtTime(Math.min(here, tmusic.length || here))}${tmusic.length ? " / " + fmtTime(tmusic.length) : ""}`;
  const toggle = document.getElementById("tbm-vidtoggle");
  toggle.textContent = tmusic.showVideo ? "Скрыть видео" : "Показать видео";
}
setInterval(() => { if (tb?.view?.music) tFollow(); }, 1000);
/* вызывается после каждого обновления стола и каждой перерисовки страницы */
function syncTableMusic() {
  const m = tb?.view?.music, shown = !!tb?.view && (ui.section === "table" || !!m);
  document.body.classList.toggle("tbmusic-on", shown || (TABLE_MODE && ui.section === "table"));
  if (!shown && !document.getElementById("tbmusic")) return;
  const box = tBox();
  box.hidden = !shown;
  if (!m) {
    if (tmusic.key) {
      if (tmusic.mini) tmusic.open = false;                   // свёрнутое так и остаётся закрытым, открытое — открытым
      tmusic.key = ""; tmusic.playing = false; tmusic.blocked = false; tmusic.mini = false;
      if (tb?.view && tFrame()) tCommand("stopVideo");        // плеер оставляем для следующей дорожки
    }
    if (!tb?.view) tDrop();                                  // ушли со стола
    return shown ? tDraw() : undefined;
  }
  const key = `${tb.code}:${m.n}`, was = tmusic.playing;
  tmusic.pos = m.pos; tmusic.got = performance.now();       // стол каждый раз присылает точное место
  tmusic.playing = m.playing;
  if (key !== tmusic.key) {
    tmusic.key = key;
    if (music.playing) stopMusic();                       // две музыки сразу не нужны
    if (m.playing) tStart(m); else tDrop();
  } else if (m.playing !== was) {
    if (!tFrame() && m.playing) tMount();
    else if (m.playing) { tSeek(); tCommand("playVideo"); }
    else { tCommand("pauseVideo"); tmusic.blocked = false; }
  }
  tDraw();
}
function tDraw() {
  const box = document.getElementById("tbmusic");
  if (!box || !tb?.view) return;
  const m = tb.view.music, gm = tb.view.gm;
  /* окно закрыто, а музыка играет: прячем свёрнутым, чтобы плеер не оказался в display:none */
  if (m?.playing && tFrame() && !tmusic.open) { tmusic.open = true; tmusic.mini = true; }
  box.className = `${tmusic.open ? "open" : ""} ${tmusic.mini ? "mini" : ""} ${m?.playing ? "playing" : ""} ${m ? "" : "idle"} ${gm ? "gm" : ""} ${tmusic.blocked ? "blocked" : ""} ${tmusic.showVideo ? "showvid" : ""}`;
  document.getElementById("tbm-title").textContent = m ? `${m.playing ? "♪" : "⏸"} ${m.title || "Музыка мастера"}` : "Музыка стола";
  const link = m && watchUrl(m);
  document.getElementById("tbm-ask").innerHTML = !m ? "" : !canEmbed() ? `<p class="small"><a href="${esc(link)}" target="_blank" rel="noopener">Открыть на YouTube</a></p>`
    : tmusic.blocked ? `<div class="row"><button class="btn mini success" data-act="tbmlisten">▶ Нажмите, чтобы слушать</button><a class="small" href="${esc(link)}" target="_blank" rel="noopener">на YouTube</a></div><p class="tiny soft">На iPhone и iPad нажмите ▶ прямо на видео.</p>` : "";
  box.querySelector(".m-vol").hidden = !m;
  tDrawVolume();
  const list = document.getElementById("tbm-list");
  if (list.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;   // мастер печатает
  const drafts = [list.querySelector("#tbm-name")?.value || "", list.querySelector("#tbm-url")?.value || ""];
  list.innerHTML = !gm ? `<p class="small soft">${m ? "Музыку ставит мастер. Громкость — только ваша." : "Мастер пока ничего не включил."}</p>`
    : `${m ? `<div class="row">${m.playing ? '<button class="btn mini" data-act="tbmdo" data-arg="pause">⏸ Пауза всем</button>' : '<button class="btn mini success" data-act="tbmdo" data-arg="resume">▶ Продолжить</button>'}<button class="btn mini danger" data-act="tbmdo" data-arg="stop">Стоп</button></div>` : ""}
      <ul>${tmusic.tracks.map((x, i) => `<li class="row"><button class="btn mini" data-act="tbmtrack" data-arg="${i}">▶</button><span class="grow">${esc(x.name)}</span><button class="btn mini subtle" data-act="tbmforget" data-arg="${i}" aria-label="Убрать из списка">✕</button></li>`).join("")}</ul>
      <input id="tbm-url" placeholder="Ссылка на видео или плейлист YouTube" aria-label="Ссылка YouTube" value="${esc(drafts[1])}">
      <input id="tbm-name" maxlength="60" placeholder="Название (Бой, Город…)" aria-label="Название дорожки" value="${esc(drafts[0])}">
      <div class="row"><button class="btn mini success" data-act="tbmplay">Включить всем</button><button class="btn mini subtle" data-act="tbmsave">В список</button></div>`;
}
const tPlay = (link, title) => act("music", {do:"play", video:link.video || "", list:link.list || "", title}).then(tableRefresh);
/* ссылка из полей мастера; null — если это не YouTube */
function tTyped() {
  const field = document.getElementById("tbm-url"), url = field.value.trim(), link = parseYouTube(url);
  if (!link) { field.setCustomValidity("Нужна ссылка на видео или плейлист YouTube"); field.reportValidity(); return null; }
  return {link, url, name:document.getElementById("tbm-name").value.trim().slice(0, 60)};
}
const tableMusicActions = {
  tbm:() => { if (tmusic.mini) tmusic.mini = false; else tmusic.open = true; tDraw(); },
  /* свернуть: плеер на месте и играет дальше */
  tbmmini:() => { if (tFrame() && tb?.view?.music) tmusic.mini = true; else tmusic.open = false; tDraw(); },
  tbmmute:() => {
    if (!tmusic.volume) { tmusic.volume = 35; tmusic.muted = false; }
    else tmusic.muted = !tmusic.muted;
    saveTmusic(); tVolume(); tDrawVolume();
  },
  tbmlisten:() => { tMount(); tDraw(); },                  // нажатие даёт браузеру право включить звук
  tbmplay:() => { const x = tTyped(); if (!x) return; document.activeElement?.blur?.(); tPlay(x.link, x.name); },
  tbmsave:() => {
    const x = tTyped();
    if (!x) return;
    tmusic.tracks = [...tmusic.tracks.filter(t => t.url !== x.url), {name:x.name || `Дорожка ${tmusic.tracks.length + 1}`, url:x.url}].slice(-60);
    saveTmusic();
    document.getElementById("tbm-url").value = ""; document.getElementById("tbm-name").value = ""; document.activeElement?.blur?.();
    tDraw();
  },
  tbmtrack:i => { const x = tmusic.tracks[+i], link = x && parseYouTube(x.url); if (link) tPlay(link, x.name); },
  tbmforget:i => { tmusic.tracks.splice(+i, 1); saveTmusic(); document.activeElement?.blur?.(); tDraw(); },
  tbmvideo:() => { tmusic.showVideo = !tmusic.showVideo; saveTmusic(); tDraw(); tDrawBar(); },
  tbmdo:what => act("music", {do:what}).then(tableRefresh),
};
Object.assign(tableActions, tableMusicActions);
