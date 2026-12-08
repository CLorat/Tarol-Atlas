# Tarol-Svelte 06: numbers in the change history without grouping where they are identifiers

For an agent working in **CLorat/Tarol-Svelte**. Follow its `AGENTS.md` and `docs/architecture/philosophy.md`.

## The need

`ChangeHistory` formats every number with `Intl.NumberFormat(locale)`. A link's port 5432 shows as "5,432" (en) or
"5.432" (de). The same happens to years, version majors and other integers that are identifiers rather than quantities.
The `value` snippet can change it, but it replaces the rendering of every value, so an app would rewrite the labels,
enums and dates to fix one field.

## Asked

Choose with the codegen's data (`shapes`, the OpenAPI schema) or a prop:

* Integers render without grouping unless the schema says they are an amount, or
* a prop `plain` (field keys such as `Link.port`) or a `format(value, change, field)` hook returns a text or `undefined`
  for the default.

Test: the port 5432 renders "5432" in `en` and `de`, and an amount still groups.

## Then

The catalogue shows ports as they are written.
