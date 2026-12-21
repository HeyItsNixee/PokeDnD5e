"""Собирает архив для запуска на своём компьютере: python3 -I local/make_zip.py (после build.py)."""
import pathlib
import zipfile

root = pathlib.Path(__file__).resolve().parent.parent
build = root / "build"
files = {f"pokednd-local/{n}": root / "local" / n for n in ("local.js", "start.bat", "start-lan.bat", "README.txt")}
files["pokednd-local/pokednd-sync.js"] = root / "sheet" / "server" / "pokednd-sync.js"
files["pokednd-local/pokednd-table.js"] = root / "table" / "server" / "pokednd-table.js"
files["pokednd-local/site/index.html"] = build / "server" / "index.html"
files |= {f"pokednd-local/site/{n}": root / "shared" / "icons" / n for n in ("favicon.ico", "apple-touch-icon.png")}
files["pokednd-local/site/img/sprites.js"] = build / "dist" / "img" / "sprites.js"
for art in sorted((build / "dist" / "img" / "art").glob("*.js")):
    files[f"pokednd-local/site/img/art/{art.name}"] = art
out = build / "pokednd-local.zip"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for name, path in files.items():
        z.write(path, name)
print(out, len(files), "файлов,", round(out.stat().st_size / 1e6, 1), "МБ")
