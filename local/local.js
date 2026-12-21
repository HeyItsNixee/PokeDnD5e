/* PokéDnD на своём компьютере: страница и сервер стола в одном процессе, без сторонних модулей.
 *
 *   node local.js          только этот компьютер: http://localhost:8080
 *   node local.js --lan    ещё и телефоны в вашей домашней сети
 */
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const LAN = process.argv.includes("--lan");
const PORT = Number(process.env.POKEDND_PORT) || 8080;
const API_PORT = PORT + 1;
const SITE = path.join(__dirname, "site");

/* дома все окна приходят с одного адреса, поэтому счётчики запросов щедрее, чем на сайте */
Object.assign(process.env, {PORT: String(API_PORT), RATE_ALL: "6000", RATE_WRITE: "2000", RATE_TABLE: "3000",
  RATE_NEW_OWNER: "100", STATE_DIRECTORY: path.join(__dirname, "data")});
require("./pokednd-sync.js");

const TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png",
  ".ico": "image/x-icon", ".webp": "image/webp", ".svg": "image/svg+xml"};

function file(req, res) {
  let name;
  try { name = decodeURIComponent(req.url.split("?")[0]); } catch { name = ""; }
  const full = path.join(SITE, path.normalize("/" + (name === "/" ? "index.html" : name)));
  if (!full.startsWith(SITE + path.sep) || !TYPES[path.extname(full)] || req.method !== "GET") return res.writeHead(404).end();
  fs.readFile(full, (error, data) => {
    if (error) return res.writeHead(404).end();
    res.writeHead(200, {"Content-Type": TYPES[path.extname(full)], "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff"});
    res.end(data);
  });
}

function api(req, res) {
  const headers = {...req.headers, "x-real-ip": req.socket.remoteAddress || ""};
  const up = http.request({host: "127.0.0.1", port: API_PORT, method: req.method, path: req.url, headers}, answer => {
    res.writeHead(answer.statusCode, answer.headers);
    answer.pipe(res);
  });
  up.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
  res.on("close", () => up.destroy());
  req.pipe(up);
}

/* Сайт чужой вкладки не должен дотянуться до локального сервера через подменённое имя (DNS rebinding):
   принимаем только обращения по localhost или по IP-адресу этого компьютера. */
const ownHost = host => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) || (LAN && /^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(host));
const handle = (req, res) => {
  if (!ownHost(req.headers.host || "")) return res.writeHead(403).end();
  req.url.startsWith("/api/") ? api(req, res) : file(req, res);
};

const front = http.createServer(handle);
front.on("error", e => { console.error(e.code === "EADDRINUSE" ? `Порт ${PORT} занят. PokéDnD уже запущен?` : e.message); process.exit(1); });
front.listen(PORT, LAN ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`\nPokéDnD открыт: http://localhost:${PORT}/#/table`);
  if (LAN) for (const list of Object.values(os.networkInterfaces())) for (const a of list || [])
    if (a.family === "IPv4" && !a.internal) console.log(`С телефона в той же сети: http://${a.address}:${PORT}/#/table`);
  console.log("Чтобы выключить, закройте это окно.\n");
});
