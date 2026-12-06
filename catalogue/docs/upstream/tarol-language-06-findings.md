# Tarol-Language 06 (+ Tarol-Net): findings in the model

Prompt for an agent working in **CLorat/Tarol-Language** (main part) and **CLorat/Tarol-Net** (what the generated code
needs). Follow each repository's `AGENTS.md`.

In Tarol-Language:
- update `docs/language.md`, the `tarol-model` skill and the rentals example together;
- output is deterministic;
- every check has a test that triggers it;
- the generated C# follows the Tarol-Net skills, is built against Tarol-Net (`eng/verify-net.sh`), and uses no reflection;
- what the framework lacks goes into `docs/framework-changes.md` and is changed in Tarol-Net, never worked around.

In Tarol-Net: the §8 checklist of `docs/architecture/conventions.md`, PublicAPI files, the skill, a migration note, and
CHANGELOG `[Unreleased]`.

Build from the code, not from memory:
- Tarol-Language: `packages/language/src` (grammar, `ir.ts`, `build.ts`, `typing.ts`), `packages/generator-net/src/emit.ts`,
  `packages/generator-ui/src/index.ts`.
- Tarol-Net: `src/Queries` (projections, `[From<T>]` copies, list queries, `ISqlProjection`) and `src/Jobs`.

Work on the session's branch, with one PR per repository; never merge, tag or publish. If Tarol-Language's `main` lacks
frozen states (D-35), start from `claude/tarol-language-framework-review-qr3g37`.

## The need

A **finding** is what the domain allows but should not stay that way: a component of a retired system, a framework major past
its end of support, a certificate expiring in 30 days, a vendor without a data processing agreement. It is not a guard. The
change is allowed, and the finding reports the state afterwards.

Tarol Atlas's catalogue has 23 of them (`CLorat/Tarol-Atlas`, branch `claude/inspiring-newton-c8cinr`):
- the table is `catalogue/docs/model.md`, "Reported";
- they are written by hand in TypeScript (`catalogue/ui/src/lib/findings.ts` and `parties.ts`, about 400 lines plus tests);
- they are computed in the browser over every list and every component's details (`load.ts`).

So every client repeats them, the server can't filter or count them ("systems with an error"), nothing can notify about
them, and the model, which already knows states, references and dates, doesn't say them.

Most have the same shape: **an item of kind X, in some state, whose own fields or referenced items match a condition,
relative to today**. For example:

```text
finding major-out-of-support warning about Component c
  when c.state == Active and any(c.frameworks, u => u.major.endOfSupport < today)
  names u.framework, u.major.endOfSupport

finding certificate-expiring about Certificate x
  severity if x.renewal == Manual then warning else info
  when x.state == Active and x.expires <= today + 30 d and x.expires >= today
```

## Asked

### 1. Language

* A `finding` declaration has:
  * a code (kebab-case, kept stable: the prototype's codes are API);
  * a severity (`error`, `warning`, `info`; may be an `if … then … else`);
  * the aggregate it is **about**;
  * a `when` condition in the existing expression language;
  * the values its message needs (`names …`);
  * an optional `en`/`de` message with placeholders, like errors.
* The condition may read:
  * the aggregate's fields and state;
  * fields and state of aggregates it references (`c.system.state`), through the same reads the lists' copied columns use;
  * `today`;
  * `any`, `all`, `count` over its lists.
* **Reverse questions are part of the language.** "A database no active component needs" is "`not any(Links where
  target == c and state == Active)`". These depend on Tarol-Net 07 (rollup columns,
  `catalogue/docs/upstream/tarol-net-07-rollup-columns.md`). Specify the syntax now. Generate it once 07 exists; until
  then refuse it with a clear diagnostic. Don't fake it in generated code.
* What the language can't say stays a hole, `finding X … implemented in code`, like guards and rules. The catalogue's
  transitive protection-need findings stay there.
* Checks, each with a test that triggers it:
  * an unknown aggregate or field;
  * a condition that isn't boolean;
  * a duplicate code;
  * `names` with a value that isn't printable;
  * a message placeholder with no value;
  * a reference followed through an optional field without a null check.
* Model tests: `then finding <code> on <binding>` and `then no finding <code>` after `given`/`when` steps, with a fixed
  `today` (`at 2026-…`).

### 2. Where it runs

Choose this with Tarol-Net's maintainers, measuring where it matters, and record the choice as a decision for the owner. The
options are not exclusive:

* **At query time over the read tables.** A generated `Findings` list query (`x-tarol-kind: list`) turns each finding into
  a `SELECT … WHERE <condition>` over the projections' typed columns, with `today` as a parameter. The query can be
  filtered by code, severity, aggregate and id, and sorted errors first. Time-dependent findings ("expires within 30 days")
  are always right without a job. This needs the condition to compile to SQL, so every operator either has a translation
  or is refused.
* **As a projection.** Findings are kept as rows when events arrive. This is cheap to read, but wrong for time-dependent
  findings unless a daily job re-evaluates them (`src/Jobs`).
* **Per item.** The view of X gets a `findings` member (the same conditions over one row), for the detail page.

Whatever is chosen: findings respect read access (a role that can't read X doesn't see X's findings), they are in the OpenAPI
document with their codes, and tarol-codegen types them. Messages come through `messages.ts` like error messages.

### 3. Generated output

* C#: the finding's evaluation, following the Tarol-Net skills, and tests generated from the model tests.
* `tarol-ui.json` / `messages.ts`: the codes, severities and messages, so a client lists them without code of its own.

## Tests

* Language: parser, checks (each triggered), typing of the condition, and a generator snapshot for the rentals example. Add
  a small finding there, e.g. a rental overdue for more than 7 days.
* Net: generated findings over the in-memory store and Npgsql (Testcontainers):
  * a finding appears after the event that causes it and disappears after the one that resolves it;
  * a time-dependent finding changes with `today` and not otherwise;
  * read access hides findings of rows the caller can't read.
* Show that each check fails when broken, e.g. invert one condition's translation and watch a test fail.

## Then

The catalogue moves its findings into `catalogue/model/findings.tarol`, keeps only the transitive ones in code, deletes
`findings.ts` and the finding half of `parties.ts`, and reads findings from the server. Record that in
`catalogue/docs/model.md`.
