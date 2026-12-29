"""Saves a column's equal formulas as one shared formula (OOXML t="shared"): the same workbook at a seventh of the size,
and byte for byte the same whenever the model is."""

import re, zipfile

CELL = re.compile(r'<c r="([A-Z]+)(\d+)"([^>]*)><f>(.*?)</f>(<v>.*?</v>|<v\s*/>)?</c>', re.S)


def shared(xml):
    norm = lambda f, r: re.sub(r"(?<![A-Z$0-9])(\$?[A-Z]{1,3})" + str(r) + r"(?![0-9(])", r"\1{r}", f)
    groups = {}
    for m in CELL.finditer(xml):
        c, r, f = m[1], int(m[2]), m[4]
        g = groups.setdefault(c, [])
        if g and g[-1]["last"] == r - 1 and g[-1]["norm"] == norm(f, r):
            g[-1]["last"] = r
        else:
            g.append(dict(first=r, last=r, norm=norm(f, r)))
    si = 0
    where = {}
    for c, gs in groups.items():
        for g in gs:
            if g["last"] - g["first"] < 2:
                continue
            for r in range(g["first"], g["last"] + 1):
                where[c, r] = (si, g)
            si += 1

    def sub(m):
        w = where.get((m[1], int(m[2])))
        if not w:
            return m[0]
        i, g = w
        f = (
            f'<f t="shared" ref="{m[1]}{g["first"]}:{m[1]}{g["last"]}" si="{i}">{m[4]}</f>'
            if int(m[2]) == g["first"]
            else f'<f t="shared" si="{i}"/>'
        )
        return f'<c r="{m[1]}{m[2]}"{m[3]}>{f}{m[5] or ""}</c>'

    return CELL.sub(sub, xml)


def saved(xml, text):
    # what the formulas of an empty workbook give, for programs that show it without calculating (Excel's protected view)
    return re.sub(
        r'<c (r="[A-Z]+\d+"[^>]*?)(?: t="\w+")?>(<f[^>]*/>|<f.*?</f>)(?:<v>.*?</v>|<v\s*/>)?</c>',
        lambda m: f'<c {m[1]} t="str">{m[2]}<v></v></c>' if text else f"<c {m[1]}>{m[2]}<v>0</v></c>",
        xml,
        flags=re.S,
    )


def slim(src, dst):
    with zipfile.ZipFile(src) as a, zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as b:
        for n in sorted(a.namelist(), key=lambda n: (n != "[Content_Types].xml", n)):
            d = a.read(n)
            if n == "xl/worksheets/sheet1.xml":
                d = saved(d.decode(), False).encode()
            elif re.match(r"xl/worksheets/sheet\d+\.xml", n):
                d = saved(shared(d.decode()), True).encode()
            elif n == "docProps/core.xml":
                d = re.sub(rb"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", b"2026-01-01T00:00:00Z", d)
            b.writestr(zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)), d, zipfile.ZIP_DEFLATED, 9)
