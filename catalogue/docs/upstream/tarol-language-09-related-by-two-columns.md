# Tarol-Language 09: two related lists of the same list on one view

For an agent working in **CLorat/Tarol-Language**. Follow its `AGENTS.md`: update `docs/language.md` (§10), the `tarol-model`
skill (`reference/screens.md`) and the rentals example together, with a test that fails without the fix.

## The need

A view lists the rows of another list that refer to its record (D-45). The same list often refers to a record through two
columns: a link has a `source` and a `target`, a system has a `vendor` and `supportBy`. Tarol Atlas's catalogue wants

```tarol
view ComponentDetails of Component {
  shows all
  related Links by source en "Needs" de "Benötigt"
  related Links by target en "Needed by" de "Wird benötigt von"
}
view VendorDetails of Vendor {
  shows all
  related Systems by vendor en "Makes or provides" de "Stellt her oder bereit"
  related Systems by supportBy en "Supports" de "Unterstützt"
}
```

`tarol check` accepts both (0.1.0-preview.19), but the generator gives both entries one message id
(`packages/generator-ui/src/index.ts`: `related.${v.name}.${r.list}`), so `messages.ts` has `related.VendorDetails.Systems`
once, with the last texts ("Supports"), and both headings read "Supports" **[verified]** in the catalogue's generated
`messages.ts`. tarol-components then breaks the page as well (Tarol-Svelte 15 in `docs/upstream-suggestions.md`).

## Asked

* The message id of a related list names its column when the view has another related list of the same list:
  `related.<View>.<List>.<column>` (or always, if a stable rule is simpler; say which in `docs/language.md`).
* Or, if two related lists of one list on a view should not be allowed, `tarol check` refuses the second with a message
  that says so. Either way the generated texts never silently lose one.
* A test with two related lists of one list on a view.

## Then

The catalogue adds `related Links by target` to `ComponentDetails` and `related Systems by supportBy` to `VendorDetails`
(both left out for now, the reason in the model's doc comments).

## Status

**Done** in Tarol-Language 0.1.0-preview.20 (D-49: `related.<View>.<List>.<column>` when a view lists a list twice) with
Tarol-Svelte 15. The catalogue's `ComponentDetails` lists `Links by source` and `by target`, `VendorDetails` lists `Systems by
vendor` and `by supportBy`; the doc comments that said why they were missing are gone. Nothing left.
