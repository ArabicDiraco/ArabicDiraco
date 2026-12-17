using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.IntegrationTests;

/// <summary>Stands in for Mollie or Stripe: keeps hosted checkouts by id; the test decides when the payer paid.</summary>
public sealed class FakeHostedCheckout : IHostedCheckoutClient
{
    private readonly string _prefix;
    public readonly ConcurrentDictionary<string, HostedCheckoutSession> Sessions = new();
    public readonly ConcurrentDictionary<string, string> ByKey = new();
    public readonly ConcurrentBag<HostedCheckoutRequest> Requests = new();
    public readonly ConcurrentBag<(string PaymentId, long Amount, string Currency)> Refunds = new();
    public int CreateCalls;

    public FakeHostedCheckout(string provider, string prefix) { Provider = provider; _prefix = prefix; }

    public string Provider { get; }
    public bool Supports(string method, string currency) => HostedCheckoutRules.Supports(Provider, method, currency);

    public Task<HostedCheckoutSession> CreateAsync(HostedCheckoutRequest r, CancellationToken ct)
    {
        Interlocked.Increment(ref CreateCalls);
        Requests.Add(r);
        var id = ByKey.GetOrAdd(r.IdempotencyKey, _ => _prefix + Guid.NewGuid().ToString("N")[..12]);
        return Task.FromResult(Sessions.GetOrAdd(id, _ => new HostedCheckoutSession(id, Provider == HostedProviders.Mollie ? id : null,
            CheckoutStatuses.Open, $"https://{Provider}.test/checkout/{id}", r.AmountMinor, r.Currency)));
    }

    public Task<HostedCheckoutSession> GetAsync(string id, CancellationToken ct) =>
        Sessions.TryGetValue(id, out var s) ? Task.FromResult(s) : throw new HostedCheckoutException("Not found", 404);

    public Task<HostedRefund> RefundAsync(string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct)
    {
        Refunds.Add((paymentId, amountMinor, currency));
        return Task.FromResult(new HostedRefund("re_" + Guid.NewGuid().ToString("N")[..10], "succeeded"));
    }

    /// <summary>The payer finished at the provider.</summary>
    public void Finish(string id, string status, long? amount = null) =>
        Sessions[id] = Sessions[id] with
        {
            Status = status, AmountMinor = amount ?? Sessions[id].AmountMinor,
            PaymentId = Provider == HostedProviders.Stripe && status == CheckoutStatuses.Paid ? "pi_" + id[3..] : Sessions[id].PaymentId
        };
}

public sealed class CheckoutWebApplicationFactory : CustomWebApplicationFactory
{
    public const string PayKey = DiracoPayWebApplicationFactory.Key;
    public const string StripeSecret = "whsec_test_diraco_checkout";
    public readonly FakeHostedCheckout Mollie = new(HostedProviders.Mollie, "tr_");
    public readonly FakeHostedCheckout Stripe = new(HostedProviders.Stripe, "cs_");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["DiracoPay:ServiceKey"] = PayKey,
            ["Banking:Checkout:ReturnBaseUrl"] = "https://diro.test",
            ["Banking:Checkout:WebhookBaseUrl"] = "https://api.test",
            ["Banking:Checkout:CardProvider"] = "stripe",
            ["Banking:Checkout:WeroProvider"] = "mollie",
            ["Banking:Checkout:Mollie:Enabled"] = "true",
            ["Banking:Checkout:Mollie:ApiKey"] = "test_diraco",
            ["Banking:Checkout:Stripe:Enabled"] = "true",
            ["Banking:Checkout:Stripe:SecretKey"] = "sk_test_diraco",
            ["Banking:Checkout:Stripe:WebhookSecret"] = StripeSecret,
        }));
        builder.ConfigureServices(services =>
        {
            foreach (var d in services.Where(d => d.ServiceType == typeof(IHostedCheckoutClient)).ToList()) services.Remove(d);
            services.AddSingleton<IHostedCheckoutClient>(Mollie);
            services.AddSingleton<IHostedCheckoutClient>(Stripe);
        });
    }
}

/// <summary>
/// Paying payment links on Diraco Diro by card (Stripe) and Wero (Mollie): the payer goes to the provider's hosted page,
/// nothing is booked until the provider says paid, then the business's account is credited once, and refunds go back
/// through the same provider. Mollie and Stripe are stand-ins with their behaviour; the real APIs need test keys.
/// </summary>
public class BankingCheckoutIntegrationTests : PlatformApiTestBase, IClassFixture<CheckoutWebApplicationFactory>
{
    private const string Officer = "superadmin@diraco.com";
    private readonly CheckoutWebApplicationFactory _f;

    public BankingCheckoutIntegrationTests(CheckoutWebApplicationFactory factory) : base(factory) => _f = factory;

    private static string Key() => "test-" + Guid.NewGuid().ToString("N");

    private HttpClient Pay()
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Diraco-Pay-Key", CheckoutWebApplicationFactory.PayKey);
        return client;
    }

    private static async Task<(HttpStatusCode Status, JsonNode? Json)> Call(Task<HttpResponseMessage> request)
    {
        var response = await request;
        var text = await response.Content.ReadAsStringAsync();
        return (response.StatusCode, string.IsNullOrEmpty(text) ? null : JsonNode.Parse(text));
    }

    /// <summary>A verified business with a EUR account (and its AED one).</summary>
    private async Task<(HttpClient Owner, string Reference, string EurId, string AedId)> Business(string name)
    {
        var owner = await As("alex@diraco.com");
        var r = await Post(owner, "/api/v1/banking/customers", new { type = "business", legalName = name, registrationNumber = "CR-" + Guid.NewGuid().ToString("N")[..6], currency = "AED" });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
        var reference = r.Json["reference"]!.GetValue<string>();
        var officer = await As(Officer);
        var cases = (await Get(officer, "/api/v1/banking/ops/cases?status=active&type=kyb&pageSize=100")).Json["items"]!.AsArray();
        var kyb = cases.First(c => c!["customerReference"]!.GetValue<string>() == reference)!;
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyb["id"]}/decide", new { outcome = "verified", note = "Checked in the sandbox." })).Status.Should().Be(HttpStatusCode.OK);
        var aed = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray().First()!["id"]!.GetValue<string>();
        var eur = await Post(owner, $"/api/v1/banking/customers/{reference}/accounts", new { currency = "EUR" });
        eur.Status.Should().Be(HttpStatusCode.Created, eur.Body?.ToJsonString());
        return (owner, reference, eur.Json["id"]!.GetValue<string>(), aed);
    }

    private static async Task<string> Available(HttpClient owner, string reference, string accountId) =>
        (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray()
            .First(a => a!["id"]!.GetValue<string>() == accountId)!["balance"]!["available"]!.GetValue<string>();

    private async Task<string> Link(HttpClient owner, string reference, string account, string? amount, bool reusable = false)
    {
        var created = await Post(owner, $"/api/v1/banking/customers/{reference}/payment-links",
            new { accountId = account, title = "Order " + (amount ?? "open"), amount, reusable, acceptCard = true, acceptCrypto = true });
        created.Status.Should().Be(HttpStatusCode.Created, created.Body?.ToJsonString());
        return created.Json["code"]!.GetValue<string>();
    }

    private Task<HttpResponseMessage> MollieHook(string id) =>
        Factory.CreateClient().PostAsync("/api/v1/diraco-pay/webhooks/mollie", new FormUrlEncodedContent(new Dictionary<string, string> { ["id"] = id }));

    private Task<HttpResponseMessage> StripeHook(string sessionId, string secret)
    {
        var body = Encoding.UTF8.GetBytes($"{{\"id\":\"evt_{Guid.NewGuid():N}\",\"type\":\"checkout.session.completed\",\"data\":{{\"object\":{{\"object\":\"checkout.session\",\"id\":\"{sessionId}\"}}}}}}");
        var t = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/diraco-pay/webhooks/stripe") { Content = new ByteArrayContent(body) };
        req.Headers.Add(StripeWebhooks.SignatureHeader, $"t={t},v1={StripeWebhooks.Sign(secret, t, body)}");
        return Factory.CreateClient().SendAsync(req);
    }

    [Fact]
    public async Task A_link_offers_card_through_stripe_and_wero_through_mollie_only_in_euros()
    {
        var (owner, reference, eur, aed) = await Business("Checkout Methods GmbH");
        var euro = (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{await Link(owner, reference, eur, "25")}"))).Json!["methods"]!.AsArray();
        euro.Select(m => $"{m!["id"]}:{m["provider"]}:{m["redirect"]}").Should().Equal("card:stripe:true", "wero:mollie:true", "crypto:diraco:false");
        var dirham = (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{await Link(owner, reference, aed, "25")}"))).Json!["methods"]!.AsArray();
        dirham.Select(m => m!["id"]!.GetValue<string>()).Should().Equal("card", "crypto");

        var refused = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{await Link(owner, reference, aed, "25")}/pay",
            new { method = "wero", payerName = "Karim", idempotencyKey = Key() }));
        refused.Status.Should().Be(HttpStatusCode.BadRequest);
        refused.Json!["error"]!["details"]!["method"]!.ToJsonString().Should().Contain("euros");
    }

    [Fact]
    public async Task A_wero_payment_is_booked_once_when_mollie_says_paid()
    {
        var (owner, reference, eur, _) = await Business("Wero Coffee GmbH");
        var code = await Link(owner, reference, eur, "40");
        var key = Key();
        var started = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "wero", payerName = "Lena Weber", payerEmail = "lena@example.com", idempotencyKey = key }));
        started.Status.Should().Be(HttpStatusCode.Created, started.Json?.ToJsonString());
        started.Json!["status"]!.GetValue<string>().Should().Be("pending");
        started.Json["method"]!.GetValue<string>().Should().Be("wero");
        started.Json["provider"]!.GetValue<string>().Should().Be("mollie");
        var url = started.Json["checkoutUrl"]!.GetValue<string>();
        url.Should().StartWith("https://mollie.test/checkout/tr_");
        var id = url.Split('/').Last();
        var request = _f.Mollie.Requests.Single(r => r.IdempotencyKey == $"diraco-{key}");
        request.AmountMinor.Should().Be(4_000);
        request.Currency.Should().Be("EUR");
        request.Method.Should().Be("wero");
        request.ReturnUrl.Should().Be($"https://diro.test/l/{code}/done?k={key}");
        request.WebhookUrl.Should().Be("https://api.test/api/v1/diraco-pay/webhooks/mollie");
        (await Available(owner, reference, eur)).Should().Be("0.00", "nothing is booked before Mollie says paid");

        // A double click gives the same checkout; someone else can't start paying the same one-off link meanwhile.
        var calls = _f.Mollie.CreateCalls;
        var again = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "wero", payerName = "Lena Weber", idempotencyKey = key }));
        again.Json!["checkoutUrl"]!.GetValue<string>().Should().Be(url);
        _f.Mollie.CreateCalls.Should().Be(calls);
        var other = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Jonas", idempotencyKey = Key() }));
        other.Status.Should().Be(HttpStatusCode.Conflict);
        other.Json!["error"]!["code"]!.GetValue<string>().Should().Be("LINK_BEING_PAID");

        // Back on Diro before Mollie is done: still pending.
        (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}/payments/{key}"))).Json!["status"]!.GetValue<string>().Should().Be("pending");

        _f.Mollie.Finish(id, CheckoutStatuses.Paid);
        var hook = await Call(MollieHook(id));
        hook.Status.Should().Be(HttpStatusCode.OK, hook.Json?.ToJsonString());
        hook.Json!["outcome"]!.GetValue<string>().Should().Be("matched");
        (await Call(MollieHook(id))).Status.Should().Be(HttpStatusCode.OK);
        (await Available(owner, reference, eur)).Should().Be("39.40", "40.00 minus the 1.5% fee, booked once");

        var receipt = (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}/payments/{key}"))).Json!;
        receipt["status"]!.GetValue<string>().Should().Be("paid");
        receipt["reference"]!.GetValue<string>().Should().StartWith("LP-");
        receipt["providerReference"]!.GetValue<string>().Should().Be(id);
        (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}"))).Json!["status"]!.GetValue<string>().Should().Be("paid");

        var sale = (await Get(owner, $"/api/v1/banking/customers/{reference}/sales/payments?pageSize=100")).Json["items"]!.AsArray().Single()!;
        sale["method"]!.GetValue<string>().Should().Be("wero");
        sale["provider"]!.GetValue<string>().Should().Be("mollie");

        // A webhook for a payment DIRACO doesn't know is answered (Mollie would retry otherwise) and changes nothing.
        (await Call(MollieHook("tr_unknown"))).Json!["outcome"]!.GetValue<string>().Should().Be("unmatched");
    }

    [Fact]
    public async Task A_card_payment_through_stripe_needs_a_signed_webhook_and_refunds_through_stripe()
    {
        var (owner, reference, eur, _) = await Business("Stripe Card Studio GmbH");
        var code = await Link(owner, reference, eur, null, reusable: true);
        var key = Key();
        var started = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Mia", amount = "100", idempotencyKey = key }));
        started.Status.Should().Be(HttpStatusCode.Created, started.Json?.ToJsonString());
        started.Json!["provider"]!.GetValue<string>().Should().Be("stripe");
        var id = started.Json["checkoutUrl"]!.GetValue<string>().Split('/').Last();
        _f.Stripe.Requests.Single(r => r.IdempotencyKey == $"diraco-{key}").WebhookUrl.Should().BeNull("Stripe's endpoint is set in its dashboard");

        _f.Stripe.Finish(id, CheckoutStatuses.Paid);
        (await StripeHook(id, "whsec_wrong")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await Available(owner, reference, eur)).Should().Be("0.00");
        var hook = await Call(StripeHook(id, CheckoutWebApplicationFactory.StripeSecret));
        hook.Json!["outcome"]!.GetValue<string>().Should().Be("matched");
        (await Available(owner, reference, eur)).Should().Be("98.50");

        var receipt = (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}/payments/{key}"))).Json!;
        receipt["status"]!.GetValue<string>().Should().Be("paid");
        receipt["providerReference"]!.GetValue<string>().Should().StartWith("pi_");

        var sale = (await Get(owner, $"/api/v1/banking/customers/{reference}/sales/payments?pageSize=100")).Json["items"]!.AsArray().Single()!;
        var refunded = await Post(owner, $"/api/v1/banking/customers/{reference}/sales/payments/{sale["id"]}/refund", new { reason = "Changed mind" });
        refunded.Status.Should().Be(HttpStatusCode.OK, refunded.Body?.ToJsonString());
        _f.Stripe.Refunds.Should().Contain(r => r.PaymentId == receipt["providerReference"]!.GetValue<string>() && r.Amount == 10_000 && r.Currency == "EUR");
        (await Available(owner, reference, eur)).Should().Be("0.00");

        var report = (await Post(await As(Officer), "/api/v1/banking/ops/ledger/reconcile")).Json;
        report["balanced"]!.GetValue<bool>().Should().BeTrue(report.ToJsonString());
    }

    [Fact]
    public async Task A_cancelled_or_wrong_amount_checkout_books_nothing_and_the_link_stays_payable()
    {
        var (owner, reference, eur, _) = await Business("Cancelled Checkout GmbH");
        var code = await Link(owner, reference, eur, "60");
        var key = Key();
        var started = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "wero", payerName = "Paul", idempotencyKey = key }));
        var id = started.Json!["checkoutUrl"]!.GetValue<string>().Split('/').Last();
        _f.Mollie.Finish(id, CheckoutStatuses.Canceled);
        var back = (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}/payments/{key}"))).Json!;
        back["status"]!.GetValue<string>().Should().Be("canceled");
        back["checkoutUrl"].Should().BeNull();
        (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}"))).Json!["status"]!.GetValue<string>().Should().Be("active");

        // A new try (new key) works, but a provider amount that isn't the one asked for is never booked.
        var key2 = Key();
        var second = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Paul", idempotencyKey = key2 }));
        second.Status.Should().Be(HttpStatusCode.Created, second.Json?.ToJsonString());
        var id2 = second.Json!["checkoutUrl"]!.GetValue<string>().Split('/').Last();
        _f.Stripe.Finish(id2, CheckoutStatuses.Paid, amount: 100);
        (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}/payments/{key2}"))).Json!["status"]!.GetValue<string>().Should().Be("failed");
        (await Available(owner, reference, eur)).Should().Be("0.00");

        (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}/payments/{Key()}"))).Status.Should().Be(HttpStatusCode.NotFound);
    }
}
