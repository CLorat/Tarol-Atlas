namespace Atlas;

// Hand-written (D-81): the hole the model leaves for the finding application-used-by-account (account.tarol). A finding about
// the account can't read a reference in its list of applications, nor ask the accounts by a list of references (upstream
// suggestion 75); the Applications list counts the accounts in use that name each application, so the rule reads that row.
public static partial class AtlasFindings
{
    // a nested holder: the generated Rules list (another part of this class) reads the rule during its own static
    // initialisation, whose order across the parts C# doesn't fix; a holder is initialised on first use
    public static partial FindingRule ApplicationUsedByAccount => UsedByAccount.Rule;

    private static class UsedByAccount
    {
        public static readonly FindingRule Rule = new FindingRule<ApplicationsRow, Application>(
            "application-used-by-account",
            static (_, q) => q with
            {
                Filters = [new("state", ApplicationState.Retired)],
                Ranges = [new("accounts", RangeBound.AtLeast, 1)],
            },
            static r => r.Id,
            static _ => FindingSeverity.Info,
            static r => new Dictionary<string, string> { ["name"] = FindingValues.Of(r.Name) });
    }
}
