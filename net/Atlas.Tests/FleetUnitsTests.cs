using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Options;
using Tarol.Results;
using Tarol.StronglyTypedId;
using Tarol.Validations;

namespace Atlas.Tests;

/// <summary>
/// D-42: a fleet counts at least one unit, and so does a system. `Units` is `Int (min 1)`; a model test can expect only an
/// error the model declares, not a value's own rule (upstream suggestion 58; it answers `Range`), so this runs the generated pipeline by hand.
/// </summary>
public sealed class FleetUnitsTests
{
    private static readonly System.Text.Json.JsonSerializerOptions Json = ValueObjectJson.Options(AtlasJson.Default);

    [Theory]
    [System.Diagnostics.CodeAnalysis.SuppressMessage("Usage", "TVAL006", Justification = "The test hands the pipeline a value its rule refuses, as a request body would.")]
    [InlineData(0, false)]
    [InlineData(-3, false)]
    [InlineData(1, true)]
    [InlineData(40, true)]
    public async Task AFleetCountsAtLeastOneUnit(int units, bool accepted)
    {
        var test = ChangeTest.At(new DateTimeOffset(2026, 12, 15, 23, 0, 0, TimeSpan.Zero), Json).InTenant(Id<ITenant>.New());
        var garage = await Created<Team>(test, new FormTeam(TeamName.Create("Fleet garage").GetValueOrThrow(), Option.None, Option.None, Option.None, Option.None, Option.None, Option.None, Option.None));
        var yard = await Created<Site>(test, new OpenSite(garage, SiteName.Create("HAM-W").GetValueOrThrow(), [], Option.None, Option.None));
        var reefer = await Created<SpaceType>(test, new DefineSpaceType(SpaceTypeName.Create("Reefer trailer").GetValueOrThrow(), Option.None, Mobility.Mobile));
        var trailers = await Created<Space>(test, new AddSpace(yard, garage, reefer, SpaceName.Create("Reefer trailers").GetValueOrThrow(), Option.None, Option.None));

        var outcome = await test.When(new CountFleet(trailers, new Units(units)), Actor.User("ada"));

        if (accepted)
            Assert.True(outcome.Result.IsSuccess, $"{outcome.Result}");
        else
        {
            Assert.True(outcome.Result.TryGetValue(out Violation? violation), "expected Range");
            var codes = Assert.IsType<Invalid>(violation).Errors.Select(error => error.Code).ToList();
            Assert.True(codes.SequenceEqual(["Range"]), string.Join(", ", codes));
        }
    }

    private static async Task<Id<T>> Created<T>(ChangeTest test, object command)
        where T : class
    {
        var outcome = await test.When((dynamic)command, Actor.User("ada"));
        Assert.True(outcome.Result.IsSuccess, $"{command}: {outcome.Result}");
        return (Id<T>)outcome.Result.GetValueOrThrow().StreamId;
    }
}
