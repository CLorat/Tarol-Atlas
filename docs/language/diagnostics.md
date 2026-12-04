# Diagnostics

Every problem is reported as `file:line:column: severity: message [code]` (the GNU form editors and CI problem matchers read).
Messages are one sentence and name the fix. `atlas check` exits with 1 when there is at least one error.

This page lists the diagnostics of the **language** (reading files). The **findings** of the analysis (`unknown-ref`,
`missing-firewall-rule`, `cia-zone` …) are listed by `atlas rules` and in [findings.md](findings.md).

| Code | Severity | When | Example message |
|---|---|---|---|
| `syntax-error` | error | The DSL cannot be read: an unclosed `{` or string, a stray `}`, a missing value, too many header values, a block where values belong, `->` without spaces … | `this \`{\` is never closed – add a \`}\`` |
| `yaml-syntax` | error | A YAML file cannot be parsed, or holds more than one document. | `a file holds one YAML document – split the documents (---) into files` |
| `invalid-file` | error | A YAML file's top level is not a mapping. | `top level must be a mapping` |
| `unknown-property` | error | A statement or YAML key the construct does not have; suggests the closest name. | ``unknown `turst` in a zone – did you mean `trust`?`` |
| `duplicate-property` | error | A single-value property is set twice (also a header value set again in the block). | ``\`trust\` is already set on line 3`` |
| `invalid-value` | error | A value of the wrong shape: a flag that is not yes/no, a list where one value belongs, a list of objects where values belong. | `` `microsegmented` is yes or no, not "maybe"`` |
| `missing-icon` | warning | An image `icon` file does not exist next to the file (or lies outside the landscape). The icon is dropped. | `icon file "images/fw.svg" of fw not found` |

The parser recovers at the next line, so one run reports every error in a file. Each diagnostic is triggered by a test in
`tests/Tarol.Atlas.Language.Tests/DiagnosticTests.cs`.
