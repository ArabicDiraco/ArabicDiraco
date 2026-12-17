using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json.Nodes;
using ArabicDiraco.Api.BackgroundServices;
using ArabicDiraco.Application.Diro;
using ArabicDiraco.Infrastructure.Diro;
using ArabicDiraco.Infrastructure.Persistence;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>
/// Stands in for Mollie or Stripe behind DIRO's provider interface. The test decides what the provider reports;
/// DIRO only learns it by reading the payment back, as with the real providers. No real money, no network.
/// </summary>
public sealed class FakeDiroProvider : IDiroPaymentProvider
{
    public const string StripeSignature = "t=1,v1=valid-test-signature";
    private readonly string _prefix;
    public readonly ConcurrentDictionary<string, ProviderPayment> Payments = new();
    public readonly ConcurrentDictionary<string, string> ByKey = new();
    public readonly ConcurrentDictionary<string, ProviderRefund> Refunds = new();
    public readonly ConcurrentBag<ProviderCreateRequest> Created = new();
    public int RefundCalls;

    public FakeDiroProvider(string name, string prefix) { Name = name; _prefix = prefix; }

    public string Name { get; }
    public bool IsConfigured(string mode) => mode == DiroModes.Test;

    public Task<ProviderPayment> CreatePaymentAsync(ProviderCreateRequest r, CancellationToken ct)
    {
        Created.Add(r);
        var id = ByKey.GetOrAdd(r.IdempotencyKey, _ => _prefix + Guid.NewGuid().ToString("N")[..12]);
        return Task.FromResult(Payments.GetOrAdd(id, _ => new ProviderPayment(id, Name == "stripe" ? "cs_" + id[3..] : null, DiroPaymentStatuses.Pending, "open",
            $"https://{Name}.test/checkout/{id}", r.AmountMinor, r.Currency, r.Method, ClientSecret: r.Flow == "elements" ? id + "_secret_x" : null)));
    }

    public Task<ProviderPayment> GetPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct) =>
        Payments.TryGetValue(paymentId, out var p) ? Task.FromResult(p) : throw new ProviderException("Not found", 404);

    public Task<ProviderPayment> CancelPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct)
    {
        var p = Payments[paymentId];
        if (p.Status is not (DiroPaymentStatuses.Pending or DiroPaymentStatuses.Created)) throw new ProviderException("Not cancelable", 422);
        return Task.FromResult(Payments[paymentId] = p with { Status = DiroPaymentStatuses.Cancelled, ProviderStatus = "canceled" });
    }

    public Task<ProviderRefund> RefundPaymentAsync(string mode, string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct)
    {
        Interlocked.Increment(ref RefundCalls);
        var refund = Refunds.GetOrAdd(idempotencyKey, _ =>
        {
            var p = Payments[paymentId];
            Payments[paymentId] = p with { RefundedMinor = p.RefundedMinor + amountMinor };
            return new ProviderRefund("re_" + Guid.NewGuid().ToString("N")[..10], "succeeded", amountMinor);
        });
        return Task.FromResult(refund);
    }

    public Task<ProviderRefund> GetRefundAsync(string mode, string paymentId, string refundId, CancellationToken ct) =>
        Task.FromResult(Refunds.Values.First(r => r.Id == refundId));

    public Task<IReadOnlyList<ProviderMethod>> GetAvailableMethodsAsync(string mode, long? amountMinor, string currency, CancellationToken ct)
    {
        IReadOnlyList<ProviderMethod> list = Name == "mollie"
            ? currency == "EUR"
                ? new[] { new ProviderMethod("ideal", "iDEAL", Name, 1, null, null), new ProviderMethod("wero", "Wero", Name, 1, null, null), new ProviderMethod("card", "Card", Name, 1, null, null) }
                : new[] { new ProviderMethod("card", "Card", Name, 1, null, null) }
            : new[] { new ProviderMethod("card", "Card", Name, null, null, null), new ProviderMethod("applepay", "Apple Pay", Name, null, null, null) };
        return Task.FromResult(list);
    }

    public ProviderWebhook? VerifyWebhook(IReadOnlyDictionary<string, string> headers, byte[] body)
    {
        var text = Encoding.UTF8.GetString(body);
        if (Name == "mollie")
            return text.StartsWith("id=tr_", StringComparison.Ordinal) ? new ProviderWebhook(text[3..] + "@" + Guid.NewGuid().ToString("N"), "payment.updated", text[3..], null, null) : null;
        if (!headers.TryGetValue("stripe-signature", out var sig) || sig != StripeSignature) return null;
        var json = JsonNode.Parse(text)!;
        return new ProviderWebhook(json["id"]!.GetValue<string>(), json["type"]!.GetValue<string>(), json["payment"]?.GetValue<string>(), null, "test");
    }

    /// <summary>The payer did something at the provider.</summary>
    public void Set(string id, string status, long? amount = null, long? refunded = null, IReadOnlyList<ProviderDispute>? disputes = null) =>
        Payments[id] = Payments[id] with
        {
            Status = status, ProviderStatus = status, AmountMinor = amount ?? Payments[id].AmountMinor, RefundedMinor = refunded ?? Payments[id].RefundedMinor,
            Disputes = disputes ?? Payments[id].Disputes, ChargedBackMinor = (disputes ?? Payments[id].Disputes ?? Array.Empty<ProviderDispute>()).Where(d => !d.Won).Sum(d => d.AmountMinor),
            Method = Payments[id].Method ?? "ideal"
        };
}

public sealed class DiroWebApplicationFactory : CustomWebApplicationFactory
{
    public const string PayKey = DiracoPayWebApplicationFactory.Key;
    public readonly FakeDiroProvider Mollie = new("mollie", "tr_");
    public readonly FakeDiroProvider Stripe = new("stripe", "pi_");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["DiracoPay:ServiceKey"] = PayKey,
            ["Diro:CheckoutBaseUrl"] = "https://diro.test",
            ["Diro:PublicApiBaseUrl"] = "https://api.diro.test",
            ["Diro:EncryptionKey"] = Convert.ToBase64String(Enumerable.Range(1, 32).Select(i => (byte)i).ToArray()),
            ["Diro:Workers"] = "false",
        }));
        builder.ConfigureServices(services =>
        {
            foreach (var d in services.Where(d => d.ServiceType == typeof(IDiroPaymentProvider)).ToList()) services.Remove(d);
            services.AddSingleton<IDiroPaymentProvider>(Mollie);
            services.AddSingleton<IDiroPaymentProvider>(Stripe);
            services.AddTransient<IDiroPaymentProvider, WeroDirectProvider>();
        });
    }

    public bool OnPostgres
    {
        get
        {
            using var scope = Services.CreateScope();
            return scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>().Database.IsNpgsql();
        }
    }
}

/// <summary>
/// The DIRO payment platform end to end through its HTTP API: keys, payments, provider webhooks, refunds, disputes,
/// requests and links, merchant webhooks, the memo ledger and the admin second factor. Providers are stand-ins.
/// </summary>
public class DiroIntegrationTests : PlatformApiTestBase, IClassFixture<DiroWebApplicationFactory>
{
    private const string Officer = "superadmin@diraco.com";
    private readonly DiroWebApplicationFactory _f;

    public DiroIntegrationTests(DiroWebApplicationFactory factory) : base(factory) => _f = factory;

    private static string Key() => "test-" + Guid.NewGuid().ToString("N");

    private static async Task<(HttpStatusCode Status, JsonNode? Json)> Call(Task<HttpResponseMessage> request)
    {
        var response = await request;
        var text = await response.Content.ReadAsStringAsync();
        return (response.StatusCode, string.IsNullOrEmpty(text) || !text.TrimStart().StartsWith('{') && !text.TrimStart().StartsWith('[') ? null : JsonNode.Parse(text));
    }

    private HttpClient Api(string key)
    {
        var c = Factory.CreateClient();
        c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", key);
        return c;
    }

    private HttpClient Checkout()
    {
        var c = Factory.CreateClient();
        c.DefaultRequestHeaders.Add("X-Diraco-Pay-Key", DiroWebApplicationFactory.PayKey);
        return c;
    }

    private static Task<HttpResponseMessage> PostWithKey(HttpClient c, string url, object body, string? idem)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, url) { Content = JsonContent.Create(body) };
        if (idem is not null) req.Headers.Add("Idempotency-Key", idem);
        return c.SendAsync(req);
    }

    /// <summary>A verified business (the merchant) with a test secret and publishable key.</summary>
    private async Task<(HttpClient Owner, string Reference, string Secret, string Publishable)> Merchant(string name, string owner = "alex@diraco.com")
    {
        var client = await As(owner);
        var r = await Post(client, "/api/v1/banking/customers", new { type = "business", legalName = name, registrationNumber = "CR-" + Guid.NewGuid().ToString("N")[..6], currency = "EUR" });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
        var reference = r.Json["reference"]!.GetValue<string>();
        var officer = await As(Officer);
        var cases = (await Get(officer, "/api/v1/banking/ops/cases?status=active&type=kyb&pageSize=100")).Json["items"]!.AsArray();
        var kyb = cases.First(c => c!["customerReference"]!.GetValue<string>() == reference)!;
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyb["id"]}/decide", new { outcome = "verified", note = "Checked in the sandbox." })).Status.Should().Be(HttpStatusCode.OK);
        var sk = await Post(client, $"/api/v1/diro/accounts/{reference}/api-keys", new { name = "Server", mode = "test", kind = "secret" });
        sk.Status.Should().Be(HttpStatusCode.Created, sk.Body?.ToJsonString());
        var pk = await Post(client, $"/api/v1/diro/accounts/{reference}/api-keys", new { name = "App", mode = "test", kind = "publishable" });
        pk.Status.Should().Be(HttpStatusCode.Created, pk.Body?.ToJsonString());
        return (client, reference, sk.Json["secret"]!.GetValue<string>(), pk.Json["secret"]!.GetValue<string>());
    }

    private async Task<JsonNode> CreatePayment(string secret, long amount = 2500, string? method = "ideal", string currency = "EUR", string? idem = null, string? provider = null)
    {
        var r = await Call(PostWithKey(Api(secret), "/api/v1/diro/payments",
            new { amount, currency, description = "Order 42", method, provider, reference = "ORD-42", metadata = new Dictionary<string, string> { ["order"] = "42" } }, idem ?? Key()));
        r.Status.Should().Be(HttpStatusCode.Created, r.Json?.ToJsonString());
        return r.Json!;
    }

    private Task<HttpResponseMessage> MollieHook(string id) =>
        Factory.CreateClient().PostAsync("/api/v1/diro/providers/mollie/webhook", new StringContent("id=" + id, Encoding.UTF8, "application/x-www-form-urlencoded"));

    private Task<HttpResponseMessage> StripeHook(string eventId, string paymentId, string signature = FakeDiroProvider.StripeSignature)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/diro/providers/stripe/webhook")
        {
            Content = new StringContent($"{{\"id\":\"{eventId}\",\"type\":\"payment_intent.succeeded\",\"payment\":\"{paymentId}\"}}", Encoding.UTF8, "application/json")
        };
        req.Headers.Add("Stripe-Signature", signature);
        return Factory.CreateClient().SendAsync(req);
    }

    private async Task<JsonNode> Read(string secret, string id) => (await Call(Api(secret).GetAsync($"/api/v1/diro/payments/{id}"))).Json!;

    private async Task<List<(string Account, long Amount)>> LedgerFor(string publicId)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        var p = await db.DiroPayments.AsNoTracking().FirstAsync(x => x.PublicId == publicId);
        return (await db.DiroLedgerEntries.AsNoTracking().Where(e => e.PaymentId == p.Id).OrderBy(e => e.CreatedAtUtc).ThenBy(e => e.Line).ToListAsync())
            .Select(e => (e.Account, e.AmountMinor)).ToList();
    }

    [Fact]
    public async Task The_api_needs_a_valid_key_and_a_secret_key_for_anything_that_moves_money()
    {
        var (_, _, secret, publishable) = await Merchant("Keys BV");
        (await Call(Factory.CreateClient().GetAsync("/api/v1/diro/ping"))).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Call(Api("diro_sk_test_" + new string('x', 40)).GetAsync("/api/v1/diro/ping"))).Status.Should().Be(HttpStatusCode.Unauthorized);

        var ping = await Call(Api(secret).GetAsync("/api/v1/diro/ping"));
        ping.Status.Should().Be(HttpStatusCode.OK);
        ping.Json!["mode"]!.GetValue<string>().Should().Be("test");
        ping.Json["providers"]!.AsArray().Select(p => p!.GetValue<string>()).Should().BeEquivalentTo("mollie", "stripe");

        var refused = await Call(PostWithKey(Api(publishable), "/api/v1/diro/payments", new { amount = 100, currency = "EUR", description = "x" }, Key()));
        refused.Status.Should().Be(HttpStatusCode.Forbidden);
        (await Call(Api(publishable).GetAsync("/api/v1/diro/payment-methods?amount=1000&currency=EUR"))).Status.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Live_mode_is_refused_until_DIRO_is_approved_for_live_payments()
    {
        var (owner, reference, _, _) = await Merchant("Live Not Yet BV");
        var live = await Post(owner, $"/api/v1/diro/accounts/{reference}/api-keys", new { name = "Live", mode = "live", kind = "secret" });
        live.Status.Should().Be(HttpStatusCode.Forbidden);
        live.ErrorCode.Should().Be("LIVE_NOT_APPROVED");
        (await Get(owner, $"/api/v1/diro/accounts/{reference}/overview?mode=live")).Status.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task A_payment_is_pending_until_the_provider_says_paid_and_is_booked_once()
    {
        var (_, _, secret, _) = await Merchant("Paid Once BV");
        var created = await CreatePayment(secret);
        var id = created["id"]!.GetValue<string>();
        created["status"]!.GetValue<string>().Should().Be("pending");
        created["checkoutUrl"]!.GetValue<string>().Should().StartWith("https://mollie.test/checkout/");
        created["clientSecret"]!.GetValue<string>().Should().StartWith("pcs_");
        var providerId = created["providerPaymentId"]!.GetValue<string>();
        _f.Mollie.Created.Single(c => c.InternalId.Length > 0 && c.ReturnUrl.EndsWith(id)).WebhookUrl.Should().Be("https://api.diro.test/api/v1/diro/providers/mollie/webhook");

        // A webhook alone changes nothing: the provider still says open.
        (await MollieHook(providerId)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await Read(secret, id))["status"]!.GetValue<string>().Should().Be("pending");
        (await LedgerFor(id)).Should().BeEmpty();

        _f.Mollie.Set(providerId, DiroPaymentStatuses.Processing);
        await MollieHook(providerId);
        (await Read(secret, id))["status"]!.GetValue<string>().Should().Be("processing");

        _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
        await MollieHook(providerId);
        await MollieHook(providerId);
        var paid = await Read(secret, id);
        paid["status"]!.GetValue<string>().Should().Be("paid");
        paid["paidAt"].Should().NotBeNull();
        paid["history"]!.AsArray().Select(h => h!["to"]!.GetValue<string>()).Should().ContainInOrder("created", "pending", "processing", "paid");

        var ledger = await LedgerFor(id);
        ledger.Should().HaveCount(2);
        ledger.Sum(l => l.Amount).Should().Be(0);
        ledger.Should().Contain(l => l.Account == "provider:mollie:test:EUR" && l.Amount == 2500);
        ledger.Should().Contain(l => l.Account.StartsWith("merchant:") && l.Amount == -2500);
    }

    [Fact]
    public async Task The_same_idempotency_key_returns_the_same_payment_and_a_different_request_with_it_is_refused()
    {
        var (_, _, secret, _) = await Merchant("Idempotent BV");
        var key = Key();
        var a = await CreatePayment(secret, idem: key);
        var b = await CreatePayment(secret, idem: key);
        b["id"]!.GetValue<string>().Should().Be(a["id"]!.GetValue<string>());
        b["clientSecret"].Should().BeNull("the client secret is only given when the payment is made");

        var other = await Call(PostWithKey(Api(secret), "/api/v1/diro/payments", new { amount = 9999, currency = "EUR", description = "Order 42", method = "ideal" }, key));
        other.Status.Should().Be(HttpStatusCode.Conflict);
        other.Json!["error"]!["code"]!.GetValue<string>().Should().Be("IDEMPOTENCY_KEY_REUSED");

        var none = await Call(PostWithKey(Api(secret), "/api/v1/diro/payments", new { amount = 100, currency = "EUR", description = "x" }, null));
        none.Status.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Bad_input_and_unsupported_currencies_and_methods_are_refused()
    {
        var (_, _, secret, _) = await Merchant("Validation BV");
        foreach (var body in new object[]
                 {
                     new { amount = 0, currency = "EUR", description = "x" },
                     new { amount = -5, currency = "EUR", description = "x" },
                     new { amount = 100, currency = "XYZ", description = "x" },
                     new { amount = 100, currency = "EUR", description = "" },
                     new { amount = 100, currency = "EUR", description = "x", returnUrl = "javascript:alert(1)" },
                     new { amount = 100, currency = "USD", description = "x", method = "ideal" },
                 })
            (await Call(PostWithKey(Api(secret), "/api/v1/diro/payments", body, Key()))).Status.Should().Be(HttpStatusCode.BadRequest, System.Text.Json.JsonSerializer.Serialize(body));
    }

    [Fact]
    public async Task A_paid_amount_that_differs_from_the_payment_is_never_marked_paid()
    {
        var (_, _, secret, _) = await Merchant("Mismatch BV");
        var created = await CreatePayment(secret);
        var providerId = created["providerPaymentId"]!.GetValue<string>();
        _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid, amount: 1);
        await MollieHook(providerId);
        var p = await Read(secret, created["id"]!.GetValue<string>());
        p["status"]!.GetValue<string>().Should().NotBe("paid");
        p["failureCode"]!.GetValue<string>().Should().Be("amount_mismatch");
        (await LedgerFor(created["id"]!.GetValue<string>())).Should().BeEmpty();
    }

    [Fact]
    public async Task Unverified_provider_webhooks_are_refused_and_logged_and_repeats_are_ignored()
    {
        var (_, _, secret, _) = await Merchant("Signed BV");
        var created = await CreatePayment(secret, method: "card", provider: "stripe");
        var providerId = created["providerPaymentId"]!.GetValue<string>();
        _f.Stripe.Set(providerId, DiroPaymentStatuses.Paid);

        (await StripeHook("evt_forged", providerId, "t=1,v1=forged")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await Read(secret, created["id"]!.GetValue<string>()))["status"]!.GetValue<string>().Should().Be("pending");

        var first = await Call(StripeHook("evt_" + Guid.NewGuid().ToString("N"), providerId));
        first.Json!["outcome"]!.GetValue<string>().Should().Be("applied");
        var eventId = "evt_" + Guid.NewGuid().ToString("N");
        (await Call(StripeHook(eventId, providerId))).Json!["outcome"]!.GetValue<string>().Should().Be("applied");
        (await Call(StripeHook(eventId, providerId))).Json!["outcome"]!.GetValue<string>().Should().Be("duplicate");
        (await Read(secret, created["id"]!.GetValue<string>()))["status"]!.GetValue<string>().Should().Be("paid");
        (await LedgerFor(created["id"]!.GetValue<string>())).Should().HaveCount(2);

        var officer = await As(Officer);
        var events = await Get(officer, "/api/v1/diro/admin/provider-events?outcome=rejected");
        events.Status.Should().Be(HttpStatusCode.OK);
        events.Json["items"]!.AsArray().Should().NotBeEmpty();
    }

    [Fact]
    public async Task Many_webhooks_at_once_book_a_payment_only_once()
    {
        var (_, _, secret, _) = await Merchant("Race BV");
        var created = await CreatePayment(secret);
        var providerId = created["providerPaymentId"]!.GetValue<string>();
        _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
        var results = await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => MollieHook(providerId)));
        results.Should().OnlyContain(r => r.StatusCode == HttpStatusCode.OK || r.StatusCode == HttpStatusCode.Conflict);
        await MollieHook(providerId);
        (await Read(secret, created["id"]!.GetValue<string>()))["status"]!.GetValue<string>().Should().Be("paid");
        (await LedgerFor(created["id"]!.GetValue<string>())).Should().HaveCount(2);
    }

    [Fact]
    public async Task Refunds_go_back_through_the_provider_partially_then_fully_and_never_more_than_was_paid()
    {
        var (_, _, secret, _) = await Merchant("Refunds BV");
        var created = await CreatePayment(secret, amount: 5000);
        var id = created["id"]!.GetValue<string>();
        var providerId = created["providerPaymentId"]!.GetValue<string>();

        var early = await Call(PostWithKey(Api(secret), $"/api/v1/diro/payments/{id}/refund", new { amount = 100 }, Key()));
        early.Status.Should().Be(HttpStatusCode.Conflict, "a pending payment can't be refunded");

        _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
        await MollieHook(providerId);

        var key = Key();
        var part = await Call(PostWithKey(Api(secret), $"/api/v1/diro/payments/{id}/refund", new { amount = 2000, reason = "requested_by_customer" }, key));
        part.Status.Should().Be(HttpStatusCode.Created, part.Json?.ToJsonString());
        part.Json!["status"]!.GetValue<string>().Should().Be("succeeded");
        var again = await Call(PostWithKey(Api(secret), $"/api/v1/diro/payments/{id}/refund", new { amount = 2000, reason = "requested_by_customer" }, key));
        again.Json!["id"]!.GetValue<string>().Should().Be(part.Json["id"]!.GetValue<string>());
        (await Read(secret, id))["status"]!.GetValue<string>().Should().Be("partially_refunded");

        var tooMuch = await Call(PostWithKey(Api(secret), $"/api/v1/diro/payments/{id}/refund", new { amount = 3001 }, Key()));
        tooMuch.Status.Should().Be(HttpStatusCode.BadRequest);

        var rest = await Call(PostWithKey(Api(secret), $"/api/v1/diro/payments/{id}/refund", new { }, Key()));
        rest.Status.Should().Be(HttpStatusCode.Created, rest.Json?.ToJsonString());
        rest.Json!["amount"]!.GetValue<long>().Should().Be(3000);
        var p = await Read(secret, id);
        p["status"]!.GetValue<string>().Should().Be("refunded");
        p["amountRefunded"]!.GetValue<long>().Should().Be(5000);

        // The provider reports the refunds it made; reading it back doesn't count them twice.
        await MollieHook(providerId);
        (await Read(secret, id))["amountRefunded"]!.GetValue<long>().Should().Be(5000);
        var ledger = await LedgerFor(id);
        ledger.Sum(l => l.Amount).Should().Be(0);
        ledger.Where(l => l.Account.StartsWith("merchant:")).Sum(l => l.Amount).Should().Be(0, "paid then fully refunded: nothing owed to the merchant");
    }

    [Fact]
    public async Task A_dispute_holds_the_amount_and_a_won_dispute_releases_it()
    {
        var (_, _, secret, _) = await Merchant("Disputes BV");
        var created = await CreatePayment(secret, amount: 4000, method: "card", provider: "stripe");
        var id = created["id"]!.GetValue<string>();
        var providerId = created["providerPaymentId"]!.GetValue<string>();
        _f.Stripe.Set(providerId, DiroPaymentStatuses.Paid);
        await StripeHook("evt_" + Guid.NewGuid().ToString("N"), providerId);

        _f.Stripe.Set(providerId, DiroPaymentStatuses.Paid, disputes: new[] { new ProviderDispute("dp_" + providerId, 4000, "EUR", "needs_response", "fraudulent", false, false) });
        await StripeHook("evt_" + Guid.NewGuid().ToString("N"), providerId);
        var disputed = await Read(secret, id);
        disputed["status"]!.GetValue<string>().Should().Be("disputed");
        disputed["amountDisputed"]!.GetValue<long>().Should().Be(4000);
        (await Call(PostWithKey(Api(secret), $"/api/v1/diro/payments/{id}/refund", new { amount = 100 }, Key()))).Status.Should().NotBe(HttpStatusCode.Created);

        _f.Stripe.Set(providerId, DiroPaymentStatuses.Paid, disputes: new[] { new ProviderDispute("dp_" + providerId, 4000, "EUR", "won", "fraudulent", true, true) });
        await StripeHook("evt_" + Guid.NewGuid().ToString("N"), providerId);
        (await Read(secret, id))["status"]!.GetValue<string>().Should().Be("paid");
        var merchant = (await LedgerFor(id)).Where(l => l.Account.StartsWith("merchant:")).Sum(l => l.Amount);
        merchant.Should().Be(-4000, "after a won dispute the merchant is owed the full amount again");
    }

    [Fact]
    public async Task Cancelling_and_failing_are_final_and_book_nothing()
    {
        var (_, _, secret, _) = await Merchant("Cancel BV");
        var a = await CreatePayment(secret);
        var cancelled = await Call(Api(secret).PostAsync($"/api/v1/diro/payments/{a["id"]}/cancel", null));
        cancelled.Status.Should().Be(HttpStatusCode.OK, cancelled.Json?.ToJsonString());
        cancelled.Json!["status"]!.GetValue<string>().Should().Be("cancelled");

        var b = await CreatePayment(secret);
        var providerId = b["providerPaymentId"]!.GetValue<string>();
        _f.Mollie.Set(providerId, DiroPaymentStatuses.Failed);
        await MollieHook(providerId);
        (await Read(secret, b["id"]!.GetValue<string>()))["status"]!.GetValue<string>().Should().Be("failed");
        // A late "paid" for a failed payment doesn't reopen it.
        _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
        await MollieHook(providerId);
        (await Read(secret, b["id"]!.GetValue<string>()))["status"]!.GetValue<string>().Should().Be("failed");
        (await LedgerFor(b["id"]!.GetValue<string>())).Should().BeEmpty();
    }

    [Fact]
    public async Task A_merchant_never_sees_another_merchants_payments()
    {
        var (_, _, secretA, _) = await Merchant("Tenant A BV");
        var (_, _, secretB, publishableB) = await Merchant("Tenant B BV", "listener@diraco.com");
        var created = await CreatePayment(secretA);
        var id = created["id"]!.GetValue<string>();
        (await Call(Api(secretB).GetAsync($"/api/v1/diro/payments/{id}"))).Status.Should().Be(HttpStatusCode.NotFound);
        (await Call(PostWithKey(Api(secretB), $"/api/v1/diro/payments/{id}/refund", new { }, Key()))).Status.Should().Be(HttpStatusCode.NotFound);
        var list = await Call(Api(secretB).GetAsync("/api/v1/diro/payments"));
        list.Json!["items"]!.AsArray().Should().NotContain(p => p!["id"]!.GetValue<string>() == id);

        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", publishableB);
        client.DefaultRequestHeaders.Add("Diro-Client-Secret", created["clientSecret"]!.GetValue<string>());
        (await Call(client.GetAsync($"/api/v1/diro/client/payments/{id}"))).Status.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task An_app_reads_its_payment_with_the_publishable_key_and_the_client_secret_only()
    {
        var (_, _, secret, publishable) = await Merchant("App BV");
        var created = await CreatePayment(secret);
        var id = created["id"]!.GetValue<string>();
        var app = Api(publishable);
        (await Call(app.GetAsync($"/api/v1/diro/client/payments/{id}"))).Status.Should().Be(HttpStatusCode.NotFound);
        app.DefaultRequestHeaders.Add("Diro-Client-Secret", "pcs_wrong");
        (await Call(app.GetAsync($"/api/v1/diro/client/payments/{id}"))).Status.Should().Be(HttpStatusCode.NotFound);
        var ok = Api(publishable);
        ok.DefaultRequestHeaders.Add("Diro-Client-Secret", created["clientSecret"]!.GetValue<string>());
        var r = await Call(ok.GetAsync($"/api/v1/diro/client/payments/{id}"));
        r.Status.Should().Be(HttpStatusCode.OK);
        r.Json!["status"]!.GetValue<string>().Should().Be("pending");
        r.Json["merchantName"]!.GetValue<string>().Should().Be("App BV");
        r.Json["providerPaymentId"].Should().BeNull();
    }

    [Fact]
    public async Task Methods_come_from_the_providers_and_an_admin_can_switch_one_off_with_a_second_factor()
    {
        var (_, _, secret, _) = await Merchant("Methods BV");
        var methods = (await Call(Api(secret).GetAsync("/api/v1/diro/payment-methods?amount=1000&currency=EUR"))).Json!["methods"]!.AsArray();
        methods.Select(m => $"{m!["id"]}:{m["provider"]}").Should().Contain(new[] { "ideal:mollie", "wero:mollie", "card:stripe", "applepay:stripe" });

        var officer = await As(Officer);
        var noMfa = await Post(officer, "/api/v1/diro/admin/providers/switch", new { provider = "mollie", mode = "test", method = "ideal", enabled = false });
        noMfa.Status.Should().Be(HttpStatusCode.Forbidden);
        noMfa.ErrorCode.Should().Be("MFA_REQUIRED");

        var setup = await Post(officer, "/api/v1/diro/admin/mfa/setup");
        setup.Status.Should().Be(HttpStatusCode.OK, setup.Body?.ToJsonString());
        var totp = setup.Json["secret"]!.GetValue<string>();
        (await Post(officer, "/api/v1/diro/admin/mfa/confirm", new { code = "000000" })).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Post(officer, "/api/v1/diro/admin/mfa/confirm", new { code = DiroTotp.Code(totp, DateTimeOffset.UtcNow) })).Status.Should().Be(HttpStatusCode.NoContent);

        var wrong = new HttpRequestMessage(HttpMethod.Post, "/api/v1/diro/admin/providers/switch") { Content = JsonContent.Create(new { provider = "mollie", mode = "test", method = "ideal", enabled = false }) };
        wrong.Headers.Add("X-Diro-Mfa-Code", "123456");
        (await officer.SendAsync(wrong)).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        try
        {
            var code = DiroTotp.Code(totp, DateTimeOffset.UtcNow.AddSeconds(30));
            var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/diro/admin/providers/switch") { Content = JsonContent.Create(new { provider = "mollie", mode = "test", method = "ideal", enabled = false }) };
            req.Headers.Add("X-Diro-Mfa-Code", code);
            var switched = await officer.SendAsync(req);
            switched.StatusCode.Should().Be(HttpStatusCode.OK, await switched.Content.ReadAsStringAsync());
            var replay = new HttpRequestMessage(HttpMethod.Post, "/api/v1/diro/admin/providers/switch") { Content = JsonContent.Create(new { provider = "mollie", mode = "test", method = "ideal", enabled = true }) };
            replay.Headers.Add("X-Diro-Mfa-Code", code);
            (await officer.SendAsync(replay)).StatusCode.Should().Be(HttpStatusCode.Forbidden, "a code works once");

            var after = (await Call(Api(secret).GetAsync("/api/v1/diro/payment-methods?amount=1000&currency=EUR"))).Json!["methods"]!.AsArray();
            after.Select(m => $"{m!["id"]}:{m["provider"]}").Should().NotContain("ideal:mollie");
            (await Call(PostWithKey(Api(secret), "/api/v1/diro/payments", new { amount = 100, currency = "EUR", description = "x", method = "ideal" }, Key())))
                .Status.Should().Be(HttpStatusCode.BadRequest);

            var providers = await Get(officer, "/api/v1/diro/admin/providers");
            providers.Json.AsArray().Should().Contain(p => p!["provider"]!.GetValue<string>() == "wero" && p["configured"]!.GetValue<bool>() == false);
            var audit = await Get(officer, "/api/v1/diro/admin/audit");
            audit.Json.AsArray().Should().Contain(a => a!["action"]!.GetValue<string>() == "diro.provider.switch");
        }
        finally
        {
            // Put it back for the other tests.
            using var scope = Factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
            foreach (var row in await db.DiroProviderSettings.Where(x => x.Provider == "mollie" && x.Method == "ideal").ToListAsync()) row.Enabled = true;
            await db.SaveChangesAsync();
        }
    }

    [Fact]
    public async Task Wero_goes_through_its_configured_acquirer_and_never_through_an_unbuilt_direct_route()
    {
        var (_, _, secret, _) = await Merchant("Wero BV");
        var created = await CreatePayment(secret, method: "wero");
        created["provider"]!.GetValue<string>().Should().Be("mollie");
        created["method"]!.GetValue<string>().Should().Be("wero");
        var direct = await Call(PostWithKey(Api(secret), "/api/v1/diro/payments", new { amount = 100, currency = "EUR", description = "x", method = "wero", provider = "wero" }, Key()));
        direct.Status.Should().Be(HttpStatusCode.BadRequest);
        (await Call(PostWithKey(Api(secret), "/api/v1/diro/payments", new { amount = 100, currency = "USD", description = "x", method = "wero" }, Key())))
            .Status.Should().Be(HttpStatusCode.BadRequest, "Wero is euro only");
    }

    [Fact]
    public async Task A_payment_request_is_paid_by_another_account_holder_through_the_checkout()
    {
        var (owner, reference, _, _) = await Merchant("Requests BV");
        var payer = await As("listener@diraco.com");
        var personal = await Post(payer, "/api/v1/banking/customers", new { type = "personal", legalName = "Sara Payer", dateOfBirth = "1990-01-01", currency = "EUR" });
        personal.Status.Should().Be(HttpStatusCode.Created, personal.Body?.ToJsonString());
        var payerRef = personal.Json["reference"]!.GetValue<string>();

        var req = await Post(owner, $"/api/v1/diro/accounts/{reference}/requests?mode=test", new { amount = 1250, currency = "EUR", description = "Dinner", payer = payerRef });
        req.Status.Should().Be(HttpStatusCode.Created, req.Body?.ToJsonString());
        var requestId = req.Json["id"]!.GetValue<string>();
        req.Json["payUrl"]!.GetValue<string>().Should().Be($"https://diro.test/r/{requestId}");

        var payerList = await Get(payer, $"/api/v1/diro/accounts/{payerRef}/requests");
        payerList.Json.AsArray().Should().Contain(r => r!["id"]!.GetValue<string>() == requestId);

        var view = await Call(Checkout().GetAsync($"/api/v1/diro/checkout/requests/{requestId}"));
        view.Status.Should().Be(HttpStatusCode.OK);
        view.Json!["request"]!["requesterName"]!.GetValue<string>().Should().Be("Requests BV");
        view.Json["methods"]!.AsArray().Should().NotBeEmpty();
        (await Call(Factory.CreateClient().GetAsync($"/api/v1/diro/checkout/requests/{requestId}"))).Status.Should().Be(HttpStatusCode.Unauthorized);

        var pay = await Call(Checkout().PostAsJsonAsync($"/api/v1/diro/checkout/requests/{requestId}/pay", new { method = "ideal", idempotencyKey = Key() }));
        pay.Status.Should().Be(HttpStatusCode.Created, pay.Json?.ToJsonString());
        pay.Json!["checkoutUrl"]!.GetValue<string>().Should().StartWith("https://mollie.test/");
        var paymentId = pay.Json["id"]!.GetValue<string>();

        var status = await Call(Checkout().GetAsync($"/api/v1/diro/checkout/payments/{paymentId}"));
        status.Json!["status"]!.GetValue<string>().Should().Be("pending");

        using (var scope = Factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
            var providerId = (await db.DiroPayments.AsNoTracking().FirstAsync(p => p.PublicId == paymentId)).ProviderPaymentId!;
            _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
            await MollieHook(providerId);
        }
        (await Call(Checkout().GetAsync($"/api/v1/diro/checkout/payments/{paymentId}"))).Json!["status"]!.GetValue<string>().Should().Be("paid");
        var done = (await Get(owner, $"/api/v1/diro/accounts/{reference}/requests")).Json.AsArray().First(r => r!["id"]!.GetValue<string>() == requestId)!;
        done["status"]!.GetValue<string>().Should().Be("paid");
        (await Call(Checkout().PostAsJsonAsync($"/api/v1/diro/checkout/requests/{requestId}/pay", new { method = "ideal", idempotencyKey = Key() })))
            .Status.Should().Be(HttpStatusCode.Conflict, "a paid request can't be paid twice");

        var tx = await Get(payer, $"/api/v1/diro/accounts/{payerRef}/transactions?mode=test");
        tx.Status.Should().Be(HttpStatusCode.OK);
        tx.Json["items"]!.AsArray().Should().Contain(t => t!["id"]!.GetValue<string>() == paymentId && t["direction"]!.GetValue<string>() == "out");
    }

    [Fact]
    public async Task A_reusable_link_takes_several_payments_and_stays_open()
    {
        var (owner, reference, secret, _) = await Merchant("Links BV");
        var link = await Call(PostWithKey(Api(secret), "/api/v1/diro/payment-links", new { amount = 999, currency = "EUR", title = "T-shirt", reusable = true }, Key()));
        link.Status.Should().Be(HttpStatusCode.Created, link.Json?.ToJsonString());
        var linkId = link.Json!["id"]!.GetValue<string>();
        link.Json["reusable"]!.GetValue<bool>().Should().BeTrue();
        for (var i = 0; i < 2; i++)
        {
            var pay = await Call(Checkout().PostAsJsonAsync($"/api/v1/diro/checkout/requests/{linkId}/pay", new { method = "ideal", idempotencyKey = Key() }));
            pay.Status.Should().Be(HttpStatusCode.Created, pay.Json?.ToJsonString());
            using var scope = Factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
            var providerId = (await db.DiroPayments.AsNoTracking().FirstAsync(p => p.PublicId == pay.Json!["id"]!.GetValue<string>())).ProviderPaymentId!;
            _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
            await MollieHook(providerId);
        }
        var after = (await Call(Checkout().GetAsync($"/api/v1/diro/checkout/requests/{linkId}"))).Json!["request"]!;
        after["status"]!.GetValue<string>().Should().Be("open");
        after["paymentCount"]!.GetValue<int>().Should().Be(2);
        var overview = await Get(owner, $"/api/v1/diro/accounts/{reference}/overview?mode=test");
        overview.Status.Should().Be(HttpStatusCode.OK, overview.Body?.ToJsonString());
        overview.Json["notice"]!.GetValue<string>().Should().Contain("not");
    }

    [Fact]
    public async Task Merchant_webhooks_are_signed_scoped_to_the_merchant_and_retried_then_dead()
    {
        if (!_f.OnPostgres) return; // the worker leases deliveries with a database update (PostgreSQL)
        var (owner, reference, secret, _) = await Merchant("Hooks BV");
        var (_, _, otherSecret, _) = await Merchant("Other Hooks BV", "listener@diraco.com");
        using var listener = new HttpListener();
        var port = Random.Shared.Next(41000, 49000);
        listener.Prefixes.Add($"http://127.0.0.1:{port}/");
        listener.Start();
        var received = new ConcurrentBag<(string Body, string Signature)>();
        var fail = true;
        _ = Task.Run(async () =>
        {
            while (listener.IsListening)
            {
                HttpListenerContext ctx;
                try { ctx = await listener.GetContextAsync(); } catch { break; }
                using var reader = new StreamReader(ctx.Request.InputStream);
                var body = await reader.ReadToEndAsync();
                if (ctx.Request.Url!.AbsolutePath == "/fail" && fail) ctx.Response.StatusCode = 500;
                else received.Add((body, ctx.Request.Headers["Diro-Signature"] ?? ""));
                ctx.Response.Close();
            }
        });

        DiroWebhookSender.AllowPrivateTargets = true;
        try
        {
            var ok = await Post(owner, $"/api/v1/diro/accounts/{reference}/webhooks?mode=test", new { url = $"http://127.0.0.1:{port}/ok", events = new[] { "payment.paid" } });
            ok.Status.Should().Be(HttpStatusCode.Created, ok.Body?.ToJsonString());
            var whsec = ok.Json["secret"]!.GetValue<string>();
            whsec.Should().StartWith("whsec_");
            var failing = await Post(owner, $"/api/v1/diro/accounts/{reference}/webhooks?mode=test", new { url = $"http://127.0.0.1:{port}/fail" });
            failing.Status.Should().Be(HttpStatusCode.Created);

            var created = await CreatePayment(secret);
            var other = await CreatePayment(otherSecret);
            foreach (var p in new[] { created, other })
            {
                var providerId = p["providerPaymentId"]!.GetValue<string>();
                _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
                await MollieHook(providerId);
            }

            await DiroWebhookWorker.RunOnceAsync(Factory.Services, default);
            var paid = received.Where(r => r.Body.Contains("\"payment.paid\"")).ToList();
            paid.Should().ContainSingle("the endpoint only asked for payment.paid, and only this merchant's");
            paid[0].Body.Should().Contain(created["id"]!.GetValue<string>());
            DiroSignatures.Verify(whsec, paid[0].Body, paid[0].Signature, DateTimeOffset.UtcNow).Should().BeTrue();
            DiroSignatures.Verify(whsec, paid[0].Body + " ", paid[0].Signature, DateTimeOffset.UtcNow).Should().BeFalse();
            DiroSignatures.Verify(whsec, paid[0].Body, paid[0].Signature, DateTimeOffset.UtcNow.AddMinutes(10)).Should().BeFalse("old signatures are refused (replay)");

            var deliveries = await Get(owner, $"/api/v1/diro/accounts/{reference}/webhook-deliveries?status=retrying");
            var retrying = deliveries.Json["items"]!.AsArray();
            retrying.Should().NotBeEmpty();
            retrying.Should().OnlyContain(d => d!["url"]!.GetValue<string>().EndsWith("/fail"));

            using (var scope = Factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
                var ids = retrying.Select(d => Guid.Parse(d!["id"]!.GetValue<string>())).ToList();
                foreach (var d in await db.DiroWebhookDeliveries.Where(x => ids.Contains(x.Id)).ToListAsync())
                {
                    d.Attempts = 7;
                    d.NextAttemptAtUtc = DateTime.UtcNow.AddSeconds(-1);
                }
                await db.SaveChangesAsync();
            }
            await DiroWebhookWorker.RunOnceAsync(Factory.Services, default);
            var dead = (await Get(owner, $"/api/v1/diro/accounts/{reference}/webhook-deliveries?status=dead")).Json["items"]!.AsArray();
            dead.Should().NotBeEmpty();

            fail = false;
            var retry = await Post(owner, $"/api/v1/diro/accounts/{reference}/webhook-deliveries/{dead[0]!["id"]}/retry");
            retry.Status.Should().Be(HttpStatusCode.Accepted);
            await DiroWebhookWorker.RunOnceAsync(Factory.Services, default);
            (await Get(owner, $"/api/v1/diro/accounts/{reference}/webhook-deliveries?status=delivered")).Json["items"]!.AsArray()
                .Should().Contain(d => d!["id"]!.GetValue<string>() == dead[0]!["id"]!.GetValue<string>());
        }
        finally
        {
            DiroWebhookSender.AllowPrivateTargets = false;
            listener.Stop();
        }
    }

    [Fact]
    public async Task Webhook_targets_on_private_networks_are_refused_when_sending()
    {
        var sender = Factory.Services.GetRequiredService<DiroWebhookSender>();
        DiroWebhookSender.AllowPrivateTargets = false;
        var r = await sender.SendAsync("http://127.0.0.1:9/hook", "whsec_x", "evt_x", Guid.NewGuid(), "{}", default);
        r.Delivered.Should().BeFalse();
        r.Error.Should().Contain("private");
        DiroWebhookSender.Restricted(IPAddress.Parse("169.254.169.254")).Should().BeTrue();
        DiroWebhookSender.Restricted(IPAddress.Parse("::ffff:10.0.0.1")).Should().BeTrue();
        DiroWebhookSender.Restricted(IPAddress.Parse("100.64.0.1")).Should().BeTrue();
        DiroWebhookSender.Restricted(IPAddress.Parse("93.184.216.34")).Should().BeFalse();
    }

    [Fact]
    public async Task The_ledger_is_append_only_and_balances()
    {
        var (_, _, secret, _) = await Merchant("Ledger BV");
        var created = await CreatePayment(secret);
        var providerId = created["providerPaymentId"]!.GetValue<string>();
        _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
        await MollieHook(providerId);

        var officer = await As(Officer);
        var check = await Get(officer, "/api/v1/diro/admin/ledger");
        check.Status.Should().Be(HttpStatusCode.OK, check.Body?.ToJsonString());
        check.Json["balanced"]!.GetValue<bool>().Should().BeTrue(check.Body?.ToJsonString());
        check.Json["problems"]!.AsArray().Should().BeEmpty();

        if (!_f.OnPostgres) return;
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        var change = async () => await db.Database.ExecuteSqlRawAsync("UPDATE \"DiroLedgerEntries\" SET \"AmountMinor\" = 0");
        await change.Should().ThrowAsync<Exception>();
        var delete = async () => await db.Database.ExecuteSqlRawAsync("DELETE FROM \"DiroLedgerEntries\"");
        await delete.Should().ThrowAsync<Exception>();
    }

    [Fact]
    public async Task Dashboard_roles_decide_what_a_member_may_do()
    {
        var (owner, reference, _, _) = await Merchant("Roles BV");
        var outsider = await As("listener@diraco.com");
        (await Get(outsider, $"/api/v1/diro/accounts/{reference}/overview?mode=test")).Status.Should().Be(HttpStatusCode.NotFound);
        (await Get(outsider, $"/api/v1/diro/accounts/{reference}/api-keys")).Status.Should().Be(HttpStatusCode.NotFound);
        var keys = await Get(owner, $"/api/v1/diro/accounts/{reference}/api-keys");
        keys.Json.AsArray().Should().HaveCount(2);
        keys.Json.AsArray().Should().OnlyContain(k => k!["secret"] == null, "a key's secret is shown once, when it is made");
        var csv = await owner.GetAsync($"/api/v1/diro/accounts/{reference}/payments.csv?mode=test");
        csv.StatusCode.Should().Be(HttpStatusCode.OK);
        (await csv.Content.ReadAsStringAsync()).Should().StartWith("id,");
    }
    [Fact]
    public async Task A_personal_pay_link_has_a_secret_token_that_can_be_replaced_and_anyone_with_it_can_pay()
    {
        var (owner, reference, _, _) = await Merchant("Handle BV");
        (await Get(owner, $"/api/v1/diro/accounts/{reference}/pay-link?mode=test")).Json["payLink"].Should().BeNull();

        var made = await Call(owner.PostAsJsonAsync($"/api/v1/diro/accounts/{reference}/pay-link?mode=test", new { }));
        made.Status.Should().Be(HttpStatusCode.OK, made.Json?.ToJsonString());
        var token = made.Json!["payToken"]!.GetValue<string>();
        token.Should().MatchRegex("^[0-9a-z]{20}$");
        made.Json["payUrl"]!.GetValue<string>().Should().Be($"https://diro.test/t/{token}");
        made.Json["openAmount"]!.GetValue<bool>().Should().BeTrue();
        made.Json["reusable"]!.GetValue<bool>().Should().BeTrue();
        var linkId = made.Json["id"]!.GetValue<string>();
        (await Get(owner, $"/api/v1/diro/accounts/{reference}/pay-link?mode=test")).Json["payLink"]!["payToken"]!.GetValue<string>().Should().Be(token);

        var renewed = await Call(owner.PostAsJsonAsync($"/api/v1/diro/accounts/{reference}/pay-link?mode=test", new { }));
        renewed.Json!["id"]!.GetValue<string>().Should().Be(linkId, "a new token is given to the same link");
        var newToken = renewed.Json["payToken"]!.GetValue<string>();
        newToken.Should().NotBe(token);
        (await Call(Checkout().GetAsync($"/api/v1/diro/checkout/pay-links/{token}"))).Status.Should().Be(HttpStatusCode.NotFound, "the old address stops working");
        (await Call(Checkout().GetAsync("/api/v1/diro/checkout/pay-links/handle-bv"))).Status.Should().Be(HttpStatusCode.NotFound, "names are not addresses");

        var view = await Call(Checkout().GetAsync($"/api/v1/diro/checkout/pay-links/{newToken}"));
        view.Status.Should().Be(HttpStatusCode.OK, view.Json?.ToJsonString());
        view.Json!["request"]!["id"]!.GetValue<string>().Should().Be(linkId);
        view.Json["request"]!["requesterName"]!.GetValue<string>().Should().Be("Handle BV");
        (await Call(Factory.CreateClient().GetAsync($"/api/v1/diro/checkout/pay-links/{newToken}"))).Status.Should().Be(HttpStatusCode.Unauthorized);

        (await Call(Checkout().PostAsJsonAsync($"/api/v1/diro/checkout/requests/{linkId}/pay", new { method = "ideal", idempotencyKey = Key() })))
            .Status.Should().Be(HttpStatusCode.BadRequest, "an open amount needs an amount");
        var pay = await Call(Checkout().PostAsJsonAsync($"/api/v1/diro/checkout/requests/{linkId}/pay", new { method = "ideal", amount = 14500, idempotencyKey = Key() }));
        pay.Status.Should().Be(HttpStatusCode.Created, pay.Json?.ToJsonString());
        var paymentId = pay.Json!["id"]!.GetValue<string>();
        (await Call(Checkout().GetAsync($"/api/v1/diro/checkout/payments/{paymentId}"))).Json!["status"]!.GetValue<string>().Should().Be("pending", "nothing is paid before the provider says so");
        using (var scope = Factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
            var providerId = (await db.DiroPayments.AsNoTracking().FirstAsync(p => p.PublicId == paymentId)).ProviderPaymentId!;
            _f.Mollie.Set(providerId, DiroPaymentStatuses.Paid);
            await MollieHook(providerId);
        }
        var paid = (await Call(Checkout().GetAsync($"/api/v1/diro/checkout/payments/{paymentId}"))).Json!;
        paid["status"]!.GetValue<string>().Should().Be("paid");
        paid["amount"]!.GetValue<long>().Should().Be(14500);
        (await Call(Checkout().GetAsync($"/api/v1/diro/checkout/pay-links/{newToken}"))).Json!["request"]!["status"]!.GetValue<string>().Should().Be("open");
    }
}
