# Roles: who may use what, and where they hold it

A proposal for the owner, with questions **R-1 … R-9**. **Decided** (the owner, 2026-12-16: "as recommended"): every
recommendation below holds (D-58). For R-8, there is no directory yet, so nothing is built for it; it is built
when the owner says a directory exists (D-62).

**The owner, 2026-12-16:** "also i need roles in GLPI so that roles can be assigned also to "users" there. Roles will be the
backbone, who has access to what application and so on and security access to spaces. DOes this make sense?"

Yes. In ISO/IEC 27001 terms, a role becomes what access is granted to (A.5.15 access control, A.5.18 access rights,
A.7.2 physical entry). That avoids granting access to people one by one. Atlas already has the pieces: applications,
data stores and spaces with their protection needs. What is missing is the role and what it grants.

## Where it stands

* **Atlas** has `ManagementRole` (D-24): a name, responsibilities, authorities, and the requirements it answers. It leads
  teams, approves policies and chairs management reviews. Atlas keeps no named people (D-5, D-24): who holds a role is
  not recorded.
* **GLPI 12.0.3**, tried on the dev stack before writing this **[verified]**:
  * A Group can sit in a branch of its own: a Group *Roles* with *Dispatcher* inside gives `Roles > Dispatcher`.
  * A Group with `may_contain_items` off can't be chosen as an item's group, so role groups stay out of the asset lists
    where teams appear as technical groups (D-49).
  * A user is put into a Group through the older API (`Group_User`). Atlas can read a Group's members through the older
    API only: the newer API 3.0 has no route for them, and GraphQL's `Group` has no members field.
  * A GLPI **Profile** is a set of rights to GLPI itself (tickets, assets, setup). It is not a business role.
  * A Group can be filled from the directory (`ldap_group_dn`): if users come from Active Directory or LDAP, GLPI can keep
    a role's members in step with a directory group.

## The proposal in short

A role is defined in Atlas: what it is for and what it grants. It becomes a GLPI Group under *Roles*, and GLPI's people put
users into it. Atlas shows how many hold it (read back) and never names them.

## Open questions

| # | Question | Recommendation (decided, D-58) |
|---|---|---|
| R-1 | **One kind of role, or two?** Management roles (D-24) lead and approve. The new roles grant access (*Dispatcher*, *Warehouse operative*). | **One `Role` with a kind**, *management* or *operational*. The existing management roles become roles of kind *management*; their stored events are upcast, never rewritten. A role leads teams, approves policies or chairs reviews only when it is a management role. A dispatcher who also approves something is two roles. |
| R-2 | **What is a role in GLPI?** | **A Group under a Group *Roles*** (`Roles > Dispatcher`), keyed by the Atlas id (Fields, like Locations and teams, D-48 and D-49), with `may_contain_items` off. **Not a Profile**: profiles stay GLPI's rights to GLPI and are set there. Management roles go to GLPI too, under *Roles*, so a head of department can be found there as well. |
| R-3 | **What does a role grant?** | **Applications with an access level** (*use*, *administer*) and **spaces with physical entry** (*enter*; for a space whose protection level asks for it, *enter alone* or *escorted*). Data stores are reached through their applications and come later if needed. Each grant is kept in Atlas on the role and shown on the application's and the space's page ("who may use it", "who may enter"). |
| R-4 | **Who holds a role?** | **Only in GLPI** (or the directory behind it, R-8): users are put into the role's Group there. Atlas keeps no people (D-5, D-24). It reads the number of holders back for display only, on the role's page ("12 hold it in GLPI"), and never writes users. |
| R-5 | **May Atlas read the holders through the older API?** The newer API can't (above). | **Yes, read-only**, as the fifth older-API use, next to D-45's three writes and D-54. It goes once the newer API has the route. The alternative is no holder count in Atlas until then. |
| R-6 | **Who answers for a role?** | **An owner team**, like every other item (D-4). It keeps the role's grants right, and access reviews go to it. |
| R-7 | **Access reviews.** ISO 27001 A.5.18 asks for access rights to be reviewed. | **A review due per role**, for example yearly, on the Due list. A role with grants to an application or space of high protection is due more often (half-yearly). The review is recorded on the role, as a policy's review is (D-13). |
| R-8 | **Do users come from a directory** (Active Directory, LDAP)? | If they do: **let GLPI fill each role's Group from a directory group** (`ldap_group_dn`), set up in GLPI, so membership is kept where it already is. Atlas changes nothing either way. If they don't: GLPI's people assign users by hand. |
| R-9 | **Roles that must not be combined** (segregation of duties, A.5.3: e.g. *orders goods* and *approves payments*). | **Later.** Atlas could name pairs of roles that exclude each other and show, from GLPI's read-back, a user who holds both. That needs the holders by name, which R-4 keeps out of Atlas, so it needs its own decision. |

## What it would take, once answered

Each of these is its own PR:

1. **Role** (R-1, R-6): the aggregate with its kind and owner team, `ManagementRole` folded in (upcasts, its screens and
   seed), and the tests.
2. **Grants** (R-3): role → applications with a level, role → spaces with an entry kind, shown on both sides. The seed gets
   Nordwind's operational roles (*Dispatcher*, *Warehouse operative*, *Driver*, *Service desk agent*, …).
3. **GLPI** (R-2, R-4, R-5): roles as Groups under *Roles*, and the holder count read back.
4. **Reviews** (R-7): the due rule and the recorded review.
