# Editor support

* **VS Code** (and VS Code–based editors): copy or symlink `editors/vscode` into `~/.vscode/extensions/tarol-atlas` and
  reload the window. `.atlas` files get highlighting, comment toggling, bracket matching and folding.
* **JetBrains IDEs (Rider, IntelliJ)**: *Settings → Editor → TextMate Bundles → +* and pick `editors/vscode`.
* **Problems in the editor**: run `atlas check <folder>` as a task. It prints `file:line:col: severity: message [code]`;
  VS Code's `$gcc` problem matcher (or any GNU-style matcher) turns that into squiggles.

The grammar (`vscode/syntaxes/atlas.tmLanguage.json`) highlights declarations and their ids, property names, `->`, strings,
comments, doc comments and well-known values. A language server (completion of ids, go to definition) is a planned next
step (`PROGRESS.md`); it would reuse the C# parser in `Tarol.Atlas.Language`.

Status: the grammar files are valid JSON **[verified]**; the highlighting itself has not been checked with a TextMate engine
in CI yet **[unverified]**.
