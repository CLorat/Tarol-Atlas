# Findings

`atlas check`, the server's `/api/findings` and the viewer's findings panel report the same findings. Each has a code, a
severity, a message, the ids it refers to (`refs`), and the file, line and column of the statement it is about. Codes and
semantics are the prototype's (`CLorat/Infra-Viewer`); differences are listed in [../port-notes.md](../port-notes.md).

* **error** – the landscape is wrong or a declared intention is violated; `atlas check` exits with 1.
* **warning** – probably wrong or risky; `atlas check --strict` exits with 1.
* **info** – worth knowing; never fails a check.

A finding covered by an accepted risk (see `risk` in the [reference](reference.md)) is shown as *accepted* and does not fail a
check. Findings are rated (`low` … `critical`) by the protection needs (CIA) of what they affect, except the codes marked
*not rated* below, which are about the model itself.

The language's own diagnostics (`syntax-error`, `unknown-property`, `duplicate-property`, `yaml-syntax`, `invalid-file`,
`missing-icon`, …) are listed in [diagnostics.md](diagnostics.md); they appear as findings too.

## Model integrity (not rated)

| Code | Severity | Reported when |
|---|---|---|
| `unknown-ref` | error | an id refers to nothing (zone, element, interface, system, profile, role, rule, layout hint, location) |
| `duplicate-id` | error | two zones, elements, systems, rules, aspects … share an id (system, vendor and location ids are separate from element ids) |
| `invalid-id` | error | an id is missing or not of the form `[A-Za-z0-9][A-Za-z0-9_.-]*` |
| `invalid-value` | warning/error | a value is not one of the allowed ones (layout column, CIA levels …) |
| `invalid-port` | error | a port or port range is not 1–65535 |
| `invalid-cidr` | error | a CIDR is malformed |
| `invalid-ip` | error | an IP address is malformed |
| `invalid-rule` | error | a firewall rule lacks `from` or `to` |
| `invalid-aspect` | error | a pull aspect has no `interface` |
| `ambiguous-interface` | error | a connection targets an element with several interfaces without naming one |
| `cycle` | error | a parent chain loops (elements, locations) |
| `no-zone` | warning | an element has no zone, neither directly nor via its parent – firewall checks skip it |
| `unknown-kind` | warning | an element kind is not a known one |
| `empty-system` | warning | a system has no members |
| `process-without-systems` | warning | a business process uses no system |
| `system-without-process` | info | a system supports no process – its protection needs default to normal |
| `cia-missing` | warning | a process declares no protection needs |
| `cia-lowered` | warning | an element lowers an inherited protection need without `ciaReason` (the value is kept) |
| `role-without-device` | warning | a role works from no device profile – its access is not checked |
| `shared-device-without-role` | warning | a shared device profile has no roles |
| `redundancy-unknown` | info | a system needs availability very high and its parts declare no `redundancy` |
| `vpn-crypto-unknown` | info | a VPN declares no `ike` / `proposal` |

## Firewall and connections

| Code | Severity | Reported when |
|---|---|---|
| `connection-not-allowed` | error | a connection crosses a filtered boundary (two zones, or inside a `microsegmented` zone) and no rule allows it |
| `connection-denied` | error | the first matching rule for a connection is a `deny` rule |
| `connection-any-port` | warning | a filtered connection has no port – declare an interface or port |
| `unencrypted-crossing` | warning | a filtered connection is declared `encrypted: false` |
| `encryption-unknown` | warning | a connection touches an untrusted or partner zone without declaring `encrypted: true` |
| `no-auth` | info | a connection from an untrusted or partner zone to a non-public interface declares no authentication |
| `unused-rule` | warning | an allow rule is needed by no connection |
| `shadowed-rule` | warning | an earlier rule already matches everything this rule matches |
| `overbroad-rule` | warning | a rule also opens interfaces no connection needs |
| `overbroad-ports` | warning | a rule allows more ports than the connections use |
| `broad-source` | info | a rule allows a whole zone or network although only a few elements need it |
| `undeclared-port` | warning | a rule opens a port on an element that declares no interface on that port |
| `any-port-rule` | warning, error from untrusted sources | an allow rule has no ports |
| `any-any-rule` | error | an allow rule allows any → any |

## Exposure

| Code | Severity | Reported when |
|---|---|---|
| `over-exposed` | error | a rule opens an interface to an untrusted zone or an unknown public network, beyond its declared `exposure` |
| `exposure-violation` | error | a connection from a zone reaches an interface whose `exposure` does not allow that zone |
| `public-not-reachable` | info | an interface is declared public but no rule opens it to an untrusted zone |
| `public-in-trusted-zone` | warning | a public interface runs in a high or restricted trust zone |

## Policies

| Code | Severity | Reported when |
|---|---|---|
| `policy-violation` | error | a connection or a rule breaks a `deny` or `require-encryption` policy |

## Cross-cutting aspects

| Code | Severity | Reported when |
|---|---|---|
| `aspect-gap` | warning | an element the aspect `expect`s is not a member (opted out, or not matched) |

## Protection needs (CIA)

| Code | Severity | Reported when |
|---|---|---|
| `cia-encryption-unknown` | warning | a filtered connection to or from something with confidentiality or integrity high or more declares no encryption |
| `cia-plaintext` | warning | an unfiltered connection inside a zone is unencrypted but needs very high confidentiality or integrity |
| `cia-zone` | warning | something that needs confidentiality high or more runs in a low, partner or untrusted zone (not a SaaS element: it runs in the internet by nature, see `vendor-without-dpa`) |
| `cia-spof` | warning | a system needs availability very high and one of its parts has `redundancy none` |
| `cia-no-auth` | info | a filtered connection to something with integrity high or more declares no authentication |

## Roles, devices and VPNs

| Code | Severity | Reported when |
|---|---|---|
| `device-baseline` | warning | a device profile lacks controls of the baseline its roles' reach requires |
| `unmanaged-device` | warning | a device profile without `managedBy` reaches something with high protection needs |
| `role-overreach` | warning | a role's device network reaches interfaces only other roles on that network need |
| `privileged-shared-device` | warning | a privileged role shares a device profile with non-privileged roles |
| `privileged-target-reachable` | warning | what a privileged role needs is reachable from non-privileged devices |
| `vpn-weak-crypto` | warning | a VPN uses weak IKE or a weak proposal (DES, 3DES, MD5, SHA-1, DH groups 1/2/5, MODP 768/1024, IKEv1, aggressive mode) |
| `vpn-no-mfa` | warning | a remote-access VPN reaches high protection needs without MFA |
| `vpn-pool-overlap` | error | a VPN address pool overlaps another zone |
| `vpn-not-covered` | error | a connection through a site-to-site VPN is outside the tunnel's networks – it will not pass |
| `vpn-selector-unused` | warning | a tunnel network is used by no connection between the sites |
| `vpn-selector-broad` | info | a tunnel network also covers zones no connection between the sites needs |

## Vendors and SaaS (Atlas only)

Not in the prototype. The contract checks compare with the analysis date (`atlas check --now`, today by default). The
vendor's id is the first ref of `contract-notice`, `contract-expired` and `vendor-without-dpa` (followed by the elements
involved), so a risk covers one vendor with `covers { code contract-notice; refs <vendor> }`.

| Code | Severity | Reported when |
|---|---|---|
| `saas-without-vendor` | warning | a SaaS system (`hosting saas`), or an element of kind `saas` whose systems name no vendor either, names no `vendor` or `support-by` (not rated) |
| `contract-notice` | warning | a vendor's contract must be cancelled within 90 days (`ends` minus `notice`), or ends within 90 days when no `notice` is given (not rated) |
| `contract-expired` | warning | a vendor's contract `ends` date has passed (not rated) |
| `vendor-without-dpa` | warning | a vendor that sees the data (no roles, or `saas-provider`, `hosting`, `support`, `contractor`) makes, provides or supports a system or element that needs confidentiality high or more, and has no `dpa`; rated by the confidentiality of what it handles |

## Physical locations (Atlas only)

Not in the prototype. Sites, buildings, floors, rooms and racks (`site`, `building`, `floor`, `room`, `rack` in the
[reference](reference.md#physical-locations)); both codes are not rated.

| Code | Severity | Reported when |
|---|---|---|
| `location-level` | error | a location contains, or names as `parent`, a location of the same or a higher level (`room r1 cannot contain building b1`); the order is site › building › floor › room › rack, skipping levels is fine |
| `location-on-logical` | warning | an element whose kind is not hardware (a service, database, VM, cluster, SaaS, person …) has a `location` – it is placed by the hardware it runs on |

## Risk register

| Code | Severity | Reported when |
|---|---|---|
| `risk-open` | warning, error when critical | a manual risk (no `covers`) is open or mitigating |
| `risk-incomplete` | error | an accepted risk lacks owner, reason or `until` – the findings stay problems |
| `risk-expiring` | warning | an acceptance ends within 30 days |
| `risk-expired` | error | an acceptance has ended (or `until` is not a date) – the findings are problems again |
| `risk-stale` | warning | a risk covers no current finding – close it or correct `covers` |
| `risk-reopened` | warning | a closed risk's finding still exists |

Every code has a test that triggers it: `tests/Tarol.Atlas.Analysis.Tests/PrototypeTests.cs` (the prototype's tests) and
`FindingCodeTests.cs` (the rest).
