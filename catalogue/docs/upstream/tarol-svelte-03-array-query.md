# Tarol-Svelte 03: array query values as repeated keys

Prompt for an agent working in **CLorat/Tarol-Svelte**. Follow its `AGENTS.md` and `docs/architecture/philosophy.md`
(TypeScript strict, API reports regenerated, a test that fails without the change, the client contract in Tarol-Net's
`docs/migration/client-contract.md`). Build from the code (`packages/tarol-client/src/client.ts` `url`, `QueryValue`;
`packages/tarol-codegen/src/generate.ts` `qs`), not from memory.

## The need

Tarol-Net 0.1.0-preview.13 reads a repeated query key as a list: a list endpoint's set filter (`?tags=a&tags=b`, an
`IQuery` member `string[]? Tags`, its OpenAPI parameter an array), and the change log's targets (`/api/history?target=a&target=b`,
up to 100). The client can't send either:

* `QueryValue` is `string | number | boolean | null | undefined`, but tarol-codegen writes `tags?: string[]` into the query
  type of a list with a set filter, so the generated `requests.<list>(query)` doesn't fit `client.read` **[verified by
  reading: Tarol-Language's rentals example, `StationRentalsQuery.noteTexts`]**.
* `url()` and the generated `qs` write `params.set(k, String(v))`: an array goes out as one value `a,b`, which Tarol-Net
  reads as one element.

Tarol Atlas's catalogue writes the history's query by hand (`catalogue/ui/src/lib/history.ts`).

## Proposed

* `QueryValue` takes `readonly (string | number | boolean)[]`; `url()` and `qs` `append` each element under the key (an
  empty array sends nothing).
* tarol-codegen types an array parameter as `readonly T[]` (and keeps doing so for Tarol-Net's `MapAudit` `target` once its
  OpenAPI says array, Tarol-Net 05).
* The client contract says so; the list cache key includes every element in order.

## Tests

* `url('/x', { tags: ['a', 'b'] })` is `/x?tags=a&tags=b`; fails today (`tags=a%2Cb`).
* A generated list with a set filter type-checks with `client.read` (a type test).
