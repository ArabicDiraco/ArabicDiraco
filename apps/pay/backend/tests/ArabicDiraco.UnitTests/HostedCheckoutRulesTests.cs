using System.Text;
using FluentAssertions;
using Xunit;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.UnitTests;

/// <summary>The pure rules of the Mollie and Stripe hosted checkouts (card, Wero).</summary>
public class HostedCheckoutRulesTests
{
    [Theory]
    [InlineData(12345, "123.45")]
    [InlineData(5, "0.05")]
    [InlineData(100, "1.00")]
    [InlineData(1_000_000_00, "1000000.00")]
    public void Mollie_amounts_have_exactly_two_decimals(long minor, string text)
    {
        HostedCheckoutRules.MajorText(minor).Should().Be(text);
        HostedCheckoutRules.ParseMajor(text).Should().Be(minor);
    }

    [Fact]
    public void Wero_takes_only_euros_and_card_takes_the_link_currencies()
    {
        HostedCheckoutRules.Supports("mollie", LinkMethods.Wero, "EUR").Should().BeTrue();
        HostedCheckoutRules.Supports("stripe", LinkMethods.Wero, "AED").Should().BeFalse();
        HostedCheckoutRules.Supports("stripe", LinkMethods.Card, "AED").Should().BeTrue();
        HostedCheckoutRules.Supports("mollie", LinkMethods.Card, "BTC").Should().BeFalse();
        HostedCheckoutRules.Supports("mollie", LinkMethods.Crypto, "EUR").Should().BeFalse();
    }

    [Theory]
    [InlineData("paid", "paid")]
    [InlineData("open", "open")]
    [InlineData("pending", "open")]
    [InlineData("authorized", "open")]
    [InlineData("failed", "failed")]
    [InlineData("canceled", "canceled")]
    [InlineData("expired", "expired")]
    public void Mollie_statuses_map_to_diraco(string mollie, string diraco) => HostedCheckoutRules.FromMollie(mollie).Should().Be(diraco);

    [Fact]
    public void Stripe_sessions_count_as_paid_only_when_the_payment_is_paid()
    {
        HostedCheckoutRules.FromStripe("complete", "paid").Should().Be(CheckoutStatuses.Paid);
        // Wero and other bank methods: the session completes before the money arrives.
        HostedCheckoutRules.FromStripe("complete", "unpaid").Should().Be(CheckoutStatuses.Open);
        HostedCheckoutRules.FromStripe("open", "unpaid").Should().Be(CheckoutStatuses.Open);
        HostedCheckoutRules.FromStripe("expired", "unpaid").Should().Be(CheckoutStatuses.Expired);
    }

    [Fact]
    public void Stripe_signatures_must_match_and_be_recent()
    {
        const string secret = "whsec_test_secret";
        var body = Encoding.UTF8.GetBytes("{\"id\":\"evt_1\",\"type\":\"checkout.session.completed\",\"data\":{\"object\":{\"object\":\"checkout.session\",\"id\":\"cs_test_1\"}}}");
        var now = DateTimeOffset.UtcNow;
        var t = now.ToUnixTimeSeconds();
        var good = $"t={t},v1={StripeWebhooks.Sign(secret, t, body)}";
        StripeWebhooks.Verify(secret, body, good, now).Should().BeTrue();
        StripeWebhooks.Verify("whsec_other", body, good, now).Should().BeFalse();
        StripeWebhooks.Verify(secret, Encoding.UTF8.GetBytes("{}"), good, now).Should().BeFalse();
        StripeWebhooks.Verify(secret, body, good, now.AddMinutes(10)).Should().BeFalse("an old event can't be replayed");
        StripeWebhooks.Verify(secret, body, $"t={t},v1=zz", now).Should().BeFalse();
        StripeWebhooks.Verify(secret, body, null, now).Should().BeFalse();
        StripeWebhooks.Verify(secret, body, $"t={t},v0=abc,v1={StripeWebhooks.Sign(secret, t, body)}", now).Should().BeTrue();

        var parsed = StripeWebhooks.Parse(body)!;
        parsed.Id.Should().Be("evt_1");
        parsed.Type.Should().Be("checkout.session.completed");
        parsed.SessionId.Should().Be("cs_test_1");
        StripeWebhooks.Parse(Encoding.UTF8.GetBytes("not json")).Should().BeNull();
    }

    [Fact]
    public void Sandbox_banking_refuses_live_keys()
    {
        var o = new HostedCheckoutOptions
        {
            ReturnBaseUrl = "https://diro.diraco.com", WebhookBaseUrl = "https://api.diraco.com",
            Mollie = new MollieOptions { Enabled = true, ApiKey = "live_abc" }
        };
        o.Problem(BankingOptions.SandboxMode).Should().Contain("Mollie test key");
        o.Mollie.ApiKey = "test_abc";
        o.Problem(BankingOptions.SandboxMode).Should().BeNull();
        o.WebhookBaseUrl = null;
        o.Problem(BankingOptions.SandboxMode).Should().Contain("WebhookBaseUrl");

        var s = new HostedCheckoutOptions { Stripe = new StripeOptions { Enabled = true, SecretKey = "sk_live_abc", WebhookSecret = "whsec_x" } };
        s.Problem(BankingOptions.SandboxMode).Should().Contain("Stripe test key");
        s.Stripe.SecretKey = "sk_test_abc";
        s.Problem(BankingOptions.SandboxMode).Should().BeNull();
        s.Stripe.WebhookSecret = null;
        s.Problem(BankingOptions.SandboxMode).Should().Contain("WebhookSecret");

        new HostedCheckoutOptions().Problem(BankingOptions.SandboxMode).Should().BeNull("both off is fine");
    }
}
