using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Options;
using Tarol.Primitives;
using Tarol.Results;
using Tarol.StronglyTypedId;
using Tarol.Validations;

namespace Landscape.Tests;

/// <summary>
/// A note pinned to any item (D-47). Here and not in the model's tests: a model test can't give a <c>Guid</c> input (its
/// literal is written as a string, an item's alias as its typed id; upstream suggestion Tarol-Language 14), so the note is
/// pinned in C# through the same pipeline.
/// </summary>
public sealed class NoteTests
{
    private static readonly System.Text.Json.JsonSerializerOptions Json = ValueObjectJson.Options(LandscapeJson.Default);

    [Fact]
    public async Task A_note_is_pinned_changed_by_another_and_unpinned()
    {
        var test = ChangeTest.At(new DateTimeOffset(2026, 12, 13, 9, 0, 0, TimeSpan.Zero), Json).InTenant(Id<ITenant>.New());
        var planned = await test.When(new PlanSystem(SystemName.Create("ERP").GetValueOrThrow(), Option.None, Option.None, ProtectionNeed.High,
            ProtectionNeed.High, ProtectionNeed.High, EnvironmentKind.Production), Actor.User("erik"));
        var erp = (Id<SoftwareSystem>)planned.Result.GetValueOrThrow().StreamId;

        var pinned = await test.When(new PinNote(erp.Value, NoteText.Create("Migration in Q2, don't touch config").GetValueOrThrow()), Actor.User("erik"));
        var note = (Id<Note>)pinned.Result.GetValueOrThrow().StreamId;
        var first = Assert.Single(pinned.Events.OfType<Note.Pinned>());
        Assert.Equal(erp.Value, first.About);
        Assert.Equal("erik", first.Author);
        Assert.Equal(new DateTimeOffset(2026, 12, 13, 9, 0, 0, TimeSpan.Zero), first.At);

        // the one who changes it becomes its author, the time of the change its time
        test.At(new DateTimeOffset(2026, 12, 14, 10, 0, 0, TimeSpan.Zero));
        var changed = await test.When(new ChangeNote(note, NoteText.Create("Migration moved to Q3").GetValueOrThrow()), Actor.User("ada"));
        var change = Assert.Single(changed.Events.OfType<Note.Changed>());
        Assert.Equal(("Migration moved to Q3", "ada"), (change.Text.Value, change.Author));
        Assert.Equal(new DateTimeOffset(2026, 12, 14, 10, 0, 0, TimeSpan.Zero), change.At);

        await test.When(new UnpinNote(note), Actor.User("ada"));
        Assert.Equal(NoteState.Unpinned, test.Load(note).State);
        // an unpinned note is frozen
        var again = await test.When(new ChangeNote(note, NoteText.Create("again").GetValueOrThrow()), Actor.User("ada"));
        Assert.True(again.Result.TryGetValue(out Violation? violation));
        Assert.Equal(NoteErrors.NoteUnpinned, Assert.IsType<Error>(violation).Code);
    }
}
