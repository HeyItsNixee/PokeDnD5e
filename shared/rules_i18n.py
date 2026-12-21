"""Перевод страниц справочника по кускам: блок текста -> русский блок.

Теги внутри куска заменяются метками {1}...{/1}, поэтому ссылки и выделение переживают перевод.
Переводы лежат в rules_ru/*.txt строками «ключ|перевод», ключ — начало sha1 английского куска.
"""
import hashlib
import pathlib
import re

BLOCK = r"p|li|h[1-6]|td|th|dt|dd|caption|summary|figcaption|button|label|output|legend"
SPLIT = re.compile(rf"(</?(?:{BLOCK}|ul|ol|dl|table|thead|tbody|tr|div|section|article|details|blockquote|figure|nav|form|br|hr|img|colgroup|col|pre)\b[^>]*>)", re.I)
TAG = re.compile(r"<[^>]+>")
PHRASE = re.compile(r"[A-Za-z]{2,}")


def key(masked):
    return hashlib.sha1(masked.encode("utf-8")).hexdigest()[:8]


def mask(piece):
    tags, stack, count = {}, [], 0

    def swap(m):
        nonlocal count
        tag = m.group(0)
        if tag.startswith("</"):
            n = stack.pop() if stack else 0
            tags[f"/{n}"] = tag
            return "{/%d}" % n
        count += 1
        tags[str(count)] = tag
        if not tag.endswith("/>"):
            stack.append(count)
        return "{%d}" % count

    return " ".join(TAG.sub(swap, piece).split()), tags


def segments(html):
    """(номер части, замаскированный текст, теги) для каждого куска с английским текстом."""
    parts = SPLIT.split(html)
    for i in range(0, len(parts), 2):
        masked, tags = mask(parts[i])
        if PHRASE.search(re.sub(r"\{/?\d+\}", "", masked)):
            yield i, masked, tags


def load(folder):
    table = {}
    for path in sorted(pathlib.Path(folder).glob("*.txt")):
        for line in path.read_text(encoding="utf-8").splitlines():
            if "|" in line and not line.startswith("#"):
                k, v = line.split("|", 1)
                table[k.strip()] = v.strip()
    return table


def translate(html, table, missing):
    parts = SPLIT.split(html)
    for i, masked, tags in segments(html):
        ru = table.get(key(masked))
        if ru is None:
            missing.append((key(masked), masked))
            continue
        lead = parts[i][: len(parts[i]) - len(parts[i].lstrip())]
        tail = parts[i][len(parts[i].rstrip()):]
        parts[i] = lead + re.sub(r"\{(/?\d+)\}", lambda m: tags.get(m.group(1), ""), ru) + tail
    return "".join(parts)
