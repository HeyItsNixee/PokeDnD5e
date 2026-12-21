/* ================= 3D-кубики: своя физика твёрдого тела, без библиотек ================= */

/* ---------- векторы и кватернионы ---------- */
const V = {
  add:(a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]],
  sub:(a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]],
  mul:(a,k) => [a[0]*k, a[1]*k, a[2]*k],
  dot:(a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2],
  cross:(a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]],
  len:a => Math.hypot(a[0], a[1], a[2]),
  norm:a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; },
};
function rot(q, v) {
  const [w,x,y,z] = q, t = V.mul(V.cross([x,y,z], v), 2);
  return V.add(V.add(v, V.mul(t, w)), V.cross([x,y,z], t));
}
function spin(q, om, dt) {
  const [w,x,y,z] = q, [a,b,c] = om, h = dt/2;
  const r = [w - h*(a*x + b*y + c*z), x + h*(a*w + b*z - c*y), y + h*(b*w + c*x - a*z), z + h*(c*w + a*y - b*x)];
  const l = Math.hypot(...r);
  return r.map(n => n/l);
}
function secureRandom() {
  if (globalThis.crypto?.getRandomValues) return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
  return Math.random();
}
/* равномерно случайная ориентация (метод Шумейка): отсюда и берётся честность броска */
function randomQuat(rnd) {
  const u = rnd(), a = 2*Math.PI*rnd(), b = 2*Math.PI*rnd(), s = Math.sqrt(1-u), t = Math.sqrt(u);
  return [s*Math.sin(a), s*Math.cos(a), t*Math.sin(b), t*Math.cos(b)];
}

/* ---------- формы ---------- */
/* грани выпуклого тела находим сами: плоскость через три вершины, по одну сторону от которой всё остальное */
function hull(verts) {
  const faces = [], seen = new Set(), n = verts.length;
  for (let i = 0; i < n; i++) for (let j = i+1; j < n; j++) for (let k = j+1; k < n; k++) {
    let nr = V.cross(V.sub(verts[j], verts[i]), V.sub(verts[k], verts[i]));
    if (V.len(nr) < 1e-9) continue;
    nr = V.norm(nr);
    let d = V.dot(nr, verts[i]);
    if (d < 0) { nr = V.mul(nr, -1); d = -d; }
    if (verts.some(v => V.dot(nr, v) > d + 1e-6)) continue;
    const ids = verts.map((v, m) => Math.abs(V.dot(nr, v) - d) < 1e-6 ? m : -1).filter(m => m >= 0);
    const key = ids.join();
    if (seen.has(key)) continue;
    seen.add(key);
    const c = V.mul(ids.reduce((s, m) => V.add(s, verts[m]), [0,0,0]), 1/ids.length);
    const u = V.norm(V.sub(verts[ids[0]], c)), w = V.cross(nr, u);
    const angle = m => Math.atan2(V.dot(V.sub(verts[m], c), w), V.dot(V.sub(verts[m], c), u));
    ids.sort((a, b) => angle(a) - angle(b));
    faces.push({ids, n:nr, c});
  }
  return faces;
}
function vertsOf(sides) {
  const P = (1 + Math.sqrt(5)) / 2, signs = [-1, 1], out = [];
  if (sides === 4) return [[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]];
  if (sides === 6) { signs.forEach(x => signs.forEach(y => signs.forEach(z => out.push([x,y,z])))); return out; }
  if (sides === 8) return [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  if (sides === 10) {
    const h = 1.15, c = Math.cos(Math.PI/5), z = h * (1 - c) / (1 + c);
    for (let i = 0; i < 10; i++) out.push([Math.cos(i*Math.PI/5), Math.sin(i*Math.PI/5), i % 2 ? -z : z]);
    out.push([0,0,h], [0,0,-h]);
    return out;
  }
  if (sides === 12) {
    signs.forEach(x => signs.forEach(y => signs.forEach(z => out.push([x,y,z]))));
    signs.forEach(a => signs.forEach(b => out.push([0, a/P, b*P], [a/P, b*P, 0], [a*P, 0, b/P])));
    return out;
  }
  signs.forEach(a => signs.forEach(b => out.push([0, a, b*P], [a, b*P, 0], [a*P, 0, b])));
  return out;
}
/* размер: радиус описанной сферы в «клетках» */
const RADIUS = {4:1.0, 6:.88, 8:.92, 10:.86, 12:.88, 20:.92};
const SHAPES = {};
function shape(sides) {
  if (SHAPES[sides]) return SHAPES[sides];
  const raw = vertsOf(sides), far = Math.max(...raw.map(V.len));
  const verts = raw.map(v => V.mul(v, RADIUS[sides] / far));
  const faces = hull(verts);
  const inner = Math.min(...faces.map(f => V.dot(f.n, f.c)));
  /* числа: на противоположных гранях сумма N+1, как у настоящих кубиков */
  if (sides !== 4) {
    let next = 1;
    faces.forEach(f => {
      if (f.value) return;
      const other = faces.find(g => V.dot(f.n, g.n) < -.999);
      f.value = next; other.value = sides + 1 - next; next++;
    });
  }
  return SHAPES[sides] = {sides, verts, faces, ball:(RADIUS[sides] + inner) / 2};
}
/* выпавшее значение и то, насколько ровно лежит кубик (1 = идеально) */
function readDie(die) {
  const s = shape(die.sides);
  if (die.sides === 4) {
    let best = 0, z = -2;
    s.verts.forEach((v, i) => { const h = V.norm(rot(die.q, v))[2]; if (h > z) { z = h; best = i; } });
    return {value:best + 1, flat:z};
  }
  let face = null, z = -2;
  s.faces.forEach(f => { const h = rot(die.q, f.n)[2]; if (h > z) { z = h; face = f; } });
  return {value:face.value, flat:z};
}

/* ---------- симуляция ---------- */
const GRAVITY = 42, STEP = 1/240, MASS = 1;
function makeDice(list, box, rnd = secureRandom) {
  const rows = Math.max(1, Math.min(list.length, Math.floor(box.h))), cols = Math.max(1, Math.floor(box.w * .75));
  return list.map((sides, i) => {
    const row = i % rows, col = Math.floor(i / rows) % cols, layer = Math.floor(i / (rows * cols));
    return {sides, q:randomQuat(rnd),
      p:[box.w - 1.2 - col*2, (row - (rows-1)/2) * 2 + (rnd()-.5)*.4, 2.2 + rnd()*2.5 + layer*2.2],
      v:[-(box.w * (.75 + rnd()*.8)), (rnd()-.5) * 9, rnd()*4],
      om:[(rnd()-.5)*34, (rnd()-.5)*34, (rnd()-.5)*34],
      still:0, asleep:false};
  });
}
/* импульс в точке касания: отскок по нормали и трение вдоль поверхности */
function impulse(d, I, r, n, bounce, grip) {
  const vel = V.add(d.v, V.cross(d.om, r)), vn = V.dot(vel, n);
  if (vn >= 0) return;
  const rn = V.cross(r, n), j = -(1 + (vn < -2 ? bounce : 0)) * vn / (1/MASS + V.dot(rn, rn)/I);
  d.v = V.add(d.v, V.mul(n, j/MASS));
  d.om = V.add(d.om, V.mul(rn, j/I));
  const after = V.add(d.v, V.cross(d.om, r)), tang = V.sub(after, V.mul(n, V.dot(after, n))), speed = V.len(tang);
  if (speed < 1e-6) return;
  const t = V.mul(tang, 1/speed), rt = V.cross(r, t);
  const jt = Math.min(grip * j, speed / (1/MASS + V.dot(rt, rt)/I));
  d.v = V.sub(d.v, V.mul(t, jt/MASS));
  d.om = V.sub(d.om, V.mul(rt, jt/I));
}
function stepDice(dice, box) {
  const planes = [[[0,0,1], 0], [[1,0,0], -box.w], [[-1,0,0], -box.w], [[0,1,0], -box.h], [[0,-1,0], -box.h]];
  for (const d of dice) {
    if (d.asleep) continue;
    const s = shape(d.sides), I = .4 * MASS * s.ball * s.ball;
    d.v[2] -= GRAVITY * STEP;
    d.p = V.add(d.p, V.mul(d.v, STEP));
    d.q = spin(d.q, d.om, STEP);
    const arms = s.verts.map(v => rot(d.q, v));
    let touching = false;
    for (const [n, offset] of planes) {
      const deep = [];
      let worst = 0;
      for (const r of arms) {
        const depth = offset - V.dot(n, V.add(d.p, r));
        if (depth > 0) { deep.push(r); if (depth > worst) worst = depth; }
      }
      if (!deep.length) continue;
      touching = true;
      for (let pass = 0; pass < 3; pass++) for (const r of deep) impulse(d, I, r, n, .32, .55);
      d.p = V.add(d.p, V.mul(n, worst));
    }
    if (touching) {
      d.v = V.mul(d.v, .996); d.om = V.mul(d.om, .992);
      d.still = V.len(d.v) < .25 && V.len(d.om) < .5 ? d.still + 1 : 0;
      if (d.still > 40) {
        /* замер на ребре или углу: подтолкнуть, пусть ляжет честно */
        if (readDie(d).flat < .98) { d.v = [(secureRandom()-.5)*3, (secureRandom()-.5)*3, 4]; d.om = [(secureRandom()-.5)*12, (secureRandom()-.5)*12, 0]; d.still = 0; }
        else { d.asleep = true; d.v = [0,0,0]; d.om = [0,0,0]; }
      }
    }
  }
  /* кубики друг с другом: приближаем сферами */
  for (let i = 0; i < dice.length; i++) for (let j = i+1; j < dice.length; j++) {
    const a = dice[i], b = dice[j], gap = V.sub(b.p, a.p), dist = V.len(gap), reach = shape(a.sides).ball + shape(b.sides).ball;
    if (dist >= reach || dist < 1e-6) continue;
    const n = V.mul(gap, 1/dist), push = (reach - dist) / 2, closing = V.dot(V.sub(b.v, a.v), n);
    a.p = V.sub(a.p, V.mul(n, push)); b.p = V.add(b.p, V.mul(n, push));
    if (closing < 0) {
      const k = -closing * .7;
      a.v = V.sub(a.v, V.mul(n, k)); b.v = V.add(b.v, V.mul(n, k));
      if (closing < -1) { a.asleep = b.asleep = false; a.still = b.still = 0; }
    }
  }
}
const settled = dice => dice.every(d => d.asleep);
/* прогон без картинки до остановки (пропуск анимации и тесты) */
function finishDice(dice, box, limit = 240 * 12) {
  for (let i = 0; i < limit && !settled(dice); i++) stepDice(dice, box);
  return dice.map(d => readDie(d).value);
}

/* ---------- отрисовка и окно броска ---------- */
const DICE_KEY = "poke5e-dice-anim";
const diceAnimated = () => {
  try { const v = localStorage.getItem(DICE_KEY); if (v) return v === "1"; } catch {}
  return !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
};
/* свой цвет всех кубиков; пусто — каждому виду броска свой */
const DICE_COLOR_KEY = "poke5e-dice-color";
const DICE_COLORS = [["#b3261e","Красный"],["#e8862c","Оранжевый"],["#d9a400","Золотой"],["#2e7d32","Зелёный"],["#0f8b8d","Бирюзовый"],["#2457c5","Синий"],["#7b3fe4","Фиолетовый"],["#d63f8c","Розовый"],["#e9e9ee","Белый"],["#23222b","Чёрный"]];
const isDiceColor = c => /^#[0-9a-f]{6}$/i.test(c || "");
const diceColor = () => { try { const c = localStorage.getItem(DICE_COLOR_KEY); return isDiceColor(c) ? c.toLowerCase() : ""; } catch { return ""; } };
function hexTone(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return {h:Math.round(h * 60), s:Math.round(d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0), l:Math.round(l * 100)};
}
const SHEAR = .42, CAMERA = 22;
function projector(scale, cx, cy) {
  return p => { const k = CAMERA / (CAMERA - p[2]); return [cx + p[0]*scale*k, cy - (p[1] + p[2]*SHEAR)*scale*k]; };
}
function convex(points) {
  const pts = [...points].sort((a, b) => a[0]-b[0] || a[1]-b[1]), turn = (o,a,b) => (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0]);
  const half = list => { const h = []; for (const p of list) { while (h.length > 1 && turn(h[h.length-2], h[h.length-1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(pts), ...half([...pts].reverse())];
}
const path = (ctx, pts) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); };
/* число лежит в плоскости грани: аффинное преобразование из трёх спроецированных точек */
function label(ctx, project, ratio, at, right, down, text, size) {
  const o = project(at), a = project(V.add(at, V.mul(right, .1))), b = project(V.add(at, V.mul(down, .1)));
  ctx.setTransform((a[0]-o[0])*ratio*10, (a[1]-o[1])*ratio*10, (b[0]-o[0])*ratio*10, (b[1]-o[1])*ratio*10, o[0]*ratio, o[1]*ratio);
  ctx.scale(size/100, size/100);
  ctx.fillText(text, 0, 4);
  if (text === "6" || text === "9") ctx.fillRect(-26, 46, 52, 9);
}
const LIGHT = V.norm([-.35, .45, .85]);
function drawDie(ctx, project, ratio, d) {
  const s = shape(d.sides), world = s.verts.map(v => V.add(d.p, rot(d.q, v))), flat = world.map(project);
  for (const f of s.faces) {
    const pts = f.ids.map(i => flat[i]);
    let area = 0;
    pts.forEach((p, i) => { const q = pts[(i+1) % pts.length]; area += p[0]*q[1] - q[0]*p[1]; });
    if (area >= 0) continue; /* грань смотрит от камеры */
    const n = rot(d.q, f.n), light = Math.max(0, V.dot(n, LIGHT));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    path(ctx, pts);
    const tone = !d.dim && d.tone, pale = tone && tone.l * .65 + 14 > 55;   /* на светлом кубике цифры тёмные */
    ctx.fillStyle = tone ? `hsl(${tone.h} ${tone.s}% ${Math.min(94, tone.l * .65 + light*28)}%)` : `hsl(${d.hue} ${d.dim ? 6 : 62}% ${(d.dim ? 26 : 22) + light*30}%)`;
    ctx.fill();
    ctx.lineWidth = 1.5; ctx.lineJoin = "round"; ctx.strokeStyle = d.dim ? "#bbb" : pale ? "#8a6d1f" : "#f3d27a"; ctx.stroke();
    ctx.fillStyle = d.dim ? "#ddd" : pale ? "#1c1b22" : "#fff6d8";
    ctx.font = "700 100px " + getComputedStyle(document.body).fontFamily; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const center = V.add(d.p, rot(d.q, f.c));
    if (d.sides === 4) {
      f.ids.forEach(i => {
        const toward = V.sub(world[i], center), up = V.norm(toward);
        label(ctx, project, ratio, V.add(center, V.mul(toward, .55)), V.cross(up, n), V.mul(up, -1), String(i + 1), .36);
      });
    } else {
      const first = rot(d.q, V.norm(V.sub(s.verts[f.ids[0]], f.c))), down = V.mul(first, -1);
      const size = {6:.72, 8:.5, 10:.4, 12:.42, 20:.3}[d.sides];
      label(ctx, project, ratio, center, V.cross(n, down), down, String(f.value), size);
    }
  }
}
function drawScene(ctx, project, ratio, dice) {
  const c = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (const d of dice) {
    const shadow = convex(shape(d.sides).verts.map(v => {
      const w = V.add(d.p, rot(d.q, v));
      return project([w[0] + w[2]*.35, w[1] - w[2]*.45, 0]);
    }));
    path(ctx, shadow);
    ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fill();
  }
  [...dice].sort((a, b) => a.p[2] - b.p[2] || b.p[1] - a.p[1]).forEach(d => drawDie(ctx, project, ratio, d));
}

let activeRoll = null;
let onDiceResult = () => {};   /* игровой стол записывает броски в общий журнал */
/* spec: [6,6,6,6]; info: {title, hue, summary(values) -> {total, chips:[[значение, отброшен]], dropped:[индексы], note}}.
   Возвращает массив выпавших значений. */
function rollDice(spec, info = {}) {
  activeRoll?.close();
  return new Promise(resolve => {
    const root = document.createElement("dialog");
    /* в названии бывают клички и имена из чужих листов: только как текст. note — наша готовая разметка */
    const title = esc(info.title || "");
    root.id = "dice"; root.setAttribute("aria-label", info.title || "Бросок кубиков");
    root.innerHTML = `<canvas></canvas><div class="dice-title">${title}<small>нажмите, чтобы пропустить</small></div><div class="dice-result" hidden aria-live="polite"></div>`;
    document.body.appendChild(root);
    root.showModal(); /* верхний слой: поверх любых открытых окон */
    const canvas = root.querySelector("canvas"), ctx = canvas.getContext("2d");
    const W = innerWidth, H = innerHeight, ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = W*ratio; canvas.height = H*ratio;
    const scale = Math.max(30, Math.min(64, Math.min(W, H) / 10));
    const box = {w:W/scale/2 - .8, h:Math.min(H/scale/2 - 2.2, 7)};
    const project = projector(scale, W/2, H/2 + scale);
    const dice = makeDice(spec, box);
    /* свой цвет не применяется там, где разные цвета что-то значат (hues: группы кубиков) */
    const own = !info.hues && diceColor();
    dice.forEach((d, i) => { d.hue = info.hues?.[i] ?? info.hue ?? 355; if (own) d.tone = hexTone(own); });
    let frame = 0, frames = 0, done = false, values = null, last = 0, spare = 0, timer = 0;
    const close = () => {
      if (!done) finish();
      cancelAnimationFrame(frame); clearTimeout(timer); root.close(); root.remove(); activeRoll = null;
    };
    const finish = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(frame);
      values = finishDice(dice, box);
      const sum = info.summary ? info.summary(values) : {total:values.reduce((a, b) => a + b, 0), chips:values.map(v => [v, false])};
      (sum.dropped || []).forEach(i => dice[i].dim = true);
      drawScene(ctx, project, ratio, dice);
      const out = root.querySelector(".dice-result");
      out.hidden = false;
      out.innerHTML = `<span class="dice-name">${title || "Бросок"}</span><span class="dice-chips">${sum.chips.map(([v, off]) => `<i class="${off ? "off" : ""}">${v}</i>`).join("")}${sum.note || ""}</span><b>${sum.total}</b>`;
      root.querySelector("small").textContent = "";
      /* кубики легли: лист снова доступен, результат остаётся поверх */
      if (!document.querySelector("#dlg[open]")) { root.close(); root.show(); root.classList.add("passive"); }
      if (!info.silent) onDiceResult(info.title, sum, info);
      resolve(values);
      timer = setTimeout(close, 4500);
    };
    activeRoll = {close, dice};
    root.addEventListener("click", e => { e.stopPropagation(); done ? close() : finish(); });
    root.addEventListener("cancel", e => { e.preventDefault(); done ? close() : finish(); });
    if (!diceAnimated()) { finish(); return; }
    const tick = now => {
      spare += Math.min(.05, last ? (now - last)/1000 : STEP); last = now;
      while (spare >= STEP) { stepDice(dice, box); spare -= STEP; }
      drawScene(ctx, project, ratio, dice);
      if (settled(dice) || ++frames > 720) finish();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
}
