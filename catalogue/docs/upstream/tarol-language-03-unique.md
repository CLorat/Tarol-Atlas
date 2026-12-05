# Tarol-Language 03: unique fields (`unique name raises NameTaken`)

Prompt for an agent working in **CLorat/Tarol-Language**, after Tarol-Net's request 01 (unique keys) is released. Follow its
`AGENTS.md` (docs, skill, example, decision, a test that fails without the change, `eng/verify-net.sh`).

## The need

Names identify things for people: two systems called "Webshop", or two components "api" in one system, make lists, links
and the later text export ambiguous. Tarol Atlas reports them as a finding (`duplicate-name`) as a stop-gap. The roadmap
lists "unique constraints (Tarol-Net lookups)" as not yet in the language; `framework-changes.md` has N-7 as planned.

```tarol
aggregate SoftwareSystem {
  name: SystemName
  unique name raises NameTaken                     // across the tenant's systems
  …
}
aggregate Component {
  system: SoftwareSystem
  name: ComponentName
  unique (system, name) raises NameTakenInSystem   // a name once per system
  states Active initial, Decommissioned
  unique releases in Decommissioned                // optional: a decommissioned component frees its name
  …
}
```

## Proposed

* `unique <field>` or `unique (<field>, …)` on an aggregate, with the error it raises (kind `conflict`).
* Optional `unique releases in <State>, …`: in those states the claim is given up.
* The generator writes Tarol-Net's declaration (see Tarol-Net 01) and lists the error in the commands that set the field
  (creation and every event that changes it), so `x-tarol-errors` and the UI catalogue have it.
* `tarol check`: the fields exist and are required; the error exists and is a conflict.
* A model test can say `then error NameTaken` after a second `PlanSystem` with the same name.

## Tests

The rentals example gets one (a bike code unique per tenant on a `Bike` aggregate, or the existing value). A test that the
generator writes the declaration (fails today), a check test per diagnostic, a model test that fails without the framework
support.

## Row for `docs/framework-changes.md`

`| N-7 | Unique constraints declared on the aggregate → a claim table written in the commit | Tarol Atlas: system and component names | planned → open (requested) |`
