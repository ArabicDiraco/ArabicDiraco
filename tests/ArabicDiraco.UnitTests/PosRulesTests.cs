using FluentAssertions;
using ArabicDiraco.Application.Banking;
using Xunit;

namespace ArabicDiraco.UnitTests;

public sealed class PosRulesTests
{
    [Theory]
    [InlineData(10500, "standard", 500)]
    [InlineData(2100, "standard", 100)]
    [InlineData(500, "standard", 24)]
    [InlineData(10500, "zero", 0)]
    [InlineData(10500, "exempt", 0)]
    public void Vat_is_taken_out_of_prices_that_include_it(long gross, string rate, long vat) => PosVat.Included(gross, rate).Should().Be(vat);

    [Fact]
    public void An_order_discount_is_shared_by_value_and_the_lines_always_add_up()
    {
        var t = PosVat.Compute(new[]
        {
            new PosVat.Line(1000, 1, 0, PosVat.Standard),
            new PosVat.Line(333, 3, 0, PosVat.Zero),
            new PosVat.Line(1, 1, 0, PosVat.Exempt),
        }, 101);
        t.SubtotalMinor.Should().Be(2000);
        t.DiscountMinor.Should().Be(101);
        t.TotalMinor.Should().Be(1899);
        t.Lines.Sum(l => l.TotalMinor).Should().Be(t.TotalMinor);
        t.Lines.Sum(l => l.VatMinor).Should().Be(t.VatMinor);
        t.Lines[2].VatMinor.Should().Be(0);
        t.Lines[1].VatMinor.Should().Be(0);
    }

    [Fact]
    public void A_discount_cannot_exceed_the_order()
    {
        var act = () => PosVat.Compute(new[] { new PosVat.Line(100, 1, 0, PosVat.Standard) }, 101);
        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Pins_are_hashed_with_a_salt_and_checked_in_fixed_time()
    {
        PosPins.IsValid("1234").Should().BeTrue();
        PosPins.IsValid("123").Should().BeFalse();
        PosPins.IsValid("12a4").Should().BeFalse();
        var a = PosPins.Hash("1234");
        var b = PosPins.Hash("1234");
        a.Should().NotBe(b).And.StartWith("pbkdf2$100000$").And.NotContain("1234$");
        PosPins.Verify("1234", a).Should().BeTrue();
        PosPins.Verify("4321", a).Should().BeFalse();
        PosPins.Verify(null, a).Should().BeFalse();
        PosPins.Verify("1234", "garbage").Should().BeFalse();
    }

    [Fact]
    public void Only_supervisors_and_managers_authorise_and_a_counter_takes_no_cards()
    {
        PosStaffRoles.CanAuthorise("cashier").Should().BeFalse();
        PosStaffRoles.CanAuthorise("supervisor").Should().BeTrue();
        PosDeviceKinds.TakesCards("counter").Should().BeFalse();
        PosDeviceKinds.TakesCards("iphone_tap").Should().BeTrue();
        PosPaymentStates.Counts("pending").Should().BeFalse();
        PosPaymentStates.Counts("captured").Should().BeTrue();
    }
}
