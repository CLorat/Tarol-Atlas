# Port notes: prototype → Tarol Atlas

The prototype (`CLorat/Infra-Viewer`, TypeScript) is the functional reference. The analysis engine
(`src/Tarol.Atlas.Analysis`) is a statement-by-statement port of its `resolve.ts`, `check.ts`, `cia.ts`, `risk.ts`,
`access.ts` and `views.ts`; finding codes, messages, order, ratings and risk handling are the same. This page lists every
deliberate difference.

## How parity is checked

* `PrototypeParityTests` loads the example (`examples/webshop-fra1/*.atlas`) and the prototype's original YAML
  (`tests/fixtures/prototype-yaml/`) and compares the findings, risks and exposure with the prototype's output, frozen in
  `tests/fixtures/prototype-findings.json` (`check --now 2026-12-04` on the prototype: 31 findings, 0 errors, 16 warnings,
  8 info, 7 accepted). A negative test removes firewall rule `c-200` and expects the findings to change. **[verified]**
* `PrototypeTests` is the prototype's `tests/check.test.ts`, one C# test per vitest case (53 of 54;
  the JSON-schema case is replaced, see below). **[verified]**
* `FindingCodeTests` triggers every code the prototype's tests do not, and checks that `docs/language/findings.md` lists
  exactly the codes the tests trigger. **[verified]**
* `tests/layout.test.ts` (layout hints, system filter, isolate) is viewer behaviour and is ported with the viewer (phase 5).
  `tests/status.test.ts` belongs to the live status, which is not ported (see below).

## Differences

| Area | Prototype | Tarol Atlas | Why |
|---|---|---|---|
| Source format | YAML | the Atlas DSL (`.atlas`); YAML in the prototype's format is still read | ADR-001: a small language with line/column diagnostics; YAML for migration |
| Finding location | `refs` only | `file`, `line`, `column` added | the editor, CLI (`file:line:col`) and the viewer can jump to the statement |
| Language diagnostics | the JSON schema (ajv) in tests, YAML errors as `invalid-file` | parser and schema diagnostics (`syntax-error`, `unknown-property`, …) become findings with the same location | one list of problems; the prototype's schema test is replaced by "the example loads with 0 errors" |
| Additional codes | – | `missing-icon`, `invalid-aspect`, `syntax-error`, `yaml-syntax`, `unknown-property`, `duplicate-property` are *not rated* like the other model codes | they are about the model, not the landscape |
| Scalar values | numbers and booleans from YAML | all values are text; numbers are parsed where a number is needed | the DSL has no types; `port 443` and `port "443"` mean the same |
| Numeric ids | rejected by the schema (ids are strings) | accepted (`id: 42` is the id `42`) | consequence of the above; the id pattern still applies |
| `meta` values | any JSON | text, lists of text and nested maps | same reason |
| Risk `until` that is not a date | `new Date(...)` → NaN, never expires | counts as expired (`risk-expired`) | an acceptance that cannot be read must not silently last forever |
| Grafana links | trailing `/` of the base URL removed once | all trailing `/` removed | robustness; same result for real URLs |
| YAML end-of-line comments | – (prototype keeps no comments) | `atlas convert` keeps full-line comments, drops end-of-line comments | the YAML library reports no positions for them |
| Live status (`status.ts`: GLPI, Prometheus, Alertmanager; codes `inventory-*`, `monitoring-*`, `alert-firing`, `target-down`, `status-stale`, `profile-count`) | built in | not ported; an extension point (`IStatusProvider`, see [extensions.md](extensions.md)). The codes stay reserved and *not rated*, so a provider can report them unchanged | the brief puts live status out of scope |
| Dates | `new Date()` in the local time zone | `DateOnly` (`--now`, `AnalyzeOptions.Now`), default today (UTC) | deterministic checks and tests |
| JSON | the analysis object as is | camelCase, `null` omitted, source-generated (`AtlasJson`) | Native AOT; same field names as the prototype |
| Views | `serverView` / `systemView` return the analysis with a `view` field | the same (`Views.ServerView`, `Views.SystemView`, `Views.RequiredFlows`, `Views.FlowsCsv`) | – |
