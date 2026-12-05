# ADR-001: Syntax of the landscape language

* Status: accepted (2026-12-04)
* Deciders: the implementing agent, under the brief "language first"; the owner may revisit.

## Context

People describe their landscape as files in git, review them in pull requests and get precise diagnostics. The prototype uses
YAML with a JSON schema. The brief asks to judge three options on readability in code review, editor support, error messages with
file, line and column, diffs, and how easily people without a developer background learn it. The analysis runs in .NET on the
server (ADR-002) and in the CLI.

## Options

**(a) YAML with a JSON schema.**
+ Editor support for free (yaml-language-server, Rider, VS Code: completion, hover, validation).
+ Known to ops people.
− Indentation and YAML's typing traps (`no` → false, `0755`, `22:22` → sexagesimal in YAML 1.1, unquoted `:`) hurt
  non-developers; errors from YAML parsers are about tokens, not about the landscape.
− Flow style (`{ id: x, port: 443 }`) and block style mix; reviews show noise (`- id:` lines, anchors).
− A JSON schema cannot express the cross-references, which are most of the errors.

**(b) A dedicated DSL "based on Tarol-Language".**
+ Reads like the domain: `zone dmz "DMZ" { trust low }`, `storefront -> checkout-api:https { encrypted }`.
+ The parser knows the language, so every message can name the construct, the line and the column, and suggest the fix
  ("unknown property `trusts` in zone – did you mean `trust`?").
+ One property per line, braces instead of indentation: small, stable diffs.
− Needs its own editor support (syntax highlighting, later a language server).
− Tarol-Language's Langium parser runs only in Node (analysis §2.3), so "based on" means its design principles and look, with
  a parser written in C#.
− Existing YAML models must be converted.

**(c) DSL plus YAML import.**
Everything of (b), and YAML files keep working: the loader reads `*.atlas` and `*.yaml` side by side, and `atlas convert` turns
YAML into the DSL once a team wants to switch.

## Decision

**(c).** The language is the product's core, so its primary form is a DSL (`.atlas` files). YAML in the prototype's format is
read too, through the same pipeline and with the same diagnostics (positions included), so the prototype's example loads unchanged
in meaning and teams can migrate at their own pace.

### Design (borrowed from Tarol-Language where it fits)

* **Block syntax, whitespace not significant** (Tarol D-3). A statement is a keyword, values, an optional `{ … }` block, ended by a
  line break or `;`. Commas separate list values; a line break after a comma continues the list.
* **Declarations start with what they declare:** `zone`, `element`, `system`, `process`, `rule`, `policy`, `aspect`, `risk`,
  `role`, `profile`, `vpn`, `baseline`, `diagram`, `title`, `integrations`. Connections are arrows:
  `checkout-api -> orders-db:postgres { … }` at top level, `-> orders-db:postgres { … }` inside an element.
* **Header values are positional, everything else is `property value`:** `element reverse-proxy "Reverse proxy" { kind
  loadbalancer … }`. One property per line reads like a form, which non-developers learn quickly.
* **Property names are the prototype's YAML keys in kebab-case** (`cia-reason`, `managed-by`, `require-encryption`), so the
  mapping is mechanical. Readability renames: an element's `parent` is `runs-on`; list containers become repeated statements
  (`zones` → nested `zone`, `children` → nested `element`, `interfaces` → `interface`, `connections` → `->`, `firewall` → `rule`,
  `pools` → `pool`, `sites` → `site`, `covers` → `covers`, `baselines` → `baseline <level> …`).
  Free key/value maps keep a block: `links { repo https://… }`, `meta { rack C10 }`, `inventory { group Office }`.
* **Flags for booleans:** `microsegmented`, `encrypted`, `shared`, `privileged`, `collapsed`, `hidden`; `encrypted no` is false.
  An absent `encrypted` stays *unknown*, which the checks need (`encryption-unknown`).
* **Words need no quotes** (ids, CIDRs, port ranges, URLs, dates); text with spaces is `"quoted"`.
* **Comments `//`, doc comments `///`** (Tarol): a `///` block before a declaration becomes its `description`.
* **Ids** keep the prototype's rule `^[A-Za-z0-9][A-Za-z0-9_.-]*$`, and the prototype's namespaces.

```atlas
title "Webshop – On-Premise Datacenter FRA-1"

zone dc "Datacenter FRA-1" {
  cidrs 10.0.0.0/16
  zone dmz "DMZ" { vlan 110; trust low; cidrs 10.0.110.0/24 }
  zone db "Database" { vlan 130; trust high; cidrs 10.0.130.0/24; microsegmented }
}

/// TLS termination and WAF for the webshop.
element reverse-proxy "Reverse proxy" {
  kind loadbalancer
  zone dmz
  runs-on esx-01
  ip 10.0.110.10
  interface https { port 443; app https; exposure public; endpoint "shop.example.com" }
  -> storefront:http { encrypted }
}

rule c-200 { device fw-core; from app; to orders-db; ports 5432; ticket SEC-123 }
```

### Pipeline

Both formats produce the same **node tree** (maps, lists and scalars with file, line and column), shaped like the prototype's YAML.
The resolver and the checks read only that tree, so YAML and DSL cannot drift apart. The printer writes the tree as canonical DSL
(`atlas format`, `atlas convert`). Comments in `.atlas` files are kept by the formatter. YAML's full-line `#` comments are carried over by the
converter to the statement that follows them (YamlDotNet's representation model drops comments, so the reader re-attaches them
by line); comments at the end of a YAML line are not.

### Diagnostics

`file:line:column  severity  code  message`. Codes are the prototype's (`unknown-ref`, `duplicate-id` …) plus the syntax codes
`syntax-error` (DSL) / `yaml-syntax` (YAML) and `unknown-property`. Messages are one plain sentence with the fix, as in
Tarol-Language. Every diagnostic has a test that triggers it.

### Editor support

* A TextMate grammar (`editors/atlas.tmLanguage.json`) plus a minimal VS Code extension folder: highlighting in VS Code, Rider
  (TextMate bundles) and GitHub (later, via linguist).
* `atlas check` prints `file:line:col: severity: message [code]`, which every editor's problem matcher understands.
* A language server is the next step (completion of ids, go to definition); it fits on the same C# parser and is listed in
  `PROGRESS.md`.

## Consequences

* A C# lexer, parser, binder, YAML reader and printer to write and test (`Tarol.Atlas.Language`).
* The converter test loads the prototype's YAML and the converted DSL and requires identical analysis results.
* The prototype's JSON schema is not maintained; YAML users get Atlas's own diagnostics (`unknown-property` for misspelt keys,
  which the prototype only caught in the editor).
