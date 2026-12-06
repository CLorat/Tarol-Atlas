# Tarol-Svelte 05: a ChangeHistory component over Tarol.Audit

Prompt for an agent working in **CLorat/Tarol-Svelte**, with a small part in **CLorat/Tarol-Language** (texts). Follow each
`AGENTS.md`. In Tarol-Svelte, read `docs/architecture/philosophy.md` first. The rules there apply:
- measure bundle sizes (gzip and brotli) and keep the history out of the main chunk if it is large;
- strict TypeScript, and no `any` in public types;
- no new runtime dependency;
- `pnpm verify` and `pnpm api:update`;
- the skill of every package you change;
- a step note listing every public change;
- the labels **[verified]**, **[verified by reading]** and **[unverified]**.

Build from the code, not from memory:
- Tarol-Net `src/Audit/Tarol.Audit` (`AuditEndpoints.cs`, `AuditRow`, `AuditQuery.MaxTargets`, the `target` array
  parameter from CLorat/Tarol-Net#161, the `after`/`limit` paging, the `Read`/`Denied` kinds, `onBehalfOf`);
- Tarol-Svelte `packages/tarol-client` (`Page`, reads, array query values), `packages/tarol-svelte` (`query`, `live`),
  `packages/tarol-components` (`DetailLayout`, `QueryState`), `packages/tarol-codegen` (how `MapAudit`'s `tarolAudit` read
  and `AuditRow` are typed).

Work on the session's branch in each repository, with one PR per repository; never merge, tag or publish. If the
Tarol-Net release that contains #161 isn't out yet, build against Tarol-Net `main` the way the e2e job does
(`TAROL_NET_COMMIT`).

## The need

Tarol.Audit gives every app a change log for free: one row per changed field, with the actor, the time and before/after
values. Showing it is still the app's job. Tarol Atlas's catalogue (`CLorat/Tarol-Atlas`, branch
`claude/inspiring-newton-c8cinr`) writes it by hand:

* `catalogue/ui/src/lib/history.ts` (90 lines, test 83):
  * builds `target=a&target=b` itself, because the client couldn't send an array; since #161 the generated read can;
  * splits targets into chunks of 100;
  * groups field rows into one change per event;
  * drops `Read` and `Denied`;
  * strips the stream type from the event name;
  * shows `onBehalfOf`;
  * formats values (ids by name, lists, records as JSON).
* `catalogue/ui/src/lib/SystemDetail.svelte` (about 50 lines) loads the history of a system, its components and their
  links, labels ids and fields, renders the list, shows "more" without loading it, and reloads on change.

Every Tarol app with a detail page will write the same, and most will get paging, personal data or labels slightly wrong.

## Asked

### 1. Loader (`@clorat/tarol-svelte`)

A `changeHistory(read, targets, options)` (name it as fits) over the generated audit read:
* sends many targets through the generated read as an array;
* splits them by the server's maximum, taken from the generated constant if Tarol-Net exposes one; otherwise write it
  in `docs/backend/changes.md` as a backend change;
* merges the pages newest first;
* gives `loadMore()` over `after`;
* reloads on the targets' change events (`live`) and keeps read-after positions.

It also groups rows into **changes**. A change is one event: its time, actor (and on behalf of), stream type, target,
event name, whether it created the stream, and its fields with before and after. Lifecycle steps are events without
fields. `Read` and `Denied` rows are left out by default; an option keeps them for an access log.

### 2. Component (`@clorat/tarol-components`)

A `ChangeHistory` takes the loader's state and renders an accessible ordered list, newest first. It also handles empty,
error and loading states (`QueryState`) and a "load more" button.

* **Labels come from messages, never from the app's code:**
  * the event (`event.<StreamType>.<Event>`, falling back to the readable name);
  * the field (`field.<StreamType>.<field>`);
  * enum values (`enum.<Type>.<Value>`, as forms do);
  * "created", "on behalf of".
* **Values.** A `label(id)` prop resolves an id to a name (a reference). It may be async or batched, so a detail page
  doesn't need every list loaded. The component also formats dates and date-times in the user's locale, shows lists
  item by item, and shows records as key/value. Personal data the caller may not see is shown as withheld, exactly as
  the server sends it (never "fixed" in the client).
* **Overrides:** a snippet for one change (row) and one for a value, so an app can show a diff its own way.
* **Grouping by target is an option**, for a system page that shows its components' changes too: "Webshop/shop-api:
  renamed".

### 3. Tarol-Language (small)

`generator-ui`'s `messages.ts` gets the event and field labels the component asks for (from the model's event and field
labels, falling back to readable names), with a test, the rentals example regenerated, and `docs/language.md` §10 updated.

## Tests

* Loader:
  * 250 targets make 3 requests and arrive merged newest first;
  * `loadMore` follows `after`;
  * `Read`/`Denied` are left out unless asked;
  * one event's rows become one change, and a lifecycle step is a change without fields;
  * a change event triggers a reload.
* Component:
  * labels come from messages;
  * an id shows its label;
  * withheld personal data is shown as withheld;
  * load more appends;
  * the error state has `role="alert"`;
  * axe finds nothing.
* e2e against a Tarol-Net test host with `MapAudit`: create, rename and retire an item, and see three changes with the
  right labels and values.
* Each check is shown to fail when broken, e.g. drop the chunking and watch the 250-target test fail.
* Bundle size of a detail page with and without the component.

## Then

The catalogue deletes `history.ts` and its test, and replaces about 50 lines of `SystemDetail.svelte` with
`<ChangeHistory>`. Its message keys move to the generated `messages.ts`. Record that in `catalogue/docs/model.md`.
