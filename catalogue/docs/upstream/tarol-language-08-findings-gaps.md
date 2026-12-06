# Tarol-Language 08: what the catalogue's findings need from `finding`

For an agent working in **CLorat/Tarol-Language** (and Tarol-Net where noted). Follow each `AGENTS.md`: `docs/language.md`,
the `tarol-model` skill (`reference/findings.md`, `cannot-say.md`) and the rentals example together; every check has a test
that triggers it; generated C# builds against Tarol-Net (`eng/verify-net.sh`).

## The need

The catalogue (`CLorat/Tarol-Atlas`, `catalogue/`) has 23 findings, computed in the browser (`ui/src/lib/findings.ts`,
`parties.ts`). With `@clorat/tarol` 0.1.0-preview.15, only 8 can be written as `finding` and generated so that they build.
Each gap below was found by `tarol check` or by building the generated code **[verified]**.

## 1. A bug: `tarol check` passes, the generated C# does not build

A reference followed from a record of a list inside `any(…)`:

```tarol
finding database-without-engine info about Component c
  when c.state == Active and c.kind == Database and not any(c.frameworks, u => u.framework.category == DatabaseEngine)
```

The row's `Holds` reads `u.Framework.Category`, but `FrameworkUse.Framework` is an `Id<Framework>`: CS1061. The same goes for
`unknown-major` (`any(c.frameworks, u => not any(u.framework.majors, m => m.version == u.major))`). Either the generator
copies what it needs (a projection of the referenced aggregate's columns, keyed by id), or `tarol check` refuses it with a
diagnostic that says what to write instead. A test that builds the generated code of such a finding.

## 2. Gaps (the check refuses them; the codes and semantics are the prototype's)

| Finding | What the check says | Asked |
|---|---|---|
| `link-to-retired`, `link-to-retiring` | `Expecting … but found: 'to'`: a code segment that is a keyword doesn't parse | a code is a token of its own (`[a-z][a-z0-9]*(-[a-z0-9]+)*`), keywords included |
| `link-with-disabled-account`, `account-kind-mismatch` | `names l.account.name: l.account (Account?) may be absent` although `when` compares it with `null` | `names` may read an optional reference that `when` requires to be present |
| `link-to-retired`, the systems in link messages | `l.target.system.state follows two references; copy system.name into a list of Component` — but `l.target.systemName` (the Components list's copy) is `Component has no field systemName` | read a list's copied column through a reference, as the diagnostic suggests, or change the diagnostic |
| `account-rotation-overdue` | `a.rotatedOn + a.rotationDays d < today` doesn't parse | a duration from an integer field (`days(a.rotationDays)`), as a range relative to `today` |
| `contract-notice` | calendar months (`contractEnds - notice months`) | months as a duration unit |
| `major-out-of-support`, `major-support-ending` | `any reads the clock where the server can't`: the date is an optional field of the referenced framework's list of majors | the same copy as §1, so the date is a row column |
| `unused-database`, `unused-share`, `account-unused`, `certificate-unused`, `shared-account` | reverse questions are refused until rollup columns are generated (N-23) | generate `[Count]`/`[Collect]` (Tarol-Net 0.1.0-preview.15 has them) |
| `vendor-without-dpa` | transitive (the highest confidentiality of what a vendor serves) | stays `implemented in code` |
| `vendor-former` for systems | a code is unique across the model, and the finding is about components and systems | a finding about two aggregates, or one code for two `finding` declarations |

## Then

The catalogue writes 22 findings in `model/findings.tarol` (the transitive one in code), deletes `findings.ts` and the
finding half of `parties.ts`, and reads `GET /api/findings`.
