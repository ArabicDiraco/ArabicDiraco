using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Numerics;
using System.Text;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Xunit;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.IntegrationTests;

/// <summary>Stands in for a Hyperswitch router with a test processor: remembers payments and refunds by id.</summary>
public sealed class FakeHyperswitch : IHyperswitchClient
{
    public readonly ConcurrentDictionary<string, HyperswitchPayment> Payments = new();
    public readonly ConcurrentDictionary<string, HyperswitchRefund> Refunds = new();
    public int PaymentCalls, RefundCalls;
    /// <summary>Amounts ending in this many minor units are declined, like a test card set to decline.</summary>
    public const long DeclineCents = 13;

    public Task<HyperswitchPayment> CreateSandboxCardPaymentAsync(string paymentId, long amountMinor, string currency, string description,
        IReadOnlyDictionary<string, string> metadata, CancellationToken ct)
    {
        Interlocked.Increment(ref PaymentCalls);
        return Task.FromResult(Payments.GetOrAdd(paymentId, id => amountMinor % 100 == DeclineCents
            ? new HyperswitchPayment(id, "failed", amountMinor, currency, "pretendpay", "card_declined", "Your card was declined.")
            : new HyperswitchPayment(id, "succeeded", amountMinor, currency, "pretendpay", null, null)));
    }

    public Task<HyperswitchPayment> GetPaymentAsync(string paymentId, CancellationToken ct) =>
        Payments.TryGetValue(paymentId, out var p) ? Task.FromResult(p) : throw new HyperswitchException("Not found", "HE_02", 404);

    public Task<HyperswitchRefund> RefundAsync(string refundId, string paymentId, long amountMinor, string reason, CancellationToken ct)
    {
        Interlocked.Increment(ref RefundCalls);
        if (!Payments.ContainsKey(paymentId)) throw new HyperswitchException("Payment not found", "HE_02", 404);
        return Task.FromResult(Refunds.GetOrAdd(refundId, id => new HyperswitchRefund(id, paymentId, "succeeded", amountMinor, null)));
    }
}

/// <summary>Stands in for a Formance ledger: keeps transactions by reference and sums balances per address and asset.</summary>
public sealed class FakeFormance : IFormanceLedgerClient
{
    public readonly ConcurrentDictionary<string, FormanceTransaction> Transactions = new();
    public volatile bool Down;
    public int Ensured;

    public Task EnsureLedgerAsync(CancellationToken ct) { Interlocked.Increment(ref Ensured); return Task.CompletedTask; }

    public Task<FormancePostResult> PostAsync(FormanceTransaction tx, CancellationToken ct)
    {
        if (Down) return Task.FromResult(new FormancePostResult(false, false, null, "503 ledger unavailable"));
        return Task.FromResult(Transactions.TryAdd(tx.Reference, tx)
            ? new FormancePostResult(true, false, Transactions.Count.ToString(), null)
            : new FormancePostResult(false, true, null, null));
    }

    public Task<IReadOnlyList<FormanceBalance>> BalancesAsync(string prefix, CancellationToken ct)
    {
        var sums = new Dictionary<(string, string), BigInteger>();
        foreach (var p in Transactions.Values.SelectMany(t => t.Postings))
        {
            sums[(p.Source, p.Asset)] = sums.GetValueOrDefault((p.Source, p.Asset)) - p.Amount;
            sums[(p.Destination, p.Asset)] = sums.GetValueOrDefault((p.Destination, p.Asset)) + p.Amount;
        }
        return Task.FromResult<IReadOnlyList<FormanceBalance>>(sums.Where(kv => kv.Key.Item1.StartsWith(prefix, StringComparison.Ordinal))
            .Select(kv => new FormanceBalance(kv.Key.Item1, kv.Key.Item2, kv.Value)).ToList());
    }
}

public sealed class ProviderWebApplicationFactory : CustomWebApplicationFactory
{
    public const string PayKey = DiracoPayWebApplicationFactory.Key;
    public const string WebhookKey = "test-hyperswitch-response-hash-key";
    public readonly FakeHyperswitch Hyperswitch = new();
    public readonly FakeFormance Formance = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["DiracoPay:ServiceKey"] = PayKey,
            ["Banking:Hyperswitch:Enabled"] = "true",
            ["Banking:Hyperswitch:BaseUrl"] = "http://hyperswitch.test:8080",
            ["Banking:Hyperswitch:ApiKey"] = "snd_test_key",
            ["Banking:Hyperswitch:WebhookKey"] = WebhookKey,
            ["Banking:Formance:Enabled"] = "true",
        }));
        builder.ConfigureServices(services =>
        {
            services.AddSingleton<IHyperswitchClient>(Hyperswitch);
            services.AddSingleton<IFormanceLedgerClient>(Formance);
            // The test runs the copy itself, so it never races the background worker.
            foreach (var d in services.Where(d => d.ImplementationType?.Name == "LedgerMirrorWorker").ToList()) services.Remove(d);
        });
    }
}

/// <summary>
/// Card payments on payment links through the Hyperswitch switch (a stand-in with its API), refunds, signed webhooks, and the
/// copy of the ledger in Formance (a stand-in with its API). The real services are run against in docs/integrations.
/// </summary>
public class BankingProviderIntegrationTests : PlatformApiTestBase, IClassFixture<ProviderWebApplicationFactory>
{
    private const string Officer = "superadmin@diraco.com";
    private readonly ProviderWebApplicationFactory _f;

    public BankingProviderIntegrationTests(ProviderWebApplicationFactory factory) : base(factory) => _f = factory;

    private static string Key() => "test-" + Guid.NewGuid().ToString("N");

    private HttpClient Pay()
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Diraco-Pay-Key", ProviderWebApplicationFactory.PayKey);
        return client;
    }

    private static async Task<(HttpStatusCode Status, JsonNode? Json)> Call(Task<HttpResponseMessage> request)
    {
        var response = await request;
        var text = await response.Content.ReadAsStringAsync();
        return (response.StatusCode, string.IsNullOrEmpty(text) ? null : JsonNode.Parse(text));
    }

    private async Task<(HttpClient Owner, string Reference, string AedId)> Business(string name)
    {
        var owner = await As("alex@diraco.com");
        var r = await Post(owner, "/api/v1/banking/customers", new { type = "business", legalName = name, registrationNumber = "CR-" + Guid.NewGuid().ToString("N")[..6], currency = "AED" });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
        var reference = r.Json["reference"]!.GetValue<string>();
        var officer = await As(Officer);
        var cases = (await Get(officer, "/api/v1/banking/ops/cases?status=active&type=kyb&pageSize=100")).Json["items"]!.AsArray();
        var kyb = cases.First(c => c!["customerReference"]!.GetValue<string>() == reference)!;
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyb["id"]}/decide", new { outcome = "verified", note = "Checked in the sandbox." })).Status.Should().Be(HttpStatusCode.OK);
        var aed = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray().First()!;
        return (owner, reference, aed["id"]!.GetValue<string>());
    }

    private static async Task<string> Available(HttpClient owner, string reference, string accountId) =>
        (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray()
            .First(a => a!["id"]!.GetValue<string>() == accountId)!["balance"]!["available"]!.GetValue<string>();

    private async Task<string> Link(HttpClient owner, string reference, string aed, string amount, bool reusable = false)
    {
        var created = await Post(owner, $"/api/v1/banking/customers/{reference}/payment-links", new { accountId = aed, title = "Order " + amount, amount, reusable });
        created.Status.Should().Be(HttpStatusCode.Created, created.Body?.ToJsonString());
        return created.Json["code"]!.GetValue<string>();
    }

    private async Task<JsonNode> Sale(HttpClient owner, string reference, string receipt) =>
        (await Get(owner, $"/api/v1/banking/customers/{reference}/sales/payments?pageSize=100")).Json["items"]!.AsArray()
            .First(p => p!["reference"]!.GetValue<string>() == receipt)!;

    private Task<HttpResponseMessage> Hook(string body, string? signature)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/diraco-pay/webhooks/hyperswitch") { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        if (signature is not null) req.Headers.Add(HyperswitchWebhooks.SignatureHeader, signature);
        return Factory.CreateClient().SendAsync(req);
    }

    [Fact]
    public async Task A_card_payment_goes_through_hyperswitch_once_and_is_booked_only_when_it_succeeded()
    {
        var (owner, reference, aed) = await Business("Switch Card Shop LLC");
        var code = await Link(owner, reference, aed, "200");
        var before = _f.Hyperswitch.Payments.Count;
        var key = Key();
        var paid = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Huda Ali", idempotencyKey = key }));
        paid.Status.Should().Be(HttpStatusCode.Created, paid.Json?.ToJsonString());
        var providerRef = paid.Json!["providerReference"]!.GetValue<string>();
        providerRef.Should().MatchRegex("^dp_[0-9a-f]{32}$");
        _f.Hyperswitch.Payments[providerRef].Amount.Should().Be(20_000);
        _f.Hyperswitch.Payments[providerRef].Currency.Should().Be("AED");

        // A retry with the same key returns the receipt and never makes a second switch payment.
        var again = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Huda Ali", idempotencyKey = key }));
        again.Json!["reference"]!.GetValue<string>().Should().Be(paid.Json["reference"]!.GetValue<string>());
        _f.Hyperswitch.Payments.Count.Should().Be(before + 1);
        (await Available(owner, reference, aed)).Should().Be("197.00");
        var sale = await Sale(owner, reference, paid.Json["reference"]!.GetValue<string>());
        sale["provider"]!.GetValue<string>().Should().Be("hyperswitch");
        sale["providerStatus"]!.GetValue<string>().Should().Be("succeeded");

        // A declined card: nothing is booked and the link stays payable.
        var declineCode = await Link(owner, reference, aed, "50.13");
        var declined = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{declineCode}/pay", new { method = "card", payerName = "Huda Ali", idempotencyKey = Key() }));
        declined.Status.Should().Be(HttpStatusCode.Conflict);
        declined.Json!["error"]!["code"]!.GetValue<string>().Should().Be("PAYMENT_NOT_COMPLETED");
        declined.Json["error"]!["message"]!.GetValue<string>().Should().Contain("declined");
        (await Available(owner, reference, aed)).Should().Be("197.00");
        (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{declineCode}"))).Json!["status"]!.GetValue<string>().Should().Be("active");

        // Crypto doesn't touch the card switch.
        var calls = _f.Hyperswitch.PaymentCalls;
        var qr = await Link(owner, reference, aed, "40", reusable: true);
        (await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{qr}/pay", new { method = "crypto", payerName = "Omar", asset = "USDC", idempotencyKey = Key() })))
            .Status.Should().Be(HttpStatusCode.Created);
        _f.Hyperswitch.PaymentCalls.Should().Be(calls);
    }

    [Fact]
    public async Task A_card_sale_is_refunded_once_in_full_and_the_ledger_still_balances()
    {
        var (owner, reference, aed) = await Business("Switch Refund Bakery LLC");
        var code = await Link(owner, reference, aed, "100");
        var paid = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Sara", idempotencyKey = Key() }));
        paid.Status.Should().Be(HttpStatusCode.Created, paid.Json?.ToJsonString());
        var sale = await Sale(owner, reference, paid.Json!["reference"]!.GetValue<string>());
        var id = sale["id"]!.GetValue<string>();
        (await Available(owner, reference, aed)).Should().Be("98.50");

        var refundCalls = _f.Hyperswitch.RefundCalls;
        var refunded = await Post(owner, $"/api/v1/banking/customers/{reference}/sales/payments/{id}/refund", new { reason = "Order cancelled" });
        refunded.Status.Should().Be(HttpStatusCode.OK, refunded.Body?.ToJsonString());
        refunded.Json["refunded"]!.GetValue<string>().Should().Be("100.00");
        refunded.Json["refundReference"]!.GetValue<string>().Should().StartWith("RF-");
        refunded.Json["providerStatus"]!.GetValue<string>().Should().Be("refunded");
        _f.Hyperswitch.RefundCalls.Should().Be(refundCalls + 1);
        _f.Hyperswitch.Refunds.Values.Should().Contain(r => r.PaymentId == sale["providerReference"]!.GetValue<string>() && r.Amount == 10_000);
        (await Available(owner, reference, aed)).Should().Be("0.00");

        // A refunded sale no longer counts in the sales totals.
        var totals = (await Get(owner, $"/api/v1/banking/customers/{reference}/sales")).Json["totals"]!.AsArray();
        totals.Should().BeEmpty();

        var twice = await Post(owner, $"/api/v1/banking/customers/{reference}/sales/payments/{id}/refund", new { });
        twice.Status.Should().Be(HttpStatusCode.Conflict);
        twice.ErrorCode.Should().Be("ALREADY_REFUNDED");
        var activity = (await Get(owner, $"/api/v1/banking/customers/{reference}/activity?page=1&pageSize=5")).Json["items"]!.AsArray();
        activity[0]!["kind"]!.GetValue<string>().Should().Be("link_refund");

        // A refund needs the money on the account: spent money can't be refunded.
        var code2 = await Link(owner, reference, aed, "10");
        var paid2 = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code2}/pay", new { method = "crypto", payerName = "Ali", asset = "BTC", idempotencyKey = Key() }));
        var crypto = await Sale(owner, reference, paid2.Json!["reference"]!.GetValue<string>());
        var cryptoRefund = await Post(owner, $"/api/v1/banking/customers/{reference}/sales/payments/{crypto["id"]}/refund", new { });
        cryptoRefund.Status.Should().Be(HttpStatusCode.Conflict);
        cryptoRefund.ErrorCode.Should().Be("REFUND_NOT_AVAILABLE");

        var report = (await Post(await As(Officer), "/api/v1/banking/ops/ledger/reconcile")).Json;
        report["balanced"]!.GetValue<bool>().Should().BeTrue(report.ToJsonString());
    }

    [Fact]
    public async Task Hyperswitch_webhooks_need_the_signature_are_kept_once_and_update_the_sale()
    {
        var (owner, reference, aed) = await Business("Switch Webhook Store LLC");
        var code = await Link(owner, reference, aed, "75");
        var paid = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Mona", idempotencyKey = Key() }));
        var receipt = paid.Json!["reference"]!.GetValue<string>();
        var paymentId = paid.Json["providerReference"]!.GetValue<string>();
        var eventId = "evt_" + Guid.NewGuid().ToString("N");
        var body = $"{{\"merchant_id\":\"diraco_sandbox\",\"event_id\":\"{eventId}\",\"event_type\":\"payment_captured\",\"content\":{{\"type\":\"payment_details\",\"object\":{{\"payment_id\":\"{paymentId}\",\"status\":\"partially_captured\"}}}},\"timestamp\":\"2026-12-12T08:00:00Z\"}}";

        (await Call(Hook(body, null))).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Call(Hook(body, HyperswitchWebhooks.Sign("wrong-key", Encoding.UTF8.GetBytes(body))))).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Call(Hook(body + " ", HyperswitchWebhooks.Sign(ProviderWebApplicationFactory.WebhookKey, Encoding.UTF8.GetBytes(body))))).Status.Should().Be(HttpStatusCode.Unauthorized);

        var signature = HyperswitchWebhooks.Sign(ProviderWebApplicationFactory.WebhookKey, Encoding.UTF8.GetBytes(body));
        var ok = await Call(Hook(body, signature));
        ok.Status.Should().Be(HttpStatusCode.OK);
        ok.Json!["outcome"]!.GetValue<string>().Should().Be("matched");
        (await Call(Hook(body, signature))).Json!["outcome"]!.GetValue<string>().Should().Be("duplicate");
        (await Sale(owner, reference, receipt))["providerStatus"]!.GetValue<string>().Should().Be("partially_captured");

        // A payment DIRACO doesn't know is kept for operations, never booked.
        var unknown = $"{{\"event_id\":\"evt_{Guid.NewGuid():N}\",\"event_type\":\"payment_succeeded\",\"content\":{{\"type\":\"payment_details\",\"object\":{{\"payment_id\":\"pay_unknown\",\"status\":\"succeeded\"}}}}}}";
        (await Call(Hook(unknown, HyperswitchWebhooks.Sign(ProviderWebApplicationFactory.WebhookKey, Encoding.UTF8.GetBytes(unknown))))).Json!["outcome"]!
            .GetValue<string>().Should().Be("unmatched");
        var events = (await Get(await As(Officer), "/api/v1/banking/ops/provider-events?outcome=unmatched")).Json.AsArray();
        events.Should().Contain(e => e!["objectId"]!.GetValue<string>() == "pay_unknown");
        (await Get(owner, "/api/v1/banking/ops/provider-events")).Status.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Every_ledger_transaction_is_copied_to_formance_once_and_the_balances_match()
    {
        var (owner, reference, aed) = await Business("Mirror Trading LLC");
        var code = await Link(owner, reference, aed, "320", reusable: true);
        for (var i = 0; i < 2; i++)
            (await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = i == 0 ? "card" : "crypto", payerName = "Payer " + i, asset = "ETH", idempotencyKey = Key() })))
                .Status.Should().Be(HttpStatusCode.Created);

        // Formance down: the copy fails, is kept as failed, and DIRACO's ledger is not affected.
        _f.Formance.Down = true;
        using (var scope = Factory.Services.CreateScope())
            (await scope.ServiceProvider.GetRequiredService<BankLedgerMirror>().RunOnceAsync(CancellationToken.None)).Should().Be(0);
        var officer = await As(Officer);
        var down = (await Get(officer, "/api/v1/banking/ops/ledger/mirror")).Json;
        down["failed"]!.GetValue<int>().Should().BeGreaterThan(0);
        down["lastError"]!.GetValue<string>().Should().Contain("503");

        // Back up: failed copies wait for their retry time; a fresh run after it sends everything.
        _f.Formance.Down = false;
        using (var scope = Factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ArabicDiraco.Application.Interfaces.IApplicationDbContext>();
            foreach (var e in db.BankLedgerExports.Where(e => e.Status == "failed")) e.NextAttemptAtUtc = DateTime.UtcNow.AddSeconds(-1);
            await db.SaveChangesAsync(CancellationToken.None);
            var mirror = scope.ServiceProvider.GetRequiredService<BankLedgerMirror>();
            while (await mirror.RunOnceAsync(CancellationToken.None) > 0) { }
            (await mirror.RunOnceAsync(CancellationToken.None)).Should().Be(0);
        }
        var status = (await Get(officer, "/api/v1/banking/ops/ledger/mirror")).Json;
        status["enabled"]!.GetValue<bool>().Should().BeTrue();
        status["failed"]!.GetValue<int>().Should().Be(0);
        status["waiting"]!.GetValue<int>().Should().Be(0);
        status["matches"]!.GetValue<bool>().Should().BeTrue(status.ToJsonString());
        status["accountsCompared"]!.GetValue<int>().Should().BeGreaterThan(2);
        _f.Formance.Ensured.Should().BeGreaterThan(0);

        // Each copy carries DIRACO's reference and kind.
        var tx = _f.Formance.Transactions.Values.First(t => t.Metadata["kind"] == "link_payment");
        tx.Reference.Should().StartWith("TX-");
        tx.Metadata.Keys.Should().BeEquivalentTo("diraco_id", "kind");
        tx.Postings.Should().OnlyContain(p => p.Source.StartsWith("diraco:") && p.Destination.StartsWith("diraco:"));

        // Someone changing the copy is found.
        var victim = _f.Formance.Transactions.Keys.First();
        var original = _f.Formance.Transactions[victim];
        _f.Formance.Transactions[victim] = original with { Postings = original.Postings.Select(p => p with { Amount = p.Amount + 1 }).ToList() };
        var tampered = (await Get(officer, "/api/v1/banking/ops/ledger/mirror")).Json;
        tampered["matches"]!.GetValue<bool>().Should().BeFalse();
        tampered["mismatches"]!.AsArray().Should().NotBeEmpty();
        _f.Formance.Transactions[victim] = original;

        (await Get(owner, "/api/v1/banking/ops/ledger/mirror")).Status.Should().Be(HttpStatusCode.Forbidden);
    }
}
