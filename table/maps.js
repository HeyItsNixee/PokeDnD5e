/* ---------- карты приключения ----------
 * Картинки из игры (mapart/) растянуты без размытия, клетка стола совпадает с клеткой игры.
 * Там, где картинки нет (лес, переулок), карта рисуется в браузере: 24 × 16 клеток. */
const MAP_CELL = 70, MAP_COLS = 24, MAP_ROWS = 16;
/* cols × rows — клетки стола, scale — во сколько раз растянуть картинку; night — затемнить */
const MAPS = {
  pallet:{title:"Pallet Town", art:"pallet", cols:24, rows:20, scale:4},
  palletnight:{title:"Pallet Town ночью", art:"pallet", cols:24, rows:20, scale:4, night:true},
  lab:{title:"Лаборатория Оака", art:"lab", cols:13, rows:14, scale:4},
  labnight:{title:"Лаборатория ночью", art:"lab", cols:13, rows:14, scale:4, night:true},
  route:{title:"Route 1", art:"route", cols:24, rows:40, scale:3},
  forest:{title:"Лес", cols:MAP_COLS, rows:MAP_ROWS},
  city:{title:"Viridian City", art:"city", cols:24, rows:20, scale:2},
  mart:{title:"Покемарт", art:"mart", cols:11, rows:9, scale:5},
  alley:{title:"Переулок за Покемартом", cols:MAP_COLS, rows:MAP_ROWS},
};
const mapSpec = name => MAPS[name] || MAPS.forest;
/* размер готовой картинки и клетки на ней */
function mapSize(name) {
  const m = mapSpec(name);
  if (!m.art) return {w:m.cols * MAP_CELL, h:m.rows * MAP_CELL, cell:MAP_CELL};
  /* у города в одной клетке стола две клетки игры */
  const cell = (name === "city" ? 32 : 16) * m.scale;
  return {w:m.cols * cell, h:m.rows * cell, cell};
}
const nightfall = (g, w, h) => { g.fillStyle = "#0b1030a6"; g.fillRect(0, 0, w, h); };
async function pictureMap(name) {
  const m = mapSpec(name);
  if (m.style) return drawPlain(name);
  if (!m.art || !MAP_ART[m.art]) return drawMap(name);
  const img = new Image();
  img.src = MAP_ART[m.art];
  await img.decode();
  const canvas = document.createElement("canvas"), {w, h} = mapSize(name);
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d");
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, w, h);
  if (m.night) nightfall(g, w, h);
  let data = canvas.toDataURL("image/png");
  if (data.length > 2.8e6) data = canvas.toDataURL("image/webp", .9);
  return {data, w, h};
}
/* простые карты модулей: пол, арена, вода, трава, песок; размер любой, клетка стола = MAP_CELL */
function drawPlain(name) {
  const m = mapSpec(name), cell = MAP_CELL, w = m.cols * cell, h = m.rows * cell;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d");
  let seed = [...name].reduce((s, c) => s * 31 + c.charCodeAt(0) >>> 0, 11);
  const rnd = () => (seed = seed * 1664525 + 1013904223 >>> 0) / 4294967296;
  const base = /^#[0-9a-f]{6}$/i.test(m.color || "") ? m.color : ({floor:"#8a8f9c", arena:"#a89a78", water:"#3f78a8", grass:"#5f9a45", sand:"#cdb98a"})[m.style] || "#8a8f9c";
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const shade = (a) => { g.fillStyle = a; g.fillRect(0, 0, w, h); };
  if (m.style === "floor" || m.style === "arena") {            // плитка в шахматном порядке
    for (let x = 0; x < m.cols; x++) for (let y = 0; y < m.rows; y++) if ((x + y) % 2) { g.fillStyle = "#0000000f"; g.fillRect(x * cell, y * cell, cell, cell); }
  }
  if (m.style === "arena") {                                    // овал поля, центральная линия и круг
    g.strokeStyle = "#ffffffb0"; g.lineWidth = 6;
    g.beginPath(); g.ellipse(w / 2, h / 2, w * .44, h * .42, 0, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(w / 2, h * .08); g.lineTo(w / 2, h * .92); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * .12, 0, 7); g.stroke();
  } else if (m.style === "water") {
    g.strokeStyle = "#ffffff40"; g.lineWidth = 3;
    for (let i = 0; i < m.cols * m.rows * 1.6; i++) { const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x - 18, y); g.quadraticCurveTo(x, y - 9, x + 18, y); g.stroke(); }
  } else if (m.style === "grass") {
    g.strokeStyle = "#3f7a33"; g.lineWidth = 3;
    for (let i = 0; i < m.cols * m.rows * 6; i++) { const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x + (rnd() - .5) * 10, y - 8); g.stroke(); }
  } else if (m.style === "sand") {
    for (let i = 0; i < m.cols * m.rows * 14; i++) { g.fillStyle = rnd() < .5 ? "#b9a574" : "#e0d0a2"; g.fillRect(rnd() * w, rnd() * h, 3, 3); }
  }
  if (m.style !== "arena") {                                    // тонкая сетка клеток помогает ставить фишки на глаз
    g.strokeStyle = "#0000001c"; g.lineWidth = 2;
    for (let x = 0; x <= m.cols; x++) { g.beginPath(); g.moveTo(x * cell, 0); g.lineTo(x * cell, h); g.stroke(); }
    for (let y = 0; y <= m.rows; y++) { g.beginPath(); g.moveTo(0, y * cell); g.lineTo(w, y * cell); g.stroke(); }
  }
  if (m.night) nightfall(g, w, h);
  g.fillStyle = "#ffffffcc"; g.font = "700 34px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "#000a"; g.shadowBlur = 6;
  g.fillText(m.label || m.title, w / 2, Math.min(h - 40, 44));
  let data = canvas.toDataURL("image/webp", .85);
  if (!data.startsWith("data:image/webp")) data = canvas.toDataURL("image/jpeg", .85);
  return {data, w, h};
}
function drawMap(name) {
  const w = MAP_COLS * MAP_CELL, h = MAP_ROWS * MAP_CELL;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d");
  let seed = [...name].reduce((s, c) => s * 31 + c.charCodeAt(0) >>> 0, 7);
  const rnd = () => (seed = seed * 1664525 + 1013904223 >>> 0) / 4294967296;     // одна и та же карта каждый раз
  const u = n => n * MAP_CELL;
  const rect = (x, y, cw, ch, color) => { g.fillStyle = color; g.fillRect(u(x), u(y), u(cw), u(ch)); };
  const box = (x, y, cw, ch, color, edge = "#0005") => { rect(x, y, cw, ch, color); g.strokeStyle = edge; g.lineWidth = 4; g.strokeRect(u(x) + 2, u(y) + 2, u(cw) - 4, u(ch) - 4); };
  const dot = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(u(x), u(y), u(r), 0, 7); g.fill(); };
  const speckle = (n, colors, r) => { for (let i = 0; i < n; i++) dot(rnd() * MAP_COLS, rnd() * MAP_ROWS, r * (.5 + rnd()), colors[i % colors.length]); };
  const tree = (x, y, r) => { dot(x + .15, y + .2, r, "#0003"); dot(x, y, r, "#2e5d31"); dot(x - r * .25, y - r * .25, r * .62, "#3d7440"); dot(x - r * .38, y - r * .38, r * .28, "#57924f"); };
  const tuft = (x, y) => { g.strokeStyle = "#3f7a33"; g.lineWidth = 4; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(u(x) + i * 7, u(y) + 16); g.lineTo(u(x) + i * 12, u(y) - 12); g.stroke(); } };
  const patch = (x, y, cw, ch) => { rect(x, y, cw, ch, "#5f9a45"); for (let i = x; i < x + cw; i += .55) for (let j = y; j < y + ch; j += .55) tuft(i + .2 + rnd() * .2, j + .2 + rnd() * .2); };
  const path = (points, width, color) => {
    g.strokeStyle = color; g.lineWidth = u(width); g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(u(points[0][0]), u(points[0][1]));
    for (let i = 1; i < points.length; i++) { const [px, py] = points[i - 1], [x, y] = points[i]; g.bezierCurveTo(u(px), u((py + y) / 2), u(x), u((py + y) / 2), u(x), u(y)); }
    g.stroke();
  };
  const sign = (x, y, text, color = "#fff", size = 34) => { g.fillStyle = color; g.font = `700 ${size}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, u(x), u(y)); };

  if (name === "forest") {
    rect(0, 0, 24, 16, "#4f7d3f");
    speckle(900, ["#466f38", "#5a8a47"], .12);
    path([[-1, 12], [7, 13], [15, 11], [25, 12.5]], 1.3, "#5f93bd");           // ручей
    patch(9, 6, 5, 3);
    for (let i = 0; i < 150; i++) {
      const x = rnd() * 24, y = rnd() * 16, clear = ((x - 12) / 8) ** 2 + ((y - 7.5) / 6) ** 2;
      if (clear > 1 && Math.abs(y - 12) > 1.1) tree(x, y, .6 + rnd() * .55);
    }
    for (const [x, y] of [[7, 5], [17, 9], [15.5, 4.5]]) tree(x, y, .6);
  } else if (name === "alley") {
    rect(0, 0, 24, 16, "#8d867b");
    speckle(600, ["#7f786e", "#9a9388"], .08);
    rect(0, 0, 6, 16, "#6b4f45"); rect(18, 0, 6, 16, "#56606e");               // стены домов
    for (let y = .5; y < 16; y += 2.5) { box(4.6, y, 1, 1.2, "#9fb4c8"); box(18.4, y + .6, 1, 1.2, "#9fb4c8"); }
    for (let x = 6; x < 18; x += .6) box(x, .2, .6, 1.8, x % 1.2 < .6 ? "#a8793f" : "#96692f");  // забор
    rect(6, .7, 12, .15, "#5e4420"); rect(6, 1.5, 12, .15, "#5e4420");
    box(9, 14.2, 6, 1.8, "#4f78b8"); box(11, 14, 2, .6, "#5b4636"); sign(12, 15.3, "задняя дверь Покемарта", "#fff", 30);
    for (const [x, y] of [[6.3, 4], [6.3, 5.1], [16.6, 8], [6.4, 10], [16.5, 12.4]]) box(x, y, 1.05, 1.05, "#b58b52", "#6a4a22");
    box(16.4, 3, 1.4, 2.2, "#3f7c6a");
  } else rect(0, 0, 24, 16, "#7fb45c");

  let data = canvas.toDataURL("image/webp", .85);
  if (!data.startsWith("data:image/webp")) data = canvas.toDataURL("image/jpeg", .85);
  return {data, w, h};
}
