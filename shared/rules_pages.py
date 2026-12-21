"""Страницы «Правил» и «Ресурсов» из .svelte в обычный HTML (редакция 2024)."""
import json
import re

GROUPS = [("Preamble", "Введение"), ("CoreRules2024", "Основные правила"),
          ("Appendix2024", "Приложения"), ("Supplements2024", "Дополнения")]
BLOCK = re.compile(r"\{([#:/])(if|each|else if|else|snippet|await|key|then|catch)\b((?:[^{}]|\{[^{}]*\})*)\}")
MESSAGES = {}
ATTR = re.compile(r'([\w:-]+)(?:=("(?:[^"{}]|\{[^{}]*\})*"|\{(?:[^{}]|\{[^{}]*\})*\}))?')


def blocks(src, lost):
    """{#if}: берём ветку редакции 2024; {#each} (таблицы из данных) выбрасываем и отмечаем."""
    out, stack, pos = [], [], 0
    live = lambda: all(f["on"] for f in stack)
    for m in BLOCK.finditer(src):
        if live():
            out.append(src[pos:m.start()])
        pos = m.end()
        mark, word, rest = m.group(1), m.group(2), m.group(3).strip()
        if mark == "#":
            if word == "if":
                old = bool(re.search(r'===?\s*"2018"', rest))
                stack.append({"word": word, "on": not old, "old": old})
            else:
                if live() and word == "each":
                    lost.add("each")
                stack.append({"word": word, "on": False, "old": False})
        elif mark == ":" and stack and stack[-1]["word"] == "if":
            frame = stack[-1]
            frame["on"] = frame["old"] and not word.startswith("else if")
        elif mark == "/" and stack:
            stack.pop()
    out.append(src[pos:])
    return "".join(out)


def attrs(text):
    return {k: (v or "")[1:-1] if v else "" for k, v in ATTR.findall(text)}


def link(expr, slugs):
    m = re.search(r'Url\.([\w.]+)\(\s*(?:"([^"]*)")?', expr)
    if not m:
        return "#/rules"
    name, arg = m.group(1), m.group(2)
    if name in ("pokemon", "moves", "items", "tms"):
        return f"#/{name}/{arg}" if arg else f"#/{name}"
    if name.startswith("rules."):
        key = name.split(".", 1)[1].lower()
        for slug in slugs:
            plain = slug.replace("-", "")
            if plain.startswith(key) or key.startswith(plain):
                return f"#/rules/{slug}"
        return "#/rules"
    return {"trainers": "#/trainers", "encounterTool": "#/encounter-tool"}.get(name, "#/rules")


def markdown(src):
    """Небольшой Markdown из .svx: абзацы, списки, жирный, курсив, ссылки."""
    src = re.sub(r"\A---.*?\n---\n", "", src, flags=re.S)
    src = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", src)
    src = re.sub(r"(?<![\w*])\*(?!\s)([^*\n]+?)\*(?![\w*])|(?<![\w\"/=-])_(?!\s)([^_\n<>]+?)_(?![\w\"-])",
                 lambda m: f"<em>{m.group(1) or m.group(2)}</em>", src)
    src = re.sub(r"\[([^\]\n]+)\]\(([^)\s]+)\)", r'<a href="\2">\1</a>', src)
    out = []
    for chunk in re.split(r"\n\s*\n", src):
        text = chunk.strip()
        if not text:
            continue
        if re.match(r"([-*]|\d+\.) ", text):
            tag = "ol" if text[0].isdigit() else "ul"
            items = re.split(r"(?m)^\s*(?:[-*]|\d+\.) ", text)[1:]
            out.append(f"<{tag}>" + "".join(f"<li>{i.strip()}</li>" for i in items) + f"</{tag}>")
        elif text.startswith("<"):
            out.append(text)
        else:
            out.append(f"<p>{text}</p>")
    return "\n".join(out)


def expand(path, slugs, lost, props=None, children="", depth=0):
    src = path.read_text(encoding="utf-8")
    imports = {}
    for default, named, target in re.findall(r'import (?:(\w+)|\{([^}]*)\}) from "(\.[^"]*)"', src):
        if default:
            imports[default] = (path.parent / target).resolve()
    questions = dict(re.findall(r'\{ id: "([\w-]+)", text: "([^"]*)" \}', src))
    src = re.sub(r'\{q\("([\w-]+)"\)\}', lambda x: questions.get(x.group(1), ""), src)
    src = re.sub(r"\{formatMoney\((\d+)\)\}", r"₽\1", src)
    src = re.sub(r"<(script|style)\b.*?</\1>", "", src, flags=re.S)
    src = re.sub(r"<!--.*?-->|<svelte:head>.*?</svelte:head>", "", src, flags=re.S)
    src = blocks(src, lost)
    # строки сайта из messages/ru.json
    src = re.sub(r'\{(?:@html\s+)?m(?:\.(\w+)|\["([^"]+)"\])\(\)\}', lambda x: str(MESSAGES.get(x.group(1) or x.group(2), "")), src)
    if path.suffix == ".svx":
        src = markdown(src)
    if props is not None:
        src = re.sub(r"<slot\s*/>|<slot></slot>|\{@render children\??\.?\(\)\}", lambda _: children, src)
        for key, value in props.items():
            src = src.replace("{" + key + "}", value)

    def component(m):
        name, raw, body = m.group(1), m.group(2) or "", m.group(3) or ""
        a = attrs(raw)
        if depth > 6:
            return ""
        if name == "ReferencePage" or name == "RenderChosenEdition":
            return body
        if name == "Heading":
            level = a.get("level") or "2"
            ident = f' id="{a["id"]}"' if a.get("id") else ""
            return f"<h{level}{ident}>{body}</h{level}>"
        if name == "Details":
            return f"<details><summary>{a.get('title', 'Подробнее')}</summary>{body}</details>"
        if name == "Formula":
            return f'<p class="formula"><b>{a.get("equals", "")}</b> = {a.get("expression", "")}</p>'
        if name == "InfoTable":
            return f'<div class="scroll-x"><table class="info{" center" if "center" in a else ""}"><caption>{a.get("label", "")}</caption>{body}</table></div>'
        if name == "FlatDl":
            return f'<dl class="flat one">{body}</dl>'
        if name == "ColumnedList":
            return f'<div class="columned">{body}</div>'
        if name == "IconedCardHeading":
            return f"<h3>{body}</h3>"
        if name == "Button":
            href = a.get("href", "")
            return f'<p><a href="{link(href, slugs) if "Url." in href else href}">{body}</a></p>'
        if name in ("TableRow", "LevelTableRow"):
            level = int(re.sub(r"\D", "", a.get("level", "1")))
            cells = [str(level), f"+{2 + (level - 1) // 4}", ", ".join(re.findall(r'"([^"]*)"', a.get("features", "")))]
            cells += [a.get("pokeslots", ""), a.get("sr", "")] if name == "TableRow" else [f"+{(level + 1) // 4}"]
            return "<tr>" + "".join(f"<td>{c}</td>" for c in cells) + "</tr>"
        if name == "TableOfContents":
            return ""
        folder = None
        if name.startswith("Rules2024."):
            folder = path.parent / "2024" / (name.split(".")[1] + ".svelte")
        elif name in imports:
            folder = imports[name]
            if folder.is_dir():
                folder = None
            elif folder.suffix != ".svelte":
                folder = folder.with_suffix(".svelte")
        if folder is not None and folder.is_file():
            return expand(folder, slugs, lost, a, body, depth + 1)
        if not name.startswith("Rules2018") and name not in ("Art", "Loader", "Table2018"):
            lost.add(name)
        return ""

    tag = re.compile(r"<([A-Z][\w.]*)((?:\s+(?:[^<>{}\"/]|\"[^\"]*\"|\{(?:[^{}]|\{[^{}]*\})*\}|/(?!>))*)?)"
                     r"(?:/>|>((?:(?!<\1[\s/>]).)*?)</\1>)", re.S)
    while True:
        src, count = tag.subn(component, src)
        if not count:
            return src


def clean(html, slugs):
    html = re.sub(r'href=("?)\{((?:[^{}]|\{[^{}]*\})*)\}\1',
                  lambda m: 'href="https://discord.gg/6VMhR7XGqV"' if "discord" in m.group(2) else f'href="{link(m.group(2), slugs)}"', html)
    html = re.sub(r'\{" "\}|\{\' \'\}', " ", html)
    html = re.sub(r'\{@html[^}]*\}', "", html)
    html = re.sub(r'\s(?:on:\w+|on\w+|class:\w+|style:[\w-]+|bind:\w+|data-sveltekit[\w-]*)=(?:"[^"]*"|\{[^{}]*\})', "", html)
    html = re.sub(r'\s(?:src|style|class|href)=\{[^{}]*\}', "", html)
    html = re.sub(r"\{[^{}<>]*\}", "", html)
    html = re.sub(r"</?svelte:[^>]*>", "", html)
    html = re.sub(r"<img\b[^>]*>|<figure>\s*(?:<figcaption>.*?</figcaption>)?\s*</figure>", "", html, flags=re.S)
    return re.sub(r"\n\s*\n+", "\n", html).strip()


def tidy(h):
    """Убирает интерактивные блоки сайта, которые не переносятся как обычная страница."""
    h = re.sub(r"<form.*?</form>", "", h, flags=re.S)
    return re.sub(r"<ContestInfo.*?/>", "<p><em>Default card: Cute, Appeal 4, Jam 0.</em></p>", h, flags=re.S)


def build(repo):
    routes = repo / "src" / "routes"
    local = repo / "messages" / "ru.json"
    MESSAGES.update(json.loads((local if local.is_file() else repo / "messages" / "en.json").read_text(encoding="utf-8")))
    refs = (routes / "rules" / "references.ts").read_text(encoding="utf-8")
    names = dict(re.findall(r'meta as (\w+) \} from "\./([\w-]+)/meta"', refs))
    slugs = list(names.values())
    toc, pages, report = [], {}, {}
    for const, title in GROUPS:
        body = re.search(rf"const {const} = \[(.*?)\]", refs, re.S).group(1)
        entries = []
        for ident in re.findall(r"\w+", body):
            slug = names[ident]
            meta = (routes / "rules" / slug / "meta.ts").read_text(encoding="utf-8")
            found = re.search(r'name: "([^"]+)"', meta)
            name = found.group(1) if found else slug.replace("-", " ").title()
            lost = set()
            folder = routes / "rules" / slug
            source = next((p for p in (folder / "(content)" / "en.svx", folder / "(2024)" / "en.svx") if p.is_file()),
                          folder / "+page.svelte")
            html = clean(expand(source, slugs, lost), slugs)
            entries.append([slug, name])
            pages[slug] = {"h": html, "lost": bool(lost)}
            if lost:
                report[slug] = sorted(lost)
        toc.append([title, entries])
    source = (routes / "resources" / "Resource.ts").read_text(encoding="utf-8")
    resources = [dict(re.findall(r'(name|href|cta|caption|description|details): "((?:[^"\\]|\\.)*)"', block))
                 for block in re.split(r"(?=\{\s*\n\s*name:)", source.split("Resources: Resource[] =", 1)[1]) if "name:" in block]
    for r in resources:
        r["description"] = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", r["description"])
        r["details"] = r["details"].replace("\\n", "\n")
    return {"toc": toc, "pages": pages, "resources": resources}, report


if __name__ == "__main__":
    import pathlib
    import sys
    data, report = build(pathlib.Path(sys.argv[1]))
    for slug, page in data["pages"].items():
        left = re.findall(r"<[A-Z][\w.]*|\{[#:/@]", page["h"])
        print(f"{slug:32} {len(page['h']):6} {report.get(slug, '')} {left[:5] if left else ''}")
    print("resources", data["resources"])
    print(data["pages"]["combat"]["h"][:700])
    print(data["pages"]["trainer-class"]["h"][-900:])
