using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ArabicDiraco.Application.Identity;
using ArabicDiraco.Domain.Entities;
using ArabicDiraco.Domain.Enums;
using ArabicDiraco.Infrastructure.Persistence;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>
/// Sign-in through auth.diraco.com reaching the API: the API redeems the website's one-time code itself, links the
/// central identity to one API user (new account without a password, or an existing customer account with the same
/// verified email), never links or hands out staff rights, and keeps password resets for central-only accounts out.
/// </summary>
public class CentralSignInIntegrationTests : PlatformApiTestBase
{
    public CentralSignInIntegrationTests(CustomWebApplicationFactory factory) : base(factory) { }

    private static string Suffix() => Guid.NewGuid().ToString("N")[..8];

    private static CentralUser Person(string suffix, bool verified = true, string? email = null) =>
        new($"central-{suffix}", email ?? $"person_{suffix}@example.com", $"Person {suffix}", $"person.{suffix}", null,
            "https://images.example.com/p.png", null, "admin", verified);

    private Task<Reply> Exchange(string code, string? verifier = null, string app = FakeCentralAuthClient.AppKey) =>
        Post(Factory.CreateClient(), "/api/v1/auth/central/exchange", new { app, code, codeVerifier = verifier });

    private HttpClient WithToken(string token)
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private async Task<T> InDb<T>(Func<ArabicDiracoDbContext, Task<T>> read)
    {
        using var scope = Factory.Services.CreateScope();
        return await read(scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>());
    }

    [Fact]
    public async Task A_new_person_gets_one_customer_account_without_a_password_and_can_use_the_API()
    {
        var suffix = Suffix();
        var person = Person(suffix);

        var first = await Exchange(Factory.CentralAuth.Issue(person, "verifier-1"), "verifier-1");
        first.Status.Should().Be(HttpStatusCode.OK, first.Body?.ToJsonString());
        first.Json["central"]!["id"]!.GetValue<string>().Should().Be(person.Id);
        first.Json["central"]!["emailVerified"]!.GetValue<bool>().Should().BeTrue();
        first.Json["apiUnavailableReason"].Should().BeNull();
        var api = first.Json["api"]!;
        api["user"]!["role"]!.ToString().Should().BeOneOf("User", "0", "user"); // "admin" at the auth platform grants nothing here
        var userId = api["user"]!["id"]!.GetValue<Guid>();

        // The token works: the person opens a practice account.
        var client = WithToken(api["accessToken"]!.GetValue<string>());
        (await Post(client, "/api/v1/brokerage/me/open")).Status.Should().Be(HttpStatusCode.OK);

        var user = await InDb(db => db.Users.AsNoTracking().SingleAsync(u => u.Id == userId));
        user.PasswordHash.Should().BeEmpty();
        user.Role.Should().Be(UserRole.User);
        user.Email.Should().Be(person.Email);
        user.EmailConfirmed.Should().BeTrue();
        user.Username.Should().Be($"person-{suffix}");
        var link = await InDb(db => db.CentralIdentityLinks.AsNoTracking().SingleAsync(l => l.UserId == userId));
        link.Subject.Should().Be(person.Id);
        link.Issuer.Should().Be("auth.diraco.test");
        link.LinkedBy.Should().Be("new-account");
        (await InDb(db => db.OutboxMessages.AsNoTracking().AnyAsync(m => m.Type == "user.registered" && m.Version == 2 && m.ActorUserId == userId)))
            .Should().BeTrue();

        // Signing in again finds the same account.
        var again = await Exchange(Factory.CentralAuth.Issue(person with { Name = "Renamed Person" }));
        again.Status.Should().Be(HttpStatusCode.OK);
        again.Json["api"]!["user"]!["id"]!.GetValue<Guid>().Should().Be(userId);
        again.Json["api"]!["user"]!["displayName"]!.GetValue<string>().Should().Be("Renamed Person");
        (await InDb(db => db.CentralIdentityLinks.CountAsync(l => l.Subject == person.Id))).Should().Be(1);

        // No password exists, so password sign-in and a password reset both lead nowhere.
        var login = await Factory.CreateClient().PostAsJsonAsync("/api/v1/auth/login", new { email = person.Email, password = "" });
        login.IsSuccessStatusCode.Should().BeFalse();
        await Factory.CreateClient().PostAsJsonAsync("/api/v1/auth/forgot-password", new { email = person.Email });
        (await InDb(db => db.Users.AsNoTracking().Where(u => u.Id == userId).Select(u => u.PasswordResetToken).SingleAsync())).Should().BeNull();
    }

    [Fact]
    public async Task An_existing_customer_account_is_linked_only_when_the_auth_platform_verified_the_email()
    {
        var suffix = Suffix();
        var email = $"existing_{suffix}@example.com";
        var register = await Post(Factory.CreateClient(), "/api/v1/auth/register",
            new { email, username = $"existing_{suffix}", password = "P@ssword1234!", displayName = "Existing" });
        register.Status.Should().BeOneOf(HttpStatusCode.OK, HttpStatusCode.Created);
        var existingId = register.Json["user"]!["id"]!.GetValue<Guid>();

        var unverified = await Exchange(Factory.CentralAuth.Issue(Person(suffix, verified: false, email: email)));
        unverified.Status.Should().Be(HttpStatusCode.OK);
        unverified.Json["api"].Should().BeNull();
        unverified.Json["apiUnavailableReason"]!.GetValue<string>().Should().Be(CentralSignInService.ReasonEmailNotVerified);
        (await InDb(db => db.CentralIdentityLinks.AnyAsync(l => l.UserId == existingId))).Should().BeFalse();

        var verified = await Exchange(Factory.CentralAuth.Issue(Person(suffix, verified: true, email: email.ToUpperInvariant())));
        verified.Status.Should().Be(HttpStatusCode.OK, verified.Body?.ToJsonString());
        verified.Json["api"]!["user"]!["id"]!.GetValue<Guid>().Should().Be(existingId);
        (await InDb(db => db.CentralIdentityLinks.AsNoTracking().SingleAsync(l => l.UserId == existingId))).LinkedBy.Should().Be("verified-email");

        // The account's own password is left as it was.
        var login = await Factory.CreateClient().PostAsJsonAsync("/api/v1/auth/login", new { email, password = "P@ssword1234!" });
        login.StatusCode.Should().Be(HttpStatusCode.OK);

        // A second central identity with the same email can't take the account over.
        var other = await Exchange(Factory.CentralAuth.Issue(Person(Suffix(), verified: true, email: email)));
        other.Json["api"].Should().BeNull();
        other.Json["apiUnavailableReason"]!.GetValue<string>().Should().Be(CentralSignInService.ReasonEmailTaken);
    }

    [Fact]
    public async Task Staff_accounts_are_never_linked_and_a_website_session_loses_its_refresh_when_the_person_becomes_staff()
    {
        var staff = await Exchange(Factory.CentralAuth.Issue(Person(Suffix(), email: "superadmin@diraco.com")));
        staff.Status.Should().Be(HttpStatusCode.OK);
        staff.Json["api"].Should().BeNull();
        staff.Json["apiUnavailableReason"]!.GetValue<string>().Should().Be(CentralSignInService.ReasonStaff);

        var signedIn = await Exchange(Factory.CentralAuth.Issue(Person(Suffix())));
        var api = signedIn.Json["api"]!;
        var userId = api["user"]!["id"]!.GetValue<Guid>();
        var refresh1 = api["refreshToken"]!.GetValue<string>();

        var refreshed = await Post(Factory.CreateClient(), "/api/v1/auth/refresh", new { refreshToken = refresh1 });
        refreshed.Status.Should().Be(HttpStatusCode.OK, refreshed.Body?.ToJsonString());
        var refresh2 = refreshed.Json["refreshToken"]!.GetValue<string>();
        (await InDb(db => db.RefreshTokens.AsNoTracking().SingleAsync(r => r.Token == refresh2))).Origin.Should().Be("central:web");

        await InDb(async db =>
        {
            var user = await db.Users.SingleAsync(u => u.Id == userId);
            user.Role = UserRole.Editor;
            await db.SaveChangesAsync();
            return true;
        });
        var refused = await Post(Factory.CreateClient(), "/api/v1/auth/refresh", new { refreshToken = refresh2 });
        refused.Status.Should().NotBe(HttpStatusCode.OK);

        var after = await Exchange(Factory.CentralAuth.Issue(Person(Suffix(), email: (await InDb(db => db.Users.Where(u => u.Id == userId).Select(u => u.Email).SingleAsync())))));
        after.Json["api"].Should().BeNull();
    }

    [Fact]
    public async Task Codes_are_checked_by_the_auth_platform_and_used_once()
    {
        var person = Person(Suffix());
        var code = Factory.CentralAuth.Issue(person, "right-verifier");

        (await Exchange(code, "wrong-verifier")).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Exchange(code, "right-verifier")).Status.Should().Be(HttpStatusCode.BadRequest, "the code was spent by the first try");

        var once = Factory.CentralAuth.Issue(person);
        (await Exchange(once)).Status.Should().Be(HttpStatusCode.OK);
        var replay = await Exchange(once);
        replay.Status.Should().Be(HttpStatusCode.BadRequest);
        replay.ErrorCode.Should().Be("INVALID_CODE");

        (await Exchange(Factory.CentralAuth.IssueOutcome(CentralCodeOutcome.Blocked))).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Exchange(Factory.CentralAuth.IssueOutcome(CentralCodeOutcome.Unavailable))).Status.Should().Be(HttpStatusCode.ServiceUnavailable);

        var calls = Factory.CentralAuth.Calls;
        var unknown = await Exchange(Factory.CentralAuth.Issue(person), app: "other-site");
        unknown.Status.Should().Be(HttpStatusCode.BadRequest);
        unknown.ErrorCode.Should().Be("UNKNOWN_APP");
        (await Exchange("", app: FakeCentralAuthClient.AppKey)).Status.Should().Be(HttpStatusCode.BadRequest);
        Factory.CentralAuth.Calls.Should().Be(calls, "nothing is sent to the auth platform for an unknown website or an empty code");
    }

    [Fact]
    public async Task A_suspended_account_signs_in_at_the_website_but_gets_no_API_access()
    {
        var person = Person(Suffix());
        var userId = (await Exchange(Factory.CentralAuth.Issue(person))).Json["api"]!["user"]!["id"]!.GetValue<Guid>();
        await InDb(async db =>
        {
            (await db.Users.SingleAsync(u => u.Id == userId)).Status = UserStatus.Suspended;
            await db.SaveChangesAsync();
            return true;
        });
        var reply = await Exchange(Factory.CentralAuth.Issue(person));
        reply.Status.Should().Be(HttpStatusCode.OK);
        reply.Json["api"].Should().BeNull();
        reply.Json["apiUnavailableReason"]!.GetValue<string>().Should().Be(CentralSignInService.ReasonNotActive);
    }
}
