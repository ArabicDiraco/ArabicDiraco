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

/// <summary>A clock the tests move forward by hand.</summary>
public sealed class ManualTime : TimeProvider
{
    private DateTimeOffset _now = DateTimeOffset.UtcNow;
    private readonly object _gate = new();
    public override DateTimeOffset GetUtcNow() { lock (_gate) return _now; }
    public void Advance(TimeSpan by) { lock (_gate) _now = _now.Add(by); }
}

/// <summary>The API with the crypto security clock under the test's control, the sweep worker off and an identity-event secret.</summary>
public sealed class BankingSecurityWebApplicationFactory : CustomWebApplicationFactory
{
    public const string IdentitySecret = "test-identity-events-secret-0123456789";
    public readonly ManualTime Time = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Banking:IdentityEventsSecret"] = IdentitySecret,
            ["Banking:SecurityWorker"] = "false",
        }));
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<BankSecurityClock>();
            services.AddSingleton(new BankSecurityClock(Time));
        });
    }
}

/// <summary>Customers with a crypto account, a security code app and whitelisted addresses, on a clock the test controls.</summary>
public abstract class BankingSecurityTestBase : PlatformApiTestBase, IClassFixture<BankingSecurityWebApplicationFactory>
{
    protected const string Officer = "superadmin@diraco.com";
    protected const string Approver = "admin@diraco.com";
    protected const string EthAddress = "0x52908400098527886e0f7030069857d2e4169ee7";
    protected const string EthAddress2 = "0x8ba1f109551bd432803012645ac136ddd64dba72";
    protected readonly BankingSecurityWebApplicationFactory Security;

    protected BankingSecurityTestBase(BankingSecurityWebApplicationFactory factory) : base(factory) => Security = factory;

    protected static string Key() => "test-" + Guid.NewGuid().ToString("N");

    protected sealed class Customer
    {
        public required HttpClient Owner { get; init; }
        public required string Reference { get; init; }
        public required string AccountId { get; init; }
        public required string Secret { get; init; }
        public string Url(string path) => $"/api/v1/banking/customers/{Reference}/security{path}";
    }

    /// <summary>A fresh code: the clock moves to the next 30-second step first, as a code can only be used once.</summary>
    protected string Code(Customer c)
    {
        Security.Time.Advance(TimeSpan.FromSeconds(31));
        return DiroTotp.Code(c.Secret, Security.Time.GetUtcNow());
    }

    protected async Task<Customer> NewCustomer(string name, string currency = "ETH", string deposit = "10")
    {
        var owner = await As("alex@diraco.com");
        var r = await Post(owner, "/api/v1/banking/customers", new { type = "business", legalName = name, registrationNumber = "CR-" + Guid.NewGuid().ToString("N")[..6], currency = "AED" });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
        var reference = r.Json["reference"]!.GetValue<string>();
        var officer = await As(Officer);
        var cases = (await Get(officer, "/api/v1/banking/ops/cases?status=active&type=kyb&pageSize=100")).Json["items"]!.AsArray();
        var kyb = cases.First(x => x!["customerReference"]!.GetValue<string>() == reference)!;
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyb["id"]}/decide", new { outcome = "verified", note = "Checked in the sandbox." })).Status.Should().Be(HttpStatusCode.OK);
        var open = await Post(owner, $"/api/v1/banking/customers/{reference}/accounts", new { currency, name = $"{currency} wallet" });
        open.Status.Should().Be(HttpStatusCode.Created, open.Body?.ToJsonString());
        var account = open.Json["id"]!.GetValue<string>();
        (await Post(owner, $"/api/v1/banking/customers/{reference}/accounts/{account}/simulate-deposit", new { amount = deposit })).Status.Should().Be(HttpStatusCode.OK);

        var setup = await Post(owner, $"/api/v1/banking/customers/{reference}/security/mfa");
        setup.Status.Should().Be(HttpStatusCode.OK, setup.Body?.ToJsonString());
        var c = new Customer { Owner = owner, Reference = reference, AccountId = account, Secret = setup.Json["secret"]!.GetValue<string>() };
        setup.Json["otpAuthUri"]!.GetValue<string>().Should().StartWith("otpauth://totp/");
        (await Post(owner, c.Url("/mfa/confirm"), new { code = Code(c) })).Status.Should().Be(HttpStatusCode.NoContent);
        return c;
    }

    protected async Task<string> Available(Customer c) =>
        (await Get(c.Owner, $"/api/v1/banking/customers/{c.Reference}/accounts")).Json.AsArray()
            .First(a => a!["id"]!.GetValue<string>() == c.AccountId)!["balance"]!["available"]!.GetValue<string>();

    /// <summary>Whitelists an address: added, confirmed with a code, then the 60-minute wait.</summary>
    protected async Task<string> ActiveAddress(Customer c, string address, string network = "ethereum")
    {
        var add = await Post(c.Owner, c.Url("/addresses"), new { network, address, label = "Test" });
        add.Status.Should().Be(HttpStatusCode.Created, add.Body?.ToJsonString());
        var id = add.Json["id"]!.GetValue<string>();
        (await Post(c.Owner, c.Url($"/addresses/{id}/verify"), new { challengeId = add.Json["challenge"]!["id"]!.GetValue<string>(), code = Code(c) }))
            .Json["status"]!.GetValue<string>().Should().Be("security_hold");
        Security.Time.Advance(TimeSpan.FromMinutes(61));
        (await Get(c.Owner, c.Url("/addresses"))).Json.AsArray().Single(a => a!["id"]!.GetValue<string>() == id)!["status"]!.GetValue<string>().Should().Be("active");
        return id;
    }

    protected static object Clean() => new
    {
        owner = "own_wallet", purpose = "personal", addressSource = "official_exchange_app", pressured = false, guaranteedProfit = "no",
        identityVerified = true, understandsIrreversible = true
    };

    /// <summary>Starts a withdrawal and answers the questionnaire when asked; returns the withdrawal waiting for its code.</summary>
    protected async Task<JsonNode> Start(Customer c, string addressId, string amount, object? answers = null, bool onCall = false)
    {
        var w = await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId, amount, idempotencyKey = Key(), onCall });
        w.Status.Should().Be(HttpStatusCode.Created, w.Body?.ToJsonString());
        if (w.Json["status"]!.GetValue<string>() == "questionnaire_pending")
        {
            var q = await Post(c.Owner, c.Url($"/withdrawals/{w.Json["id"]}/questionnaire"), answers ?? Clean());
            q.Status.Should().Be(HttpStatusCode.OK, q.Body?.ToJsonString());
            return q.Json;
        }
        return w.Json;
    }

    protected async Task<Reply> Confirm(Customer c, JsonNode w, string address, bool acceptRisk = true, string? code = null) =>
        await Post(c.Owner, c.Url($"/withdrawals/{w["id"]}/confirm"),
            new { challengeId = w["challenge"]!["id"]!.GetValue<string>(), code = code ?? Code(c), confirmAddress = address, acceptRisk });

    protected async Task<Reply> IdentityEvent(object body, string? secret = BankingSecurityWebApplicationFactory.IdentitySecret, long? at = null)
    {
        var json = System.Text.Json.JsonSerializer.Serialize(body);
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/banking/security/identity-events") { Content = new StringContent(json, Encoding.UTF8, "application/json") };
        if (secret is not null) request.Headers.Add("Diro-Signature", DiroSignatures.HeaderValue(secret, at ?? Security.Time.GetUtcNow().ToUnixTimeSeconds(), json));
        var res = await Factory.CreateClient().SendAsync(request);
        var text = await res.Content.ReadAsStringAsync();
        return new Reply(res.StatusCode, string.IsNullOrWhiteSpace(text) ? null : JsonNode.Parse(text), res);
    }

    protected async Task<Guid> AlexId()
    {
        var me = await Get(await As("alex@diraco.com"), "/api/v1/auth/me");
        return Guid.Parse((me.Json["id"] ?? me.Json["userId"] ?? me.Json["user"]!["id"])!.GetValue<string>());
    }
}

/// <summary>
/// Crypto withdrawal security, end to end: the whitelist and its server-side 60-minute wait, the questionnaire, the
/// security code, the risk score and what it decides, holds, the lock, signed identity events and the fraud team's
/// dual approval. Each test tries the ways around a rule as well.
/// </summary>
public class BankingSecurityIntegrationTests : BankingSecurityTestBase
{
    public BankingSecurityIntegrationTests(BankingSecurityWebApplicationFactory factory) : base(factory) { }

    [Fact]
    public async Task A_new_address_waits_sixty_minutes_by_the_servers_clock_then_a_checked_withdrawal_leaves()
    {
        var c = await NewCustomer("Whitelist Wait LLC");
        var add = await Post(c.Owner, c.Url("/addresses"), new { network = "ethereum", address = EthAddress, label = "My exchange" });
        add.Status.Should().Be(HttpStatusCode.Created, add.Body?.ToJsonString());
        add.Json["status"]!.GetValue<string>().Should().Be("pending");
        var id = add.Json["id"]!.GetValue<string>();

        // Not usable before the code, nor during the wait; the wait comes from the server, not from the request.
        (await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "0.1", idempotencyKey = Key() })).ErrorCode.Should().Be("ADDRESS_NOT_VERIFIED");
        (await Post(c.Owner, c.Url($"/addresses/{id}/verify"), new { challengeId = add.Json["challenge"]!["id"]!.GetValue<string>(), code = Code(c) }))
            .Json["status"]!.GetValue<string>().Should().Be("security_hold");
        Security.Time.Advance(TimeSpan.FromMinutes(58));
        var early = await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "0.1", idempotencyKey = Key(), activatesAtUtc = DateTime.UtcNow.AddDays(-1) });
        early.Status.Should().Be((HttpStatusCode)423);
        early.ErrorCode.Should().Be("ADDRESS_ON_HOLD");
        Security.Time.Advance(TimeSpan.FromMinutes(3));
        (await Get(c.Owner, c.Url("/addresses"))).Json.AsArray().Single()!["status"]!.GetValue<string>().Should().Be("active");

        // First send: the questionnaire, then the code with the address typed again.
        var key = Key();
        var w = await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "1.5", idempotencyKey = key });
        w.Json["status"]!.GetValue<string>().Should().Be("questionnaire_pending");
        w.Json["needsQuestionnaire"]!.GetValue<bool>().Should().BeTrue();
        // The same key and body give the same withdrawal; the same key with another body is refused.
        (await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "1.5", idempotencyKey = key })).Json["id"]!.GetValue<string>()
            .Should().Be(w.Json["id"]!.GetValue<string>());
        (await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "2", idempotencyKey = key })).ErrorCode.Should().Be("IDEMPOTENCY_KEY_REUSED");

        var incomplete = await Post(c.Owner, c.Url($"/withdrawals/{w.Json["id"]}/questionnaire"), new { owner = "own_wallet" });
        incomplete.Status.Should().Be(HttpStatusCode.BadRequest);
        incomplete.Json["error"]!["details"]!["pressured"].Should().NotBeNull();
        var q = await Post(c.Owner, c.Url($"/withdrawals/{w.Json["id"]}/questionnaire"), Clean());
        q.Json["status"]!.GetValue<string>().Should().Be("verification_pending");
        q.Json["questionnaire"]!["warning"]!.GetValue<bool>().Should().BeFalse();

        (await Confirm(c, q.Json, EthAddress2)).Status.Should().Be(HttpStatusCode.BadRequest);
        // First send to an address from an unregistered device scores medium: the customer sees why and confirms again.
        var medium = await Confirm(c, q.Json, EthAddress, acceptRisk: false);
        medium.ErrorCode.Should().Be("RISK_CONFIRMATION_REQUIRED");
        medium.Json["error"]!["details"]!["factors"]!.AsArray().Select(f => f!["code"]!.GetValue<string>()).Should().Contain("new_address");
        var done = await Confirm(c, q.Json, EthAddress);
        done.Status.Should().Be(HttpStatusCode.OK, done.Body?.ToJsonString());
        done.Json["status"]!.GetValue<string>().Should().Be("confirmed");
        done.Json["riskLevel"]!.GetValue<string>().Should().Be("medium");
        done.Json["transferId"]!.GetValue<string>().Should().NotBeNullOrEmpty();
        decimal.Parse(await Available(c), System.Globalization.CultureInfo.InvariantCulture).Should().Be(10m - 1.5m - 0.0005m);

        // A second send to the same address needs no questionnaire.
        var again = await Start(c, id, "0.5");
        again["status"]!.GetValue<string>().Should().Be("verification_pending");
        (await Confirm(c, again, EthAddress)).Json["status"]!.GetValue<string>().Should().Be("confirmed");
    }

    [Fact]
    public async Task Crypto_can_only_leave_through_the_withdrawal_flow_and_codes_work_once_and_expire()
    {
        var c = await NewCustomer("Bypass Attempts LLC");
        var direct = await Post(c.Owner, $"/api/v1/banking/customers/{c.Reference}/transfers",
            new { type = "crypto", fromAccountId = c.AccountId, toAddress = EthAddress, network = "ethereum", amount = "1", idempotencyKey = Key() });
        direct.ErrorCode.Should().Be("WITHDRAWAL_REQUIRED");

        // Wrong network, an invalid address, the customer's own address and duplicates are refused.
        (await Post(c.Owner, c.Url("/addresses"), new { network = "ethereum", address = "0x123" })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(c.Owner, c.Url("/addresses"), new { network = "bitcoin", address = EthAddress })).Status.Should().Be(HttpStatusCode.BadRequest);
        var own = (await Get(c.Owner, $"/api/v1/banking/customers/{c.Reference}/accounts/{c.AccountId}/receive")).Json["addresses"]![0]!["address"]!.GetValue<string>();
        (await Post(c.Owner, c.Url("/addresses"), new { network = "ethereum", address = own })).Status.Should().Be(HttpStatusCode.BadRequest);
        var id = await ActiveAddress(c, EthAddress);
        (await Post(c.Owner, c.Url("/addresses"), new { network = "ethereum", address = EthAddress })).ErrorCode.Should().Be("ADDRESS_EXISTS");

        var w = await Start(c, id, "1");
        // A code from another purpose's challenge, an expired challenge, a replayed code.
        var code = Code(c);
        var other = await Post(c.Owner, c.Url($"/challenges?purpose=unlock"));
        other.Status.Should().Be(HttpStatusCode.OK);
        (await Post(c.Owner, c.Url($"/withdrawals/{w["id"]}/confirm"), new { challengeId = other.Json["id"]!.GetValue<string>(), code, confirmAddress = EthAddress, acceptRisk = true }))
            .ErrorCode.Should().Be("CHALLENGE_INVALID");
        Security.Time.Advance(TimeSpan.FromMinutes(6));
        (await Confirm(c, w, EthAddress)).ErrorCode.Should().Be("CHALLENGE_EXPIRED");
        var fresh = await Post(c.Owner, c.Url($"/challenges?purpose=withdrawal_confirm&subject={w["id"]}"));
        fresh.Status.Should().Be(HttpStatusCode.OK, fresh.Body?.ToJsonString());
        var reuse = Code(c);
        var w2 = new JsonObject { ["id"] = w["id"]!.GetValue<string>(), ["challenge"] = new JsonObject { ["id"] = fresh.Json["id"]!.GetValue<string>() } };
        (await Confirm(c, w2, EthAddress, code: "000000")).ErrorCode.Should().Be("MFA_INVALID");
        (await Confirm(c, w2, EthAddress, code: reuse)).Json["status"]!.GetValue<string>().Should().Be("confirmed");
        (await Confirm(c, w2, EthAddress, code: reuse)).Status.Should().NotBe(HttpStatusCode.OK);

        // Five wrong codes end a challenge.
        var w3 = await Start(c, id, "0.1");
        for (var i = 0; i < 5; i++) (await Confirm(c, w3, EthAddress, code: "111111")).ErrorCode.Should().Be("MFA_INVALID");
        (await Confirm(c, w3, EthAddress)).ErrorCode.Should().Be("CHALLENGE_USED");
    }

    [Fact]
    public async Task Scam_signs_send_a_withdrawal_to_review_where_only_two_people_can_release_it_and_critical_ones_are_stopped()
    {
        var c = await NewCustomer("Scam Signs LLC");
        var id = await ActiveAddress(c, EthAddress);

        // Pressured and on a phone call: high risk, waits for the security team; nothing leaves meanwhile.
        var pressured = new
        {
            owner = "known_person", purpose = "personal", addressSource = "from_recipient", pressured = true, guaranteedProfit = "no",
            identityVerified = true, understandsIrreversible = true
        };
        var w = await Start(c, id, "2", pressured);
        w["questionnaire"]!["warning"]!.GetValue<bool>().Should().BeTrue();
        w["questionnaire"]!["warningText"]!.GetValue<string>().Should().Contain("never call you");
        var review = await Confirm(c, w, EthAddress);
        review.Json["status"]!.GetValue<string>().Should().Be("risk_review", review.Body?.ToJsonString());
        decimal.Parse(await Available(c), System.Globalization.CultureInfo.InvariantCulture).Should().Be(10m);

        // Customers and outsiders don't reach the fraud console.
        (await Get(c.Owner, "/api/v1/banking/ops/security/queue")).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Get(await As("listener@diraco.com"), "/api/v1/banking/ops/security/queue")).Status.Should().Be(HttpStatusCode.Forbidden);
        var officer = await As(Officer);
        var queue = await Get(officer, "/api/v1/banking/ops/security/queue");
        queue.Json["riskReview"]!.AsArray().Select(x => x!["id"]!.GetValue<string>()).Should().Contain(w["id"]!.GetValue<string>());
        queue.Json["openAlerts"]!.AsArray().Should().Contain(a => a!["withdrawalId"]!.GetValue<string>() == w["id"]!.GetValue<string>());

        // Release needs a second person: asking for it does nothing until someone else approves.
        var request = await Post(officer, "/api/v1/cms/approvals", new { operation = "banking.security.release", input = new { withdrawal = w["id"]!.GetValue<string>(), reason = "Customer called back on the known number." }, reason = "Checked" });
        request.Status.Should().Be(HttpStatusCode.Created, request.Body?.ToJsonString());
        (await Post(officer, $"/api/v1/cms/approvals/{request.Json["id"]}/approve", new { note = "self" })).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Get(c.Owner, c.Url($"/withdrawals/{w["id"]}"))).Json["status"]!.GetValue<string>().Should().Be("risk_review");
        var approved = await Post(await As(Approver), $"/api/v1/cms/approvals/{request.Json["id"]}/approve", new { note = "Second check done" });
        approved.Json["status"]!.GetValue<string>().Should().Be("executed", approved.Body?.ToJsonString());
        (await Get(c.Owner, c.Url($"/withdrawals/{w["id"]}"))).Json["status"]!.GetValue<string>().Should().Be("confirmed");

        // Promised profits on top: critical, stopped at once.
        var scam = new
        {
            owner = "unknown", purpose = "investment", addressSource = "chat_app", pressured = true, guaranteedProfit = "yes",
            identityVerified = false, understandsIrreversible = true, investmentWhat = "Trading bot", investmentRegulated = "not_sure", investmentProviderVerified = false
        };
        var add2 = await ActiveAddress(c, EthAddress2);
        var bad = await Start(c, add2, "1", scam, onCall: true);
        var stopped = await Confirm(c, bad, EthAddress2);
        stopped.Json["status"]!.GetValue<string>().Should().Be("rejected");
        stopped.Json["riskLevel"]!.GetValue<string>().Should().Be("critical");
        stopped.Json["riskFactors"]!.AsArray().Select(f => f!["code"]!.GetValue<string>()).Should().Contain(new[] { "on_call", "q_guaranteed_profit", "q_pressured" });
    }

    [Fact]
    public async Task A_withdrawal_on_hold_is_scored_again_and_not_released_when_its_risk_went_up()
    {
        var c = await NewCustomer("Hold Rescore LLC");
        var id = await ActiveAddress(c, EthAddress);
        var officer = await As(Officer);
        // So that a password change alone holds a send instead of sending it to review.
        (await Put(officer, "/api/v1/banking/ops/security/policy", new { weights = new Dictionary<string, int> { ["credential_change"] = 0 }, reason = "Test: holds only" }))
            .Status.Should().Be(HttpStatusCode.OK);

        var first = await Start(c, id, "1");
        var second = await Start(c, id, "1");
        var alex = await AlexId();
        (await IdentityEvent(new { eventId = "evt-" + Guid.NewGuid().ToString("N"), type = "password_changed", userId = alex })).Status.Should().Be(HttpStatusCode.OK);
        (await Confirm(c, first, EthAddress)).Json["status"]!.GetValue<string>().Should().Be("security_hold");
        (await Confirm(c, second, EthAddress)).Json["status"]!.GetValue<string>().Should().Be("security_hold");
        // New sends are refused while the hold runs.
        (await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "1", idempotencyKey = Key() })).ErrorCode.Should().Be("SECURITY_HOLD");
        // The customer can still cancel one.
        (await Post(c.Owner, c.Url($"/withdrawals/{second["id"]}/cancel"))).Json["status"]!.GetValue<string>().Should().Be("cancelled");

        // Meanwhile the policy makes first sends to an address high risk.
        (await Put(officer, "/api/v1/banking/ops/security/policy", new { weights = new Dictionary<string, int> { ["credential_change"] = 0, ["new_address"] = 60 }, reason = "Test: stricter" }))
            .Status.Should().Be(HttpStatusCode.OK);
        Security.Time.Advance(TimeSpan.FromHours(25));
        var after = await Get(c.Owner, c.Url($"/withdrawals/{first["id"]}"));
        after.Json["status"]!.GetValue<string>().Should().Be("risk_review", after.Body?.ToJsonString());
        decimal.Parse(await Available(c), System.Globalization.CultureInfo.InvariantCulture).Should().Be(10m);
        (await Put(officer, "/api/v1/banking/ops/security/policy", new { weights = new Dictionary<string, int>(), reason = "Test: back to defaults" })).Status.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Identity_events_must_be_signed_and_are_used_once_and_a_lock_stops_everything_until_a_delayed_unlock()
    {
        var c = await NewCustomer("Takeover Guard LLC");
        var id = await ActiveAddress(c, EthAddress);
        var alex = await AlexId();
        var body = new { eventId = "evt-" + Guid.NewGuid().ToString("N"), type = "email_changed", userId = alex };
        (await IdentityEvent(body, secret: null)).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await IdentityEvent(body, secret: "wrong-secret-wrong-secret")).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await IdentityEvent(body, at: Security.Time.GetUtcNow().AddMinutes(-10).ToUnixTimeSeconds())).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await IdentityEvent(body)).Json["customers"]!.GetValue<int>().Should().BeGreaterThan(0);
        (await IdentityEvent(body)).Json["customers"]!.GetValue<int>().Should().Be(0);

        // Email changed: no crypto leaves for 24 hours (recovery then immediate withdrawal is the classic takeover).
        var held = await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "1", idempotencyKey = Key() });
        held.ErrorCode.Should().Be("SECURITY_HOLD");
        Security.Time.Advance(TimeSpan.FromHours(25));

        // The lock needs no code and works at once; unlocking needs a code and then waits 24 hours.
        (await Post(c.Owner, c.Url("/lock"), new { reason = "Lost my phone" })).Json["locked"]!.GetValue<bool>().Should().BeTrue();
        (await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "1", idempotencyKey = Key() })).ErrorCode.Should().Be("SECURITY_LOCK");
        var challenge = await Post(c.Owner, c.Url("/challenges?purpose=unlock"));
        (await Post(c.Owner, c.Url("/unlock"), new { challengeId = challenge.Json["id"]!.GetValue<string>(), code = "123456" })).Status.Should().Be(HttpStatusCode.Forbidden);
        var unlock = await Post(c.Owner, c.Url("/unlock"), new { challengeId = challenge.Json["id"]!.GetValue<string>(), code = Code(c) });
        unlock.Json["locked"]!.GetValue<bool>().Should().BeTrue();
        unlock.Json["unlockAtUtc"].Should().NotBeNull();
        Security.Time.Advance(TimeSpan.FromHours(23));
        (await Get(c.Owner, c.Url(""))).Json["locked"]!.GetValue<bool>().Should().BeTrue();
        Security.Time.Advance(TimeSpan.FromHours(2));
        (await Get(c.Owner, c.Url(""))).Json["locked"]!.GetValue<bool>().Should().BeFalse();
        // A changed email still counts in the risk score for 72 hours; after that a plain first send goes through.
        Security.Time.Advance(TimeSpan.FromHours(23));
        var w = await Start(c, id, "1");
        (await Confirm(c, w, EthAddress)).Json["status"]!.GetValue<string>().Should().Be("confirmed");
    }

    [Fact]
    public async Task Blocked_addresses_are_refused_and_staff_roles_are_checked()
    {
        var officer = await As(Officer);
        const string scamAddress = "0x00000000219ab540356cbb839cbe05303d7705fa";
        var policy = await Put(officer, "/api/v1/banking/ops/security/policy", new { blockedAddresses = new[] { $"ethereum:{scamAddress}" }, reason = "Known scam address" });
        policy.Status.Should().Be(HttpStatusCode.OK, policy.Body?.ToJsonString());
        (await Put(officer, "/api/v1/banking/ops/security/policy", new { addressHoldMinutes = 5, reason = "Shorter wait" })).Status.Should().Be(HttpStatusCode.BadRequest);

        var c = await NewCustomer("Blocked Address LLC");
        (await Put(c.Owner, "/api/v1/banking/ops/security/policy", new { addressHoldMinutes = 120, reason = "Customer tries" })).Status.Should().Be(HttpStatusCode.Forbidden);
        var add = await Post(c.Owner, c.Url("/addresses"), new { network = "ethereum", address = scamAddress.ToUpperInvariant().Replace("0X", "0x") });
        add.Json["status"]!.GetValue<string>().Should().Be("blocked", add.Body?.ToJsonString());
        add.Json["challenge"].Should().BeNull();
        (await Delete(c.Owner, c.Url($"/addresses/{add.Json["id"]}"))).Status.Should().Be(HttpStatusCode.Forbidden);

        // Staff can suspend an address; a suspended address can't be used until reinstated.
        var id = await ActiveAddress(c, EthAddress);
        (await Post(officer, $"/api/v1/banking/ops/security/addresses/{id}/suspend", new { reason = "Linked to a report" })).Json["status"]!.GetValue<string>().Should().Be("suspended");
        (await Post(c.Owner, c.Url("/withdrawals"), new { accountId = c.AccountId, addressId = id, amount = "1", idempotencyKey = Key() })).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Post(officer, $"/api/v1/banking/ops/security/addresses/{id}/reinstate", new { reason = "Report was wrong" })).Json["status"]!.GetValue<string>().Should().Be("active");
        (await Put(officer, "/api/v1/banking/ops/security/policy", new { blockedAddresses = Array.Empty<string>(), reason = "Test cleanup" })).Status.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Two_confirmations_at_once_send_the_money_only_once()
    {
        var c = await NewCustomer("Double Confirm LLC");
        var id = await ActiveAddress(c, EthAddress);
        var w = await Start(c, id, "3");
        var code = Code(c);
        var replies = await Task.WhenAll(Confirm(c, w, EthAddress, code: code), Confirm(c, w, EthAddress, code: code));
        replies.Count(r => r.Status == HttpStatusCode.OK).Should().Be(1, string.Join(" | ", replies.Select(r => r.Body?.ToJsonString())));
        decimal.Parse(await Available(c), System.Globalization.CultureInfo.InvariantCulture).Should().Be(10m - 3m - 0.0005m);
    }

    [Fact]
    public async Task The_security_history_is_append_only_in_the_database()
    {
        var c = await NewCustomer("Append Only Security LLC");
        await ActiveAddress(c, EthAddress);
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        if (!db.Database.IsNpgsql()) return;
        var evt = await db.BankSecurityEvents.AsNoTracking().OrderByDescending(e => e.AtUtc).FirstAsync();
        var change = await db.BankWithdrawalAddressApprovals.AsNoTracking().FirstAsync();

        async Task Refused(string sql, params object[] args)
        {
            var act = () => db.Database.ExecuteSqlRawAsync(sql, args);
            (await act.Should().ThrowAsync<Exception>()).Which.ToString().Should().ContainEquivalentOf("append-only", sql);
        }
        await Refused("UPDATE \"BankSecurityEvents\" SET \"Type\" = 'x' WHERE \"Id\" = {0}", evt.Id);
        await Refused("DELETE FROM \"BankSecurityEvents\" WHERE \"Id\" = {0}", evt.Id);
        await Refused("UPDATE \"BankWithdrawalAddressApprovals\" SET \"ToStatus\" = 'active' WHERE \"Id\" = {0}", change.Id);
        await Refused("TRUNCATE \"BankTransactionRiskAssessments\"");
        await Refused("TRUNCATE \"BankRecipientQuestionnaires\"");
    }
}
