# Tarol-Svelte 04 (+ Tarol-Language): generated screens, navigation and command forms

Prompt for an agent working in **CLorat/Tarol-Svelte** (main part) and **CLorat/Tarol-Language** (the generator part).
Follow each repository's `AGENTS.md`. In Tarol-Svelte, read `docs/architecture/philosophy.md` and `overview.md` first.
The rules there apply:
- measure bundle sizes (gzip and brotli);
- strict TypeScript, and no `any` in public types;
- no new runtime dependency;
- regenerate the API reports (`pnpm api:update`);
- each package users write against ships a skill;
- list every public change in the step's note;
- label claims **[verified]**, **[verified by reading]** or **[unverified]**.

Build from the code, not from memory:
- Tarol-Svelte: `packages/tarol-components` (`AppShell`, `ListScreen`, `DetailLayout`, `ChangeForm`, `FormField`,
  `DataTable`), `packages/tarol-svelte` (`changeForm`, `query`, `list`, `action`), `packages/tarol-codegen` (`generate.ts`,
  the `x-tarol-*` extensions it reads), `packages/tarol-design` (fields, `Combobox`, `Dialog`).
- Tarol-Language: `packages/generator-ui/src/index.ts`, which writes `tarol-ui.json`, `screens.ts`, `access.ts` and
  `messages.ts`, and `docs/language.md` §10.

Work on the session's branch in each repository, with one PR per repository. A stacked PR is retargeted to `main` before
its base is merged. Never merge, tag or publish.

## The need

A Tarol model already says which screens exist: each screen's route, title, the lists and views it shows, and the commands it
offers. Tarol-Language generates that as `screens.ts`, with `navigation(roles)` and `actions(screen, roles)`. Tarol-Svelte
has the parts: a list screen, a detail layout, a form around `changeForm`, and fields. Nothing joins them, so every app
writes the same glue by hand. Tarol Atlas's catalogue (`CLorat/Tarol-Atlas`, branch `claude/inspiring-newton-c8cinr`,
`catalogue/`) shows the cost:

* `catalogue/model/screens.tarol` declares 6 screens and about 50 actions. `catalogue/ui/src/lib/tarol/screens.ts` is
  generated, and no file uses it.
* `catalogue/ui/src/App.svelte` (225 lines) writes its own hash routes and its own navigation.
* `catalogue/ui/src/lib/lists.ts` (633 lines) writes every list's columns, labels, filters and sort. Most of that is
  already in the list's row schema and in `messages.ts`.
* **No command has a form.** The catalogue is read-only in the browser, although the model has `PlanSystem`,
  `AddComponent`, `AddLink`, … with their inputs, value types (length, range), enums, references (`x-tarol-id`), optional
  fields, field-level errors (`raises E at field`) and role access. Writing ~50 forms by hand is exactly the code the model
  should remove.

## Asked

### 1. Tarol-Svelte: screens from a manifest

Default components that render a screen from the generated manifest and the generated client, with no screen-specific code:

* **`ScreenApp`** (name it as fits). It takes the manifest, the client and the caller's roles, and renders `AppShell` with the
  navigation (`navigation(roles)`) and a router. Use hash or path routing; say which and why, because a dependency-free
  router is enough. It has a route per screen, a detail route per view (`/systems/:id`), and a not-found page.
* **A list screen per list read.** Columns, labels, sort and filters come from the row schema and the messages. A list
  column that is a set filter stays one (Tarol-Svelte 03). A reference column (a uuid with `x-tarol-id`, or a copied name
  column) links to the referenced detail route.
* **A detail per view read.** It uses `DetailLayout`, shows fields by their schema, and links references.
* **`CommandForm`.** It builds a form for one command from its request-body schema, through `changeForm` and `ChangeForm`:
  * a string with `minLength`/`maxLength` or a pattern becomes a text field with the same client check;
  * numbers, dates and date-times get their fields;
  * an enum becomes a select, with labels from the messages;
  * an optional field is one that may be left empty;
  * a reference (`x-tarol-id`) becomes a `Combobox` that searches the referenced aggregate's list;
  * a list of references becomes a multi-select;
  * a list of records becomes repeated rows, if that is cheap; otherwise it is refused clearly, as a field the app must provide.

  A command on an existing aggregate (`on X`) gets the id from the detail it is opened on, and its form is pre-filled from
  the view where the field names match. Server errors land on their field (`at field`), and the rest are shown as
  `ChangeForm` shows them today. After success, the list and the detail refresh, using the read-after position the client
  already handles.
* **Actions.** On a detail, a menu of `actions(screen, roles)` for that aggregate opens each form in a `Dialog`. A creating
  command opens from the list. An action the role may only run under a condition (`when`) is shown, because the server
  decides.
* **Overrides at every level, so the generated default is never a dead end.** Provide snippets or props per screen
  (replace the whole screen), per list column (cell renderer), per detail section, and per form field (custom input),
  plus extra routes. The catalogue must be able to keep its system map, its findings list and its system detail, and to
  generate everything else.
* **What codegen must emit.** Add only what the forms need and the OpenAPI document has but the client doesn't expose
  yet, such as each command's input schema as data, or which list searches a referenced aggregate. Take it from the
  OpenAPI document or from `tarol-ui.json`, not from guesses. If Tarol-Net's document lacks something, for example which
  list searches an aggregate's ids, write it in `docs/backend/changes.md` as a backend change. Don't work around it.

### 2. Tarol-Language: what the manifest needs

* For each screen, emit its views' detail routes and the aggregate each action targets, with whether it creates or changes.
* Emit the list that searches each aggregate, so a reference picker knows what to query. If a model has two lists, the
  screen or the list says which, with a `picker` or `search` keyword.
* Optional model syntax for what the defaults can't guess:
  * a list's visible columns are already in `columns`;
  * a field's widget hint;
  * grouping actions into a menu.

  Keep it small and update `docs/language.md`, the `tarol-model` skill and the rentals example together.
* Deterministic output, a test for every new check, and the rentals example regenerated. It must keep building with
  `eng/client.sh`.

### 3. Decide and record

Choose between rendering from metadata at runtime and generating `.svelte` files. Measure both on the catalogue (main chunk,
gzip and brotli) and record the choice in Tarol-Svelte's `docs/migration/decisions.md` as a proposal for the owner.
Tarol-Language's rule is "the generator writes what a person would write"; say how the choice meets it.

## Tests

* Unit tests:
  * the field kind for each schema shape (string with length, enum, optional, reference, list of references, date);
  * the client check matches the server's limits;
  * a field error lands on its field;
  * `navigation` and `actions` hide what a role can't do.
* A component test per default:
  * the list renders columns from a row schema;
  * the detail links a reference;
  * the form submits the right body and pre-fills from the view.
* e2e against the rentals example host, or a Tarol-Net test host:
  * open a screen from the navigation;
  * create through a form;
  * change through a detail action;
  * see a 409 or 422 on the right field;
  * a role without the command sees no button.
* Each check is shown to fail when broken. For example, make the reference picker query the wrong list and watch the
  e2e fail.
* Bundle sizes before and after for an app with one screen, and for the catalogue.

## Then

The catalogue replaces its hand-written routing and most of `lists.ts` with `ScreenApp`. It keeps its map, findings and
system detail as overrides, and gets forms for every command. Record that in `catalogue/docs/model.md`.
