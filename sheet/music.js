/* ================= музыка родного региона: плейлисты пользователя с YouTube ================= */
const MUSIC_KEY = "poke5e-music-v1";
/* [id, название, как узнать регион в тексте, игры] */
const REGIONS = [
  ["kanto", "Канто", /канто|kanto/i, ["Red, Blue & Yellow", "FireRed & LeafGreen", "Let’s Go"]],
  ["johto", "Джото", /дж?о[хт]*то|johto/i, ["Gold, Silver & Crystal", "HeartGold & SoulSilver"]],
  ["hoenn", "Хоэнн", /хо[эе]нн|hoenn/i, ["Ruby, Sapphire & Emerald", "Omega Ruby & Alpha Sapphire"]],
  ["sinnoh", "Синно", /синно|sinnoh/i, ["Diamond, Pearl & Platinum", "Brilliant Diamond & Shining Pearl"]],
  ["hisui", "Хисуи", /хисуи|hisui/i, ["Legends: Arceus"]],
  ["unova", "Юнова", /юнова|унова|unova/i, ["Black & White", "Black 2 & White 2"]],
  ["kalos", "Калос", /калос|kalos|люмиоз|lumiose/i, ["X & Y", "Legends: Z-A"]],
  ["alola", "Алола", /алола|alola/i, ["Sun & Moon", "Ultra Sun & Ultra Moon"]],
  ["galar", "Галар", /галар|galar/i, ["Sword & Shield"]],
  ["paldea", "Палдеа", /палде|paldea/i, ["Scarlet & Violet"]],
];
const music = {links:{}, region:"", open:false, mini:false, playing:"", edit:false, volume:35, muted:false};
const volumeOf = x => Math.min(100, Math.max(0, Math.round(Number(x)) || 0));
try {
  const saved = JSON.parse(localStorage.getItem(MUSIC_KEY)) || {};
  Object.assign(music.links, saved.links || {});
  if (Number.isFinite(saved.volume)) music.volume = volumeOf(saved.volume);
  music.muted = saved.muted === true;
} catch {}
const saveMusic = () => { try { localStorage.setItem(MUSIC_KEY, JSON.stringify({links:music.links, volume:music.volume, muted:music.muted})); } catch {} };

function parseYouTube(text) {
  let u;
  try { u = new URL(String(text).trim()); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  if (!["youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host)) return null;
  const clean = x => /^[\w-]{6,80}$/.test(x || "") ? x : "";
  const list = clean(u.searchParams.get("list"));
  let video = clean(host === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v") || u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1]);
  if (video === "videoseries") video = "";
  return list || video ? {list, video} : null;
}
const PLAYER = "https://www.youtube-nocookie.com";
const embedUrl = ({list, video}) => `${PLAYER}/embed/${video || "videoseries"}?autoplay=1&loop=1&${list ? `listType=playlist&list=${list}` : `playlist=${video}`}&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
const watchUrl = ({list, video}) => video ? `https://www.youtube.com/watch?v=${video}${list ? "&list=" + list : ""}` : `https://www.youtube.com/playlist?list=${list}`;
/* плеер YouTube не работает из файла (нет адреса сайта) и внутри чужой песочницы */
const canEmbed = () => location.protocol.startsWith("http") && window.top === window;

/* Свой регулятор громкости: в маленьком окне ползунок самого YouTube не помещается.
   Плеером управляют сообщения postMessage, сторонний скрипт YouTube не подключается. */
const playerFrame = () => $("#music-player iframe");
const tellPlayer = message => playerFrame()?.contentWindow?.postMessage(JSON.stringify(message), PLAYER);
const command = (func, ...args) => tellPlayer({event:"command", func, args});
function applyVolume() {
  command("setVolume", music.volume);
  command(music.muted || !music.volume ? "mute" : "unMute");
}
window.addEventListener("message", e => {
  const frame = playerFrame();
  if (!frame || e.origin !== PLAYER || e.source !== frame.contentWindow || frame.dataset.ready) return;
  let data;
  try { data = JSON.parse(e.data); } catch { return; }
  if (data?.event !== "onReady" && data?.event !== "initialDelivery") return;
  frame.dataset.ready = "1";
  applyVolume();
});
function drawVolume() {
  const off = music.muted || !music.volume, mute = $("#music-mute"), say = off ? "Включить звук" : "Выключить звук";
  $("#music-vol").hidden = !music.playing;
  $("#music-volume").value = music.volume;
  $("#music-volnum").textContent = off ? "выкл" : music.volume + "%";
  mute.textContent = off ? "🔇" : music.volume < 50 ? "🔉" : "🔊";
  mute.title = say;
  mute.setAttribute("aria-label", say);
}

const slotKey = (region, game) => `${region}:${game}`;
function heroRegion() {
  const text = ui.screen === "builder" && draft ? originOf(draft)?.ru : T().region;
  return REGIONS.find(r => r[2].test(text || ""))?.[0] || "";
}
const shownRegion = () => music.region || heroRegion() || "kanto";
const linkOf = key => parseYouTube(music.links[key] || "");

function playSlot(key) {
  const link = linkOf(key);
  if (!link) return;
  if (!canEmbed()) { window.open(watchUrl(link), "_blank", "noopener"); return; }
  music.playing = key;
  const frame = document.createElement("iframe");
  Object.assign(frame, {src:embedUrl(link), title:"Плеер YouTube", allow:"autoplay; encrypted-media; picture-in-picture", referrerPolicy:"strict-origin-when-cross-origin"});
  /* плеер может быть ещё не готов в момент load, поэтому громкость повторяется */
  frame.addEventListener("load", () => { tellPlayer({event:"listening", id:"pokednd"}); [200, 1000, 2500].forEach(ms => setTimeout(applyVolume, ms)); });
  $("#music-player").replaceChildren(frame);
  drawMusic();
}
function stopMusic() {
  music.playing = "";
  music.mini = false;
  $("#music-player").replaceChildren();
  drawMusic();
}
function drawMusic() {
  const box = $("#music");
  const hero = heroRegion(), region = shownRegion(), [, name, , games] = REGIONS.find(r => r[0] === region);
  box.className = `${music.open ? "open" : ""} ${music.mini ? "mini" : ""} ${music.playing ? "playing" : ""}`;
  const toggle = $("#music-toggle"), say = music.mini ? "Развернуть плеер (музыка играет)" : "Музыка";
  toggle.setAttribute("aria-expanded", music.open && !music.mini);
  toggle.setAttribute("aria-label", say);
  toggle.title = say;
  drawVolume();
  $("#music-title").textContent = music.playing ? "♪ " + music.playing.split(":").slice(1).join(":") : "Музыка: " + name;
  const rows = games.map(game => {
    const key = slotKey(region, game), link = linkOf(key), on = music.playing === key;
    return `<li><div class="row"><button class="btn mini ${on ? "success" : link ? "" : "subtle"}" data-act="play" data-arg="${esc(key)}" ${link ? "" : "disabled"}>${on ? "♪ играет" : canEmbed() ? "▶" : "▶ на YouTube"}</button><span class="grow">${esc(game)}</span>
        <a class="small" href="https://www.youtube.com/results?search_query=${encodeURIComponent(`Pokemon ${game} soundtrack playlist`)}" target="_blank" rel="noopener">найти</a></div>
      ${music.edit || !link ? `<input class="mlink" data-slot="${esc(key)}" value="${esc(music.links[key] || "")}" placeholder="Ссылка на плейлист или видео YouTube" aria-label="Ссылка для ${esc(game)}">` : ""}</li>`;
  }).join("");
  $("#music-list").innerHTML = `<label class="small row">Регион <select class="grow" id="music-region">${opts([["", hero ? `как у персонажа: ${REGIONS.find(r => r[0] === hero)[1]}` : "как у персонажа (не задан)"], ...REGIONS.map(r => [r[0], r[1]])], music.region)}</select></label>
    <ul>${rows}</ul><p class="tiny soft">Плейлист должен быть открытым или «по ссылке».${canEmbed() ? "" : " <b>Здесь встроенный плеер не работает</b> (лист открыт как файл или в предпросмотре), поэтому музыка откроется в новой вкладке. Чтобы играла внутри листа, откройте его с сайта (http/https)."}</p>
    <div class="row">${btn("musicedit", music.edit ? "Готово" : "Изменить ссылки", "", "btn subtle mini")}${music.playing ? btn("musicstop", "Стоп", "", "btn danger mini") : ""}</div>`;
}
/* вызывается после каждой отрисовки: сменился персонаж — меняем и музыку */
let lastHero = null;
function syncMusic() {
  const hero = heroRegion();
  if (hero === lastHero) return;
  const first = lastHero === null;
  lastHero = hero;
  if (!first && music.playing && !music.region) {
    const next = REGIONS.find(r => r[0] === hero)?.[3].map(g => slotKey(hero, g)).find(linkOf);
    if (next) return playSlot(next);
  }
  drawMusic();
}
function setupMusic() {
  $("#music").innerHTML = `<button id="music-toggle" data-act="music" aria-label="Музыка">♫</button>
    <div class="music-panel"><div class="music-head"><b id="music-title"></b><button data-act="musicmini" aria-label="Свернуть (музыка продолжит играть)" title="Свернуть (музыка продолжит играть)">▁</button><button data-act="music" aria-label="Выключить и закрыть" title="Выключить и закрыть">✕</button></div>
      <div id="music-player"></div>
      <div id="music-vol" hidden><button id="music-mute" data-act="musicmute"></button><input id="music-volume" type="range" min="0" max="100" step="1" aria-label="Громкость"><output id="music-volnum" for="music-volume"></output></div>
      <div id="music-list"></div></div>`;
  $("#music").addEventListener("input", e => {
    if (e.target.id !== "music-volume") return;
    music.volume = volumeOf(e.target.value);
    music.muted = false;
    applyVolume();
    drawVolume();
  });
  $("#music").addEventListener("change", e => {
    if (e.target.id === "music-volume") return saveMusic();
    if (e.target.id === "music-region") { music.region = e.target.value; drawMusic(); }
    const key = e.target.dataset.slot;
    if (key === undefined) return;
    const value = e.target.value.trim();
    if (value && !parseYouTube(value)) { e.target.setCustomValidity("Это не ссылка на видео или плейлист YouTube"); e.target.reportValidity(); return; }
    value ? music.links[key] = value : delete music.links[key];
    saveMusic();
    setTimeout(drawMusic, 120);
  });
  $("#music").addEventListener("input", e => e.target.setCustomValidity?.(""));
}
const musicActions = {
  /* ✕ выключает музыку, ▁ прячет всё окно в круглую кнопку: iframe остаётся на месте и играет дальше.
     Правила YouTube требуют видимый плеер, свёрнутый режим сделан по просьбе владельца листа. */
  music:() => {
    if (music.mini) music.mini = false;
    else { music.open = !music.open; if (!music.open && music.playing) return stopMusic(); }
    drawMusic();
  },
  musicmini:() => { music.playing ? music.mini = true : music.open = false; drawMusic(); },
  musicedit:() => { music.edit = !music.edit; drawMusic(); },
  musicstop:stopMusic,
  musicmute:() => {
    if (!music.volume) { music.volume = 35; music.muted = false; }
    else music.muted = !music.muted;
    saveMusic(); applyVolume(); drawVolume();
  },
  play:playSlot,
};
