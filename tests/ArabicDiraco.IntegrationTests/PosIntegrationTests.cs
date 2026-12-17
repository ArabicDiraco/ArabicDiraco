using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using ArabicDiraco.Application.Banking;
using ArabicDiraco.Application.Diro;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>The API with the sandbox test acquirer switched on (its event secret set) and a clock the test controls.</summary>
public sealed class PosWebApplicationFactory : CustomWebApplicationFactory
{
    public const string SandboxSecret = "test-pos-sandbox-secret-0123456789abcdef";
    public readonly ManualTime Time = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Pos:SandboxWebhookSecret"] = SandboxSecret,
            ["Banking:SecurityWorker"] = "false",
        }));
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<BankSecurityClock>();
            services.AddSingleton(new BankSecurityClock(Time));
        });
    }
}

public sealed class PosIntegrationTests : PlatformApiTestBase, IClassFixture<PosWebApplicationFactory>
{
    private const string Officer = "superadmin@diraco.com";
    private readonly PosWebApplicationFactory _pos;

    public PosIntegrationTests(PosWebApplicationFactory factory) : base(factory) => _pos = factory;

    private static string Key() => "test-" + Guid.NewGuid().ToString("N");
    private static decimal Amount(JsonNode? n) => decimal.Parse(n!.GetValue<string>(), NumberStyles.Number, CultureInfo.InvariantCulture);

    private sealed class Shop
    {
        public required HttpClient Owner { get; init; }
        public required string Reference { get; init; }
        public required string AccountId { get; init; }
        public required string Location { get; init; }
        public required string Cashier { get; init; }
        public required string Supervisor { get; init; }
        public required string Manager { get; init; }
        public required string Device { get; init; }
        public required string Counter { get; init; }
        public required string Product { get; init; }
        public required string Shift { get; init; }
        public string Url(string path) => $"/api/v1/banking/customers/{Reference}/pos{path}";
    }

    private async Task<string> Created(HttpClient c, string url, object body)
    {
        var r = await Post(c, url, body);
        r.Status.Should().BeOneOf(new[] { HttpStatusCode.OK, HttpStatusCode.Created }, r.Body?.ToJsonString());
        return r.Json["id"]!.GetValue<string>();
    }

    /// <summary>An approved business with an AED account, a shop in Dubai, three staff, a Tap to Pay iPhone, a counter till, a product in stock and an open shift.</summary>
    private async Task<Shop> NewShop()
    {
        var owner = await As("alex@diraco.com");
        var r = await Post(owner, "/api/v1/banking/customers", new { type = "business", legalName = "Souk Test " + Guid.NewGuid().ToString("N")[..5], registrationNumber = "CR-" + Guid.NewGuid().ToString("N")[..6], currency = "AED" });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
        var reference = r.Json["reference"]!.GetValue<string>();
        var officer = await As(Officer);
        var cases = (await Get(officer, "/api/v1/banking/ops/cases?status=active&type=kyb&pageSize=100")).Json["items"]!.AsArray();
        var kyb = cases.First(x => x!["customerReference"]!.GetValue<string>() == reference)!;
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyb["id"]}/decide", new { outcome = "verified", note = "Checked in the sandbox." })).Status.Should().Be(HttpStatusCode.OK);
        var accounts = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray();
        var aed = accounts.FirstOrDefault(a => a!["currency"]!.GetValue<string>() == "AED")?["id"]!.GetValue<string>()
            ?? await Created(owner, $"/api/v1/banking/customers/{reference}/accounts", new { currency = "AED", name = "AED" });

        string U(string p) => $"/api/v1/banking/customers/{reference}/pos{p}";
        var location = await Created(owner, U("/locations"), new { name = "Deira", address = "Al Rigga Rd", emirate = "dubai" });
        var cashier = await Created(owner, U("/staff"), new { name = "Sara", role = "cashier", pin = "1111" });
        var supervisor = await Created(owner, U("/staff"), new { name = "Omar", role = "supervisor", pin = "2222" });
        var manager = await Created(owner, U("/staff"), new { name = "Huda", role = "manager", pin = "3333" });
        var device = await Created(owner, U("/devices"), new { locationId = location, name = "iPhone 1", kind = "iphone_tap", provider = "sandbox" });
        var counter = await Created(owner, U("/devices"), new { locationId = location, name = "Till", kind = "counter" });
        var product = await Created(owner, U("/products"), new { sku = "TEA-1", barcode = "6291234567890", name = "Karak tea", category = "Drinks", price = "10.50", vatRate = "standard", trackStock = true });
        (await Post(owner, U("/stock"), new { productId = product, locationId = location, reason = "receive", quantity = 20 })).Status.Should().Be(HttpStatusCode.OK);
        var shift = await Created(owner, U("/shifts"), new { deviceId = device, staffId = cashier, pin = "1111", openingFloat = "200" });
        return new Shop
        {
            Owner = owner, Reference = reference, AccountId = aed, Location = location, Cashier = cashier, Supervisor = supervisor, Manager = manager,
            Device = device, Counter = counter, Product = product, Shift = shift
        };
    }

    private async Task<decimal> Balance(Shop s) =>
        Amount((await Get(s.Owner, $"/api/v1/banking/customers/{s.Reference}/accounts")).Json.AsArray()
            .First(a => a!["id"]!.GetValue<string>() == s.AccountId)!["balance"]!["available"]);

    private async Task<JsonNode> Order(Shop s, int teas = 2, object? extra = null)
    {
        var lines = new List<object> { new { productId = s.Product, quantity = teas } };
        if (extra is not null) lines.Add(extra);
        var r = await Post(s.Owner, s.Url("/orders"), new { shiftId = s.Shift, lines, idempotencyKey = Key() });
        r.Status.Should().BeOneOf(new[] { HttpStatusCode.OK, HttpStatusCode.Created }, r.Body?.ToJsonString());
        return r.Json;
    }

    private async Task<Reply> Event(object body, string? secret = PosWebApplicationFactory.SandboxSecret)
    {
        var json = System.Text.Json.JsonSerializer.Serialize(body);
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/pos/providers/sandbox/events") { Content = new StringContent(json, Encoding.UTF8, "application/json") };
        if (secret is not null) request.Headers.Add("Diro-Signature", DiroSignatures.HeaderValue(secret, _pos.Time.GetUtcNow().ToUnixTimeSeconds(), json));
        var res = await Factory.CreateClient().SendAsync(request);
        var text = await res.Content.ReadAsStringAsync();
        return new Reply(res.StatusCode, string.IsNullOrWhiteSpace(text) ? null : JsonNode.Parse(text), res);
    }

    private static string Outcome(Reply r)
    {
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        return r.Json["outcome"]!.GetValue<string>();
    }

    private async Task<JsonNode> PayByCard(Shop s, JsonNode order)
    {
        var r = await Post(s.Owner, s.Url($"/orders/{order["id"]}/payments"), new { method = "card", deviceId = s.Device, idempotencyKey = Key() });
        r.Status.Should().BeOneOf(new[] { HttpStatusCode.OK, HttpStatusCode.Created }, r.Body?.ToJsonString());
        return r.Json["payments"]!.AsArray().Last()!;
    }

    private async Task<JsonNode> Captured(Shop s, JsonNode order, JsonNode payment)
    {
        Outcome(await Event(new
        {
            eventId = "evt_" + Guid.NewGuid().ToString("N"), type = "payment.captured", sessionId = payment["sessionId"]!.GetValue<string>(),
            providerReference = "psp_" + Guid.NewGuid().ToString("N")[..10], brand = "visa", last4 = "4242", wallet = "apple_pay", authCode = "A1B2C3",
            amountMinor = (long)(Amount(payment["amount"]) * 100)
        })).Should().Be("processed");
        return (await Get(s.Owner, s.Url($"/orders/{order["id"]}"))).Json;
    }

    [Fact]
    public async Task A_card_sale_is_paid_only_by_the_providers_signed_result_and_reaches_the_account_only_when_paid_out()
    {
        var s = await NewShop();
        var order = await Order(s, 2, new { name = "Gift wrap", price = "5", vatRate = "standard", quantity = 1 });
        Amount(order["total"]).Should().Be(26.00m);
        Amount(order["vat"]).Should().Be(1.24m); // 5/105 of 21.00 = 1.00 and of 5.00 = 0.24

        var payment = await PayByCard(s, order);
        payment["status"]!.GetValue<string>().Should().Be("pending");
        payment["test"]!.GetValue<bool>().Should().BeTrue();
        payment["clientData"]!["notice"]!.GetValue<string>().Should().Contain("TEST");
        (await Get(s.Owner, s.Url($"/orders/{order["id"]}"))).Json["status"]!.GetValue<string>().Should().Be("open");

        // A forged or unsigned result changes nothing.
        var forged = new { eventId = "evt_forged_1", type = "payment.captured", sessionId = payment["sessionId"]!.GetValue<string>(), last4 = "4242", amountMinor = 2600 };
        (await Event(forged, secret: "not-the-secret-0123456789abcdef0123")).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Event(forged, secret: null)).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Get(s.Owner, s.Url($"/orders/{order["id"]}"))).Json["status"]!.GetValue<string>().Should().Be("open");

        // A signed event with another amount is rejected.
        Outcome(await Event(new { eventId = "evt_" + Guid.NewGuid().ToString("N"), type = "payment.captured", sessionId = payment["sessionId"]!.GetValue<string>(), last4 = "4242", amountMinor = 1 }))
            .Should().Be("rejected");

        var before = await Balance(s);
        var paid = await Captured(s, order, payment);
        paid["status"]!.GetValue<string>().Should().Be("paid");
        paid["payments"]![0]!["cardLast4"]!.GetValue<string>().Should().Be("4242");
        paid["payments"]![0]!["wallet"]!.GetValue<string>().Should().Be("apple_pay");
        var stock = (await Get(s.Owner, s.Url("/products?search=TEA"))).Json.AsArray()[0]!["stock"]![s.Location]!.GetValue<long>();
        stock.Should().Be(18);

        // Captured is not settled: nothing on the account yet.
        (await Balance(s)).Should().Be(before);
        var daily = (await Get(s.Owner, s.Url("/reports/daily"))).Json;
        Amount(daily["cardCapturedNotSettled"]).Should().Be(26.00m);
        daily["includesTest"]!.GetValue<bool>().Should().BeTrue();
        var receipt = (await Get(s.Owner, s.Url($"/orders/{order["id"]}/receipt"))).Json;
        receipt["header"]!.GetValue<string>().Should().Contain("TEST");

        // The payout: 26.00 gross, 0.65 fee → 25.35 to the account.
        var payoutId = "po_" + Guid.NewGuid().ToString("N")[..10];
        var payout = new
        {
            eventId = "evt_" + Guid.NewGuid().ToString("N"), type = "settlement.paid", payoutId, currency = "AED",
            payments = new[] { new { paymentReference = payment["reference"]!.GetValue<string>(), grossMinor = 2600L, feeMinor = 65L } }
        };
        Outcome(await Event(payout)).Should().Be("processed");
        Outcome(await Event(payout)).Should().Be("duplicate");
        Outcome(await Event(new { payout.type, payout.payoutId, payout.currency, payout.payments, eventId = "evt_" + Guid.NewGuid().ToString("N") })).Should().Be("rejected");
        (await Balance(s)).Should().Be(before + 25.35m);

        var settlements = (await Get(s.Owner, s.Url("/settlements"))).Json.AsArray();
        settlements.Should().ContainSingle();
        Amount(settlements[0]!["net"]).Should().Be(25.35m);
        var rec = (await Get(s.Owner, s.Url("/reconciliation"))).Json;
        rec["balanced"]!.GetValue<bool>().Should().BeTrue(rec.ToJsonString());
        rec["capturedNotSettled"]!.GetValue<int>().Should().Be(0);
        Amount(rec["ledgerCredited"]).Should().Be(25.35m);
    }

    [Fact]
    public async Task A_declined_card_leaves_the_order_open_and_a_counter_till_takes_no_cards()
    {
        var s = await NewShop();
        var order = await Order(s, 1);
        var payment = await PayByCard(s, order);
        // One waiting card payment per order.
        (await Post(s.Owner, s.Url($"/orders/{order["id"]}/payments"), new { method = "card", deviceId = s.Device, idempotencyKey = Key() })).Status.Should().Be(HttpStatusCode.Conflict);
        Outcome(await Event(new { eventId = "evt_" + Guid.NewGuid().ToString("N"), type = "payment.declined", sessionId = payment["sessionId"]!.GetValue<string>(), declineReason = "Insufficient funds" }))
            .Should().Be("processed");
        var o = (await Get(s.Owner, s.Url($"/orders/{order["id"]}"))).Json;
        o["status"]!.GetValue<string>().Should().Be("open");
        o["payments"]![0]!["status"]!.GetValue<string>().Should().Be("declined");
        // A late capture for a declined session is refused.
        Outcome(await Event(new { eventId = "evt_" + Guid.NewGuid().ToString("N"), type = "payment.captured", sessionId = payment["sessionId"]!.GetValue<string>(), last4 = "4242" }))
            .Should().Be("rejected");

        (await Post(s.Owner, s.Url($"/orders/{order["id"]}/payments"), new { method = "card", deviceId = s.Counter, idempotencyKey = Key() })).Status.Should().Be(HttpStatusCode.Conflict);
        (await Post(s.Owner, s.Url($"/orders/{order["id"]}/void"))).Json["status"]!.GetValue<string>().Should().Be("void");
    }

    [Fact]
    public async Task Cash_gives_change_refunds_need_a_supervisor_pin_and_the_drawer_adds_up()
    {
        var s = await NewShop();
        var order = await Order(s, 3); // 31.50
        var pay = await Post(s.Owner, s.Url($"/orders/{order["id"]}/payments"), new { method = "cash", cashTendered = "50", idempotencyKey = Key() });
        pay.Status.Should().BeOneOf(new[] { HttpStatusCode.OK, HttpStatusCode.Created }, pay.Body?.ToJsonString());
        pay.Json["status"]!.GetValue<string>().Should().Be("paid");
        Amount(pay.Json["payments"]![0]!["change"]).Should().Be(18.50m);
        var paymentId = pay.Json["payments"]![0]!["id"]!.GetValue<string>();
        var lineId = pay.Json["lines"]![0]!["id"]!.GetValue<string>();

        object Refund(string? staff, string pin) => new
        {
            paymentId, shiftId = s.Shift, lines = new[] { new { lineId, quantity = 1 } }, reason = "Spilled", idempotencyKey = Key(),
            approval = new { staffId = staff, pin }
        };
        (await Post(s.Owner, s.Url($"/orders/{order["id"]}/refunds"), Refund(s.Cashier, "1111"))).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Post(s.Owner, s.Url($"/orders/{order["id"]}/refunds"), Refund(s.Supervisor, "9999"))).Status.Should().Be(HttpStatusCode.Forbidden);
        var refund = await Post(s.Owner, s.Url($"/orders/{order["id"]}/refunds"), Refund(s.Supervisor, "2222"));
        refund.Status.Should().BeOneOf(new[] { HttpStatusCode.OK, HttpStatusCode.Created }, refund.Body?.ToJsonString());
        refund.Json["status"]!.GetValue<string>().Should().Be("partially_refunded");
        Amount(refund.Json["refunded"]).Should().Be(10.50m);
        (await Get(s.Owner, s.Url("/products?search=TEA"))).Json.AsArray()[0]!["stock"]![s.Location]!.GetValue<long>().Should().Be(18);

        // Float 200 + 31.50 − 10.50 = 221.00 expected; 220 counted.
        var close = await Post(s.Owner, s.Url($"/shifts/{s.Shift}/close"), new { countedCash = "220", staffId = s.Cashier, pin = "1111" });
        close.Status.Should().Be(HttpStatusCode.OK, close.Body?.ToJsonString());
        Amount(close.Json["expectedCash"]).Should().Be(221.00m);
        Amount(close.Json["difference"]).Should().Be(-1.00m);
    }

    [Fact]
    public async Task Five_wrong_pins_lock_the_staff_member_even_though_each_request_fails()
    {
        var s = await NewShop();
        for (var i = 0; i < 5; i++)
            (await Post(s.Owner, s.Url($"/shifts/{s.Shift}/close"), new { countedCash = "200", staffId = s.Cashier, pin = "0000" })).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Post(s.Owner, s.Url($"/shifts/{s.Shift}/close"), new { countedCash = "200", staffId = s.Cashier, pin = "1111" })).Status.Should().Be((HttpStatusCode)423);
        _pos.Time.Advance(TimeSpan.FromMinutes(16));
        (await Post(s.Owner, s.Url($"/shifts/{s.Shift}/close"), new { countedCash = "200", staffId = s.Cashier, pin = "1111" })).Status.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task A_big_discount_needs_a_supervisor_and_a_big_card_refund_a_manager_and_the_providers_result()
    {
        var s = await NewShop();
        var lines = new[] { new { name = "Abaya", price = "1500", vatRate = "standard", quantity = 1 } };
        (await Post(s.Owner, s.Url("/orders"), new { shiftId = s.Shift, lines, discountPercent = 20m, idempotencyKey = Key() })).Status.Should().Be(HttpStatusCode.Forbidden);
        var ok = await Post(s.Owner, s.Url("/orders"), new { shiftId = s.Shift, lines, discountPercent = 20m, idempotencyKey = Key(), approval = new { staffId = s.Supervisor, pin = "2222" } });
        ok.Status.Should().BeOneOf(new[] { HttpStatusCode.OK, HttpStatusCode.Created }, ok.Body?.ToJsonString());
        Amount(ok.Json["total"]).Should().Be(1200.00m);

        var payment = await PayByCard(s, ok.Json);
        var paid = await Captured(s, ok.Json, payment);
        var paymentId = paid["payments"]![0]!["id"]!.GetValue<string>();

        object Refund(string staff, string pin, string amount) => new { paymentId, amount, reason = "Wrong size", idempotencyKey = Key(), approval = new { staffId = staff, pin } };
        (await Post(s.Owner, s.Url($"/orders/{ok.Json["id"]}/refunds"), Refund(s.Supervisor, "2222", "1200"))).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Post(s.Owner, s.Url($"/orders/{ok.Json["id"]}/refunds"), Refund(s.Manager, "3333", "1200.01"))).Status.Should().Be(HttpStatusCode.BadRequest);
        var refund = await Post(s.Owner, s.Url($"/orders/{ok.Json["id"]}/refunds"), Refund(s.Manager, "3333", "1200"));
        refund.Status.Should().BeOneOf(new[] { HttpStatusCode.OK, HttpStatusCode.Created }, refund.Body?.ToJsonString());
        var pending = refund.Json["refunds"]![0]!;
        pending["status"]!.GetValue<string>().Should().Be("pending");
        refund.Json["status"]!.GetValue<string>().Should().Be("paid");
        // Nothing more can be refunded while the first is under way.
        (await Post(s.Owner, s.Url($"/orders/{ok.Json["id"]}/refunds"), Refund(s.Manager, "3333", "1"))).Status.Should().Be(HttpStatusCode.BadRequest);

        Outcome(await Event(new { eventId = "evt_" + Guid.NewGuid().ToString("N"), type = "refund.succeeded", refundReference = pending["reference"]!.GetValue<string>() }))
            .Should().Be("processed");
        var done = (await Get(s.Owner, s.Url($"/orders/{ok.Json["id"]}"))).Json;
        done["status"]!.GetValue<string>().Should().Be("refunded");
        done["refunds"]![0]!["status"]!.GetValue<string>().Should().Be("succeeded");
    }

    [Fact]
    public async Task Outsiders_cannot_see_or_sell_in_someone_elses_pos()
    {
        var s = await NewShop();
        var outsider = await As("listener@diraco.com");
        (await Get(outsider, s.Url("/orders"))).Status.Should().Be(HttpStatusCode.NotFound);
        (await Post(outsider, s.Url("/orders"), new { shiftId = s.Shift, lines = new[] { new { productId = s.Product, quantity = 1 } }, idempotencyKey = Key() }))
            .Status.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task The_pos_audit_trail_stock_and_cash_movements_are_append_only_in_the_database()
    {
        var s = await NewShop();
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        if (!db.Database.IsNpgsql()) return;
        var shift = Guid.Parse(s.Shift);
        var evt = await db.PosEvents.AsNoTracking().OrderByDescending(e => e.AtUtc).FirstAsync();
        var cash = await db.PosCashMovements.AsNoTracking().FirstAsync(c => c.ShiftId == shift);
        var stock = await db.PosStockMovements.AsNoTracking().FirstAsync(m => m.ProductId == Guid.Parse(s.Product));

        async Task Refused(string sql, params object[] args)
        {
            var act = () => db.Database.ExecuteSqlRawAsync(sql, args);
            (await act.Should().ThrowAsync<Exception>()).Which.ToString().Should().ContainEquivalentOf("append-only", sql);
        }
        await Refused("UPDATE \"PosEvents\" SET \"Type\" = 'x' WHERE \"Id\" = {0}", evt.Id);
        await Refused("DELETE FROM \"PosCashMovements\" WHERE \"Id\" = {0}", cash.Id);
        await Refused("UPDATE \"PosStockMovements\" SET \"Change\" = 999 WHERE \"Id\" = {0}", stock.Id);
        await Refused("TRUNCATE \"PosSettlementLines\"");
    }
}
