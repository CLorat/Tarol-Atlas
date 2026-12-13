# Upstream suggestions

What Tarol-Net, Tarol-Svelte and Tarol-Language lack for Atlas, with what Atlas does meanwhile. This cycle's list continues
the numbering of the first cycle's
[list on `legacy/v1`](https://github.com/CLorat/Tarol-Atlas/blob/legacy/v1/docs/upstream-suggestions.md): earlier numbers
(Tarol-Net 1–14, Tarol-Svelte 0–43, Tarol-Language 1–22) are there. Each entry names the step or ADR that met the gap.

## Tarol-Net

No entries yet in this cycle.

## Tarol-Svelte

44. **No tree list.** ADR-007 (O-6) shows business areas, their processes and sub-processes as a tree, each row with its
    owner and counts. ListScreen shows flat rows. Suggestion: a `TreeList` (or `parent` on a ListScreen) that indents rows
    by a parent column, collapses a branch with its count ("Line haul +3"), and keeps search and filters, showing the
    ancestors of a match.
45. **No matrix view.** ADR-007 (O-10) shows a process's needed assets against the teams that own them, so "who owns each
    piece of Line haul" is one look. Suggestion: a `Matrix` over two columns of a list's rows (rows by one, columns by the
    other) with a cell slot, sticky headers and CSV, usable for any "A against B" question.

## Tarol-Language

23. **A guard asks one list.** Closing a site should be refused while an active room or an active device is there (ADR-007
    §6). `tarol check` refuses a second guard with "its guards ask 2 reverse questions … a command asks one before it
    decides" **[verified on `legacy/v1`, where RetireSubsystem met it]**. Suggestion: a command may ask several lists before
    it decides, each answered from the projection as today.
24. **No list over pairs that keeps missing rows.** A requirement's coverage (ADR-007 O-17) lists every asset in its scope
    with its assessment, and an asset without one reads "not assessed". A list projects one aggregate's events, so the
    assets that were never assessed can't be rows of the Assessment list, and a scope stored as fields of another aggregate
    (asset kind plus a filter) can't drive a list's filter. Atlas computes it in the browser from two lists. Suggestion: a
    list of pairs over two aggregates joined by a rule (`list Coverage of Requirement × Room where matches(requirement,
    room) left Assessment by (requirement, room)`), or at least a list filter that reads its condition from a referenced
    aggregate's fields.
25. **No calendar months or years.** A vehicle inspection is due every 12 months, a driver's periodic training every 5
    years, a policy's review every year (ADR-007 O-4, O-16). `days(365)` drifts by a day in a leap year and isn't what a
    person enters; `cannot-say.md` lists months as "not filed". Suggestion: `months(n)` and `years(n)` on `Date` (end of
    month clamped), a value type for a period entered as a number and a unit, and a form input for it.
26. **No field mastered elsewhere.** Head counts, training holders and fleet counts come from HR and fleet management
    (ADR-007 O-21); people in Atlas should see them but not change them, and should see where and as of when they came.
    Today that takes a role of its own with its own commands and a hand-written "as of" in the UI. Suggestion: `sourced
    from <name>` on fields, so only commands of an importing role may set them, the generated forms leave them out, and
    views show the source and the day of the last import beside the value.
