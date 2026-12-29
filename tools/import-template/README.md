# The import workbook

Builds `ui/public/atlas-import.xlsx`, the empty workbook the page *Import* offers ([docs/import.md](../../docs/import.md)).
Needs Python 3 and `openpyxl`; the same model gives the same bytes.

```bash
python3 tools/import-template/build.py
```

* `topics.py`: the sheets, their columns by command and input, examples, and the checks across cells.
* `model.py`: types and limits from `net/Atlas/Atlas.seed.schema.json`, German labels from `ui/src/lib/tarol/messages.ts`.
* `build.py`: sheets, choices, the check in column A, the start sheet.
* `slim.py`: a column's equal formulas saved once.
