using FluentAssertions;
using ArabicDiraco.Application.Banking;
using Xunit;

namespace ArabicDiraco.UnitTests;

/// <summary>The crypto withdrawal rules that need no database: risk score, questionnaire and the withdrawal states.</summary>
public class BankingSecurityRulesTests
{
    private static BankRiskInput Input(bool firstSend = false, bool newDevice = false, bool unknownDevice = false, bool credential = false,
        bool contact = false, int failedMfa = 0, bool unusual = false, int last24h = 0, bool onCall = false, string screening = "clear", params string[] flags) =>
        new(firstSend, newDevice, unknownDevice, credential, contact, failedMfa, unusual, last24h, onCall, screening, flags);

    [Fact]
    public void A_clean_send_scores_zero_and_every_point_has_a_reason()
    {
        var (score, factors) = BankRiskEngine.Score(Input(), BankRiskEngine.DefaultWeights);
        score.Should().Be(0);
        factors.Should().BeEmpty();

        (score, factors) = BankRiskEngine.Score(Input(firstSend: true, onCall: true), BankRiskEngine.DefaultWeights);
        score.Should().Be(30);
        factors.Select(f => f.Code).Should().Equal("new_address", "on_call");
        factors.Should().OnlyContain(f => f.Points > 0 && f.Detail.Length > 0);
    }

    [Fact]
    public void Scores_are_capped_at_100_and_thresholds_give_the_levels()
    {
        var (score, _) = BankRiskEngine.Score(Input(firstSend: true, credential: true, contact: true, screening: "blocked"), BankRiskEngine.DefaultWeights);
        score.Should().Be(100);
        BankRiskLevels.For(0, 25, 50, 75).Should().Be("low");
        BankRiskLevels.For(24, 25, 50, 75).Should().Be("low");
        BankRiskLevels.For(25, 25, 50, 75).Should().Be("medium");
        BankRiskLevels.For(49, 25, 50, 75).Should().Be("medium");
        BankRiskLevels.For(50, 25, 50, 75).Should().Be("high");
        BankRiskLevels.For(74, 25, 50, 75).Should().Be("high");
        BankRiskLevels.For(75, 25, 50, 75).Should().Be("critical");
        BankRiskLevels.For(100, 25, 50, 75).Should().Be("critical");
    }

    [Fact]
    public void Thresholds_on_counts_and_device_signals()
    {
        BankRiskEngine.Score(Input(failedMfa: 2), BankRiskEngine.DefaultWeights).Score.Should().Be(0);
        BankRiskEngine.Score(Input(failedMfa: 3), BankRiskEngine.DefaultWeights).Score.Should().Be(15);
        BankRiskEngine.Score(Input(last24h: 4), BankRiskEngine.DefaultWeights).Score.Should().Be(0);
        BankRiskEngine.Score(Input(last24h: 5), BankRiskEngine.DefaultWeights).Score.Should().Be(10);
        // A new registered device counts once, not also as unknown.
        BankRiskEngine.Score(Input(newDevice: true, unknownDevice: true), BankRiskEngine.DefaultWeights).Score.Should().Be(20);
        BankRiskEngine.Score(Input(screening: "flagged"), BankRiskEngine.DefaultWeights).Score.Should().Be(50);
    }

    [Fact]
    public void The_policy_overrides_weights_but_not_unknown_codes_and_stays_within_0_to_100()
    {
        var w = BankRiskEngine.Weights("{\"new_address\":0,\"on_call\":250,\"made_up\":99}");
        w["new_address"].Should().Be(0);
        w["on_call"].Should().Be(100);
        w.Should().NotContainKey("made_up");
        BankRiskEngine.Weights("not json")["new_address"].Should().Be(15);
        BankRiskEngine.Score(Input(firstSend: true), w).Factors.Should().BeEmpty();
    }

    [Fact]
    public void Questionnaire_needs_every_answer_and_the_follow_ups_for_its_purpose()
    {
        new BankQuestionnaireAnswers().Problems().Keys.Should().BeEquivalentTo(
            "owner", "purpose", "addressSource", "pressured", "guaranteedProfit", "identityVerified", "understandsIrreversible");
        var investment = Clean();
        investment.Purpose = "investment";
        investment.Problems().Keys.Should().BeEquivalentTo("investmentWhat", "investmentRegulated", "investmentProviderVerified");
        var business = Clean();
        business.Purpose = "business";
        business.Problems().Keys.Should().BeEquivalentTo("businessName", "invoiceReference", "businessCountry");
        var exchange = Clean();
        exchange.Owner = "exchange";
        exchange.Problems().Keys.Should().BeEquivalentTo("exchangeName", "exchangeNetwork", "exchangeAccountOwned");
        var unknownValue = Clean();
        unknownValue.AddressSource = "a friend said";
        unknownValue.Problems().Should().ContainKey("addressSource");
        Clean().Problems().Should().BeEmpty();
    }

    [Fact]
    public void Questionnaire_flags_raise_the_risk_and_the_serious_ones_show_the_warning()
    {
        Clean().Flags().Should().BeEmpty();
        var scam = Clean();
        scam.Owner = "unknown";
        scam.Pressured = true;
        scam.GuaranteedProfit = "yes";
        scam.IdentityVerified = false;
        scam.AddressSource = "chat_app";
        scam.UnderstandsIrreversible = false;
        var flags = scam.Flags();
        flags.Should().BeEquivalentTo("q_pressured", "q_guaranteed_profit", "q_unknown_recipient", "q_identity_unverified", "q_address_from_chat", "q_not_irreversible");
        BankQuestionnaireAnswers.NeedsWarning(flags).Should().BeTrue();
        BankRiskEngine.Score(Input(flags: flags.ToArray()), BankRiskEngine.DefaultWeights).Score.Should().Be(100);

        var unsure = Clean();
        unsure.GuaranteedProfit = "not_sure";
        unsure.Flags().Should().Equal("q_profit_unsure");
        BankQuestionnaireAnswers.NeedsWarning(unsure.Flags()).Should().BeFalse();
        // Not verifying the identity of your own wallet is no warning sign.
        var own = Clean();
        own.IdentityVerified = false;
        own.Flags().Should().BeEmpty();
    }

    [Fact]
    public void Withdrawal_states_only_move_forward_and_nothing_leaves_without_approval()
    {
        BankWithdrawalStates.CanMove("created", "approved").Should().BeFalse();
        BankWithdrawalStates.CanMove("questionnaire_pending", "approved").Should().BeFalse();
        BankWithdrawalStates.CanMove("verification_pending", "broadcast").Should().BeFalse();
        BankWithdrawalStates.CanMove("security_hold", "broadcast").Should().BeFalse();
        BankWithdrawalStates.CanMove("risk_review", "broadcast").Should().BeFalse();
        BankWithdrawalStates.CanMove("risk_review", "approved").Should().BeTrue();
        BankWithdrawalStates.CanMove("approved", "broadcast").Should().BeTrue();
        BankWithdrawalStates.CanMove("broadcast", "confirmed").Should().BeTrue();
        BankWithdrawalStates.CanCancel("broadcast").Should().BeFalse();
        BankWithdrawalStates.CanCancel("risk_review").Should().BeTrue();
        foreach (var final in new[] { "confirmed", "rejected", "cancelled" })
        {
            BankWithdrawalStates.IsFinal(final).Should().BeTrue();
            BankWithdrawalStates.CanMove(final, "approved").Should().BeFalse();
        }
    }

    private static BankQuestionnaireAnswers Clean() => new()
    {
        Owner = "own_wallet", Purpose = "personal", AddressSource = "official_exchange_app", Pressured = false, GuaranteedProfit = "no",
        IdentityVerified = true, UnderstandsIrreversible = true
    };
}
