# List filters on a tablet: the comparison (2026-12-11)

Today every list filter is a labelled select in a grid above the table; on an iPad in portrait the systems list spends
249 px of 1080 on it, the components list 308. Four replacements were built as a prototype in Tarol-Svelte's `ListScreen`
(branch `claude/festive-einstein-rora2h`, commit 63784a8), where the look is decided, and the catalogue's real lists were
shot in each against the seeded host. The comparison with all screenshots:
https://claude.ai/artifact/1oV5KpJUyjPDL4GeKYkSVX (private to the owner until shared).

The owner chose the chips (2026-12-11). They are built in Tarol-Svelte (PR #99, step 23 there): measured again with that
build, 91 px above the first row on the iPad (systems and components), 58 / 91 px on the desktop, axe 0 open and closed.
The catalogue takes them up after a release; its end-to-end tests (`selectOption` on the filters) and screenshots move
then. Nothing here changes the catalogue.

| File | What |
|---|---|
| `metrics.json` | per option, device, list and state: the filters' room (table top minus the list title row's bottom), the first row's top, the taps to open a filter |
| `a11y.json` | axe (closed and open) and keyboard checks per option on desktop and iPad portrait |
| `sizes.txt` | ListScreen and ScreenApp, gzip and brotli, per option (zlib and size-limit agree), and the official `pnpm size` on main |
| `atlas-column.patch` | the one catalogue change the column layout needs (`column: 'frameworks'`); not applied, preview.23 has no `column` |

## Reproduce

```bash
# Tarol-Svelte at the prototype commit, built: (cd packages/tarol-design && pnpm build); (cd packages/tarol-components && pnpm build)
TAROL_SVELTE=../Tarol-Svelte catalogue/docs/filter-layouts/swap.sh   # puts the builds into catalogue/ui/node_modules (local only)
git apply catalogue/docs/filter-layouts/atlas-column.patch            # for the column layout's framework filter
# host (Development, seed) on :5080 and `pnpm exec vite` in catalogue/ui on :5174, as in playwright.config.ts
node catalogue/docs/filter-layouts/shoot.cjs chips    # fields | columns | sheet | fold | chips -> ./shots/<option>/
node catalogue/docs/filter-layouts/a11y.cjs
TAROL_SVELTE=../Tarol-Svelte catalogue/docs/filter-layouts/sizes.sh
```

`pnpm install --frozen-lockfile` in `catalogue/ui` restores the released packages afterwards.
