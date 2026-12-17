using System.Globalization;
using System.Net;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using ArabicDiraco.Application.Banking;
using ArabicDiraco.Infrastructure.Persistence;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>The API with the billing clock under the test's control and the background workers off (tests run billing by hand).</summary>
public sealed class BillingWebApplicationFactory : CustomWebApplicationFactory
{
    public readonly ManualTime Time = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Banking:SecurityWorker"] = "false",
            ["Banking:BillingWorker"] = "false",
        }));
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<BankSecurityClock>();
            services.AddSingleton(new BankSecurityClock(Time));
        });
    }
}

public sealed class BillingIntegrationTests : PlatformApiTestBase, IClassFixture<BillingWebApplicationFactory>
{
    private const string Officer = "superadmin@diraco.com";
    private readonly BillingWebApplicationFactory _billing;

    public BillingIntegrationTests(BillingWebApplicationFactory factory) : base(factory) => _billing = factory;

    private static string Key() => "test-" + Guid.NewGuid().ToString("N");
    private static decimal Amount(JsonNode? n) => decimal.Parse(n!.GetValue<string>(), NumberStyles.Number, CultureInfo.InvariantCulture);

    private sealed record Customer(HttpClient Owner, string Reference, string AccountId, string AccountNumber)
    {
        public string Url(string path = "") => $"/api/v1/banking/customers/{Reference}/billing{path}";
    }

    private async Task<Customer> NewBusiness(string name)
    {
        var owner = await As("alex@diraco.com");
        var r = await Post(owner, "/api/v1/banking/customers", new { type = "business", legalName = name + " " + Guid.NewGuid().ToString("N")[..4], registrationNumber = "CR-" + Guid.NewGuid().ToString("N")[..6], currency = "AED" });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
        var reference = r.Json["reference"]!.GetValue<string>();
        var officer = await As(Officer);
        var cases = (await Get(officer, "/api/v1/banking/ops/cases?status=active&type=kyb&pageSize=100")).Json["items"]!.AsArray();
        var kyb = cases.First(x => x!["customerReference"]!.GetValue<string>() == reference)!;
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyb["id"]}/decide", new { outcome = "verified", note = "Checked in the sandbox." })).Status.Should().Be(HttpStatusCode.OK);
        var aed = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray().FirstOrDefault(a => a!["currency"]!.GetValue<string>() == "AED");
        if (aed is null)
        {
            var opened = await Post(owner, $"/api/v1/banking/customers/{reference}/accounts", new { currency = "AED", name = "AED" });
            opened.Status.Should().Be(HttpStatusCode.Created, opened.Body?.ToJsonString());
            aed = opened.Json;
        }
        return new Customer(owner, reference, aed["id"]!.GetValue<string>(), aed["number"]!.GetValue<string>());
    }

    private async Task Fund(Customer c, string amount) =>
        (await Post(await As(Officer), "/api/v1/banking/ops/sandbox/fund", new { accountNumber = c.AccountNumber, amount, idempotencyKey = Key() }))
            .Status.Should().Be(HttpStatusCode.Created);

    private async Task<decimal> Balance(Customer c) =>
        Amount((await Get(c.Owner, $"/api/v1/banking/customers/{c.Reference}/accounts")).Json.AsArray()
            .First(a => a!["id"]!.GetValue<string>() == c.AccountId)!["balance"]!["available"]);

    private async Task<JsonNode> Choose(Customer c, string plan, string path = "/subscription")
    {
        var quote = await Get(c.Owner, c.Url($"/quote?plan={plan}"));
        quote.Status.Should().Be(HttpStatusCode.OK, quote.Body?.ToJsonString());
        var version = quote.Json["plan"]!["pricingVersion"]!.GetValue<int>();
        var r = await Post(c.Owner, c.Url(path), new { planKey = plan, pricingVersion = version, acceptTerms = true, acceptAutomaticCollection = true });
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        return r.Json;
    }

    private async Task<JsonNode> Run()
    {
        var r = await Post(await As(Officer), "/api/v1/banking/ops/billing/run");
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        return r.Json;
    }

    /// <summary>Moves the clock to the subscription's next billing date (Gulf time, mid-morning).</summary>
    private async Task ToNextBilling(Customer c)
    {
        var next = DateOnly.Parse((await Get(c.Owner, c.Url())).Json["subscription"]!["nextBillingDate"]!.GetValue<string>(), CultureInfo.InvariantCulture);
        var target = new DateTimeOffset(next.ToDateTime(new TimeOnly(10, 0)), TimeSpan.FromHours(4));
        var now = _billing.Time.GetUtcNow();
        if (target > now) _billing.Time.Advance(target - now);
    }

    [Fact]
    public async Task The_monthly_fee_is_disclosed_agreed_and_taken_once_on_the_billing_date()
    {
        var c = await NewBusiness("Fee Paying LLC");
        var plans = (await Get(c.Owner, c.Url("/plans"))).Json.AsArray();
        plans.Select(p => p!["key"]!.GetValue<string>()).Should().Contain(new[] { "freelancer", "business-basic", "business-pro" }).And.NotContain("private-basic");
        var quote = (await Get(c.Owner, c.Url("/quote?plan=business-basic"))).Json;
        Amount(quote["monthlyFee"]).Should().Be(49m);
        quote["firstBillingDate"]!.GetValue<string>().Should().NotBeNullOrEmpty();
        quote["plan"]!["disclosures"]!["taxes"]!.GetValue<string>().Should().Contain("VAT");
        quote["plan"]!["features"]!.AsArray().Select(f => f!["key"]!.GetValue<string>()).Should().Contain("pos");

        // No consent, or an old price: refused.
        (await Post(c.Owner, c.Url("/subscription"), new { planKey = "business-basic", pricingVersion = 1, acceptTerms = true })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(c.Owner, c.Url("/subscription"), new { planKey = "business-basic", pricingVersion = 99, acceptTerms = true, acceptAutomaticCollection = true }))
            .Status.Should().Be(HttpStatusCode.Conflict);

        var chosen = await Choose(c, "business-basic");
        chosen["subscription"]!["status"]!.GetValue<string>().Should().Be("active");
        await Fund(c, "100");

        // Nothing before the billing date.
        (await Run())["invoiced"]!.GetValue<int>().Should().Be(0);
        await ToNextBilling(c);
        var run = await Run();
        run["collected"]!.GetValue<int>().Should().BeGreaterThan(0);
        (await Balance(c)).Should().Be(51m);
        // Running again bills nothing twice.
        await Run();
        (await Balance(c)).Should().Be(51m);

        var overview = (await Get(c.Owner, c.Url())).Json;
        var invoice = overview["invoices"]!.AsArray().Single()!;
        invoice["status"]!.GetValue<string>().Should().Be("paid");
        invoice["planName"]!.GetValue<string>().Should().Be("Business Basic");
        Amount(invoice["amount"]).Should().Be(49m);
        var doc = await c.Owner.GetAsync(c.Url($"/invoices/{invoice["id"]}/document"));
        doc.StatusCode.Should().Be(HttpStatusCode.OK);
        (await doc.Content.ReadAsStringAsync()).Should().Contain("Business Basic").And.Contain("49.00");
        var notes = (await Get(c.Owner, $"/api/v1/banking/customers/{c.Reference}/notifications")).Body?.ToJsonString() ?? string.Empty;
        notes.Should().Contain("Monthly fee paid");
    }

    [Fact]
    public async Task A_fee_the_balance_cannot_cover_fails_without_going_negative_is_retried_then_overdue_and_can_be_paid_by_hand()
    {
        var c = await NewBusiness("Short Of Funds LLC");
        await Choose(c, "business-pro");
        await Fund(c, "10");
        await ToNextBilling(c);
        await Run();
        (await Balance(c)).Should().Be(10m);
        var invoice = (await Get(c.Owner, c.Url())).Json["invoices"]![0]!;
        invoice["status"]!.GetValue<string>().Should().Be("failed");
        invoice["nextAttemptAtUtc"].Should().NotBeNull();

        // Retries on days 1, 3 and 7, then overdue: never more automatic tries.
        _billing.Time.Advance(TimeSpan.FromDays(8));
        for (var i = 0; i < 4; i++) await Run();
        var overdue = (await Get(c.Owner, c.Url())).Json;
        overdue["invoices"]![0]!["status"]!.GetValue<string>().Should().Be("overdue");
        overdue["invoices"]![0]!["attempts"]!.GetValue<int>().Should().Be(4);
        Amount(overdue["amountDue"]).Should().Be(99m);
        (await Balance(c)).Should().Be(10m);

        var id = overdue["invoices"]![0]!["id"]!.GetValue<string>();
        (await Post(c.Owner, c.Url($"/invoices/{id}/pay"))).Status.Should().Be(HttpStatusCode.Conflict);
        await Fund(c, "100");
        var paid = await Post(c.Owner, c.Url($"/invoices/{id}/pay"));
        paid.Json["status"]!.GetValue<string>().Should().Be("paid");
        (await Balance(c)).Should().Be(11m);
    }

    [Fact]
    public async Task A_plan_change_starts_at_the_next_billing_date_and_a_month_is_never_charged_twice()
    {
        var c = await NewBusiness("Upgrading LLC");
        await Choose(c, "business-basic");
        await Fund(c, "500");
        var changed = await Choose(c, "business-pro", "/subscription/change");
        changed["subscription"]!["pendingPlan"]!.GetValue<string>().Should().Be("Business Pro");
        changed["subscription"]!["pendingFrom"]!.GetValue<string>().Should().Be(changed["subscription"]!["nextBillingDate"]!.GetValue<string>());
        Amount(changed["subscription"]!["monthlyFee"]).Should().Be(49m);

        await ToNextBilling(c);
        await Run();
        var o = (await Get(c.Owner, c.Url())).Json;
        o["invoices"]!.AsArray().Should().ContainSingle();
        Amount(o["invoices"]![0]!["amount"]).Should().Be(99m);
        o["subscription"]!["plan"]!["key"]!.GetValue<string>().Should().Be("business-pro");
        (await Balance(c)).Should().Be(401m);
    }

    [Fact]
    public async Task Staff_reprice_waive_and_discount_with_an_audit_trail_and_customers_keep_the_price_they_agreed()
    {
        var c = await NewBusiness("Repriced LLC");
        await Choose(c, "freelancer");
        await Fund(c, "200");
        var officer = await As(Officer);
        var plan = (await Get(officer, "/api/v1/banking/ops/billing/plans")).Json.AsArray().First(p => p!["key"]!.GetValue<string>() == "freelancer")!;
        (await Put(officer, $"/api/v1/banking/ops/billing/plans/{plan["id"]}", new { monthlyFee = "40" })).Status.Should().Be(HttpStatusCode.BadRequest); // no reason
        var repriced = await Put(officer, $"/api/v1/banking/ops/billing/plans/{plan["id"]}", new { monthlyFee = "40", reason = "New price list 2027" });
        repriced.Status.Should().Be(HttpStatusCode.OK, repriced.Body?.ToJsonString());
        repriced.Json["pricingVersion"]!.GetValue<int>().Should().Be(plan["pricingVersion"]!.GetValue<int>() + 1);
        (await Get(officer, $"/api/v1/banking/ops/billing/plans/{plan["id"]}/history")).Json.AsArray().Count.Should().BeGreaterThan(1);

        // The existing customer still pays the 35.00 they agreed to.
        await ToNextBilling(c);
        await Run();
        var first = (await Get(c.Owner, c.Url())).Json["invoices"]![0]!;
        Amount(first["amount"]).Should().Be(35m);

        // A 50% discount, then the next month.
        (await Post(officer, $"/api/v1/banking/ops/billing/customers/{c.Reference}/waivers", new { kind = "discount", discountPercent = 50, reason = "Loyalty" }))
            .Status.Should().Be(HttpStatusCode.OK);
        await ToNextBilling(c);
        await Run();
        var second = (await Get(c.Owner, c.Url())).Json["invoices"]![0]!;
        Amount(second["amount"]).Should().Be(17.5m);

        var csv = await officer.GetAsync($"/api/v1/banking/ops/billing/invoices/export?customer={c.Reference}");
        (await csv.Content.ReadAsStringAsync()).Should().Contain("freelancer").And.Contain("35.00");
        var summary = (await Get(officer, "/api/v1/banking/ops/billing/summary")).Json;
        summary["paid"]!.GetValue<int>().Should().BeGreaterThan(0);

        var outsider = await As("listener@diraco.com");
        (await Get(outsider, "/api/v1/banking/ops/billing/plans")).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Get(outsider, c.Url())).Status.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task An_unpaid_invoice_can_be_waived_and_a_custom_plan_starts_only_after_review_with_its_agreed_price()
    {
        var c = await NewBusiness("Waived LLC");
        await Choose(c, "business-basic");
        await ToNextBilling(c);
        await Run();
        var officer = await As(Officer);
        var id = (await Get(c.Owner, c.Url())).Json["invoices"]![0]!["id"]!.GetValue<string>();
        var waived = await Post(officer, $"/api/v1/banking/ops/billing/invoices/{id}/waive", new { reason = "Goodwill after outage" });
        waived.Json["status"]!.GetValue<string>().Should().Be("waived");
        (await Post(officer, $"/api/v1/banking/ops/billing/invoices/{id}/waive", new { reason = "Again" })).Status.Should().Be(HttpStatusCode.Conflict);

        var corp = await NewBusiness("Big Corporate PJSC");
        var chosen = await Choose(corp, "corporate");
        chosen["subscription"]!["status"]!.GetValue<string>().Should().Be("pending_review");
        var sub = chosen["subscription"]!["id"]!.GetValue<string>();
        (await Post(officer, $"/api/v1/banking/ops/billing/subscriptions/{sub}/approve", new { })).Status.Should().Be(HttpStatusCode.BadRequest);
        var approved = await Post(officer, $"/api/v1/banking/ops/billing/subscriptions/{sub}/approve", new { monthlyFee = "750", note = "Contract 2027-01" });
        approved.Status.Should().Be(HttpStatusCode.OK, approved.Body?.ToJsonString());
        approved.Json["status"]!.GetValue<string>().Should().Be("active");
        Amount(approved.Json["monthlyFee"]).Should().Be(750m);
    }

    [Fact]
    public async Task The_plan_decides_what_the_account_can_use()
    {
        var c = await NewBusiness("Plan Limits LLC");
        await Choose(c, "business-basic");
        // Business Basic has no other currencies or crypto…
        var usd = await Post(c.Owner, $"/api/v1/banking/customers/{c.Reference}/accounts", new { currency = "USD", name = "USD" });
        usd.Status.Should().Be(HttpStatusCode.Conflict);
        usd.ErrorCode.Should().Be("PLAN_FEATURE");
        // …but it has the card terminal (Diraco POS).
        (await Post(c.Owner, $"/api/v1/banking/customers/{c.Reference}/pos/locations", new { name = "Shop", emirate = "dubai" })).Status.Should().BeOneOf(HttpStatusCode.OK, HttpStatusCode.Created);

        // After the upgrade to Business Pro starts, USD can be opened.
        await Fund(c, "200");
        await Choose(c, "business-pro", "/subscription/change");
        await ToNextBilling(c);
        await Run();
        (await Post(c.Owner, $"/api/v1/banking/customers/{c.Reference}/accounts", new { currency = "USD", name = "USD" })).Status.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task Billing_history_is_append_only_in_the_database()
    {
        var c = await NewBusiness("Append Only Billing LLC");
        await Choose(c, "business-basic");
        await ToNextBilling(c);
        await Run();
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        if (!db.Database.IsNpgsql()) return;
        var attempt = await db.BillingPaymentAttempts.AsNoTracking().FirstAsync();
        var evt = await db.BillingEvents.AsNoTracking().FirstAsync();

        async Task Refused(string sql, params object[] args)
        {
            var act = () => db.Database.ExecuteSqlRawAsync(sql, args);
            (await act.Should().ThrowAsync<Exception>()).Which.ToString().Should().ContainEquivalentOf("append-only", sql);
        }
        await Refused("UPDATE \"BillingPaymentAttempts\" SET \"Outcome\" = 'succeeded' WHERE \"Id\" = {0}", attempt.Id);
        await Refused("DELETE FROM \"BillingEvents\" WHERE \"Id\" = {0}", evt.Id);
        await Refused("TRUNCATE \"BillingPricingHistory\"");
    }
}
