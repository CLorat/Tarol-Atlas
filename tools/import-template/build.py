"""Builds the import workbook (D-146): `python3 tools/import-template/build.py` writes ui/public/atlas-import.xlsx."""

import re, datetime, tempfile
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.formatting.rule import FormulaRule
from topics import *
from model import *
from slim import slim

R0 = 7  # the first row to fill in
DEF = {
    "owner": "Verantwortet von",
    "area": "Geschäftsbereich",
    "kind": "Art",
    "sites": "Standorte",
    "process": "Prozess",
    "space": "Raum",
}
SHEET = {s["entity"]: s for s in S}
next(s for s in S if s["entity"] == "Requirement")["uniq"] = True


def columns():
    for s in S:
        out = []
        for x in s["cols"]:
            if x.get("pair"):
                kinds = x["kinds"]
                out.append(
                    dict(
                        id=x["id"] + ".art",
                        label=x["artlabel"],
                        req=x["req"],
                        ty=dict(t="art", kinds=kinds),
                        ex=x["ex"][0],
                        tech="art(" + "|".join(f"{a}={b[2]}" for a, b in ((k[0], k) for k in kinds)) + ")",
                        pid=x["id"],
                    )
                )
                out.append(
                    dict(
                        id=x["id"] + ".name",
                        label=x["namelabel"],
                        req=x["req"],
                        ty=dict(t="artname", kinds=kinds),
                        ex=x["ex"][1],
                        tech="name",
                        pid=x["id"],
                    )
                )
            elif x.get("opt"):
                out.append(
                    dict(
                        id=x["id"],
                        label=x["label"],
                        req=x["req"],
                        ty=dict(t="enum", enum=x["values"]),
                        ex=x["ex"],
                        tech="wahl." + x["id"],
                    )
                )
            elif x.get("key") or x.get("calc"):
                out.append(
                    dict(
                        id=x["id"],
                        label=x["label"],
                        req=False,
                        ty=dict(t="calc"),
                        formula=x["formula"],
                        ex=x["ex"],
                        tech="berechnet",
                    )
                )
            else:
                r = (
                    x["req"]
                    if x["req"] is not None
                    else (required(x["src"]) and (x["src"].split(".")[0] == s["create"] or s["create"] is None))
                )
                out.append(
                    dict(
                        id=x["id"],
                        src=x["src"],
                        label=x["label"] or label(x["src"], s["entity"]) or DEF[x["id"]],
                        req=r,
                        ty=typ(x["src"]),
                        ex=x["ex"],
                        tech=x["src"],
                    )
                )
        first = 1
        for i, o in enumerate(out):
            o["col"] = L(i + 2)
        s["out"] = out
        s["byid"] = {o["id"]: o for o in out}
        s["last"] = R0 + s["rows"] - 1


columns()


def col_of(ent):
    s = SHEET[ent]
    return s["byid"][s["keycol"]]["col"]


REFS = sorted(
    {o["ty"]["ref"] for s in S for o in s["out"] if o["ty"]["t"] == "ref"}
    | {k[1] for s in S for o in s["out"] if o["ty"]["t"] == "art" for k in o["ty"]["kinds"] if k[1]}
)
USED = ["JaNein"] + sorted({o["ty"]["enum"] for s in S for o in s["out"] if o["ty"]["t"] == "enum"} - {"JaNein"})
ARTS = {}
for s in S:
    for o in s["out"]:
        if o["ty"]["t"] == "art":
            for k in o["ty"]["kinds"]:
                if k[1]:
                    assert ARTS.setdefault(k[0], k[1]) == k[1]
F = "Arial"


def tint(h, p):
    return "".join(f"{int(int(h[i:i+2],16)+(255-int(h[i:i+2],16))*p):02X}" for i in (0, 2, 4))


fill = lambda h: PatternFill("solid", fgColor=h)
thin = Side(style="thin", color="BFBFBF")
WH = Side(style="thin", color="FFFFFF")


def q(t):
    return "'" + t + "'"


def fml(s, expr, row):
    def en(m):
        return '"' + ENUMS[m[1]][m[2]] + '"'

    expr = re.sub(r"\[(\w+)\.(\w+)\]", en, expr)
    # {a:}{b:}… is a list of single cells
    expr = re.sub(
        r"(?:\{[\w.]+:\})+",
        lambda m: ",".join("$" + s["byid"][i]["col"] + str(row) for i in re.findall(r"\{([\w.]+):\}", m[0])),
        expr,
    )
    return re.sub(r"\{([\w.]+)\}", lambda m: "$" + s["byid"][m[1]]["col"] + str(row), expr)


def check(s, r):
    conds = []
    cell = lambda o: f"${o['col']}{r}"
    P = "Prüfen: "
    inp = [o for o in s["out"] if o["ty"]["t"] != "calc"]
    for o in inp:
        if o["req"]:
            conds.append((f'{cell(o)}=""', "Fehlt: " + o["label"]))
    long = [f"LEN({cell(o)})>{o['ty']['max']}" for o in inp if o["ty"]["t"] == "text" and o["ty"].get("max")]
    if long:
        conds.append(("OR(" + ",".join(long) + ")", P + "ein Text ist zu lang (Grenze siehe Zeile „Format“)"))
    for o in inp:
        c0 = cell(o)
        t = o["ty"]
        lb = o["label"]
        if t["t"] == "date":
            conds.append((f'AND({c0}<>"",NOT(ISNUMBER({c0})))', P + lb + " ist kein Datum"))
        elif t["t"] == "int":
            lo = t["min"] if t["min"] is not None else 0
            hi = t["max"] or 1000000
            conds.append(
                (
                    f'IF({c0}="",FALSE,IF(ISNUMBER({c0}),OR({c0}<{lo},{c0}>{hi},{c0}<>INT({c0})),TRUE))',
                    P + lb + " ist keine ganze Zahl im erlaubten Bereich",
                )
            )
        elif t["t"] == "text" and t.get("pattern"):
            p = t["pattern"]
            if p.startswith("^https"):
                conds.append((f'AND({c0}<>"",LEFT({c0},4)<>"http")', P + lb + " beginnt nicht mit http(s)://"))
            elif "_.-" in p:
                conds.append((f'ISNUMBER(FIND(" ",{c0}))', P + lb + " darf keine Leerzeichen enthalten"))
            elif p.endswith("{1,3}$"):
                conds.append((f'AND({c0}<>"",ISERROR(FIND("/",{c0})))', P + lb + " im Format 10.0.0.0/24 angeben"))
            elif "A-F" in p:
                conds.append(
                    (
                        f'AND({c0}<>"",OR(ISERROR(FIND(IF(ISERROR(FIND(":",{c0})),".",":"),{c0})),ISNUMBER(FIND("/",{c0}))))',
                        P + lb + " ist keine IP-Adresse",
                    )
                )
            elif p.startswith("^[+0-9]"):
                conds.append(
                    (
                        f'AND({c0}<>"",ISERROR(FIND(LEFT({c0},1),"+0123456789")))',
                        P + lb + " beginnt mit + oder einer Ziffer",
                    )
                )
            else:
                raise Exception(p)
        elif t.get("format") == "email":
            conds.append((f'AND({c0}<>"",ISERROR(FIND("@",{c0})))', P + lb + " ist keine E-Mail-Adresse"))
        elif t["t"] in ("enum", "ref"):
            rng = ("E_" + t["enum"]) if t["t"] == "enum" else "L_" + t["ref"]
            where = "" if t["t"] == "enum" else f' steht nicht in „{SHEET[t["ref"]]["tab"]}“'
            if t.get("multi"):
                w = f'";"&SUBSTITUTE({c0},"; ",";")&";"'
                conds.append(
                    (
                        f'IF({c0}="",FALSE,SUMPRODUCT(--(LEN({rng})>0),--ISNUMBER(SEARCH(";"&{rng}&";",{w})))<LEN({c0})-LEN(SUBSTITUTE({c0},";",""))+1)',
                        P + lb + (f": Eintrag{where}" if where else ": unbekannter Wert"),
                    )
                )
            else:
                conds.append(
                    (f'IF({c0}="",FALSE,ISNA(MATCH({c0},{rng},0)))', P + lb + (where or ": bitte aus der Liste wählen"))
                )
        elif t["t"] == "art":
            conds.append(
                (f'IF({c0}="",FALSE,ISNA(MATCH({c0},A_{artname(s,o)},0)))', P + lb + ": bitte aus der Liste wählen")
            )
            n = f"${s['byid'][o['pid']+'.name']['col']}{r}"
            conds.append(
                (
                    f'IF({n}="",FALSE,IF(ISNA(VLOOKUP({c0},ArtListe,2,FALSE)),FALSE,ISNA(MATCH({n},INDIRECT(VLOOKUP({c0},ArtListe,2,FALSE)),0))))',
                    P + s["byid"][o["pid"] + ".name"]["label"] + " steht nicht im Blatt dieser Art",
                )
            )
    for e, m in s["rules"]:
        conds.append((fml(s, e, r), P + m))
    if s["keycol"] and s["uniq"] and s["rows"] > 1:
        o = s["byid"][s["keycol"]]
        k = f"${o['col']}${R0}:${o['col']}${s['last']}"
        conds.append((f"COUNTIF({k},{cell(o)})>1", P + o["label"] + " kommt doppelt vor"))
    elif s["uniq"] and s["rows"] > 1:
        a, b = s["out"][:2]
        g = lambda o: f"${o['col']}${R0}:${o['col']}${s['last']}"
        conds.append((f"COUNTIFS({g(a)},{cell(a)},{g(b)},{cell(b)})>1", P + "diese Kombination kommt doppelt vor"))
    # the ranges to fill in, side by side
    runs = []
    for i, o in enumerate(s["out"]):
        if o["ty"]["t"] == "calc":
            continue
        if runs and runs[-1][1] == i - 1:
            runs[-1][1] = i
        else:
            runs.append([i, i])
    ca = ",".join(f"${s['out'][a]['col']}{r}:${s['out'][b]['col']}{r}" for a, b in runs)
    f = '"OK"'
    for e, m in reversed(conds):
        f = f'IF({e},"{m}",{f})'
    f = f'=IF(COUNTA({ca})=0,"",{f})'
    assert len(f) < 8000, (s["tab"], len(f))
    assert len(conds) < 62, (s["tab"], len(conds))
    for e, m in conds:
        assert len(m) < 250
    return f


def artname(s, o):
    return s["entity"] + "_" + o["pid"]


def fmt(o):
    t = o["ty"]
    m = "mehrere mit ; trennen" if t.get("multi") else ""
    k = t["t"]
    if k == "text":
        r = f"Text, max. {t['max']}"
        p = t.get("pattern") or ""
        if p.startswith("^https"):
            r = "Link (https://…)"
        elif "_.-" in p:
            r = "Ohne Leerzeichen"
        elif p.endswith("{1,3}$"):
            r = "z. B. 10.0.0.0/24"
        elif "A-F" in p:
            r = "IP-Adresse"
        elif p:
            r = "Telefonnummer"
        if t.get("format") == "email":
            r = "E-Mail-Adresse"
        return r
    if k == "enum":
        return "Auswahl" + (", " + m if m else "") if t["enum"] != "JaNein" else "Ja / Nein"
    if k == "ref":
        return f"aus „{SHEET[t['ref']]['tab']}“" + (", " + m if m else "")
    if k == "date":
        return "Datum (TT.MM.JJJJ)"
    if k == "int":
        return f"Ganze Zahl {t['min'] if t['min'] is not None else 0}–{t['max']}" if t["max"] else "Ganze Zahl ab 1"
    if k == "art":
        return "Auswahl (zuerst)"
    if k == "artname":
        return "Liste passend zur Art"
    return "wird berechnet"


def width(o):
    k = o["ty"]["t"]
    if k == "text":
        m = o["ty"].get("max") or 100
        return 46 if m >= 1000 else 30 if m >= 100 else 18
    return {
        "date": 17,
        "int": 16,
        "enum": 24,
        "ref": 28,
        "art": 22,
        "artname": 30,
        "calc": 30 if o["id"] == "key" else 14,
    }[k] + (6 if o["ty"].get("multi") else 0)


def exval(o):
    v = o["ex"]
    if v is not None and o["ty"]["t"] == "date":
        return datetime.date.fromisoformat(v)
    return v


def build(path, data=None):
    wb = Workbook()
    st = wb.active
    st.title = "Start"
    A = {a[0]: a for a in AREAS}
    for s in S:
        ws = wb.create_sheet(s["tab"])
        col = A[s["area"]][2]
        ws.sheet_properties.tabColor = col
        lt = tint(col, 0.88)
        mid = tint(col, 0.35)
        n = len(s["out"]) + 1
        for cc in range(1, n + 1):
            for rr in (1, 2):
                ws.cell(rr, cc).fill = fill(col if rr == 1 else lt)
        ws["A1"] = "← Start"
        ws["A1"].hyperlink = "#'Start'!A1"
        ws["A1"].font = Font(name=F, size=10, color="FFFFFF", underline="single")
        ws["B1"] = f"{A[s['area']][1]} – {s['name']}"
        ws["B1"].font = Font(name=F, size=14, bold=True, color="FFFFFF")
        ws["B2"] = s["desc"]
        ws["B2"].font = Font(name=F, size=10, color="404040")
        ws["B2"].alignment = Alignment(vertical="center")
        for r, t in (
            (3, "Technischer Schlüssel"),
            (4, "Format"),
            (5, "Beispiel (wird nicht importiert)"),
            (6, "Prüfung"),
        ):
            ws.cell(r, 1, t)
        for i, o in enumerate(s["out"]):
            cc = i + 2
            calc = o["ty"]["t"] == "calc"
            ws.cell(3, cc, o["tech"])
            ws.cell(4, cc, fmt(o))
            x = ws.cell(5, cc, exval(o))
            if o["ty"]["t"] == "date":
                x.number_format = "DD.MM.YYYY"
            ws.cell(6, cc, o["label"] + (" *" if o["req"] else ""))
            cd = ws.column_dimensions[o["col"]]
            cd.width = width(o)
            cd.font = Font(name=F, size=10)
            cd.alignment = Alignment(vertical="top")
            nf = {"date": "DD.MM.YYYY", "int": "0", "calc": "General"}.get(o["ty"]["t"], "@")
            cd.number_format = nf
            rng = f"{o['col']}{R0}:{o['col']}{s['last']}"
            t = o["ty"]
            dv = None
            if t["t"] == "enum":
                dv = DataValidation(
                    type="list", formula1="E_" + t["enum"], allow_blank=True, showErrorMessage=not t.get("multi")
                )
            elif t["t"] == "ref":
                dv = DataValidation(
                    type="list",
                    formula1="D_" + t["ref"],
                    allow_blank=True,
                    showErrorMessage=not t.get("multi"),
                    errorStyle="warning",
                )
                dv.errorTitle = "Noch nicht erfasst"
                dv.error = f"Dieser Eintrag steht nicht im Blatt „{SHEET[t['ref']]['tab']}“. Trotzdem übernehmen?"
            elif t["t"] == "art":
                dv = DataValidation(type="list", formula1="A_" + artname(s, o), allow_blank=True, showErrorMessage=True)
            elif t["t"] == "artname":
                a = f"${s['byid'][o['pid']+'.art']['col']}{R0}"
                ind = f"INDIRECT(VLOOKUP({a},ArtListe,2,FALSE))"
                dv = DataValidation(
                    type="list",
                    formula1=f'OFFSET({ind},0,0,MAX(1,COUNTIF({ind},"?*")),1)',
                    allow_blank=True,
                    showErrorMessage=False,
                )
                assert len(dv.formula1) < 255
            elif t["t"] == "date":
                dv = DataValidation(
                    type="date", operator="greaterThan", formula1="1", allow_blank=True, showErrorMessage=True
                )
                dv.error = "Bitte ein Datum eingeben, z. B. 31.12.2027."
            elif t["t"] == "int":
                dv = DataValidation(
                    type="whole",
                    operator="between",
                    formula1=str(t["min"] if t["min"] is not None else 0),
                    formula2=str(t["max"] or 1000000),
                    allow_blank=True,
                    showErrorMessage=True,
                )
                dv.error = "Bitte eine ganze Zahl im angegebenen Bereich eingeben."
            if dv:
                if dv.showErrorMessage and not dv.error:
                    dv.error = "Bitte einen Wert aus der Liste wählen."
                ws.add_data_validation(dv)
                dv.add(rng)
        for cc in range(1, n + 1):
            o = s["out"][cc - 2] if cc > 1 else None
            ws.cell(3, cc).font = Font(name=F, size=8, color="7F7F7F")
            x = ws.cell(4, cc)
            x.font = Font(name=F, size=9, color="595959")
            x.fill = fill("F2F2F2")
            x.alignment = Alignment(wrap_text=True, vertical="center")
            x = ws.cell(5, cc)
            x.font = Font(name=F, size=9, italic=True, color="7F7F7F")
            x.fill = fill("F2F2F2")
            x.alignment = Alignment(wrap_text=True, vertical="center", horizontal="left")
            x = ws.cell(6, cc)
            opt_ = o and not o["req"]
            calc = o is None or o["ty"]["t"] == "calc"
            x.fill = fill("7F7F7F" if calc else tint(col, 0.72) if opt_ else col)
            x.font = Font(name=F, size=10, bold=True, color="262626" if opt_ and not calc else "FFFFFF")
            x.alignment = Alignment(wrap_text=True, vertical="center")
            x.border = Border(left=WH, right=WH)
        ws.column_dimensions["A"].width = 46
        for r, h in ((1, 24), (2, 20), (4, 28), (5, 40), (6, 32)):
            ws.row_dimensions[r].height = h
        ws.row_dimensions[3].hidden = True
        gf = Font(name=F, size=9, color="595959")
        gfill = fill("F2F2F2")
        calcs = [o for o in s["out"] if o["ty"]["t"] == "calc"]
        for r in range(R0, s["last"] + 1):
            x = ws.cell(r, 1, check(s, r))
            x.font = gf
            for o in calcs:
                fo = fml(s, o["formula"], r)
                if o["id"] == "key":
                    parts = re.findall(r"\{(\w+)\}", o["formula"])
                    fo = "IF(OR(" + ",".join(f"${s['byid'][p]['col']}{r}=\"\"" for p in parts) + f'),"",{fo})'
                x = ws[f"{o['col']}{r}"]
                x.value = "=" + fo
                x.font = gf
                x.fill = gfill
        e = s["last"] + 1
        ws.cell(
            e,
            1,
            (
                "Ende des vorbereiteten Bereichs. Mehr Platz: Zeilen oberhalb einfügen und Spalte A"
                + (" und B" if s["keycol"] == "key" else "")
                + " nach unten ziehen."
                if s["rows"] > 1
                else "Hier genügt eine Zeile."
            ),
        ).font = Font(name=F, size=9, italic=True, color="7F7F7F")
        for cc in range(1, n + 1):
            ws.cell(e, cc).fill = fill("D9D9D9")
        a = f"A{R0}:A{s['last']}"
        ws.conditional_formatting.add(
            a, FormulaRule(formula=[f'$A{R0}="OK"'], font=Font(color="006100"), fill=PatternFill(bgColor="C6EFCE"))
        )
        ws.conditional_formatting.add(
            a,
            FormulaRule(
                formula=[f'LEFT($A{R0},5)="Fehlt"'], font=Font(color="9C0006"), fill=PatternFill(bgColor="FFC7CE")
            ),
        )
        ws.conditional_formatting.add(
            a,
            FormulaRule(
                formula=[f'LEFT($A{R0},6)="Prüfen"'], font=Font(color="7F6000"), fill=PatternFill(bgColor="FFEB9C")
            ),
        )
        ws.freeze_panes = f"C{R0}"
        ws.sheet_view.zoomScale = 90
        if s["rows"] > 1:
            ws.auto_filter.ref = f"A6:{L(n)}{s['last']}"
        ws.page_setup.orientation = "landscape"
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.print_title_rows = "6:6"
    # the lists behind the choices
    li = wb.create_sheet("Listen")
    li.sheet_properties.tabColor = "A6A6A6"
    li["A1"] = "Auswahllisten: links die Beschriftung, rechts der technische Wert für den Import. Bitte nicht ändern."
    li["A1"].font = Font(name=F, size=10, bold=True)

    def name(n, ref):
        wb.defined_names[n] = DefinedName(n, attr_text=ref)

    cc = 1

    def block(title, rows):
        nonlocal cc
        li.cell(3, cc, title).font = Font(name=F, size=9, bold=True)
        li.cell(3, cc).fill = li.cell(3, cc + 1).fill = fill("D9D9D9")
        for i, (a, b) in enumerate(rows):
            li.cell(4 + i, cc, a).font = Font(name=F, size=9)
            li.cell(4 + i, cc + 1, b).font = Font(name=F, size=9, color="7F7F7F")
        li.column_dimensions[L(cc)].width = 30
        li.column_dimensions[L(cc + 1)].width = 20
        r = (f"Listen!${L(cc)}$4:${L(cc)}${3+len(rows)}", f"Listen!${L(cc)}$4:${L(cc+1)}${3+len(rows)}")
        cc += 3
        return r

    for e in USED:
        name("E_" + e, block(e, [(v, k) for k, v in ENUMS[e].items()])[0])
    for s in S:
        for o in s["out"]:
            if o["ty"]["t"] == "art":
                name(
                    "A_" + artname(s, o),
                    block(f"{s['tab']}: {o['label']}", [(k[0], k[2]) for k in o["ty"]["kinds"]])[0],
                )
    name("ArtListe", block("Art → Namensliste", [(a, "L_" + e) for a, e in sorted(ARTS.items())])[1])
    li.freeze_panes = "A4"
    for e in REFS:
        s = SHEET[e]
        g = f"{q(s['tab'])}!${col_of(e)}${R0}:${col_of(e)}${s['last']}"
        name("L_" + e, g)
        name(
            "D_" + e,
            f"{q(s['tab'])}!${col_of(e)}${R0}:INDEX({g},MAX(1,SUMPRODUCT(MAX((LEN({g})>0)*(ROW({g})-{R0-1})))))",
        )
    # the start sheet
    st.sheet_view.showGridLines = False
    st.sheet_properties.tabColor = "000000"
    for k, w in dict(A=2, B=24, C=30, D=78, E=11, F=11, G=13).items():
        st.column_dimensions[k].width = w
    st["B1"] = "Tarol Atlas – Importvorlage"
    st["B1"].font = Font(name=F, size=18, bold=True)
    st.row_dimensions[1].height = 32
    st["B2"] = (
        "Alle Themen, die Atlas verwalten kann, nach Bereichen gruppiert. Nicht benötigte Blätter bleiben einfach leer."
    )
    st["B2"].font = Font(name=F, size=10, color="404040")
    T = [
        "1.  Zuerst „ORG Teams“ ausfüllen, dann die Bereiche von oben nach unten. Teams, Räume, Hosts usw. erscheinen danach in den anderen Blättern als Auswahl.",
        "2.  Einträge ab Zeile 7. Dunkle Überschrift mit * = Pflicht, helle Überschrift = freiwillig, graue Spalten werden berechnet. Zeile 5 zeigt ein Beispiel und wird nicht importiert.",
        "3.  Spalten mit „mehrere mit ; trennen“: Namen genau wie im anderen Blatt schreiben, z. B.  hh-srv-01; hh-srv-02",
        "4.  Spalte A prüft jede Zeile: grün = OK, rot = Pflichtfeld fehlt, gelb = bitte ansehen. Sie zeigt immer das erste Problem. Gelb ist in Ordnung, wenn der genannte Eintrag schon in Atlas steht.",
        "5.  Niemals Passwörter, Schlüssel oder Namen einzelner Personen eintragen. Blattnamen, Überschriften und die ausgeblendete Zeile 3 nicht ändern: daran erkennt ein Import die Spalten.",
    ]
    for i, t in enumerate(T):
        st.cell(4 + i, 2, t).font = Font(name=F, size=10)
        st.merge_cells(start_row=4 + i, start_column=2, end_row=4 + i, end_column=7)
        st.cell(4 + i, 2).alignment = Alignment(wrap_text=True, vertical="center")
        st.row_dimensions[4 + i].height = 30
    r = 10
    for i, t in enumerate(["Bereich", "Blatt (anklicken)", "Was gehört hinein?", "Zeilen", "davon OK", "offen"]):
        x = st.cell(r, 2 + i, t)
        x.font = Font(name=F, size=10, bold=True, color="FFFFFF")
        x.fill = fill("262626")
        x.alignment = Alignment(horizontal="left" if i < 3 else "right", vertical="center")
    st.row_dimensions[r].height = 22
    st.freeze_panes = "A11"
    r += 1
    areaRows = []
    for a, nm, col, d in AREAS:
        for cc in range(2, 8):
            x = st.cell(r, cc)
            x.fill = fill(col)
            x.font = Font(name=F, size=11, bold=True, color="FFFFFF")
            x.alignment = Alignment(vertical="center")
        st.cell(r, 2, nm)
        st.cell(r, 4, d).font = Font(name=F, size=10, color="FFFFFF")
        st.row_dimensions[r].height = 20
        hr = r
        r += 1
        for s in [s for s in S if s["area"] == a]:
            g = f"{q(s['tab'])}!$A${R0}:$A${s['last']}"
            st.cell(r, 2, nm).font = Font(name=F, size=9, color="A6A6A6")
            x = st.cell(r, 3, s["tab"])
            x.hyperlink = f"#{q(s['tab'])}!A1"
            x.font = Font(name=F, size=10, color="0563C1", underline="single")
            x = st.cell(r, 4, s["desc"])
            x.font = Font(name=F, size=9, color="404040")
            x.alignment = Alignment(wrap_text=True, vertical="center")
            st.row_dimensions[r].height = 15 if len(s["desc"]) < 88 else 27 if len(s["desc"]) < 176 else 39
            st.cell(r, 5, f'=COUNTIF({g},"?*")')
            st.cell(r, 6, f'=COUNTIF({g},"OK")')
            st.cell(r, 7, f"=E{r}-F{r}")
            for cc in range(2, 8):
                x = st.cell(r, cc)
                x.border = Border(bottom=Side(style="hair", color="BFBFBF"))
                if cc > 4:
                    x.font = Font(name=F, size=10)
                    x.number_format = '0;-0;"–"'
                    x.alignment = Alignment(horizontal="right", vertical="center")
                elif cc < 4:
                    x.alignment = Alignment(vertical="center")
            r += 1
        for cc in "EFG":
            st[f"{cc}{hr}"] = f"=SUM({cc}{hr+1}:{cc}{r-1})"
            st[f"{cc}{hr}"].number_format = '0;-0;"–"'
            st[f"{cc}{hr}"].alignment = Alignment(horizontal="right", vertical="center")
        areaRows.append(hr)
    st.cell(r, 2, "Gesamt")
    for cc in "EFG":
        st[f"{cc}{r}"] = "=" + "+".join(f"{cc}{h}" for h in areaRows)
    for cc in range(2, 8):
        x = st.cell(r, cc)
        x.font = Font(name=F, size=11, bold=True)
        x.border = Border(top=Side(style="medium"))
        x.number_format = '0;-0;"–"'
    st.conditional_formatting.add(
        f"G11:G{r-1}",
        FormulaRule(
            formula=['AND(ISNUMBER($G11),$G11>0,$C11<>"")'],
            font=Font(color="9C0006", bold=True),
            fill=PatternFill(bgColor="FFC7CE"),
        ),
    )
    st.page_setup.orientation = "landscape"
    st.page_setup.fitToHeight = 0
    st.sheet_properties.pageSetUpPr.fitToPage = True
    st.print_title_rows = "10:10"
    if data:
        for tab, rows in data.items():
            s = next(x for x in S if x["tab"] == tab)
            for i, row in enumerate(rows):
                for k, v in row.items():
                    wb[tab][f"{s['byid'][k]['col']}{R0+i}"] = v
    wb.save(path)


if __name__ == "__main__":
    out = Path(__file__).resolve().parents[2] / "ui/public/atlas-import.xlsx"
    with tempfile.TemporaryDirectory() as d:
        build(d + "/full.xlsx")
        slim(d + "/full.xlsx", str(out))
    print(out, out.stat().st_size, "bytes")
