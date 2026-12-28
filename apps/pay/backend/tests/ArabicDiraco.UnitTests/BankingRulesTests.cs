using FluentAssertions;
using ArabicDiraco.Application.Banking;
using Xunit;

namespace ArabicDiraco.UnitTests;

/// <summary>The banking module's pure rules: money, identifiers, the transfer state machine, risk scoring and monitoring.</summary>
public class BankingRulesTests
{
    [Theory]
    [InlineData("1250.50", "AED", 125050L)]
    [InlineData("0.01", "EUR", 1L)]
    [InlineData("7", "JPY", 7L)]
    [InlineData("1.234", "KWD", 1234L)]
    public void Amounts_parse_to_minor_units_without_floating_point(string text, string currency, long minor)
    {
        BankMoney.Parse(text, currency, out var error).Should().Be(minor, error);
        BankMoney.Format(minor, currency).Should().Be(currency == "JPY" ? text : decimal.Parse(text, System.Globalization.CultureInfo.InvariantCulture)
            .ToString("F" + BankMoney.MinorUnits(currency), System.Globalization.CultureInfo.InvariantCulture));
    }

    [Theory]
    [InlineData("1.001", "AED")]
    [InlineData("1.5", "JPY")]
    [InlineData("-5", "AED")]
    [InlineData("1e3", "AED")]
    [InlineData("", "AED")]
    public void Malformed_or_too_precise_amounts_are_refused(string text, string currency) =>
        BankMoney.Parse(text, currency, out _).Should().BeNull();

    [Fact]
    public void Conversion_rounds_half_away_from_zero_once_and_the_spread_favours_nobody_by_rounding()
    {
        BankMoney.Convert(39800, "AED", 1m / 3.98m, "EUR").Should().Be(10000);
        BankMoney.Convert(1, "EUR", 0.5m, "EUR").Should().Be(1, "0.5 rounds away from zero");
        BankMoney.ApplySpread(1m, 50).Should().Be(0.995m);
        BankMoney.ToMinor(2.5m, "EUR").Should().Be(250);
        BankMoney.ToMinor(10m, "KWD").Should().Be(10000);
    }

    [Fact]
    public void Account_numbers_carry_a_luhn_check_digit()
    {
        for (var i = 0; i < 50; i++)
        {
            var number = BankIdentifiers.AccountNumber();
            number.Should().MatchRegex("^ADC[0-9]{13}$");
            BankIdentifiers.IsAccountNumber(number).Should().BeTrue();
            var wrong = number[..15] + (char)('0' + (number[15] - '0' + 1) % 10);
            BankIdentifiers.IsAccountNumber(wrong).Should().BeFalse();
        }
    }

    [Theory]
    [InlineData("AE07 0331 2345 6789 0123 456", true)]
    [InlineData("GB82WEST12345698765432", true)]
    [InlineData("DE89370400440532013000", true)]
    [InlineData("AE070331234567890123457", false)]
    [InlineData("AE0703312345678901234", false)]
    [InlineData("XX", false)]
    public void Ibans_are_checked_with_mod_97(string iban, bool valid) => BankIdentifiers.IsValidIban(iban).Should().Be(valid);

    [Theory]
    [InlineData("ABCDAEAD", true)]
    [InlineData("ABCDAEADXXX", true)]
    [InlineData("ABC", false)]
    public void Bics_have_8_or_11_characters(string bic, bool valid) => BankIdentifiers.IsValidBic(bic).Should().Be(valid);

    [Fact]
    public void The_transfer_state_machine_allows_only_its_moves()
    {
        BankTransferStates.CanMove("created", "completed").Should().BeTrue();
        BankTransferStates.CanMove("created", "compliance_review").Should().BeTrue();
        BankTransferStates.CanMove("compliance_review", "pending_approval").Should().BeTrue();
        BankTransferStates.CanMove("processing", "completed").Should().BeTrue();
        BankTransferStates.CanMove("completed", "returned").Should().BeTrue();
        BankTransferStates.CanMove("completed", "failed").Should().BeFalse();
        BankTransferStates.CanMove("processing", "cancelled").Should().BeFalse("money already left for the rail");
        BankTransferStates.CanMove("rejected", "completed").Should().BeFalse();
        foreach (var final in new[] { "rejected", "failed", "cancelled", "returned" })
        {
            BankTransferStates.IsFinal(final).Should().BeTrue(final);
            BankTransferStates.HoldsFunds(final).Should().BeFalse(final);
        }
        BankTransferStates.HoldsFunds("processing").Should().BeTrue();
        BankTransferStates.HoldsFunds("completed").Should().BeFalse();
    }

    [Fact]
    public void Risk_scoring_is_transparent_and_capped()
    {
        var low = BankRiskScorer.Score(new BankRiskFactors("personal", "AE", "approved", 0, 0, false));
        low.Rating.Should().Be("low");
        low.Reasons.Should().BeEmpty();
        var pending = BankRiskScorer.Score(new BankRiskFactors("business", "AE", "pending", 0, 0, false));
        pending.Rating.Should().Be("medium");
        pending.Reasons.Should().Contain("Verification not completed");
        var high = BankRiskScorer.Score(new BankRiskFactors("business", "ZZ", "pending", 2, 5, true));
        high.Rating.Should().Be("high");
        high.Score.Should().Be(100);
    }

    [Fact]
    public void Monitoring_flags_large_fast_screened_new_and_high_risk_payments()
    {
        var options = new BankingOptions { HighRiskCountries = new[] { "ZZ" } };
        var now = DateTime.UtcNow;
        BankTransactionMonitor.Evaluate(new BankMonitoringInput("internal", 100m, 0, "low", null, null, null, now), options).Should().BeEmpty();
        var all = BankTransactionMonitor.Evaluate(new BankMonitoringInput("external", 60_000m, 9, "high", "potential_match", now.AddHours(-1), "ZZ", now), options);
        all.Select(a => a.Rule).Should().BeEquivalentTo("large_amount", "velocity", "beneficiary_screening", "high_risk_external", "new_beneficiary", "high_risk_country");
        BankTransactionMonitor.HighestSeverity(all).Should().Be("high");
        BankTransactionMonitor.Evaluate(new BankMonitoringInput("external", 20_000m, 0, "low", "clear", now.AddDays(-3), "AE", now), options).Should().BeEmpty();
    }

    [Fact]
    public void Case_outcomes_depend_on_the_case_type()
    {
        BankCaseOutcomes.For("kyc").Should().BeEquivalentTo("verified", "rejected");
        BankCaseOutcomes.For("monitoring").Should().BeEquivalentTo("cleared", "confirmed");
        BankCaseOutcomes.For("sar_review").Should().BeEquivalentTo("cleared", "reported");
    }

    [Theory]
    [InlineData("1.0.5f9cea7db0ef3d80e297c0f3.12.1.0.oud.", true)]
    [InlineData("1.6.a39d92cbc6bce6e2da77726a.0.2.1..", true)]
    [InlineData("1.0.5f9cea7db0ef3d80e297c0f3.12.1.0.oud.Omar%20Haddad", false)] // the name on a card comes from the bank
    [InlineData("1.0.5f9cea7db0ef3d80e297c0f3.12.1.0.oud.\n", false)]
    [InlineData("2.0.5f9cea7db0ef3d80e297c0f3.12.1.0.oud.", false)]
    [InlineData("1.0.5f9cea7db0ef.12.1.0.oud.", false)]
    [InlineData("1.0.5f9cea7db0ef3d80e297c0f3.12.1.0.../../logo.", false)]
    [InlineData("<script>", false)]
    public void Only_the_text_of_a_card_design_is_kept(string design, bool valid) => BankCardDesigns.IsValid(design).Should().Be(valid);

    [Fact]
    public async Task Sandbox_providers_never_return_card_numbers_and_only_recommend()
    {
        var card = await new SandboxCardIssuingProvider().IssueAsync(new CardIssueRequest(Guid.NewGuid(), "TEST", "virtual", "AED"), default);
        card.Last4.Should().MatchRegex("^[0-9]{4}$");
        card.Token.Should().StartWith("tok_sbx_");
        typeof(IssuedCard).GetProperties().Select(p => p.Name).Should().NotContain(n => n.Contains("Pan") || n.Contains("Cvv") || n.Contains("Number"));
        (await new SandboxKycProvider().VerifyAsync(new KycSubject(Guid.NewGuid(), "personal", "Review Me", "AE", null, null), default))
            .Recommendation.Should().Be("review");
        (await new SandboxScreeningProvider().ScreenAsync(new ScreeningSubject("Sanction Test Co", "AE", "beneficiary"), default)).PotentialMatch.Should().BeTrue();
        (await new SandboxFxRateProvider().GetRateAsync("USD", "AED", default)).Rate.Should().Be(3.6725m);
    }

    [Fact]
    public void Only_the_sandbox_mode_can_be_registered()
    {
        var services = new Microsoft.Extensions.DependencyInjection.ServiceCollection();
        var act = () => services.AddBanking("production");
        act.Should().Throw<InvalidOperationException>().WithMessage("*Only 'sandbox'*");
        services.AddBanking("sandbox").Should().NotBeNull();
        services.AddBanking(null).Should().NotBeNull();
    }
}
