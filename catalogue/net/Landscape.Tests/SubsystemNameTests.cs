namespace Landscape.Tests;

/// <summary>
/// A subsystem's name doesn't start with "(": the app names a system's components outside any subsystem "(core)" (D-67), so no
/// subsystem may take that name. The model's tests can't name a validation failure (upstream suggestion Tarol-Language 6), so the
/// value's pattern is tested here, as <see cref="CidrTests"/> does.
/// </summary>
public sealed class SubsystemNameTests
{
    /// <summary>Names a subsystem may have.</summary>
    /// <param name="text">The name.</param>
    [Theory]
    [InlineData("Finance")]
    [InlineData("Checkout")]
    [InlineData("core")]
    [InlineData("HR (payroll)")]
    public void Valid(string text)
        => Assert.True(SubsystemName.Create(text).TryGetValue(out SubsystemName _));

    /// <summary>The app's name for the core, and anything else starting with "(", is refused.</summary>
    /// <param name="text">The name.</param>
    [Theory]
    [InlineData("(core)")]
    [InlineData("(Finance)")]
    [InlineData("")]
    public void Invalid(string text)
        => Assert.False(SubsystemName.Create(text).TryGetValue(out SubsystemName _));
}
