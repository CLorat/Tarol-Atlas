# The YAML format

Atlas reads the prototype's YAML files (`*.yaml`, `*.yml`) as well as `*.atlas` files, through the same pipeline
([ADR-001](../adr/001-syntax.md)): both become the same node tree, so the checks cannot tell them apart. YAML stays for
migration and for generated files; new landscapes should use `.atlas`.

* Keys are the prototype's (camelCase: `ciaReason`, `managedBy`, `requireEncryption`, `acceptedOn`, `runsOn`). An element's
  `parent` is `runs-on` in the DSL; lists such as `zones`, `children`, `interfaces`, `connections`, `firewall` become
  repeated statements (see the [reference](reference.md)).
* A single value is accepted where a list is expected (`cidrs: 10.0.0.0/16`), a single mapping where a list of mappings is
  expected, and a string where an item has a header (`access: [erp:https]`).
* `null` / empty values are treated as absent.
* Unknown keys are `unknown-property` errors with a suggestion (the prototype only caught them in the editor through its
  JSON schema).
* Anchors and aliases (`&servers` / `*servers`) work.
* Atlas's own constructs, which the prototype does not have, have YAML keys too: `vendors`, and the physical locations
  `sites`, `buildings`, `floors`, `rooms`, `racks` (top level and nested: `sites: [{ id: fra1, buildings: [{ id: a }] }]`)
  with `location` on an element.

## Converting

```bash
atlas convert landscape/ -o landscape-atlas/
```

writes one `.atlas` file per YAML file. Full-line `#` comments are carried over to the statement that follows them;
comments at the end of a YAML line are dropped. Afterwards `atlas check` gives the same findings for both folders (tested
for the example in `tests/Tarol.Atlas.Language.Tests/RoundTripTests.cs` and, for the findings, in the analysis tests).
