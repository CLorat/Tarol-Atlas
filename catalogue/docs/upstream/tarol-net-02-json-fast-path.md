# Tarol-Net 02: value objects and the JSON fast path

Prompt for an agent working in **CLorat/Tarol-Net**. Follow its `AGENTS.md` and `docs/architecture/conventions.md` (§8
checklist). Build from the code (`src/Validations/Tarol.Validations/ValueObjectJson.cs`, the TVAL009 analyzer,
`src/Persistence/Tarol.Persistence/Codec/EventCodec.cs`), not from memory.

## The need

`ValueObjectJson`'s remarks say that a source-generated context in the value objects' own assembly writes `{"value":40}`, and
that `ValueObjectJson.Options(context)` fixes it by putting the resolver first. That fixes reading only. With the default
`GenerationMode` the context also has a serialization fast path. On write, that path serializes a property with the context's own
metadata, past the resolver chain, and also hands the context's own options to `OptionJsonConverter<T>`. So an event is written
as `{"owner":{"value":"x"}}` and the codec cannot read it back (`JsonException: could not convert to … StartObject` in
`ValueJsonConverter.Read`).

[verified] in Tarol Atlas, Tarol-Net 0.1.0-preview.10: `JsonSerializer.Serialize(new OwnerChanged(owner), ValueObjectJson.Options(LandscapeJson.Default))`
gives `{"owner":{"value":"x"}}` with the default mode and `{"owner":"x"}` with `GenerationMode = JsonSourceGenerationMode.Metadata`.
The seed crashed on `Link.LinkAdded` (`Option<Protocol>`) in `InMemoryAggregateStore.RoundTrip`. Tarol-Language now generates
metadata-only contexts (its D-29), so generated applications are fixed. A hand-written context gets no warning.

## Proposed

* Correct the remarks of `ValueObjectJson`, `EventCodec` and the `tarol-validations` and `tarol-persistence` skills: a
  context with value objects of its own assembly needs `GenerationMode = JsonSourceGenerationMode.Metadata`.
* An analyzer (extend TVAL009, or a new id): a `JsonSerializerContext` that lists a type with a value-object member of the same
  assembly and does not set metadata-only mode is a warning, with a code fix.
* Optionally: `EventCodec.Add<T>()` round-trips a default instance of each event … only if that can be done without
  reflection; otherwise the analyzer is enough.

## Tests

* A codec over a context with the default mode: an event with a value object fails to round-trip (the test that shows the
  bug); with metadata-only mode it round-trips.
* The analyzer reports the default-mode context and not the metadata-only one.
