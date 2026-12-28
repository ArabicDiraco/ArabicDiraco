using System.Net;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ArabicDiraco.Infrastructure.Persistence;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>
/// Acceptance tests of the banking module (sandbox) over HTTP: onboarding with a human verification decision, the
/// customer sub-ledger, idempotent transfers and their state machine, exchange, external payments with rail results and
/// returns, business dual approval, monitoring and screening reviews, cards, reversals through approval, reconciliation,
/// and access. On PostgreSQL also the database guards and concurrent spending of the same money.
/// </summary>
public class BankingIntegrationTests : PlatformApiTestBase
{
    private const string Officer = "superadmin@diraco.com";
    public BankingIntegrationTests(CustomWebApplicationFactory factory) : base(factory) { }

    private sealed record Customer(string Reference, string AccountId, string AccountNumber);

    private static Task<Reply> Patch(HttpClient c, string url, object body) => Send(c, HttpMethod.Patch, url, body);
    private static Task<Reply> Put(HttpClient c, string url, object body) => Send(c, HttpMethod.Put, url, body);

    private static string Key() => "test-" + Guid.NewGuid().ToString("N");

    /// <summary>Registers a business customer for <paramref name="owner"/>, and has the officer verify it.</summary>
    private async Task<Customer> Onboard(HttpClient owner, string name, string currency = "AED", bool verify = true)
    {
        var r = await Post(owner, "/api/v1/banking/customers", new { type = "business", legalName = name, registrationNumber = "TL-" + Guid.NewGuid().ToString("N")[..6], currency });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
        var reference = r.Json["reference"]!.GetValue<string>();
        r.Json["status"]!.GetValue<string>().Should().Be("pending");
        r.Json["isSynthetic"]!.GetValue<bool>().Should().BeTrue();
        if (verify) await Decide(reference, "kyb", "verified");
        var accounts = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray();
        var account = accounts.First()!;
        return new Customer(reference, account["id"]!.GetValue<string>(), account["number"]!.GetValue<string>());
    }

    private async Task<JsonNode> CaseFor(string reference, string type)
    {
        var officer = await As(Officer);
        var cases = (await Get(officer, $"/api/v1/banking/ops/cases?status=active&type={type}&pageSize=100")).Json["items"]!.AsArray();
        return cases.First(c => c!["customerReference"]!.GetValue<string>() == reference)!;
    }

    private async Task<JsonNode> Decide(string reference, string type, string outcome)
    {
        var officer = await As(Officer);
        var c = await CaseFor(reference, type);
        var r = await Post(officer, $"/api/v1/banking/ops/cases/{c["id"]}/decide", new { outcome, note = "Checked in the sandbox." });
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        return r.Json;
    }

    private async Task Fund(string accountNumber, string amount)
    {
        var officer = await As(Officer);
        var r = await Post(officer, "/api/v1/banking/ops/sandbox/fund", new { accountNumber, amount, idempotencyKey = Key() });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
    }

    private static async Task<JsonNode> Balance(HttpClient c, Customer customer, string? accountId = null)
    {
        var accounts = (await Get(c, $"/api/v1/banking/customers/{customer.Reference}/accounts")).Json.AsArray();
        return accounts.First(a => a!["id"]!.GetValue<string>() == (accountId ?? customer.AccountId))!["balance"]!;
    }

    private static async Task<Reply> Pay(HttpClient c, Customer from, object body) =>
        await Post(c, $"/api/v1/banking/customers/{from.Reference}/transfers", body);

    private async Task<JsonNode> Reconcile()
    {
        var r = await Post(await As(Officer), "/api/v1/banking/ops/ledger/reconcile");
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        return r.Json;
    }

    private static void Clean(JsonNode report)
    {
        var issues = report["issues"]!.AsArray();
        issues.Should().BeEmpty(report.ToJsonString());
        report["balanced"]!.GetValue<bool>().Should().BeTrue();
    }

    // ------------------------------------------------------------------ Onboarding

    [Fact]
    public async Task Customers_move_money_only_after_a_person_decides_the_verification()
    {
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Onboarding Trading LLC", verify: false);
        var kyb = await CaseFor(c.Reference, "kyb");
        kyb["evidence"]!.GetValue<string>().Should().Contain("Simulated");

        (await Get(owner, $"/api/v1/banking/customers/{c.Reference}/overview")).Json["sandbox"]!["simulated"]!.GetValue<bool>().Should().BeTrue();
        await Fund(c.AccountNumber, "100");
        var refused = await Pay(owner, c, new { type = "internal", fromAccountId = c.AccountId, toAccountNumber = c.AccountNumber, amount = "1", idempotencyKey = Key() });
        refused.ErrorCode.Should().Be("CUSTOMER_NOT_ACTIVE");

        // A case can't be decided without a reason, with an outcome of another case type, or by a member of the customer.
        var officer = await As(Officer);
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyb["id"]}/decide", new { outcome = "verified" })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyb["id"]}/decide", new { outcome = "cleared", note = "x x x" })).Status.Should().Be(HttpStatusCode.BadRequest);

        await Decide(c.Reference, "kyb", "verified");
        var profile = (await Get(owner, $"/api/v1/banking/customers/{c.Reference}")).Json;
        profile["status"]!.GetValue<string>().Should().Be("active");
        profile["verificationStatus"]!.GetValue<string>().Should().Be("approved");

        var rejected = await Onboard(owner, "Reject Holdings LLC", verify: false);
        (await CaseFor(rejected.Reference, "kyb"))["reason"]!.GetValue<string>().Should().Contain("rejected");
        await Decide(rejected.Reference, "kyb", "rejected");
        (await Get(owner, $"/api/v1/banking/customers/{rejected.Reference}")).Json["status"]!.GetValue<string>().Should().Be("restricted");
    }

    [Fact]
    public async Task Personal_registration_checks_age_and_allows_one_personal_customer()
    {
        var user = await As("creator1@diraco.com");
        var tooYoung = await Post(user, "/api/v1/banking/customers", new { type = "personal", legalName = "Young Person", dateOfBirth = DateTime.UtcNow.AddYears(-17).ToString("yyyy-MM-dd") });
        tooYoung.Status.Should().Be(HttpStatusCode.BadRequest);
        var ok = await Post(user, "/api/v1/banking/customers", new { type = "personal", legalName = "Sami Example", dateOfBirth = "1990-04-01", currency = "EUR" });
        ok.Status.Should().Be(HttpStatusCode.Created, ok.Body?.ToJsonString());
        (await Post(user, "/api/v1/banking/customers", new { type = "personal", legalName = "Sami Example", dateOfBirth = "1990-04-01" })).Status.Should().Be(HttpStatusCode.BadRequest);
        var reference = ok.Json["reference"]!.GetValue<string>();
        (await Get(user, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray().Single()!["currency"]!.GetValue<string>().Should().Be("EUR");
        await CaseFor(reference, "kyc");

        // Another user can't see it.
        (await Get(await As("user2@diraco.com"), $"/api/v1/banking/customers/{reference}")).Status.Should().Be(HttpStatusCode.NotFound);
    }

    // ------------------------------------------------------------------ Internal transfers

    [Fact]
    public async Task Internal_transfers_are_balanced_idempotent_and_never_overdraw()
    {
        var owner = await As("alex@diraco.com");
        var a = await Onboard(owner, "Sender Trading LLC");
        var b = await Onboard(owner, "Receiver Trading LLC");
        await Fund(a.AccountNumber, "1000.00");

        var key = Key();
        var body = new { type = "internal", fromAccountId = a.AccountId, toAccountNumber = b.AccountNumber, amount = "250.50", description = "Invoice 42", idempotencyKey = key };
        var first = await Pay(owner, a, body);
        first.Status.Should().Be(HttpStatusCode.Created, first.Body?.ToJsonString());
        first.Json["status"]!.GetValue<string>().Should().Be("completed");
        first.Json["history"]!.AsArray().Select(h => h!["toStatus"]!.GetValue<string>()).Should().Equal("created", "completed");

        var retry = await Pay(owner, a, body);
        retry.Json["id"]!.GetValue<string>().Should().Be(first.Json["id"]!.GetValue<string>(), "a retry with the same key returns the first payment");
        (await Pay(owner, a, body with { })).Json["id"]!.GetValue<string>().Should().Be(first.Json["id"]!.GetValue<string>());
        (await Pay(owner, a, new { type = "internal", fromAccountId = a.AccountId, toAccountNumber = b.AccountNumber, amount = "1", idempotencyKey = key }))
            .ErrorCode.Should().Be("IDEMPOTENCY_KEY_REUSED");

        (await Balance(owner, a))["ledger"]!.GetValue<string>().Should().Be("749.50");
        (await Balance(owner, b))["ledger"]!.GetValue<string>().Should().Be("250.50");

        (await Pay(owner, a, new { type = "internal", fromAccountId = a.AccountId, toAccountNumber = b.AccountNumber, amount = "749.51", idempotencyKey = Key() }))
            .ErrorCode.Should().Be("INSUFFICIENT_FUNDS");
        (await Pay(owner, a, new { type = "internal", fromAccountId = a.AccountId, toAccountNumber = b.AccountNumber, amount = "1.001", idempotencyKey = Key() }))
            .Status.Should().Be(HttpStatusCode.BadRequest, "AED has two decimals");
        (await Pay(owner, a, new { type = "internal", fromAccountId = a.AccountId, toAccountNumber = b.AccountNumber, amount = "1" }))
            .Status.Should().Be(HttpStatusCode.BadRequest, "an idempotency key is required");
        (await Pay(owner, a, new { type = "internal", fromAccountId = a.AccountId, toAccountNumber = "ADC0000000000000", amount = "1", idempotencyKey = Key() }))
            .Status.Should().Be(HttpStatusCode.BadRequest);
        (await Pay(owner, a, new { type = "internal", fromAccountId = b.AccountId, toAccountNumber = a.AccountNumber, amount = "1", idempotencyKey = Key() }))
            .Status.Should().Be(HttpStatusCode.BadRequest, "the account must belong to the paying customer");

        var activity = (await Get(owner, $"/api/v1/banking/customers/{b.Reference}/activity")).Json["items"]!.AsArray();
        activity.Single()!["amount"]!.GetValue<string>().Should().Be("250.50");
        var today = DateTime.UtcNow.ToString("yyyy-MM-dd");
        var statement = (await Get(owner, $"/api/v1/banking/customers/{a.Reference}/accounts/{a.AccountId}/statement?from={today}&to={today}")).Json;
        statement["openingBalance"]!.GetValue<string>().Should().Be("0.00");
        statement["closingBalance"]!.GetValue<string>().Should().Be("749.50");
        statement["totalIn"]!.GetValue<string>().Should().Be("1000.00");
        statement["totalOut"]!.GetValue<string>().Should().Be("250.50");
        var csv = await owner.GetAsync($"/api/v1/banking/customers/{a.Reference}/accounts/{a.AccountId}/statement?format=csv");
        csv.Content.Headers.ContentType!.MediaType.Should().Be("text/csv");
        (await csv.Content.ReadAsStringAsync()).Should().Contain("Invoice 42").And.Contain("not a statement of a licensed bank");

        var receiver = (await Get(owner, $"/api/v1/banking/customers/{b.Reference}/notifications")).Json.AsArray();
        receiver.Should().Contain(n => n!["type"]!.GetValue<string>() == "transfer.received");
        Clean(await Reconcile());
    }

    // ------------------------------------------------------------------ Exchange

    [Fact]
    public async Task Exchange_uses_an_unexpired_quote_once_and_nets_to_zero_per_currency()
    {
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Exchange Trading LLC");
        var eur = await Post(owner, $"/api/v1/banking/customers/{c.Reference}/accounts", new { currency = "EUR" });
        eur.Status.Should().Be(HttpStatusCode.Created);
        var eurId = eur.Json["id"]!.GetValue<string>();
        var eurNumber = eur.Json["number"]!.GetValue<string>();
        await Fund(c.AccountNumber, "1000");

        var quote = await Post(owner, $"/api/v1/banking/customers/{c.Reference}/quotes", new { sellCurrency = "AED", buyCurrency = "EUR", sellAmount = "398.00" });
        quote.Status.Should().Be(HttpStatusCode.Created, quote.Body?.ToJsonString());
        // Mid 1 AED = 1/3.98 EUR → 100 EUR for 398 AED; a 0.5 % spread gives 99.50.
        quote.Json["buyAmount"]!.GetValue<string>().Should().Be("99.50");

        var body = new { type = "fx", fromAccountId = c.AccountId, toAccountNumber = eurNumber, amount = "398.00", quoteId = quote.Json["id"]!.GetValue<string>(), idempotencyKey = Key() };
        var fx = await Pay(owner, c, body);
        fx.Json["status"]!.GetValue<string>().Should().Be("completed", fx.Body?.ToJsonString());
        fx.Json["creditAmount"]!.GetValue<string>().Should().Be("99.50");
        (await Pay(owner, c, body with { })).Json["id"]!.GetValue<string>().Should().Be(fx.Json["id"]!.GetValue<string>());
        (await Pay(owner, c, new { type = "fx", fromAccountId = c.AccountId, toAccountNumber = eurNumber, amount = "398.00", quoteId = quote.Json["id"]!.GetValue<string>(), idempotencyKey = Key() }))
            .Status.Should().Be(HttpStatusCode.BadRequest, "a quote is used once");

        (await Balance(owner, c))["ledger"]!.GetValue<string>().Should().Be("602.00");
        (await Balance(owner, c, eurId))["ledger"]!.GetValue<string>().Should().Be("99.50");
        var overview = (await Get(owner, $"/api/v1/banking/customers/{c.Reference}/overview")).Json;
        overview["totals"]!.AsArray().Select(t => t!["currency"]!.GetValue<string>()).Should().Equal("AED", "EUR");
        Clean(await Reconcile());
    }

    // ------------------------------------------------------------------ External payments

    [Fact]
    public async Task External_payments_hold_money_until_the_rail_settles_and_returns_are_compensated()
    {
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Exporter Trading LLC");
        await Fund(c.AccountNumber, "500");

        var bad = await Post(owner, $"/api/v1/banking/customers/{c.Reference}/beneficiaries", new { type = "external", name = "Supplier", iban = "AE070331234567890123457" });
        bad.Status.Should().Be(HttpStatusCode.BadRequest, "the IBAN check digits are wrong");
        var ben = await Post(owner, $"/api/v1/banking/customers/{c.Reference}/beneficiaries", new { type = "external", name = "Supplier FZE", iban = "AE07 0331 2345 6789 0123 456", bic = "ABCDAEADXXX" });
        ben.Status.Should().Be(HttpStatusCode.Created, ben.Body?.ToJsonString());
        ben.Json["screeningStatus"]!.GetValue<string>().Should().Be("clear");

        var pay = await Pay(owner, c, new { type = "external", fromAccountId = c.AccountId, beneficiaryId = ben.Json["id"]!.GetValue<string>(), amount = "100", idempotencyKey = Key() });
        pay.Json["status"]!.GetValue<string>().Should().Be("processing", pay.Body?.ToJsonString());
        pay.Json["fee"]!.GetValue<string>().Should().Be("10.00");
        pay.Json["rail"]!.GetValue<string>().Should().Be("uaefts-sandbox");
        var balance = await Balance(owner, c);
        balance["ledger"]!.GetValue<string>().Should().Be("500.00");
        balance["held"]!.GetValue<string>().Should().Be("110.00");
        balance["available"]!.GetValue<string>().Should().Be("390.00");
        Clean(await Reconcile());

        var officer = await As(Officer);
        var id = pay.Json["id"]!.GetValue<string>();
        (await Post(officer, $"/api/v1/banking/ops/transfers/{id}/rail-outcome", new { outcome = "returned" })).ErrorCode.Should().Be("TRANSFER_STATE");
        var done = await Post(officer, $"/api/v1/banking/ops/transfers/{id}/rail-outcome", new { outcome = "completed" });
        done.Json["status"]!.GetValue<string>().Should().Be("completed", done.Body?.ToJsonString());
        balance = await Balance(owner, c);
        balance["ledger"]!.GetValue<string>().Should().Be("390.00");
        balance["held"]!.GetValue<string>().Should().Be("0.00");
        Clean(await Reconcile());

        var returned = await Post(officer, $"/api/v1/banking/ops/transfers/{id}/rail-outcome", new { outcome = "returned", reason = "Account closed at the receiving bank." });
        returned.Json["status"]!.GetValue<string>().Should().Be("returned");
        (await Balance(owner, c))["ledger"]!.GetValue<string>().Should().Be("490.00", "the amount comes back, the fee doesn't");

        // A failed payment releases the money.
        var second = await Pay(owner, c, new { type = "external", fromAccountId = c.AccountId, beneficiaryId = ben.Json["id"]!.GetValue<string>(), amount = "50", idempotencyKey = Key() });
        (await Post(officer, $"/api/v1/banking/ops/transfers/{second.Json["id"]}/rail-outcome", new { outcome = "failed" })).Json["status"]!.GetValue<string>().Should().Be("failed");
        (await Balance(owner, c))["available"]!.GetValue<string>().Should().Be("490.00");
        Clean(await Reconcile());
    }

    // ------------------------------------------------------------------ Business approvals

    [Fact]
    public async Task Business_payments_above_the_threshold_need_a_second_authorised_user()
    {
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Dual Control LLC");
        var other = await Onboard(owner, "Dual Control Payee LLC");
        await Fund(c.AccountNumber, "10000");
        (await Patch(owner, $"/api/v1/banking/customers/{c.Reference}", new { dualApprovalThreshold = "1000" })).Status.Should().Be(HttpStatusCode.OK);
        var add = await Post(owner, $"/api/v1/banking/customers/{c.Reference}/members", new { email = "editor@diraco.com", role = "initiator" });
        add.Status.Should().Be(HttpStatusCode.Created, add.Body?.ToJsonString());
        (await Post(owner, $"/api/v1/banking/customers/{c.Reference}/members", new { email = "nobody@example.com", role = "viewer" })).Status.Should().Be(HttpStatusCode.BadRequest);

        var initiator = await As("editor@diraco.com");
        (await Post(initiator, $"/api/v1/banking/customers/{c.Reference}/members", new { email = "user1@diraco.com", role = "viewer" })).Status.Should().Be(HttpStatusCode.Forbidden);
        var small = await Pay(initiator, c, new { type = "internal", fromAccountId = c.AccountId, toAccountNumber = other.AccountNumber, amount = "999.99", idempotencyKey = Key() });
        small.Json["status"]!.GetValue<string>().Should().Be("completed");
        var big = await Pay(initiator, c, new { type = "internal", fromAccountId = c.AccountId, toAccountNumber = other.AccountNumber, amount = "2500", idempotencyKey = Key() });
        big.Json["status"]!.GetValue<string>().Should().Be("pending_approval", big.Body?.ToJsonString());
        big.Json["needsMyApproval"]!.GetValue<bool>().Should().BeFalse();
        (await Balance(owner, c))["held"]!.GetValue<string>().Should().Be("2500.00");

        var id = big.Json["id"]!.GetValue<string>();
        (await Post(initiator, $"/api/v1/banking/customers/{c.Reference}/transfers/{id}/approve", new { })).Status.Should().Be(HttpStatusCode.Forbidden);
        var asOwner = (await Get(owner, $"/api/v1/banking/customers/{c.Reference}/transfers/{id}")).Json;
        asOwner["needsMyApproval"]!.GetValue<bool>().Should().BeTrue();
        var approved = await Post(owner, $"/api/v1/banking/customers/{c.Reference}/transfers/{id}/approve", new { note = "Matches the contract" });
        approved.Json["status"]!.GetValue<string>().Should().Be("completed", approved.Body?.ToJsonString());
        (await Balance(owner, c))["ledger"]!.GetValue<string>().Should().Be("6500.01");

        var declined = await Pay(initiator, c, new { type = "internal", fromAccountId = c.AccountId, toAccountNumber = other.AccountNumber, amount = "3000", idempotencyKey = Key() });
        (await Post(owner, $"/api/v1/banking/customers/{c.Reference}/transfers/{declined.Json["id"]}/reject", new { note = "No invoice" }))
            .Json["status"]!.GetValue<string>().Should().Be("rejected");
        var cancelled = await Pay(initiator, c, new { type = "internal", fromAccountId = c.AccountId, toAccountNumber = other.AccountNumber, amount = "3000", idempotencyKey = Key() });
        (await Post(initiator, $"/api/v1/banking/customers/{c.Reference}/transfers/{cancelled.Json["id"]}/cancel")).Json["status"]!.GetValue<string>().Should().Be("cancelled");
        var balance = await Balance(owner, c);
        balance["held"]!.GetValue<string>().Should().Be("0.00");
        balance["available"]!.GetValue<string>().Should().Be("6500.01");

        var members = (await Get(owner, $"/api/v1/banking/customers/{c.Reference}/members")).Json.AsArray();
        var ownerMember = members.First(m => m!["role"]!.GetValue<string>() == "owner")!;
        (await Delete(owner, $"/api/v1/banking/customers/{c.Reference}/members/{ownerMember["id"]}")).ErrorCode.Should().Be("LAST_OWNER");
        Clean(await Reconcile());
    }

    // ------------------------------------------------------------------ Compliance reviews

    [Fact]
    public async Task Monitoring_alerts_hold_a_payment_until_compliance_clears_or_confirms_it()
    {
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Large Payments LLC");
        var other = await Onboard(owner, "Large Payee LLC");
        await Fund(c.AccountNumber, "200000");

        var large = await Pay(owner, c, new { type = "internal", fromAccountId = c.AccountId, toAccountNumber = other.AccountNumber, amount = "60000", idempotencyKey = Key() });
        large.Json["status"]!.GetValue<string>().Should().Be("compliance_review", large.Body?.ToJsonString());
        (await Balance(owner, other))["ledger"]!.GetValue<string>().Should().Be("0.00");
        var alert = await CaseFor(c.Reference, "monitoring");
        alert["transferReference"]!.GetValue<string>().Should().Be(large.Json["reference"]!.GetValue<string>());
        alert["reason"]!.GetValue<string>().Should().Contain("50,000");

        var cleared = await Decide(c.Reference, "monitoring", "cleared");
        cleared["outcome"]!.GetValue<string>().Should().Be("cleared");
        (await Get(owner, $"/api/v1/banking/customers/{c.Reference}/transfers/{large.Json["id"]}")).Json["status"]!.GetValue<string>().Should().Be("completed");
        (await Balance(owner, other))["ledger"]!.GetValue<string>().Should().Be("60000.00");

        var suspicious = await Pay(owner, c, new { type = "internal", fromAccountId = c.AccountId, toAccountNumber = other.AccountNumber, amount = "70000", idempotencyKey = Key() });
        await Decide(c.Reference, "monitoring", "confirmed");
        (await Get(owner, $"/api/v1/banking/customers/{c.Reference}/transfers/{suspicious.Json["id"]}")).Json["status"]!.GetValue<string>().Should().Be("rejected");
        (await CaseFor(c.Reference, "sar_review"))["severity"]!.GetValue<string>().Should().Be("high");
        (await Balance(owner, c))["available"]!.GetValue<string>().Should().Be("140000.00");
        Clean(await Reconcile());
    }

    [Fact]
    public async Task A_beneficiary_with_a_screening_match_sends_payments_to_review()
    {
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Screening Trading LLC");
        await Fund(c.AccountNumber, "1000");
        var ben = await Post(owner, $"/api/v1/banking/customers/{c.Reference}/beneficiaries",
            new { type = "external", name = "Sanction Test Imports", iban = "GB82WEST12345698765432", currency = "AED" });
        ben.Json["screeningStatus"]!.GetValue<string>().Should().Be("potential_match");
        await CaseFor(c.Reference, "screening");
        var pay = await Pay(owner, c, new { type = "external", fromAccountId = c.AccountId, beneficiaryId = ben.Json["id"]!.GetValue<string>(), amount = "10", idempotencyKey = Key() });
        pay.Json["status"]!.GetValue<string>().Should().Be("compliance_review", pay.Body?.ToJsonString());

        await Decide(c.Reference, "screening", "confirmed");
        (await Get(owner, $"/api/v1/banking/customers/{c.Reference}/beneficiaries")).Json.AsArray().Should().BeEmpty("a confirmed match is removed");
        await CaseFor(c.Reference, "sar_review");
    }

    // ------------------------------------------------------------------ Cards

    [Fact]
    public async Task Cards_keep_no_card_numbers_respect_status_and_limits_and_settle_through_the_ledger()
    {
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Card Spending LLC");
        await Fund(c.AccountNumber, "300");
        var card = await Post(owner, $"/api/v1/banking/customers/{c.Reference}/cards", new { accountId = c.AccountId, form = "virtual" });
        card.Status.Should().Be(HttpStatusCode.Created, card.Body?.ToJsonString());
        card.Json["status"]!.GetValue<string>().Should().Be("active");
        card.Json["last4"]!.GetValue<string>().Should().MatchRegex("^[0-9]{4}$");
        card.Json.AsObject().Select(p => p.Key).Should().NotContain(k => k.Contains("pan", StringComparison.OrdinalIgnoreCase) || k.Contains("cvv", StringComparison.OrdinalIgnoreCase) || k == "providerToken");
        var id = card.Json["id"]!.GetValue<string>();
        var url = $"/api/v1/banking/customers/{c.Reference}/cards/{id}";

        (await Post(owner, $"{url}/freeze")).Json["status"]!.GetValue<string>().Should().Be("frozen");
        var declined = await Post(owner, $"{url}/simulate-payment", new { amount = "20", merchant = "Coffee", idempotencyKey = Key() });
        declined.Json["status"]!.GetValue<string>().Should().Be("declined");
        (await Post(owner, $"{url}/unfreeze")).Json["status"]!.GetValue<string>().Should().Be("active");
        (await Patch(owner, url, new { dailyLimit = "50" })).Json["dailyLimit"]!.GetValue<string>().Should().Be("50.00");

        var key = Key();
        var approved = await Post(owner, $"{url}/simulate-payment", new { amount = "40", merchant = "Books", idempotencyKey = key });
        approved.Json["status"]!.GetValue<string>().Should().Be("approved", approved.Body?.ToJsonString());
        (await Post(owner, $"{url}/simulate-payment", new { amount = "40", merchant = "Books", idempotencyKey = key })).Json["holdId"]!.GetValue<string>()
            .Should().Be(approved.Json["holdId"]!.GetValue<string>());
        (await Post(owner, $"{url}/simulate-payment", new { amount = "20", merchant = "Books", idempotencyKey = Key() })).Json["declineReason"]!.GetValue<string>()
            .Should().Contain("daily limit");
        (await Balance(owner, c))["available"]!.GetValue<string>().Should().Be("260.00");

        var officer = await As(Officer);
        (await Post(officer, $"/api/v1/banking/ops/card-holds/{approved.Json["holdId"]}/capture")).Status.Should().Be(HttpStatusCode.NoContent);
        (await Post(officer, $"/api/v1/banking/ops/card-holds/{approved.Json["holdId"]}/capture")).ErrorCode.Should().Be("HOLD_CLOSED");
        var balance = await Balance(owner, c);
        balance["ledger"]!.GetValue<string>().Should().Be("260.00");
        balance["held"]!.GetValue<string>().Should().Be("0.00");
        (await Get(owner, $"/api/v1/banking/customers/{c.Reference}/activity")).Json["items"]!.AsArray().First()!["cardId"]!.GetValue<string>().Should().Be(id);
        Clean(await Reconcile());
    }

    [Fact]
    public async Task A_card_gets_the_look_its_holder_made_and_a_printed_one_keeps_it()
    {
        const string gulf = "1.0.5f9cea7db0ef3d80e297c0f3.12.1.0.oud.", titanium = "1.6.a39d92cbc6bce6e2da77726a.0.2.1..";
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Card Design LLC");
        var cards = $"/api/v1/banking/customers/{c.Reference}/cards";

        var plain = await Post(owner, cards, new { accountId = c.AccountId, form = "virtual" });
        plain.Json["design"].Should().BeNull("the standard card has no design");
        var url = $"{cards}/{plain.Json["id"]}/design";
        (await Put(owner, url, new { design = gulf })).Json["design"]!.GetValue<string>().Should().Be(gulf);
        (await Get(owner, cards)).Json.AsArray().Single()!["design"]!.GetValue<string>().Should().Be(gulf);

        var wrong = await Put(owner, url, new { design = "1.0.5f9cea7db0ef3d80e297c0f3.12.1.0.oud.Somebody%20Else" });
        wrong.Status.Should().Be(HttpStatusCode.BadRequest);
        wrong.Body!.ToJsonString().Should().Contain("design");
        (await Post(owner, cards, new { accountId = c.AccountId, form = "virtual", design = "<b>" })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Put(owner, url, new { design = "" })).Json["design"].Should().BeNull("empty is the standard card again");

        var printed = await Post(owner, cards, new { accountId = c.AccountId, form = "physical", design = titanium });
        printed.Status.Should().Be(HttpStatusCode.Created, printed.Body?.ToJsonString());
        printed.Json["design"]!.GetValue<string>().Should().Be(titanium);
        (await Put(owner, $"{cards}/{printed.Json["id"]}/design", new { design = gulf })).ErrorCode.Should().Be("CARD_PRINTED");

        (await Put(await As("listener@diraco.com"), url, new { design = gulf })).Status.Should().Be(HttpStatusCode.NotFound, "somebody else's card");
    }

    // ------------------------------------------------------------------ Reversals and access

    [Fact]
    public async Task Reversals_run_only_through_an_approval_and_post_a_compensating_transaction()
    {
        var owner = await As("alex@diraco.com");
        var a = await Onboard(owner, "Reversal Sender LLC");
        var b = await Onboard(owner, "Reversal Payee LLC");
        await Fund(a.AccountNumber, "100");
        var pay = await Pay(owner, a, new { type = "internal", fromAccountId = a.AccountId, toAccountNumber = b.AccountNumber, amount = "30", idempotencyKey = Key() });
        var tx = pay.Json["transactionId"]!.GetValue<string>();

        var requester = await As(Officer);
        var request = await Post(requester, "/api/v1/cms/approvals", new { operation = "banking.reverse", input = new { transaction = tx, reason = "Paid twice by mistake" }, reason = "Customer error" });
        request.Status.Should().Be(HttpStatusCode.Created, request.Body?.ToJsonString());
        (await Post(requester, $"/api/v1/cms/approvals/{request.Json["id"]}/approve", new { note = "self" })).Status.Should().Be(HttpStatusCode.Forbidden);
        var approver = await As("admin@diraco.com");
        var approved = await Post(approver, $"/api/v1/cms/approvals/{request.Json["id"]}/approve", new { note = "Checked" });
        approved.Json["status"]!.GetValue<string>().Should().Be("executed", approved.Body?.ToJsonString());

        (await Balance(owner, a))["ledger"]!.GetValue<string>().Should().Be("100.00");
        (await Balance(owner, b))["ledger"]!.GetValue<string>().Should().Be("0.00");
        var again = await Post(requester, "/api/v1/cms/approvals", new { operation = "banking.reverse", input = new { transaction = tx, reason = "Again" }, reason = "x" });
        again.ErrorCode.Should().Be("ALREADY_REVERSED");
        Clean(await Reconcile());
    }

    [Fact]
    public async Task Staff_endpoints_need_banking_permissions_and_customers_see_only_their_own()
    {
        var owner = await As("alex@diraco.com");
        var c = await Onboard(owner, "Access Check LLC");
        var outsider = await As("listener@diraco.com");
        foreach (var url in new[] { "/api/v1/banking/ops/summary", "/api/v1/banking/ops/customers", "/api/v1/banking/ops/cases", "/api/v1/banking/ops/transfers" })
            (await Get(outsider, url)).Status.Should().Be(HttpStatusCode.Forbidden, url);
        (await Post(outsider, "/api/v1/banking/ops/sandbox/fund", new { accountNumber = c.AccountNumber, amount = "1", idempotencyKey = Key() })).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Get(outsider, $"/api/v1/banking/customers/{c.Reference}/overview")).Status.Should().Be(HttpStatusCode.NotFound);
        (await Get(Factory.CreateClient(), "/api/v1/banking/customers")).Status.Should().Be(HttpStatusCode.Unauthorized);

        var officer = await As(Officer);
        var summary = (await Get(officer, "/api/v1/banking/ops/summary")).Json;
        summary["sandbox"]!["mode"]!.GetValue<string>().Should().Be("sandbox");
        (await Get(officer, $"/api/v1/banking/ops/customers?search={c.Reference}")).Json["items"]!.AsArray().Should().ContainSingle();
        var detail = (await Get(officer, $"/api/v1/banking/ops/customers/{c.Reference}")).Json;
        detail["risk"]!["rating"]!.GetValue<string>().Should().NotBeNull();
        var audit = await Audit(officer, "entity=bank-customer&action=banking.customer.view");
        audit.Should().NotBeEmpty("reading a customer file is audited");

        // Freezing: the account receives but can't send.
        var freeze = await Post(officer, $"/api/v1/banking/ops/accounts/{c.AccountId}/status", new { status = "frozen", reason = "Support check" });
        freeze.Json["status"]!.GetValue<string>().Should().Be("frozen");
        await Fund(c.AccountNumber, "10");
        (await Pay(owner, c, new { type = "internal", fromAccountId = c.AccountId, toAccountNumber = c.AccountNumber, amount = "1", idempotencyKey = Key() }))
            .Status.Should().Be(HttpStatusCode.BadRequest);
    }

    // ------------------------------------------------------------------ PostgreSQL

    [Fact]
    public async Task On_postgresql_concurrent_payments_never_spend_the_same_money_twice()
    {
        using (var scope = Factory.Services.CreateScope())
            if (!scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>().Database.IsNpgsql()) return;
        var owner = await As("alex@diraco.com");
        var a = await Onboard(owner, "Race Sender LLC");
        var b = await Onboard(owner, "Race Payee LLC");
        await Fund(a.AccountNumber, "100");
        var clients = await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => As("alex@diraco.com")));
        var results = await Task.WhenAll(clients.Select(cl => Pay(cl, a, new
        {
            type = "internal", fromAccountId = a.AccountId, toAccountNumber = b.AccountNumber, amount = "20", idempotencyKey = Key()
        })));
        results.Count(r => r.Status == HttpStatusCode.Created).Should().Be(5, string.Join("\n", results.Select(r => r.Body?.ToJsonString())));
        results.Where(r => r.Status != HttpStatusCode.Created).Should().OnlyContain(r => r.ErrorCode == "INSUFFICIENT_FUNDS");
        (await Balance(owner, a))["ledger"]!.GetValue<string>().Should().Be("0.00");
        (await Balance(owner, b))["ledger"]!.GetValue<string>().Should().Be("100.00");
        Clean(await Reconcile());
    }

    [Fact]
    public async Task On_postgresql_the_database_refuses_to_change_or_unbalance_the_sub_ledger()
    {
        var owner = await As("alex@diraco.com");
        var a = await Onboard(owner, "Guarded Ledger LLC");
        await Fund(a.AccountNumber, "10");
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        if (!db.Database.IsNpgsql()) return;
        var accountId = Guid.Parse(a.AccountId);
        var posting = await db.BankPostings.AsNoTracking().FirstAsync(p => p.AccountId == accountId);

        async Task Refused(string sql, string reason, params object[] args)
        {
            var act = () => db.Database.ExecuteSqlRawAsync(sql, args);
            (await act.Should().ThrowAsync<Exception>()).Which.ToString().Should().ContainEquivalentOf(reason, sql);
        }
        await Refused("UPDATE \"BankPostings\" SET \"AmountMinor\" = 999999 WHERE \"Id\" = {0}", "append-only", posting.Id);
        await Refused("DELETE FROM \"BankPostings\" WHERE \"Id\" = {0}", "append-only", posting.Id);
        await Refused("UPDATE \"BankTransactions\" SET \"Description\" = 'x' WHERE \"Id\" = {0}", "append-only", posting.TransactionId);
        await Refused("TRUNCATE \"BankPostings\" CASCADE", "append-only");
        await Refused("UPDATE \"BankAccounts\" SET \"Currency\" = 'USD' WHERE \"Id\" = {0}", "never change", accountId);
        await Refused("UPDATE \"BankAccounts\" SET \"Sequence\" = 0 WHERE \"Id\" = {0}", "only grows", accountId);
        // A one-sided posting that would add money out of nothing fails at commit.
        await Refused("""
            WITH tx AS (INSERT INTO "BankTransactions" ("Id","Reference","Kind","Description","PostedAtUtc","IdempotencyKey","CreatedAtUtc","IsDeleted")
                        VALUES (gen_random_uuid(),'TX-ROGUE','funding','rogue',now(),'rogue-1',now(),false) RETURNING "Id")
            INSERT INTO "BankPostings" ("Id","TransactionId","AccountId","Sequence","AmountMinor","Currency","BalanceAfterMinor","CreatedAtUtc","IsDeleted")
            SELECT gen_random_uuid(), tx."Id", {0}, 2, 1000000, 'AED', 1001000, now(), false FROM tx;
            UPDATE "BankAccounts" SET "Sequence" = 2 WHERE "Id" = {0};
            """, "at least two postings", accountId);

        (await Balance(owner, a))["ledger"]!.GetValue<string>().Should().Be("10.00");
        Clean(await Reconcile());
    }
}
