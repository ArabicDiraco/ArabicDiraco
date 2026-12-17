using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ArabicDiraco.Infrastructure.Persistence;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>
/// Wireless Gateway security over HTTP, as the Diraco Pay site's server and the fraud desk use it: a failed pairing locks
/// for an hour, a second one within 30 days blocks Wireless with a security hold and a fraud case, money can't leave the
/// person's accounts while the hold is on, and staff lift it only after contacting the customer and not before 3 hours.
/// </summary>
public class WirelessSecurityIntegrationTests : PlatformApiTestBase, IClassFixture<DiracoPayWebApplicationFactory>
{
    private const string Officer = "superadmin@diraco.com";

    public WirelessSecurityIntegrationTests(DiracoPayWebApplicationFactory factory) : base(factory) { }

    private HttpClient Service(string? key = DiracoPayWebApplicationFactory.Key)
    {
        var client = Factory.CreateClient();
        if (key is not null) client.DefaultRequestHeaders.Add("X-Diraco-Pay-Key", key);
        return client;
    }

    private static string Key() => "test-" + Guid.NewGuid().ToString("N");

    private sealed record Person(string Central, string Email, HttpClient Bank, string Customer, string AccountId, string AccountNumber);

    /// <summary>A person signed in through Diraco Pay (full access, as the Diro app gets), with a verified personal customer.</summary>
    private async Task<Person> PersonAsync(string name, string? fund = null)
    {
        var central = "authentic|" + Guid.NewGuid().ToString("N");
        var email = $"wave-{Guid.NewGuid():N}@example.com";
        var session = await Service().PostAsJsonAsync("/api/v1/diraco-pay/session", new { centralUserId = central, email, name, access = "full" });
        session.StatusCode.Should().Be(HttpStatusCode.OK, await session.Content.ReadAsStringAsync());
        var token = JsonNode.Parse(await session.Content.ReadAsStringAsync())!["accessToken"]!.GetValue<string>();
        var bank = Factory.CreateClient();
        bank.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var register = await Post(bank, "/api/v1/banking/customers", new { type = "personal", legalName = name, dateOfBirth = "1990-01-01", currency = "AED" });
        register.Status.Should().Be(HttpStatusCode.Created, register.Body?.ToJsonString());
        var reference = register.Json["reference"]!.GetValue<string>();
        var officer = await As(Officer);
        var cases = (await Get(officer, "/api/v1/banking/ops/cases?status=active&type=kyc&pageSize=100")).Json["items"]!.AsArray();
        var kyc = cases.First(c => c!["customerReference"]!.GetValue<string>() == reference)!;
        (await Post(officer, $"/api/v1/banking/ops/cases/{kyc["id"]}/decide", new { outcome = "verified", note = "Checked in the sandbox." }))
            .Status.Should().Be(HttpStatusCode.OK);
        var account = (await Get(bank, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray().First()!;
        var person = new Person(central, email, bank, reference, account["id"]!.GetValue<string>(), account["number"]!.GetValue<string>());
        if (fund is not null)
            (await Post(officer, "/api/v1/banking/ops/sandbox/fund", new { accountNumber = person.AccountNumber, amount = fund, idempotencyKey = Key() }))
                .Status.Should().Be(HttpStatusCode.Created);
        return person;
    }

    private async Task<JsonNode> StatusOf(string central)
    {
        var r = await Get(Service(), $"/api/v1/diraco-pay/wave/status?centralUserId={Uri.EscapeDataString(central)}");
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        return r.Json;
    }

    private async Task<JsonNode> Fail(Person p, string kind)
    {
        var r = await Post(Service(), "/api/v1/diraco-pay/wave/failures", new
        {
            centralUserId = p.Central, email = p.Email, kind, pairingId = "gp_" + Guid.NewGuid().ToString("N")[..20], browser = "Chrome on macOS", ip = "192.168.1.20"
        });
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        return r.Json;
    }

    private static Task<Reply> Pay(Person from, Person to, string amount = "10") =>
        Post(from.Bank, $"/api/v1/banking/customers/{from.Customer}/transfers",
            new { type = "internal", fromAccountId = from.AccountId, toAccountNumber = to.AccountNumber, amount, idempotencyKey = Key() });

    [Fact]
    public async Task The_wave_endpoints_need_the_service_key_and_valid_input()
    {
        (await Get(Service(null), "/api/v1/diraco-pay/wave/status?centralUserId=x")).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Get(Service("wrong-key-0123456789-0123456789-0123"), "/api/v1/diraco-pay/wave/status?centralUserId=x")).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Post(Service(null), "/api/v1/diraco-pay/wave/failures", new { centralUserId = "x", kind = "not_me" })).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Post(Service(null), "/api/v1/diraco-pay/wave/audit", new { events = Array.Empty<object>() })).Status.Should().Be(HttpStatusCode.Unauthorized);

        (await Get(Service(), "/api/v1/diraco-pay/wave/status")).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(Service(), "/api/v1/diraco-pay/wave/failures", new { centralUserId = "someone", kind = "guessed_wrong" })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(Service(), "/api/v1/diraco-pay/wave/failures", new { centralUserId = "", kind = "not_me" })).Status.Should().Be(HttpStatusCode.BadRequest);

        var fresh = await StatusOf("authentic|" + Guid.NewGuid().ToString("N"));
        fresh["state"]!.GetValue<string>().Should().Be("ok");
        fresh["failures"]!.GetValue<int>().Should().Be(0);
        fresh["caseRef"].Should().BeNull();
    }

    [Fact]
    public async Task A_second_failed_pairing_blocks_money_out_until_the_fraud_desk_lifts_the_hold()
    {
        var sara = await PersonAsync("Sara Wave", fund: "500");
        var omar = await PersonAsync("Omar Wave");
        (await Pay(sara, omar)).Status.Should().Be(HttpStatusCode.Created, "before any failure, money goes out normally");

        // First failure: locked for an hour.
        var first = await Fail(sara, "not_me");
        first["newlyBlocked"]!.GetValue<bool>().Should().BeFalse();
        first["security"]!["state"]!.GetValue<string>().Should().Be("locked");
        first["security"]!["failures"]!.GetValue<int>().Should().Be(1);
        first["security"]!["until"]!.GetValue<DateTime>().Should().BeCloseTo(DateTime.UtcNow.AddHours(1), TimeSpan.FromMinutes(1));
        (await StatusOf(sara.Central))["state"]!.GetValue<string>().Should().Be("locked");
        (await Pay(sara, omar)).Status.Should().Be(HttpStatusCode.Created, "a lock only stops Wireless, not payments");

        // Second failure within 30 days: blocked, a hold and a fraud case.
        var second = await Fail(sara, "rejected_in_authentic");
        second["newlyBlocked"]!.GetValue<bool>().Should().BeTrue();
        var security = second["security"]!;
        security["state"]!.GetValue<string>().Should().Be("blocked");
        var caseRef = security["caseRef"]!.GetValue<string>();
        caseRef.Should().MatchRegex(@"^FC-\d{8}-[A-HJ-NP-Z2-9]{5}$");
        var since = security["since"]!.GetValue<DateTime>();
        security["notBefore"]!.GetValue<DateTime>().Should().BeCloseTo(since.AddHours(3), TimeSpan.FromSeconds(1));
        security["endsAt"]!.GetValue<DateTime>().Should().BeCloseTo(since.AddDays(30), TimeSpan.FromSeconds(1));

        // A third report changes nothing: same hold, not "newly" blocked.
        var third = await Fail(sara, "key_mismatch");
        third["newlyBlocked"]!.GetValue<bool>().Should().BeFalse();
        third["security"]!["caseRef"]!.GetValue<string>().Should().Be(caseRef);

        // Money out is refused, in every way the API offers; reading still works.
        var refused = await Pay(sara, omar);
        refused.Status.Should().Be(HttpStatusCode.Conflict);
        refused.ErrorCode.Should().Be("SECURITY_HOLD");
        refused.Body!.ToJsonString().Should().Contain(caseRef);
        var diroSend = await Post(sara.Bank, $"/api/v1/diro/accounts/{sara.Customer}/send?mode=test", new { to = omar.Email, amount = 500, currency = "EUR", idempotencyKey = Key() });
        diroSend.Status.Should().Be(HttpStatusCode.Conflict, diroSend.Body?.ToJsonString());
        diroSend.ErrorCode.Should().Be("SECURITY_HOLD");
        (await Get(sara.Bank, $"/api/v1/banking/customers/{sara.Customer}/accounts")).Status.Should().Be(HttpStatusCode.OK);
        (await Pay(omar, sara)).Status.Should().NotBe(HttpStatusCode.Conflict, "the hold is on Sara, not on people paying her");

        // The fraud desk sees a high-severity case on Sara's customer, and the hold.
        var officer = await As(Officer);
        var cases = (await Get(officer, "/api/v1/banking/ops/cases?status=active&type=monitoring&pageSize=100")).Json["items"]!.AsArray();
        var fraud = cases.Single(c => c!["customerReference"]!.GetValue<string>() == sara.Customer)!;
        fraud["severity"]!.GetValue<string>().Should().Be("high");
        fraud["reason"]!.GetValue<string>().Should().Contain(caseRef);
        var holds = (await Get(officer, "/api/v1/banking/ops/security-holds?status=active&pageSize=100")).Json["items"]!.AsArray();
        var hold = holds.Single(h => h!["caseReference"]!.GetValue<string>() == caseRef)!;
        hold["canRelease"]!.GetValue<bool>().Should().BeFalse();
        hold["failures"]!.AsArray().Select(f => f!.GetValue<string>()).Should().Equal("not_me", "rejected_in_authentic");
        hold["caseReferences"]!.AsArray().Should().ContainSingle();
        var id = hold["id"]!.GetValue<string>();

        // Not before contact, and not before 3 hours.
        var tooSoon = await Post(officer, $"/api/v1/banking/ops/security-holds/{id}/release", new { note = "Spoke with the customer." });
        tooSoon.Status.Should().Be(HttpStatusCode.Conflict);
        tooSoon.ErrorCode.Should().Be("HOLD_NOT_CONTACTED");
        (await Post(officer, $"/api/v1/banking/ops/security-holds/{id}/contact", new { channel = "fax", note = "x" })).Status.Should().Be(HttpStatusCode.BadRequest);
        var contacted = await Post(officer, $"/api/v1/banking/ops/security-holds/{id}/contact", new { channel = "phone", note = "Called; the customer confirmed they were not pairing." });
        contacted.Status.Should().Be(HttpStatusCode.OK, contacted.Body?.ToJsonString());
        contacted.Json["contactChannel"]!.GetValue<string>().Should().Be("phone");
        var early = await Post(officer, $"/api/v1/banking/ops/security-holds/{id}/release", new { note = "Customer confirmed." });
        early.Status.Should().Be(HttpStatusCode.Conflict);
        early.ErrorCode.Should().Be("HOLD_TOO_EARLY");

        // Three hours later (the whole hold moves back in time, as the database requires a consistent window).
        await ShiftHoldAsync(caseRef, TimeSpan.FromHours(3) + TimeSpan.FromMinutes(5));
        var released = await Post(officer, $"/api/v1/banking/ops/security-holds/{id}/release", new { note = "Customer confirmed by phone; new phone, old browser tried." });
        released.Status.Should().Be(HttpStatusCode.OK, released.Body?.ToJsonString());
        released.Json["status"]!.GetValue<string>().Should().Be("released");
        released.Json["events"]!.AsArray().Select(e => e!["type"]!.GetValue<string>()).Should().Equal("opened", "contacted", "released");
        (await Post(officer, $"/api/v1/banking/ops/security-holds/{id}/release", new { note = "Again." })).ErrorCode.Should().Be("HOLD_RELEASED");

        // A fresh start: failures from before the hold no longer count, and money goes out again.
        var after = await StatusOf(sara.Central);
        after["state"]!.GetValue<string>().Should().Be("ok");
        after["failures"]!.GetValue<int>().Should().Be(0);
        (await Pay(sara, omar)).Status.Should().Be(HttpStatusCode.Created);

        // The report for the fraud desk (and, when the law requires it, the authorities); exporting it is recorded.
        var report = await officer.GetAsync($"/api/v1/banking/ops/security-holds/{id}/report");
        report.StatusCode.Should().Be(HttpStatusCode.OK);
        report.Content.Headers.ContentType!.MediaType.Should().Be("application/json");
        report.Content.Headers.ContentDisposition!.FileNameStar.Should().Be($"{caseRef}.json");
        var doc = JsonNode.Parse(await report.Content.ReadAsStringAsync())!;
        doc["hold"]!["caseReference"]!.GetValue<string>().Should().Be(caseRef);
        doc["failures"]!.AsArray().Should().HaveCount(2);
        doc["complianceCases"]!.AsArray().Should().ContainSingle();
        (await Get(officer, $"/api/v1/banking/ops/security-holds/{id}")).Json["events"]!.AsArray()
            .Select(e => e!["type"]!.GetValue<string>()).Should().Contain("report_exported");
    }

    [Fact]
    public async Task Only_compliance_staff_see_and_lift_holds()
    {
        var person = await PersonAsync("Nadia Wave");
        await Fail(person, "not_me");
        var blocked = await Fail(person, "not_me");
        blocked["security"]!["state"]!.GetValue<string>().Should().Be("blocked");

        (await Get(person.Bank, "/api/v1/banking/ops/security-holds")).Status.Should().BeOneOf(HttpStatusCode.Forbidden, HttpStatusCode.NotFound);
        var officer = await As(Officer);
        var holds = (await Get(officer, "/api/v1/banking/ops/security-holds?pageSize=100")).Json["items"]!.AsArray();
        var id = holds.Single(h => h!["centralUserId"]!.GetValue<string>() == person.Central)!["id"]!.GetValue<string>();
        (await Post(person.Bank, $"/api/v1/banking/ops/security-holds/{id}/contact", new { channel = "email", note = "I am fine." }))
            .Status.Should().BeOneOf(HttpStatusCode.Forbidden, HttpStatusCode.NotFound);
        (await Get(Factory.CreateClient(), $"/api/v1/banking/ops/security-holds/{id}/report")).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Get(officer, "/api/v1/banking/ops/security-holds?status=nonsense")).Status.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Gateway_audit_events_are_kept_without_secrets()
    {
        var central = "authentic|" + Guid.NewGuid().ToString("N");
        var events = new JsonArray
        {
            new JsonObject
            {
                ["at"] = "2026-12-16T07:00:00.000Z", ["type"] = "pairing_approved", ["userId"] = central, ["pairingId"] = "gp_audit_1",
                ["accessToken"] = "eyJ-should-not-be-kept", ["sdp"] = "v=0 o=- 1 2 IN IP4 192.168.1.2",
                ["security"] = new JsonObject { ["state"] = "ok", ["clientSecret"] = "nope" }, ["code"] = "123456", ["browser"] = "Safari on macOS"
            },
            new JsonObject { ["type"] = "file_sent", ["userId"] = central, ["pairingId"] = "gp_audit_1", ["name"] = "Statement.pdf", ["note"] = new string('x', 5000) },
            new JsonObject { ["type"] = "Not A Type!", ["userId"] = central },
            "not an object"
        };
        var r = await Post(Service(), "/api/v1/diraco-pay/wave/audit", new JsonObject { ["events"] = events });
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        r.Json["accepted"]!.GetValue<int>().Should().Be(2);

        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        var stored = await db.WaveAuditEvents.AsNoTracking().Where(e => e.CentralUserId == central).OrderBy(e => e.Type).ToListAsync();
        stored.Select(e => e.Type).Should().Equal("file_sent", "pairing_approved");
        var approved = stored.Single(e => e.Type == "pairing_approved");
        approved.PairingId.Should().Be("gp_audit_1");
        approved.ReportedAtUtc.Should().Be(new DateTime(2026, 12, 16, 7, 0, 0, DateTimeKind.Utc));
        approved.DataJson.Should().Contain("Safari on macOS").And.NotContain("eyJ").And.NotContain("v=0").And.NotContain("nope").And.NotContain("123456");
        stored.Single(e => e.Type == "file_sent").DataJson.Should().Contain("truncated").And.NotContain("xxxx");

        var tooMany = new JsonArray();
        for (var i = 0; i < 101; i++) tooMany.Add(new JsonObject { ["type"] = "heartbeat" });
        (await Post(Service(), "/api/v1/diraco-pay/wave/audit", new JsonObject { ["events"] = tooMany })).Status.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task On_PostgreSQL_holds_and_failures_cannot_be_erased_or_bent_even_directly()
    {
        var person = await PersonAsync("Yusuf Wave");
        await Fail(person, "not_me");
        var caseRef = (await Fail(person, "key_mismatch"))["security"]!["caseRef"]!.GetValue<string>();

        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        if (!db.Database.IsNpgsql()) return; // The guards exist only on PostgreSQL.

        var hold = await db.WirelessSecurityHolds.AsNoTracking().SingleAsync(h => h.CaseReference == caseRef);
        async Task Refused(string sql, string reason, params object[] parameters)
        {
            var act = () => db.Database.ExecuteSqlRawAsync(sql, parameters);
            (await act.Should().ThrowAsync<Exception>()).Which.ToString().Should().ContainEquivalentOf(reason, sql);
        }

        // Nothing that led to the hold can be removed or rewritten.
        await Refused("DELETE FROM \"WirelessSecurityHolds\" WHERE \"Id\" = {0}", "append-only", hold.Id);
        await Refused("TRUNCATE \"WirelessSecurityHolds\" CASCADE", "append-only");
        await Refused("UPDATE \"WaveFailures\" SET \"Kind\" = 'not_me' WHERE \"CentralUserId\" = {0}", "append-only", person.Central);
        await Refused("DELETE FROM \"WaveFailures\" WHERE \"CentralUserId\" = {0}", "append-only", person.Central);
        await Refused("UPDATE \"WirelessSecurityHoldEvents\" SET \"Note\" = 'rewritten' WHERE \"HoldId\" = {0}", "append-only", hold.Id);
        await Refused("DELETE FROM \"WirelessSecurityHoldEvents\" WHERE \"HoldId\" = {0}", "append-only", hold.Id);

        // The hold's window: at least 3 hours, at most 30 days; lifted only after contact and after the earliest end.
        await Refused("UPDATE \"WirelessSecurityHolds\" SET \"EndsAtUtc\" = \"StartsAtUtc\" + interval '31 days' WHERE \"Id\" = {0}", "CK_WirelessSecurityHolds_window", hold.Id);
        await Refused("UPDATE \"WirelessSecurityHolds\" SET \"NotBeforeUtc\" = \"StartsAtUtc\" + interval '1 hour' WHERE \"Id\" = {0}", "CK_WirelessSecurityHolds_window", hold.Id);
        await Refused("UPDATE \"WirelessSecurityHolds\" SET \"ReleasedAtUtc\" = \"NotBeforeUtc\", \"ReleasedByUserId\" = {1} WHERE \"Id\" = {0}", "CK_WirelessSecurityHolds_release", hold.Id, Guid.NewGuid());
        await Refused("UPDATE \"WirelessSecurityHolds\" SET \"ContactedAtUtc\" = now(), \"ContactChannel\" = 'whatsapp' WHERE \"Id\" = {0}", "CK_WirelessSecurityHolds_contact", hold.Id);
        await Refused("UPDATE \"WirelessSecurityHolds\" SET \"ContactedAtUtc\" = now(), \"ContactChannel\" = 'phone', \"ReleasedAtUtc\" = \"StartsAtUtc\" + interval '1 hour', \"ReleasedByUserId\" = {1} WHERE \"Id\" = {0}",
            "CK_WirelessSecurityHolds_release", hold.Id, Guid.NewGuid());
        await Refused("INSERT INTO \"WaveFailures\" (\"Id\", \"CentralUserId\", \"Kind\", \"PairingId\", \"Browser\", \"IpAddress\", \"AtUtc\") VALUES ({0}, {1}, 'timeout', 'gp_x', 'x', 'x', now())",
            "CK_WaveFailures_kind", Guid.NewGuid(), person.Central);

        var stored = await db.WirelessSecurityHolds.AsNoTracking().SingleAsync(h => h.Id == hold.Id);
        stored.ReleasedAtUtc.Should().BeNull();
        stored.EndsAtUtc.Should().Be(hold.EndsAtUtc);
        (await db.WaveFailures.AsNoTracking().CountAsync(f => f.CentralUserId == person.Central)).Should().Be(2);
        (await StatusOf(person.Central))["state"]!.GetValue<string>().Should().Be("blocked");
    }

    /// <summary>Moves a hold back in time, as if it had started <paramref name="by"/> earlier.</summary>
    private async Task ShiftHoldAsync(string caseReference, TimeSpan by)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        var hold = await db.WirelessSecurityHolds.SingleAsync(h => h.CaseReference == caseReference);
        hold.StartsAtUtc -= by;
        hold.NotBeforeUtc -= by;
        hold.EndsAtUtc -= by;
        hold.Version = Guid.NewGuid();
        await db.SaveChangesAsync();
    }
}
