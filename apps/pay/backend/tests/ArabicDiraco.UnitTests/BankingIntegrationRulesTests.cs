using System.Text;
using FluentAssertions;
using Xunit;
using ArabicDiraco.Application.Banking;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.UnitTests;

/// <summary>The pure rules of the Formance mirror and the Hyperswitch connection.</summary>
public class BankingIntegrationRulesTests
{
    [Fact]
    public void Formance_postings_move_exactly_what_the_ledger_lines_move()
    {
        // A link payment: settlement pays 100.00, the business gets 98.50, Diraco keeps 1.50.
        var postings = FormanceMapping.Postings(new[]
        {
            ("diraco:system:settlement:aed", -10_000L, "AED"),
            ("diraco:accounts:adc1", 9_850L, "AED"),
            ("diraco:system:fees:aed", 150L, "AED")
        });
        postings.Should().BeEquivalentTo(new[]
        {
            new FormancePosting("diraco:system:settlement:aed", "diraco:accounts:adc1", 9_850, "AED/2"),
            new FormancePosting("diraco:system:settlement:aed", "diraco:system:fees:aed", 150, "AED/2")
        }, o => o.WithStrictOrdering());
    }

    [Fact]
    public void Formance_postings_keep_each_currency_apart_and_net_every_account()
    {
        // An exchange: AED out of the customer into the FX position, BTC from the FX position to the customer.
        var lines = new[]
        {
            ("diraco:accounts:a", -350_000L, "AED"), ("diraco:system:fx_position:aed", 350_000L, "AED"),
            ("diraco:system:fx_position:btc", -995_000L, "BTC"), ("diraco:accounts:b", 995_000L, "BTC")
        };
        var postings = FormanceMapping.Postings(lines);
        postings.Should().HaveCount(2);
        postings.Select(p => p.Asset).Should().Equal("AED/2", "BTC/8");
        foreach (var (address, amount, currency) in lines)
        {
            var asset = FormanceMapping.Asset(currency);
            var net = postings.Where(p => p.Asset == asset && p.Destination == address).Sum(p => p.Amount)
                      - postings.Where(p => p.Asset == asset && p.Source == address).Sum(p => p.Amount);
            net.Should().Be(amount);
        }
    }

    [Fact]
    public void Formance_postings_refuse_lines_that_do_not_balance()
    {
        var act = () => FormanceMapping.Postings(new[] { ("a", -100L, "AED"), ("b", 99L, "AED") });
        act.Should().Throw<InvalidOperationException>();
    }

    [Fact]
    public void Formance_addresses_and_assets_follow_its_rules()
    {
        FormanceMapping.Address(new BankAccount { Kind = BankAccountKinds.Customer, Number = "ADC-1234 5678", Currency = "AED" })
            .Should().Be("diraco:accounts:adc_1234_5678");
        FormanceMapping.Address(new BankAccount { Kind = BankAccountKinds.System, SystemKey = BankSystemAccounts.FxPosition, Currency = "USDC" })
            .Should().Be("diraco:system:fx_position:usdc");
        FormanceMapping.Asset("AED").Should().Be("AED/2");
        FormanceMapping.Asset("USDC").Should().Be("USDC/6");
        FormanceMapping.Asset("ETH").Should().Be("ETH/9");
    }

    [Fact]
    public void A_hyperswitch_webhook_is_accepted_only_with_the_right_signature()
    {
        var body = Encoding.UTF8.GetBytes("{\"event_id\":\"evt_1\",\"event_type\":\"payment_succeeded\",\"content\":{\"type\":\"payment_details\",\"object\":{\"payment_id\":\"dp_1\",\"status\":\"succeeded\"}}}");
        var signature = HyperswitchWebhooks.Sign("hash-key", body);
        HyperswitchWebhooks.Verify("hash-key", body, signature).Should().BeTrue();
        HyperswitchWebhooks.Verify("hash-key", body, signature.ToUpperInvariant()).Should().BeTrue();
        HyperswitchWebhooks.Verify("other-key", body, signature).Should().BeFalse();
        HyperswitchWebhooks.Verify("hash-key", Encoding.UTF8.GetBytes("{}"), signature).Should().BeFalse();
        HyperswitchWebhooks.Verify("hash-key", body, "not-hex").Should().BeFalse();
        HyperswitchWebhooks.Verify("hash-key", body, null).Should().BeFalse();
        HyperswitchWebhooks.Verify(null, body, signature).Should().BeFalse();

        var hook = HyperswitchWebhooks.Parse(body)!;
        hook.Should().Be(new HyperswitchWebhook("evt_1", "payment_succeeded", "payment_details", "dp_1", null, "succeeded"));
        HyperswitchWebhooks.Parse(Encoding.UTF8.GetBytes("[1]")).Should().BeNull();
        HyperswitchWebhooks.Parse(Encoding.UTF8.GetBytes("not json")).Should().BeNull();
    }

    [Fact]
    public void Hyperswitch_ids_are_stable_and_fit()
    {
        var a = HyperswitchWebhooks.StableId("dp_", "link:1:key");
        a.Should().Be(HyperswitchWebhooks.StableId("dp_", "link:1:key"));
        a.Should().NotBe(HyperswitchWebhooks.StableId("dp_", "link:1:other"));
        a.Should().MatchRegex("^dp_[0-9a-f]{32}$");
    }

    [Fact]
    public void Hyperswitch_settings_take_only_a_sandbox_key_while_banking_is_a_sandbox()
    {
        new HyperswitchOptions { Enabled = false, ApiKey = "prd_live" }.Problem("sandbox").Should().BeNull();
        var ok = new HyperswitchOptions { Enabled = true, BaseUrl = "http://hyperswitch:8080", ApiKey = "snd_abc", WebhookKey = "k" };
        ok.Problem("sandbox").Should().BeNull();
        new HyperswitchOptions { Enabled = true, BaseUrl = "http://hyperswitch:8080", ApiKey = "prd_abc", WebhookKey = "k" }.Problem("sandbox").Should().Contain("sandbox key");
        new HyperswitchOptions { Enabled = true, BaseUrl = "http://hyperswitch:8080", ApiKey = "snd_abc" }.Problem("sandbox").Should().Contain("WebhookKey");
        new HyperswitchOptions { Enabled = true, BaseUrl = "ftp://x", ApiKey = "snd_abc", WebhookKey = "k" }.Problem("sandbox").Should().Contain("BaseUrl");
        new HyperswitchOptions { Enabled = true, BaseUrl = "http://x", ApiKey = "" , WebhookKey = "k" }.Problem("sandbox").Should().Contain("ApiKey");
    }
}
