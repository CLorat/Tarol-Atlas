# Tarol-Language 07: texts for a field of an enum or reference type

For an agent working in **CLorat/Tarol-Language**. Follow its `AGENTS.md`: update `docs/language.md`, the `tarol-model`
skill (the reference page and `cannot-say.md`) and the rentals example together, with a test for every new check.

## The need

`messages.ts` has `field.<Owner>.<field>` only for fields whose **value type** has a text (`value SystemName … en "Name"`).
A field of an enum or a reference type has none: `confidentiality: ProtectionNeed`, `system: SoftwareSystem`,
`source: Component`. Tarol-Svelte's `ChangeHistory`, forms and lists then show a readable name ("end of support",
"support by"), English only.

Tarol Atlas's catalogue keeps 34 such texts in its own `ui/src/lib/messages.ts` (`field.Component.confidentiality`,
`field.Link.source` "From", `field.SoftwareSystem.supportBy` "Supported by", …) and has no German for them.

## Asked

* A field may carry its own texts: `confidentiality: ProtectionNeed en "Confidentiality" de "Vertraulichkeit"`, in the
  aggregate, an entity, an event and a command input. They win over the value type's texts. Give the order of `?`, `pii`
  and the texts in the grammar, so they don't clash.
* `messages.ts` emits `field.<Owner>.<field>` from them, in every language the model has.
* Optional: `tarol check` warns about a field that is shown (in a list, a view, a screen or an event) and has no text
  in a language the context declares.

## Then

The catalogue moves its 34 texts into the model, with German, and deletes them from `messages.ts`.

## Since (2026-12-12)

The recovery objectives (catalogue D-30) are enum fields. A form labels them by their names, so the model names them
`recoveryTime` and `recoveryPoint` ("Recovery time", "Recovery point") instead of the usual `rto` and `rpo` ("Rto"): the
app's own texts reach the history and the lists, not ScreenApp's forms, which read the model's texts only.
