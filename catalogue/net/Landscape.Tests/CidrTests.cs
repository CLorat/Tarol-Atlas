namespace Landscape.Tests;

/// <summary>
/// A segment's address ranges are CIDRs (D-25). The model's tests can't name a validation failure (a value's pattern answers
/// <c>Invalid</c>, not an error; upstream suggestion Tarol-Language 6), so the value's pattern is tested here.
/// </summary>
public sealed class CidrTests
{
    [Theory]
    [InlineData("10.10.110.0/24")]
    [InlineData("0.0.0.0/0")]
    [InlineData("192.168.1.10/32")]
    [InlineData("2001:db8:110::/64")]
    [InlineData("::/0")]
    public void A_cidr_is_accepted(string text)
        => Assert.True(Cidr.Create(text).TryGetValue(out Cidr _));

    [Theory]
    [InlineData("10.10.110.0")]
    [InlineData("10.10.110.0/33")]
    [InlineData("10.10.110/24")]
    [InlineData("dmz")]
    [InlineData("2001:db8::/129")]
    public void Anything_else_is_refused(string text)
        => Assert.False(Cidr.Create(text).TryGetValue(out Cidr _));
}
