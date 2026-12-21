using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using ArabicDiraco.Application.Diro;
using ArabicDiraco.Infrastructure.Diro;
using FluentAssertions;
using Microsoft.Extensions.Options;
using Stripe;
using Xunit;

namespace ArabicDiraco.UnitTests;

/// <summary>Answers HTTP calls the way a provider would, and keeps what was sent.</summary>
public sealed class RecordingHandler : HttpMessageHandler
{
    private readonly Func<HttpRequestMessage, string, (HttpStatusCode, string)> _answer;
    public readonly List<(HttpRequestMessage Request, string Body)> Calls = new();

    public RecordingHandler(Func<HttpRequestMessage, string, (HttpStatusCode, string)> answer) => _answer = answer;

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(ct);
        Calls.Add((request, body));
        var (status, json) = _answer(request, body);
        return new HttpResponseMessage(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
    }
}

public class DiroStateMachineTests
{
    [Theory]
    [InlineData("created", "pending", true)]
    [InlineData("pending", "paid", true)]
    [InlineData("processing", "paid", true)]
    [InlineData("authorized", "paid", true)]
    [InlineData("paid", "partially_refunded", true)]
    [InlineData("partially_refunded", "refunded", true)]
    [InlineData("paid", "disputed", true)]
    [InlineData("disputed", "paid", true)]
    [InlineData("paid", "pending", false)]
    [InlineData("paid", "failed", false)]
    [InlineData("failed", "paid", false)]
    [InlineData("cancelled", "paid", false)]
    [InlineData("expired", "pending", false)]
    [InlineData("refunded", "paid", false)]
    public void A_payment_only_moves_along_allowed_transitions(string from, string to, bool allowed) =>
        DiroPaymentStatuses.CanMove(from, to).Should().Be(allowed);

    [Fact]
    public void Every_status_is_known_and_final_unpaid_states_go_nowhere()
    {
        DiroPaymentStatuses.All.Should().HaveCount(11);
        foreach (var final in new[] { "failed", "cancelled", "expired" })
            DiroPaymentStatuses.All.Should().OnlyContain(s => !DiroPaymentStatuses.CanMove(final, s));
        DiroPaymentStatuses.IsOpen("pending").Should().BeTrue();
        DiroPaymentStatuses.IsOpen("paid").Should().BeFalse();
    }
}

public class DiroSecurityHelperTests
{
    [Fact]
    public void Webhook_signatures_verify_only_the_exact_body_within_five_minutes()
    {
        var now = DateTimeOffset.UtcNow;
        var t = now.ToUnixTimeSeconds();
        var header = DiroSignatures.HeaderValue("whsec_abc", t, "{\"a\":1}");
        DiroSignatures.Verify("whsec_abc", "{\"a\":1}", header, now).Should().BeTrue();
        DiroSignatures.Verify("whsec_abc", "{\"a\":2}", header, now).Should().BeFalse();
        DiroSignatures.Verify("whsec_other", "{\"a\":1}", header, now).Should().BeFalse();
        DiroSignatures.Verify("whsec_abc", "{\"a\":1}", header, now.AddMinutes(6)).Should().BeFalse();
        DiroSignatures.Verify("whsec_abc", "{\"a\":1}", "v1=" + DiroSignatures.Sign("whsec_abc", t, "{\"a\":1}"), now).Should().BeFalse("the timestamp is required");
        DiroSignatures.Verify("whsec_abc", "{\"a\":1}", null, now).Should().BeFalse();
        // During a secret rotation a header may carry two signatures.
        DiroSignatures.Verify("whsec_abc", "{\"a\":1}", header + ",v1=deadbeef", now).Should().BeTrue();
    }

    [Theory]
    [InlineData(59, "287082")]
    [InlineData(1111111109, "081804")]
    [InlineData(1234567890, "005924")]
    [InlineData(2000000000, "279037")]
    public void Totp_matches_the_RFC_6238_test_vectors(long unix, string code)
    {
        // RFC 6238 appendix B, SHA-1 seed "12345678901234567890", last six digits.
        const string seed = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
        DiroTotp.Code(seed, DateTimeOffset.FromUnixTimeSeconds(unix)).Should().Be(code);
        DiroTotp.MatchStep(seed, code, DateTimeOffset.FromUnixTimeSeconds(unix)).Should().Be(unix / 30);
        DiroTotp.MatchStep(seed, code, DateTimeOffset.FromUnixTimeSeconds(unix + 30)).Should().Be(unix / 30, "one step of clock drift is allowed");
        DiroTotp.MatchStep(seed, code, DateTimeOffset.FromUnixTimeSeconds(unix + 120)).Should().BeNull();
    }

    [Fact]
    public void Totp_secrets_are_random_base32_and_codes_are_six_digits()
    {
        var a = DiroTotp.NewSecret();
        a.Should().MatchRegex("^[A-Z2-7]{32}$");
        DiroTotp.NewSecret().Should().NotBe(a);
        DiroTotp.Verify(a, "12345", DateTimeOffset.UtcNow).Should().BeFalse();
        DiroTotp.Verify(a, "abcdef", DateTimeOffset.UtcNow).Should().BeFalse();
        DiroTotp.OtpAuthUri("DIRO Admin", "ops@example.com", a).Should().StartWith("otpauth://totp/");
    }

    [Fact]
    public void The_secret_box_encrypts_with_aes_gcm_and_refuses_tampering_or_another_key()
    {
        var key = RandomNumberGenerator.GetBytes(32);
        var box = new DiroSecretBox(key);
        var c1 = box.Protect("whsec_secret");
        var c2 = box.Protect("whsec_secret");
        c1.Should().StartWith("v1.").And.NotContain("whsec_secret");
        c1.Should().NotBe(c2, "every encryption uses a fresh nonce");
        box.Unprotect(c1).Should().Be("whsec_secret");
        var bytes = Convert.FromBase64String(c1[3..]);
        bytes[^1] ^= 1;
        var tampered = () => box.Unprotect("v1." + Convert.ToBase64String(bytes));
        tampered.Should().Throw<CryptographicException>();
        var other = () => new DiroSecretBox(RandomNumberGenerator.GetBytes(32)).Unprotect(c1);
        other.Should().Throw<CryptographicException>();
        var shortKey = () => new DiroSecretBox(new byte[16]);
        shortKey.Should().Throw<ArgumentException>();
    }

    [Theory]
    [InlineData("https://shop.example/thanks", "live", true)]
    [InlineData("http://localhost:3000/done", "test", true)]
    [InlineData("http://localhost:3000/done", "live", false)]
    [InlineData("http://shop.example/thanks", "test", false)]
    [InlineData("myapp://payment/done", "live", true)]
    [InlineData("javascript:alert(1)", "test", false)]
    [InlineData("data:text/html,hi", "test", false)]
    [InlineData("file:///etc/passwd", "test", false)]
    [InlineData("not a url", "test", false)]
    public void Return_urls_are_https_or_an_app_link_never_a_script(string url, string mode, bool ok) =>
        DiroEngine.ValidReturnUrl(url, mode).Should().Be(ok);

    [Theory]
    [InlineData("=SUM(A1)", "\"'=SUM(A1)\"")]
    [InlineData("+1", "\"'+1\"")]
    [InlineData("-1", "\"'-1\"")]
    [InlineData("@cmd", "\"'@cmd\"")]
    [InlineData("Say \"hi\"", "\"Say \"\"hi\"\"\"")]
    [InlineData("plain", "\"plain\"")]
    public void Csv_cells_cannot_start_a_formula(string value, string cell) => DiroReportService.Csv(value).Should().Be(cell);

    [Fact]
    public void Ids_are_prefixed_random_and_hashes_compare_in_constant_time()
    {
        var a = DiroIds.New("pay_");
        a.Should().StartWith("pay_");
        DiroIds.New("pay_").Should().NotBe(a);
        DiroIds.SameHash("pcs_x", DiroIds.Hash("pcs_x")).Should().BeTrue();
        DiroIds.SameHash("pcs_y", DiroIds.Hash("pcs_x")).Should().BeFalse();
    }

    [Fact]
    public void Options_refuse_live_keys_until_live_is_approved_and_keys_of_the_wrong_kind()
    {
        new DiroOptions().Problem().Should().BeNull();
        new DiroOptions { Mollie = { LiveApiKey = "live_x" } }.Problem().Should().Contain("LiveApproved");
        new DiroOptions { LiveApproved = true, Mollie = { LiveApiKey = "live_x" } }.Problem().Should().BeNull();
        new DiroOptions { Mollie = { TestApiKey = "live_x" } }.Problem().Should().Contain("test_");
        new DiroOptions { Stripe = { TestSecretKey = "sk_live_x" } }.Problem().Should().Contain("sk_test_");
        new DiroOptions { EncryptionKey = Convert.ToBase64String(new byte[8]) }.Problem().Should().Contain("32 bytes");
        DiroMoney.Fee(10_000, 150).Should().Be(150);
        DiroMoney.Fee(333, 150).Should().Be(5);
        DiroMoney.ValidCurrency("EUR").Should().BeTrue();
        DiroMoney.ValidCurrency("XYZ").Should().BeFalse();
    }
}

public class MollieProviderTests
{
    private static (MollieProvider Provider, RecordingHandler Handler) Make(Func<HttpRequestMessage, string, (HttpStatusCode, string)> answer, bool liveApproved = false)
    {
        var handler = new RecordingHandler(answer);
        var options = Options.Create(new DiroOptions { LiveApproved = liveApproved, Mollie = { TestApiKey = "test_abc", LiveApiKey = liveApproved ? "live_abc" : null } });
        return (new MollieProvider(new HttpClient(handler), options), handler);
    }

    private const string Payment = """
        {"resource":"payment","id":"tr_7UhSN1zuXS","mode":"test","status":"open","isCancelable":false,
         "amount":{"value":"25.00","currency":"EUR"},"description":"Order 42","method":null,
         "_links":{"checkout":{"href":"https://www.mollie.com/checkout/select-method/7UhSN1zuXS","type":"text/html"}}}
        """;

    [Fact]
    public async Task Creating_a_payment_sends_the_amount_with_two_decimals_and_an_idempotency_key()
    {
        var (p, h) = Make((_, _) => (HttpStatusCode.Created, Payment));
        var r = await p.CreatePaymentAsync(new ProviderCreateRequest("test", "abc", "diro-1", 2500, "EUR", "card", "Order 42", "https://diro.test/p/pay_1",
            "https://api.diro.test/api/v1/diro/providers/mollie/webhook", "payer@example.com", new Dictionary<string, string>(), "hosted", DateTime.UtcNow.AddHours(1)), default);
        r.Id.Should().Be("tr_7UhSN1zuXS");
        r.Status.Should().Be(DiroPaymentStatuses.Pending);
        r.CheckoutUrl.Should().StartWith("https://www.mollie.com/checkout/");
        var (req, body) = h.Calls.Single();
        req.Method.Should().Be(HttpMethod.Post);
        req.RequestUri!.ToString().Should().Be("https://api.mollie.com/v2/payments");
        req.Headers.Authorization!.ToString().Should().Be("Bearer test_abc");
        req.Headers.GetValues("Idempotency-Key").Single().Should().Be("diro-1");
        var json = JsonNode.Parse(body)!;
        json["amount"]!["value"]!.GetValue<string>().Should().Be("25.00");
        json["method"]!.GetValue<string>().Should().Be("creditcard");
        json["webhookUrl"]!.GetValue<string>().Should().EndWith("/providers/mollie/webhook");
    }

    [Theory]
    [InlineData("open", "pending")]
    [InlineData("pending", "processing")]
    [InlineData("authorized", "authorized")]
    [InlineData("paid", "paid")]
    [InlineData("canceled", "cancelled")]
    [InlineData("expired", "expired")]
    [InlineData("failed", "failed")]
    public void Mollie_statuses_map_to_DIRO_statuses(string mollie, string diro) => MollieProvider.MapStatus(mollie).Should().Be(diro);

    [Fact]
    public async Task Refunds_and_chargebacks_are_read_from_Mollie()
    {
        var paid = """
            {"id":"tr_abcd1234","status":"paid","amount":{"value":"40.00","currency":"EUR"},"method":"creditcard",
             "amountRefunded":{"value":"10.00","currency":"EUR"},"amountChargedBack":{"value":"30.00","currency":"EUR"}}
            """;
        var chargebacks = """{"_embedded":{"chargebacks":[{"id":"chb_1","amount":{"value":"30.00","currency":"EUR"},"reason":{"code":"AC04","description":"Account closed"}}]}}""";
        var (p, _) = Make((req, _) => (HttpStatusCode.OK, req.RequestUri!.AbsolutePath.EndsWith("/chargebacks") ? chargebacks : paid));
        var r = await p.GetPaymentAsync("test", "tr_abcd1234", null, default);
        r.Status.Should().Be("paid");
        r.Method.Should().Be("card");
        r.RefundedMinor.Should().Be(1000);
        r.ChargedBackMinor.Should().Be(3000);
        r.Disputes!.Single().Should().Be(new ProviderDispute("chb_1", 3000, "EUR", "charged_back", "Account closed", false, false));
    }

    [Fact]
    public async Task Only_activated_methods_are_offered_and_cards_are_called_card()
    {
        var methods = """
            {"_embedded":{"methods":[
              {"id":"ideal","description":"iDEAL","status":"activated","minimumAmount":{"value":"0.01","currency":"EUR"},"maximumAmount":{"value":"50000.00","currency":"EUR"},"image":{"svg":"https://www.mollie.com/external/icons/payment-methods/ideal.svg"}},
              {"id":"creditcard","description":"Card","status":"activated","minimumAmount":{"value":"0.01","currency":"EUR"},"maximumAmount":{"value":"10000.00","currency":"EUR"}},
              {"id":"wero","description":"Wero","status":"activated","minimumAmount":{"value":"0.01","currency":"EUR"},"maximumAmount":{"value":"1000.00","currency":"EUR"}},
              {"id":"bancontact","description":"Bancontact","status":"pending-review","minimumAmount":{"value":"0.02","currency":"EUR"}}]}}
            """;
        var (p, h) = Make((_, _) => (HttpStatusCode.OK, methods));
        var list = await p.GetAvailableMethodsAsync("test", 1250, "EUR", default);
        list.Select(m => m.Id).Should().Equal("ideal", "card", "wero");
        list.First().MinimumMinor.Should().Be(1);
        list.First().MaximumMinor.Should().Be(5_000_000);
        Uri.UnescapeDataString(h.Calls.Single().Request.RequestUri!.Query).Should().Contain("amount[value]=12.50").And.Contain("amount[currency]=EUR");
    }

    [Fact]
    public async Task Mollie_errors_become_provider_errors_and_live_needs_approval()
    {
        var (p, _) = Make((_, _) => (HttpStatusCode.UnprocessableEntity, """{"status":422,"title":"Unprocessable Entity","detail":"The amount is lower than the minimum"}"""));
        var act = () => p.GetPaymentAsync("test", "tr_abcd1234", null, default);
        (await act.Should().ThrowAsync<ProviderException>()).Which.Message.Should().Contain("lower than the minimum");
        p.IsConfigured("live").Should().BeFalse();
        Make((_, _) => (HttpStatusCode.OK, "{}"), liveApproved: true).Provider.IsConfigured("live").Should().BeTrue();
        var bad = () => p.GetPaymentAsync("test", "../admin", null, default);
        await bad.Should().ThrowAsync<ProviderException>();
    }

    [Fact]
    public void A_Mollie_webhook_is_only_a_payment_id_and_anything_else_is_refused()
    {
        var (p, _) = Make((_, _) => (HttpStatusCode.OK, "{}"));
        var hook = p.VerifyWebhook(new Dictionary<string, string>(), Encoding.UTF8.GetBytes("id=tr_7UhSN1zuXS"));
        hook!.PaymentId.Should().Be("tr_7UhSN1zuXS");
        p.VerifyWebhook(new Dictionary<string, string>(), Encoding.UTF8.GetBytes("id=tr_7UhSN1zuXS"))!.EventId.Should().NotBe(hook.EventId, "every call is read back");
        p.VerifyWebhook(new Dictionary<string, string>(), Encoding.UTF8.GetBytes("id=../../x")).Should().BeNull();
        p.VerifyWebhook(new Dictionary<string, string>(), Encoding.UTF8.GetBytes("foo=bar")).Should().BeNull();
        p.VerifyWebhook(new Dictionary<string, string>(), Array.Empty<byte>()).Should().BeNull();
    }
}

public class StripeProviderTests
{
    private const string Secret = "whsec_unit_test_secret";

    private static (StripeProvider Provider, RecordingHandler Handler) Make(Func<HttpRequestMessage, string, (HttpStatusCode, string)> answer)
    {
        var handler = new RecordingHandler(answer);
        var options = Options.Create(new DiroOptions { Stripe = { TestSecretKey = "sk_test_abc", TestWebhookSecret = Secret } });
        return (new StripeProvider(new HttpClient(handler), options), handler);
    }

    private static Dictionary<string, string> Signed(string payload, string secret, long? at = null)
    {
        var t = at ?? DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var sig = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{t}.{payload}"))).ToLowerInvariant();
        return new Dictionary<string, string> { ["stripe-signature"] = $"t={t},v1={sig}" };
    }

    private static string Event(bool livemode = false) =>
        "{\"id\":\"evt_1\",\"object\":\"event\",\"api_version\":\"2024-06-20\",\"created\":1700000000,\"livemode\":" + (livemode ? "true" : "false") +
        ",\"type\":\"checkout.session.completed\",\"data\":{\"object\":{\"id\":\"cs_test_1\",\"object\":\"checkout.session\",\"payment_intent\":\"pi_1\"," +
        "\"status\":\"complete\",\"payment_status\":\"paid\",\"livemode\":false}}}";

    [Fact]
    public void Stripe_webhooks_are_verified_with_the_signing_secret_by_the_official_library()
    {
        var (p, _) = Make((_, _) => (HttpStatusCode.OK, "{}"));
        var body = Event();
        var hook = p.VerifyWebhook(Signed(body, Secret), Encoding.UTF8.GetBytes(body));
        hook.Should().NotBeNull();
        hook!.EventId.Should().Be("evt_1");
        hook.CheckoutId.Should().Be("cs_test_1");
        hook.PaymentId.Should().Be("pi_1");
        hook.Mode.Should().Be("test");
        p.VerifyWebhook(Signed(body, "whsec_wrong"), Encoding.UTF8.GetBytes(body)).Should().BeNull();
        p.VerifyWebhook(Signed(body, Secret), Encoding.UTF8.GetBytes(body.Replace("pi_1", "pi_2"))).Should().BeNull();
        p.VerifyWebhook(Signed(body, Secret, DateTimeOffset.UtcNow.AddMinutes(-10).ToUnixTimeSeconds()), Encoding.UTF8.GetBytes(body)).Should().BeNull("too old: replay");
        p.VerifyWebhook(new Dictionary<string, string>(), Encoding.UTF8.GetBytes(body)).Should().BeNull();
        var live = Event(livemode: true);
        p.VerifyWebhook(Signed(live, Secret), Encoding.UTF8.GetBytes(live)).Should().BeNull("a live event signed with the test secret is refused");
    }

    [Theory]
    [InlineData("requires_payment_method", "pending")]
    [InlineData("requires_action", "pending")]
    [InlineData("processing", "processing")]
    [InlineData("requires_capture", "authorized")]
    [InlineData("succeeded", "paid")]
    [InlineData("canceled", "cancelled")]
    public void PaymentIntent_statuses_map_to_DIRO_statuses(string stripe, string diro) => StripeProvider.MapIntentStatus(stripe).Should().Be(diro);

    [Fact]
    public async Task A_hosted_checkout_session_is_made_through_the_Stripe_SDK_with_an_idempotency_key()
    {
        var (p, h) = Make((_, _) => (HttpStatusCode.OK, """
            {"id":"cs_test_1","object":"checkout.session","url":"https://checkout.stripe.com/c/pay/cs_test_1","status":"open","payment_status":"unpaid",
             "amount_total":2500,"currency":"eur","livemode":false,"payment_intent":null}
            """));
        var r = await p.CreatePaymentAsync(new ProviderCreateRequest("test", "abc", "diro-7", 2500, "EUR", "applepay", "Order 42", "https://diro.test/p/pay_1",
            null, null, new Dictionary<string, string> { ["order"] = "42" }, "hosted", DateTime.UtcNow.AddHours(1)), default);
        r.CheckoutId.Should().Be("cs_test_1");
        r.CheckoutUrl.Should().StartWith("https://checkout.stripe.com/");
        r.Status.Should().Be("pending");
        r.AmountMinor.Should().Be(2500);
        var (req, body) = h.Calls.Single();
        req.RequestUri!.AbsolutePath.Should().Be("/v1/checkout/sessions");
        req.Headers.GetValues("Idempotency-Key").Single().Should().Be("diro-7");
        var form = Uri.UnescapeDataString(body);
        form.Should().Contain("line_items[0][price_data][unit_amount]=2500").And.Contain("mode=payment").And.Contain("metadata[diro_payment]=abc");
        form.Should().Contain("allowed_payment_method_types[0]=card", "Apple Pay is a card wallet at Stripe");
    }

    [Fact]
    public void Methods_come_from_the_accounts_payment_method_configuration()
    {
        var config = new PaymentMethodConfiguration
        {
            Card = new PaymentMethodConfigurationCard { Available = true },
            ApplePay = new PaymentMethodConfigurationApplePay { Available = true },
            Ideal = new PaymentMethodConfigurationIdeal { Available = true },
            Bancontact = new PaymentMethodConfigurationBancontact { Available = false },
            P24 = new PaymentMethodConfigurationP24 { Available = true },
        };
        StripeProvider.MethodsFrom(config, "EUR").Select(m => m.Id).Should().BeEquivalentTo("card", "applepay", "ideal", "przelewy24");
        StripeProvider.MethodsFrom(config, "USD").Select(m => m.Id).Should().BeEquivalentTo("card", "applepay");
    }
}

public class WeroDirectProviderTests
{
    [Fact]
    public async Task Direct_Wero_is_not_offered_and_never_pretends_to_take_a_payment()
    {
        var w = new WeroDirectProvider();
        w.IsConfigured("test").Should().BeFalse();
        w.IsConfigured("live").Should().BeFalse();
        (await w.GetAvailableMethodsAsync("test", 100, "EUR", default)).Should().BeEmpty();
        var create = () => w.CreatePaymentAsync(new ProviderCreateRequest("test", "x", "k", 100, "EUR", "wero", "x", "https://x", null, null,
            new Dictionary<string, string>(), "hosted", DateTime.UtcNow), default);
        (await create.Should().ThrowAsync<ProviderException>()).Which.Code.Should().Be("wero_direct_unavailable");
        w.VerifyWebhook(new Dictionary<string, string>(), Encoding.UTF8.GetBytes("{}")).Should().BeNull();
    }
}
