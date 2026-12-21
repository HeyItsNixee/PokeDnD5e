"""Собирает лист и игровой стол из исходников и репозитория poke5e.

  python3 -I build.py <путь к репозиторию poke5e>

Адреса лист/стол задаются переменными POKEDND_SHEET_URL и POKEDND_TABLE_URL.
Результат кладётся в папку build/:

build/dist/index.html          стили, данные, переводы и код
build/dist/img/sprites.js      иконки всех покемонов
build/dist/img/art/N.js        арты и shiny-версии пачками по 40 видов (грузятся по требованию)
build/server/index.html        лист и стол на одной странице (локальный запуск)
build/server/split/            отдельные страницы листа и стола для сервера
"""
import base64
import hashlib
import importlib.util
import io
import os
import json
import pathlib
import re
import shutil
import sys
import zipfile


from PIL import Image

here = pathlib.Path(__file__).resolve().parent
out = here / "build"
SRC_DIRS = [here / "sheet", here / "table", here / "shared", here / "shared" / "data"]


def find(name):
    """Исходник лежит в sheet/ (лист), table/ (стол) или shared/ (общее и данные)."""
    for folder in SRC_DIRS:
        if (folder / name).exists():
            return folder / name
    raise FileNotFoundError(name)


repo = pathlib.Path(sys.argv[1]).resolve()
data = repo / "src" / "lib" / "srd" / "data" / "2024"   # актуальные данные сайта (правила 2024)
dist = out / "dist"
CHUNK = 40
AB = ["str", "dex", "con", "int", "wis", "cha"]


def with_abilities(ru):
    """Дописывает переводы способностей из ru_abil/*.txt (строки вида id|текст), не затирая прежние."""
    for f in sorted(find("ru_abil").glob("*.txt")):
        for line in f.read_text(encoding="utf-8").splitlines():
            key, value = line.split("|", 1)
            ru["abilities"].setdefault(key, value)
    return ru


def with_items(ru, ids):
    """Переводы предметов из ru_items/*.txt (id|текст), все предметы обязаны быть переведены."""
    for f in sorted(find("ru_items").glob("*.txt")):
        for line in f.read_text(encoding="utf-8").splitlines():
            key, value = line.split("|", 1)
            assert key in ids, f"неизвестный предмет: {key}"
            ru["items"].setdefault(key, value.replace("\\n", "\n"))
    left = [k for k in ids if k not in ru["items"]]
    assert not left, f"предметы без перевода: {left}"
    return ru


def move_lines(pattern):
    """Переводы приёмов из ru_moves/ (строки вида id|текст, перенос строки записан как \\n)."""
    out = {}
    for f in sorted(find("ru_moves").glob(pattern)):
        for line in f.read_text(encoding="utf-8").splitlines():
            key, value = line.split("|", 1)
            assert key not in out, f"приём переведён дважды: {key}"
            out[key] = value.replace("\\n", "\n")
    return out


def load(name):
    return json.loads((data / name / "en.json").read_text(encoding="utf-8"))["values"]


def text(value):
    if isinstance(value, list):
        return "\n".join(str(v) for v in value)
    return value or ""


def asset(url):
    """Путь картинки из данных -> файл в репозитории (или None)."""
    if not url or not url.startswith("/assets/"):
        return None
    path = repo / "static" / url.lstrip("/")
    return path if path.is_file() and path.read_bytes()[:4] == b"\x89PNG" else None


def b64(raw):
    return base64.b64encode(raw).decode("ascii")


def art(path):
    if not path:
        return ""
    image = Image.open(path).convert("RGBA")
    image.thumbnail((240, 240))
    out = io.BytesIO()
    image.save(out, "WEBP", quality=72, method=4)
    return b64(out.getvalue())


def script(obj):
    # "<" экранируем, чтобы текст из данных не мог закрыть тег <script>
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


shutil.rmtree(dist, ignore_errors=True)
(dist / "img" / "art").mkdir(parents=True)
(out / "server").mkdir(parents=True, exist_ok=True)

species, sprites, chunks = {}, {}, {}
for index, p in enumerate(load("pokemon")):
    media = p.get("media") or {}
    chunk = index // CHUNK
    species[p["id"]] = {
        "n": p["name"], "no": p["number"], "t": p["type"], "sr": p["sr"],
        "ml": p["minLevel"], "ac": p["ac"], "hp": p["hp"], "hd": int(p["hitDice"][1:]),
        "size": p.get("size", ""), "desc": p.get("description", ""),
        "gr": p.get("gender", ""), "egg": p.get("eggGroup", []),
        "spd": [[s["type"], s["value"]] for s in p.get("speed", [])],
        "sen": [[s["type"], s["value"]] for s in p.get("senses", [])],
        "a": [p["attributes"][k] for k in AB],
        "sk": p.get("skills", []), "sv": p.get("savingThrows", []),
        "ab": [[a["id"], 1 if a.get("hidden") else 0] for a in p.get("abilities", [])],
        "mv": p["moves"], "c": chunk,
    }
    sprite = asset(media.get("sprite"))
    if sprite:
        sprites[p["id"]] = b64(sprite.read_bytes())
    shiny = asset(media.get("spriteShiny"))
    chunks.setdefault(chunk, {})[p["id"]] = [
        art(asset(media.get("main"))),
        art(asset(media.get("mainShiny"))),
        b64(shiny.read_bytes()) if shiny else "",
    ]

(dist / "img" / "sprites.js").write_text(f"window.SPRITES={script(sprites)};", encoding="utf-8")
for number, content in chunks.items():
    (dist / "img" / "art" / f"{number}.js").write_text(f"window.ART[{number}]={script(content)};", encoding="utf-8")

TIERS = {k: json.loads(v) for k, v in re.findall(r'"(\d+)": (\[[^\]]*\])',
         (repo / "src/lib/moves/dice/DiceClass.ts").read_text(encoding="utf-8"))}
ABRU = {"str": "СИЛ", "dex": "ЛОВ", "con": "ТЕЛ", "int": "ИНТ", "wis": "МДР", "cha": "ХАР"}
ru_moves = json.loads(find("ru_moves_2024.json").read_text(encoding="utf-8"))["moves"]


def plural(n, one, few, many):
    if n % 10 == 1 and n % 100 != 11:
        return f"{n} {one}"
    if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14:
        return f"{n} {few}"
    return f"{n} {many}"


def ru_duration(d):
    unit = d["unit"]
    if unit == "instantaneous":
        return "мгновенно"
    if unit == "varies":
        return "по-разному"
    words = {"round": ("раунд", "раунда", "раундов"), "minute": ("минута", "минуты", "минут"),
             "hour": ("час", "часа", "часов")}[unit]
    text_ = plural(d["value"], *words)
    return f"концентрация (макс. {text_})" if d.get("concentration") else text_


def ru_shape(sh):
    names = {"cone": "конус", "line": "линия", "emanation": "эманация", "cube": "куб",
             "cylinder": "цилиндр", "sphere": "сфера"}
    extra = f" × {sh['otherValues'][0]}" if sh.get("otherValues") else ""
    return f"{names[sh['type']]} {sh['value']}{extra} фт."


def ru_range(m):
    r = m["range"]
    if r["type"] == "melee":
        out = "ближний бой" + (f", досягаемость {r['reach']['value']} фт." if r.get("reach") else "")
    elif r["type"] == "self":
        out = "на себя"
    elif r["type"] == "varies":
        out = "разная"
    else:
        out = f"{r['value']} фт."
    return out + (f" ({ru_shape(m['shape'])})" if m.get("shape") else "")


def fill(template, m, dice_text, ru):
    """Подстановки {dice} {type} {save} {shape} как это делает сайт."""
    attr = (m.get("save") or {}).get("attribute")
    attr = [attr] if isinstance(attr, str) else attr or []
    code = "/".join(a.upper() for a in attr) or "?"
    shape = m.get("shape")
    values = {
        "dice": dice_text,
        "type": m["type"],
        "save": f"спасбросок {code} против СЛ приёма" if ru else f"{code} save against your Move DC",
        "shape": (ru_shape(shape) if ru else f"{shape['value']}-foot {shape['type']}") if shape else "?",
    }
    return re.sub(r"\{(dice|type|save|shape)\}", lambda x: values[x.group(1)], template)


moves, ru_move_text = {}, {}
for m in load("moves"):
    dice = m.get("dice")
    tiers = (dice.get("tiers") if dice["class"] == "custom" else TIERS[dice["class"]]) if dice else None
    modifier = str(dice["modifier"]) if dice else ""
    dice_text = (tiers[0] + ("" if modifier == "0" else f" + {modifier}")) if dice else "?"
    save = (m.get("save") or {}).get("attribute")
    moves[m["id"]] = {
        "n": m["name"], "t": m["type"], "p": m["power"] if isinstance(m.get("power"), list) else [],
        "tm": {"action": "1 действие", "bonus action": "бонусное действие", "reaction": "реакция"}[m["time"]["unit"]],
        "pp": m.get("pp"), "r": ru_range(m), "du": ru_duration(m["duration"]),
        "d": fill(text(m.get("description")), m, dice_text, False),
        "hl": text(m.get("higherLevels")) or (
            f"Кости становятся {tiers[1]} на 5 уровне, {tiers[2]} на 10 и {tiers[3]} на 17."
            if dice and len(set(tiers)) > 1 else ""),
        "dice": dict(zip(("1", "5", "10", "17"), tiers)) if dice else None,
        "mod": modifier, "kind": dice["type"] if dice else "",
        "atk": 1 if m.get("attack") else 0,
        "sv": [save] if isinstance(save, str) else save,
    }
    if m["id"] in ru_moves:
        ru_move_text[m["id"]] = fill(ru_moves[m["id"]]["description"], m, dice_text, True)
        if "higherLevels" in ru_moves[m["id"]]:
            moves[m["id"]]["hl"] = ru_moves[m["id"]]["higherLevels"]

extra, extra_hl = move_lines("*.txt"), move_lines("hl.tsv")
unknown = (set(extra) | set(extra_hl)) - set(moves)
assert not unknown, f"нет таких приёмов: {unknown}"
for key, value in extra.items():
    ru_move_text.setdefault(key, value)
for key, value in extra_hl.items():
    moves[key]["hl"] = value
left = [k for k in moves if k not in ru_move_text and k not in json.loads(find("ru.json").read_text(encoding="utf-8"))["moves"]]
assert not left, f"приёмы без перевода: {left}"

# Таблицы приёмов (кости эффектов, типы по ягодам и т.п.). Типы, названия приёмов и предметов остаются английскими.
ru_cells = json.loads((find("ru_moves") / "tables.json").read_text(encoding="utf-8"))
for m in load("moves"):
    if m.get("table"):
        cell = lambda c, key=m["id"]: ru_cells["Poison*"] if (key, c) == ("secret-power", "Poison") else ru_cells.get(c, c)
        moves[m["id"]]["tb"] = [[cell(c) for c in row] for row in [m["table"]["headers"], *m["table"]["rows"]]]

items = {}
for i in load("items"):
    sprite = asset((i.get("media") or {}).get("sprite"))
    items[i["id"]] = [i["name"], i["type"], i.get("cost"), text(i.get("description")),
                      b64(sprite.read_bytes()) if sprite else ""]

# черты тренера: категория и требования берутся прямо из исходников сайта
feats_ts = (repo / "src/lib/dnd/feats/DndFeats.ts").read_text(encoding="utf-8")
trainer_feats = {}
for block in re.split(r"(?=name: \")", feats_ts)[1:]:
    name = re.match(r'name: "([^"]+)"', block).group(1)
    level = re.search(r"level\((\d+)\)", block)
    need = re.search(r"oneOfAttributes\(\[([^\]]*)\], (\d+)\)", block)
    trainer_feats[name] = {
        "c": re.search(r'category: "([^"]+)"', block).group(1),
        "lv": int(level.group(1)) if level else 1,
        "need": [re.findall(r"\w+", need.group(1)), int(need.group(2))] if need else None,
    }
    if "removed: true" in block:
        del trainer_feats[name]

extra = json.loads(find("rules_ru.json").read_text(encoding="utf-8"))
origins = []
for o in json.loads((repo / "static/data/origins.json").read_text(encoding="utf-8"))["items"]:
    ru = extra["origins"][o["id"]]
    origins.append({"id": o["id"], "n": o["name"], "ru": ru["ru"], "about": ru["about"],
                    "asi": o["abilityScores"]["values"], "skills": o["proficiencies"]["values"],
                    "feat": o["feats"]["name"], "effect": ru["effect"], "langs": o["languages"]["values"]})

bundle = {
    "species": species,
    "moves": moves,
    "abilities": {a["id"]: [a["name"], text(a.get("description"))] for a in load("abilities")},
    "items": items,
    "evo": [[e["from"], e["to"],
             [[c["type"], c.get("value")] for c in e["conditions"]],
             sum(x["value"] for x in e["effects"] if x["type"] == "asi")]
            for e in load("evolutions")],
    "tms": {str(t["id"]): t["move"] for t in load("tms")},
    "trainerFeats": trainer_feats,
    "monFeats": extra["monFeats"],
    "origins": origins,
    # области и состояния приёмов для игрового стола (auto_moves.py из pokemon5e-foundry-module, MIT)
    "auto": json.loads(find("auto_moves.json").read_text(encoding="utf-8")),
    "ru": with_items(with_abilities({**json.loads(find("ru.json").read_text(encoding="utf-8")), "moves": ru_move_text}), items),
}

page = find("shell.html").read_text(encoding="utf-8")
logic = find("logic.js").read_text(encoding="utf-8")
# порядок важен: сначала файлы-вставки, данные подставляются в последнюю очередь
# страницы справочника и ресурсы берём из исходников сайта
spec = importlib.util.spec_from_file_location("rules_pages", find("rules_pages.py"))
rules_pages = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rules_pages)
bundle["rules"], rules_report = rules_pages.build(repo)
spec = importlib.util.spec_from_file_location("rules_i18n", find("rules_i18n.py"))
rules_i18n = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rules_i18n)
table, missing = rules_i18n.load(find("rules_ru")), []


def quotes(m):
    """Цитаты «зачитать игрокам»: абзацы с «>» в начале -> рамка."""
    parts = re.split(r"\s+(?:>|&gt;)\s+(?:>|&gt;)\s+", m.group(1))
    return "<blockquote>" + "".join(f"<p>{p.strip()}</p>" for p in parts) + "</blockquote>"


for entry in bundle["rules"]["pages"].values():
    h = rules_i18n.translate(rules_pages.tidy(entry["h"]), table, missing)
    h = re.sub(r"<p>(?:(?!</p>).)*?discord\.gg(?:(?!</p>).)*?</p>", "", h, flags=re.S)
    entry["h"] = re.sub(r"<p>\s*(?:>|&gt;)\s*(.*?)</p>", quotes, h, flags=re.S)
# Типы покемонов пишутся по-английски, а типы урона D&D — по-русски. В источнике это одни и те же
# слова (Fire, Poison, Psychic) с общим переводом, поэтому колонку урона D&D возвращаем здесь.
DAMAGE_RU = {"Fire": "Огонь", "Poison": "Яд", "Psychic": "Психический"}


def damage_column(table_match):
    table = table_match.group(0)
    head = re.findall(r"<th>(.*?)</th>", table)
    column = next((i for i, name in enumerate(head) if name.startswith("Тип урона")), None)
    if column is None:
        return table

    def row(m):
        cells = list(re.finditer(r"<td>(.*?)</td>", m.group(0), flags=re.S))
        if len(cells) <= column or cells[column].group(1).strip() not in DAMAGE_RU:
            return m.group(0)
        a, b = cells[column].span(1)
        return m.group(0)[:a] + DAMAGE_RU[cells[column].group(1).strip()] + m.group(0)[b:]

    return re.sub(r"<tr>.*?</tr>", row, table, flags=re.S)


for entry in bundle["rules"]["pages"].values():
    entry["h"] = re.sub(r"<table.*?</table>", damage_column, entry["h"], flags=re.S)
assert not missing, f"не переведено кусков: {len(missing)}, первый: {missing[0]}"
bundle["rules"]["toc"] = [[group, [[slug, extra["toc"][slug], en] for slug, en in entries]] for group, entries in bundle["rules"]["toc"]]
for resource in bundle["rules"]["resources"]:
    resource.update(extra["resources"][resource["name"]])

# цветовые темы разделов — файл сайта как есть
themes = (repo / "src/lib/ui/theme/themes.css").read_text(encoding="utf-8").replace(".dark-mode", "html.night")
css = themes + "".join((find(name)).read_text(encoding="utf-8") for name in ("style.css", "site.css", "table.css"))
license_text = (repo / "LICENSE").read_text(encoding="utf-8")
isc = license_text[license_text.index("Copyright"):]
isc = re.split(r"\n\s*\n(?=[^\n]*Pokemon 5e Homebrew)", isc)[0].strip()
assert "permission notice appear in all copies" in " ".join(isc.split()) and "Homebrew" not in isc, isc
logic = "const ISC_LICENSE = " + json.dumps(isc) + ";\n" + logic
page = page.replace("/*__ISC__*/", isc.replace("--", "- -"))
module_license = (find("vendor") / "pokemon5e-foundry-module.LICENSE").read_text(encoding="utf-8").strip()
logic = "const MIT_MODULE = " + json.dumps(module_license) + ";\n" + logic

def qr_bundle():
    """Генератор QR-кодов (Kazuhiko Arase, MIT; порт из qrcode-terminal) одним куском без require."""
    mods = "".join(f'"./{f.stem}":(module, require) => {{\n{f.read_text(encoding="utf-8")}\n}},\n'
                   for f in sorted((find("vendor") / "qr").glob("*.js")))
    return ("/* QRCode for JavaScript, (c) 2009 Kazuhiko Arase, MIT license; \"QR Code\" — товарный знак DENSO WAVE */\n"
            "const QR = (() => {\nconst defs = {\n" + mods + "}, done = {};\n"
            "const load = name => { if (!done[name]) { done[name] = {exports:{}}; defs[name](done[name], load); } return done[name].exports; };\n"
            "return {Code:load(\"./index\"), level:load(\"./QRErrorCorrectLevel\")};\n})();\n")


def icon(name):
    return "data:image/png;base64," + base64.b64encode((find("icons") / name).read_bytes()).decode()


# PNG рядом с SVG: телефоны берут для вкладок и экрана «Домой» картинку, а не вектор (icons/make.py)
touch = icon("apple-touch-icon.png")
for mark, value in (("<!--__ICONS__-->", f'<link rel="icon" type="image/png" sizes="32x32" href="{icon("favicon-32.png")}">\n'
                                         f'<link rel="apple-touch-icon" sizes="180x180" href="{touch}">'),
                    ("/*__CSS__*/", css),
                    ("/*__LOGIC__*/", find("mega.js").read_text(encoding="utf-8") + find("rolls.js").read_text(encoding="utf-8") + logic),
                    ("/*__EXTRA__*/", find("extra.js").read_text(encoding="utf-8")),
                    ("/*__RULES__*/", find("rules.js").read_text(encoding="utf-8") + find("dndrules.js").read_text(encoding="utf-8")),
                    ("/*__DICE__*/", find("dice.js").read_text(encoding="utf-8")),
                    ("/*__MUSIC__*/", find("music.js").read_text(encoding="utf-8")),
                    ("/*__BUILDER__*/", find("builder.js").read_text(encoding="utf-8") + find("monbuilder.js").read_text(encoding="utf-8")),
                    ("/*__SITE__*/", find("site.js").read_text(encoding="utf-8") + find("wheel.js").read_text(encoding="utf-8")),
                    ("/*__QR__*/", qr_bundle()),
                    ("/*__SYNC__*/", "".join(f"const {var} = " + script({p.stem: "data:image/png;base64," + b64(p.read_bytes()) for p in sorted((here / "table" / "art" / folder).glob("*.png"))}) + ";\n"
                                          for var, folder in (("MAP_ART", "mapart"), ("FACE_ART", "faces")))
                     + "".join((find(name)).read_text(encoding="utf-8") for name in ("sync.js", "trade.js", "table.js", "tpower.js", "oak.js", "maps.js", "story.js", "advmod.js", "tablemusic.js"))),
                    ("/*__UI__*/", find("ui.js").read_text(encoding="utf-8") + find("dndsheet.js").read_text(encoding="utf-8") + find("dndbuilder.js").read_text(encoding="utf-8") + find("gameui.js").read_text(encoding="utf-8")),
                    ("/*__DATA__*/null", script(bundle))):
    assert page.count(mark) == 1, mark
    page = page.replace(mark, value)
(dist / "index.html").write_text(page, encoding="utf-8")
# один файл без крупных артов: открывается двойным кликом
single = page.replace('<script src="img/sprites.js"></script>',
                      "<script>window.NO_ART=1;" + (dist / "img" / "sprites.js").read_text(encoding="utf-8") + "</script>")
assert single != page
(out / "poke5e-sheet.html").write_text(single, encoding="utf-8")

with zipfile.ZipFile( out / "poke5e-sheet.zip", "w", zipfile.ZIP_DEFLATED) as zf:
    for path in sorted(dist.rglob("*")):
        if path.is_file():
            zf.write(path, path.relative_to(dist))

# версия для своего сервера: включена синхронизация и жёсткая политика содержимого (CSP).
# Разрешён только этот встроенный скрипт (по отпечатку) и файлы с того же адреса.
body = re.search(r"<script>(.*?)</script>", page, flags=re.S).group(1)
digest = base64.b64encode(hashlib.sha256(body.encode()).digest()).decode()
policy = ("default-src 'none'; script-src 'self' 'sha256-" + digest + "'; style-src 'unsafe-inline' https://fonts.googleapis.com; "
          "font-src https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; "
          "frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'none'; form-action 'none'")
head = '<meta charset="utf-8">'
server_page = page.replace(head, head + f'\n<meta http-equiv="Content-Security-Policy" content="{policy}">\n'
                           '<meta name="referrer" content="strict-origin-when-cross-origin">\n<meta name="pokednd-api" content="/api">', 1)
assert server_page != page and page.count("<script>") == 1
# на своём сервере iPhone получает значок обычным файлом: так надёжнее, чем из data:
assert server_page.count(f'href="{touch}"') == 1
server_page = server_page.replace(f'href="{touch}"', 'href="/apple-touch-icon.png"')
assert "\r" not in server_page
(out / "server" / "index.html").write_bytes(server_page.encode("utf-8"))   # всё на одной странице: локальный запуск и тесты

# раздельная установка: лист и стол на разных адресах (install.sh при желании меняет адрес стола)
SHEET_URL = os.environ.get("POKEDND_SHEET_URL", "https://pokednd.example.com").rstrip("/")
TABLE_URL = os.environ.get("POKEDND_TABLE_URL", "https://poketable.example.com").rstrip("/")
api_tag = '<meta name="pokednd-api" content="/api">'
split_sheet = server_page.replace(api_tag, api_tag + f'\n<meta name="pokednd-table-site" content="{TABLE_URL}/">')
table_page = server_page.replace(api_tag, f'<meta name="pokednd-api" content="{SHEET_URL}/api">\n<meta name="pokednd-table-api" content="/api">\n'
                                 f'<meta name="pokednd-mode" content="table">\n<meta name="pokednd-sheet-site" content="{SHEET_URL}/">')
table_page = table_page.replace("connect-src 'self';", f"connect-src 'self' {SHEET_URL};")
table_page, titles = re.subn(r"<title>.*?</title>", "<title>PokéDnD · Игровой стол</title>", table_page, count=1)
assert split_sheet != server_page and titles == 1 and f"connect-src 'self' {SHEET_URL};" in table_page and "pokednd-mode" in table_page
(out / "server" / "split").mkdir(parents=True, exist_ok=True)
(out / "server" / "split" / "index.html").write_bytes(split_sheet.encode("utf-8"))
(out / "server" / "split" / "table.html").write_bytes(table_page.encode("utf-8"))

total = sum(f.stat().st_size for f in dist.rglob("*") if f.is_file())
print(f"index.html {len(page.encode()) / 1e6:.1f} МБ, вся папка {total / 1e6:.1f} МБ, "
      f"zip {(out / 'poke5e-sheet.zip').stat().st_size / 1e6:.1f} МБ, пачек {len(chunks)}, "
      f"спрайтов {len(sprites)}, черт {len(trainer_feats)}, один файл {len(single.encode()) / 1e6:.1f} МБ")
