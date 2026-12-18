#pragma warning disable TVAL006 // test data: value objects built without their rules, as in the generated model tests
using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Options;
using Tarol.Persistence;
using Tarol.Primitives;
using Tarol.Queries;
using Tarol.StronglyTypedId;
using Tarol.Validations;

namespace Atlas.Tests;

/// <summary>
/// D-81: the hand-written finding application-used-by-account (the model's hole, AtlasFindings.ApplicationUsedByAccount): a
/// retired application that a service account in use still names, read from the Applications list's count of such accounts.
/// </summary>
public sealed class AccountFindingTests
{
    private static readonly System.Text.Json.JsonSerializerOptions Json = ValueObjectJson.Options(AtlasJson.Default);
    private static readonly DateTimeOffset Start = new(2026, 12, 14, 10, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task A_retired_application_an_account_in_use_still_names_is_to_do()
    {
        var (codes, _) = await Found(retireAccount: false, retireApplication: true);
        Assert.Contains("application-used-by-account", codes);
    }

    [Fact]
    public async Task An_application_in_use_is_not_to_do()
    {
        var (codes, _) = await Found(retireAccount: false, retireApplication: false);
        Assert.DoesNotContain("application-used-by-account", codes);
    }

    [Fact]
    public async Task A_retired_application_only_retired_accounts_name_is_not_to_do()
    {
        var (codes, _) = await Found(retireAccount: true, retireApplication: true);
        Assert.DoesNotContain("application-used-by-account", codes);
    }

    [Fact]
    public async Task The_finding_names_the_application()
    {
        var (_, values) = await Found(retireAccount: false, retireApplication: true);
        Assert.Equal("Backup server", Assert.Single(values)["name"]);
    }

    private static async Task<(IReadOnlyList<string> Codes, IReadOnlyList<IReadOnlyDictionary<string, string>> Values)> Found(
        bool retireAccount, bool retireApplication)
    {
        var tenant = Id<ITenant>.New();
        var test = ChangeTest.At(Start, Json).InTenant(tenant);
        var team = (Id<Team>)await Create(test, new FormTeam(new TeamName("IT"), Option.None, Option.None, Option.None, Option.None, Option.None, Option.None, Option.None));
        var type = (Id<SystemType>)await Create(test, new DefineSystemType(new SystemTypeName("IT system"), Option.None, true));
        var system = (Id<TechnicalSystem>)await Create(test, new AddTechnicalSystem(team, type, Option.None, new SystemName("Backup"), Option.None, Option.None));
        var server = (Id<Application>)await Create(test, new AddApplication(system, team, new ComponentName("Backup server"), Option.None, Option.None, Option.None));
        var account = (Id<Account>)await Create(test, new AddAccount(new AccountName("svc-backup"), AccountKind.AdService, AccountDirectory.ActiveDirectory,
            Option.None, team, [server], [], [], false, new RotationDays(180), Option.None));
        if (retireAccount)
            Assert.True((await test.When(new RetireAccount(account), Actor.User("ada"))).Result.IsSuccess);
        if (retireApplication)
            Assert.True((await test.When(new RetireApplication(server), Actor.User("ada"))).Result.IsSuccess);

        var rows = ProjectionTest<ApplicationsRow>.Over(test.Store);
        await rows.CatchUp();
        var found = (await rows.Findings(AtlasFindings.ApplicationUsedByAccount).List(
            new FindingsQuery(tenant.Value, FindingClock.At(Start.AddDays(1), TimeZoneInfo.Utc)) { Id = server.Value },
            FindingAccess.All, CancellationToken.None)).GetValueOrThrow();
        return ([.. found.Items.Select(f => f.Code)], [.. found.Items.Select(f => f.Values)]);
    }

    private static async Task<Guid> Create<T>(ChangeTest test, ICreation<T> creation) where T : AggregateRoot<T>, IAggregateRoot<T>
    {
        var outcome = await test.When(creation, Actor.User("ada"));
        Assert.True(outcome.Result.IsSuccess, $"{creation}: {outcome.Result}");
        return outcome.Result.GetValueOrThrow().StreamId;
    }
}
