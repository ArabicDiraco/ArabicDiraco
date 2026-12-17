using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

public sealed class DiracoPayWebApplicationFactory : CustomWebApplicationFactory
{
    public const string Key = "test-diraco-pay-service-key-0123456789abcdef";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureAppConfiguration((_, config) =>
            config.AddInMemoryCollection(new Dictionary<string, string?> { ["DiracoPay:ServiceKey"] = Key }));
    }
}

public class DiracoPayIntegrationTests : IClassFixture<DiracoPayWebApplicationFactory>
{
    private readonly DiracoPayWebApplicationFactory _factory;

    public DiracoPayIntegrationTests(DiracoPayWebApplicationFactory factory) => _factory = factory;

    private HttpClient Client(string? key = DiracoPayWebApplicationFactory.Key)
    {
        var client = _factory.CreateClient();
        if (key is not null) client.DefaultRequestHeaders.Add("X-Diraco-Pay-Key", key);
        return client;
    }

    private static object Body(string idem, string? user = "central-user-1", decimal amount = 250.50m, string reference = "INV-2026-001") => new
    {
        amount,
        currency = "EUR",
        reference,
        payerName = "Example Trading LLC",
        payerEmail = "billing@example.com",
        note = "December invoice",
        centralUserId = user,
        idempotencyKey = idem
    };

    [Fact]
    public async Task Without_or_with_a_wrong_key_nothing_is_served()
    {
        (await Client(null).GetAsync("/api/v1/diraco-pay/receipts?centralUserId=x")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await Client("wrong").PostAsJsonAsync("/api/v1/diraco-pay/receipts", Body(Guid.NewGuid().ToString("N"))))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Without_a_configured_key_the_api_says_it_is_not_configured()
    {
        using var plain = new CustomWebApplicationFactory();
        var client = plain.CreateClient();
        client.DefaultRequestHeaders.Add("X-Diraco-Pay-Key", DiracoPayWebApplicationFactory.Key);
        (await client.GetAsync("/api/v1/diraco-pay/receipts?centralUserId=x")).StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
    }

    [Fact]
    public async Task A_confirmed_payment_becomes_a_test_receipt_and_a_retry_returns_the_same_one()
    {
        var client = Client();
        var idem = Guid.NewGuid().ToString("N");
        var first = await client.PostAsJsonAsync("/api/v1/diraco-pay/receipts", Body(idem));
        first.StatusCode.Should().Be(HttpStatusCode.OK);
        var receipt = JsonNode.Parse(await first.Content.ReadAsStringAsync())!;
        receipt["id"]!.GetValue<string>().Should().MatchRegex("^DP-[0-9A-F]{10}$");
        receipt["amount"]!.GetValue<decimal>().Should().Be(250.50m);
        receipt["status"]!.GetValue<string>().Should().Be("test");

        var again = JsonNode.Parse(await (await client.PostAsJsonAsync("/api/v1/diraco-pay/receipts", Body(idem))).Content.ReadAsStringAsync())!;
        again["id"]!.GetValue<string>().Should().Be(receipt["id"]!.GetValue<string>());

        // Someone else can't reuse the key to read this receipt.
        (await client.PostAsJsonAsync("/api/v1/diraco-pay/receipts", Body(idem, user: "central-user-2"))).StatusCode.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task A_receipt_is_only_shown_to_its_owner_and_listed_for_them()
    {
        var client = Client();
        var owner = "owner-" + Guid.NewGuid().ToString("N");
        var made = JsonNode.Parse(await (await client.PostAsJsonAsync("/api/v1/diraco-pay/receipts", Body(Guid.NewGuid().ToString("N"), owner))).Content.ReadAsStringAsync())!;
        var number = made["id"]!.GetValue<string>();

        (await client.GetAsync($"/api/v1/diraco-pay/receipts/{number}?centralUserId={owner}")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await client.GetAsync($"/api/v1/diraco-pay/receipts/{number}?centralUserId=someone-else")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.GetAsync($"/api/v1/diraco-pay/receipts/{number}")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        var list = JsonNode.Parse(await client.GetStringAsync($"/api/v1/diraco-pay/receipts?centralUserId={owner}"))!.AsArray();
        list.Select(r => r!["id"]!.GetValue<string>()).Should().Equal(number);
    }

    [Fact]
    public async Task A_receipt_made_signed_out_is_shown_by_its_number()
    {
        var client = Client();
        var made = JsonNode.Parse(await (await client.PostAsJsonAsync("/api/v1/diraco-pay/receipts", Body(Guid.NewGuid().ToString("N"), user: null))).Content.ReadAsStringAsync())!;
        (await client.GetAsync($"/api/v1/diraco-pay/receipts/{made["id"]!.GetValue<string>()}")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Theory]
    [InlineData(0.5, "INV-1")]
    [InlineData(10.123, "INV-1")]
    [InlineData(2_000_000, "INV-1")]
    [InlineData(10, "")]
    [InlineData(10, "<script>")]
    public async Task Invalid_details_are_refused(double amount, string reference)
    {
        var response = await Client().PostAsJsonAsync("/api/v1/diraco-pay/receipts", Body(Guid.NewGuid().ToString("N"), amount: (decimal)amount, reference: reference));
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    // ------------------------------------------------------------------ Sign-in link for banking

    private async Task<JsonNode> Session(string central, string email, string name = "Pay Person", string access = "full")
    {
        var r = await Client().PostAsJsonAsync("/api/v1/diraco-pay/session", new { centralUserId = central, email, name, access });
        r.StatusCode.Should().Be(HttpStatusCode.OK, await r.Content.ReadAsStringAsync());
        return JsonNode.Parse(await r.Content.ReadAsStringAsync())!;
    }

    private HttpClient Bearer(JsonNode session)
    {
        var c = _factory.CreateClient();
        c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session["accessToken"]!.GetValue<string>());
        return c;
    }

    [Fact]
    public async Task A_central_account_gets_one_platform_user_and_can_open_a_bank_customer()
    {
        var central = "auth0|" + Guid.NewGuid().ToString("N");
        var email = $"payer-{Guid.NewGuid():N}@example.com";
        var first = await Session(central, email);
        var again = await Session(central, email, "Pay Person Renamed");
        again["userId"]!.GetValue<string>().Should().Be(first["userId"]!.GetValue<string>());

        var bank = Bearer(again);
        (await bank.GetAsync("/api/v1/banking/customers")).StatusCode.Should().Be(HttpStatusCode.OK);
        var register = await bank.PostAsJsonAsync("/api/v1/banking/customers", new { type = "personal", legalName = "Pay Person", dateOfBirth = "1990-01-01", currency = "AED" });
        register.StatusCode.Should().Be(HttpStatusCode.Created, await register.Content.ReadAsStringAsync());

        // Staff pages stay closed to a Diraco Pay user.
        (await bank.GetAsync("/api/v1/banking/ops/summary")).StatusCode.Should().BeOneOf(HttpStatusCode.Forbidden, HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Signing_in_with_a_staff_email_never_gives_the_staff_account()
    {
        var session = await Session("auth0|" + Guid.NewGuid().ToString("N"), "superadmin@diraco.com");
        var bank = Bearer(session);
        (await bank.GetAsync("/api/v1/banking/ops/summary")).StatusCode.Should().BeOneOf(HttpStatusCode.Forbidden, HttpStatusCode.NotFound);
        var me = JsonNode.Parse(await (await bank.GetAsync("/api/v1/auth/me")).Content.ReadAsStringAsync());
        me?.ToJsonString().Should().NotContain("superadmin@diraco.com");
    }

    [Fact]
    public async Task A_website_session_is_read_only_by_default()
    {
        var central = "auth0|" + Guid.NewGuid().ToString("N");
        var email = $"viewer-{Guid.NewGuid():N}@example.com";
        var r = await Client().PostAsJsonAsync("/api/v1/diraco-pay/session", new { centralUserId = central, email, name = "Viewer" });
        r.StatusCode.Should().Be(HttpStatusCode.OK);
        var session = JsonNode.Parse(await r.Content.ReadAsStringAsync())!;
        session["access"]!.GetValue<string>().Should().Be("read");

        var bank = Bearer(session);
        (await bank.GetAsync("/api/v1/banking/customers")).StatusCode.Should().Be(HttpStatusCode.OK);
        var register = await bank.PostAsJsonAsync("/api/v1/banking/customers", new { type = "personal", legalName = "Viewer", dateOfBirth = "1990-01-01", currency = "AED" });
        register.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await register.Content.ReadAsStringAsync()).Should().Contain("read_only");
        (await bank.DeleteAsync("/api/v1/banking/customers")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        // The Diro app's broker asks for full access for the same person.
        var full = Bearer(await Session(central, email, "Viewer", "full"));
        (await full.PostAsJsonAsync("/api/v1/banking/customers", new { type = "personal", legalName = "Viewer", dateOfBirth = "1990-01-01", currency = "AED" }))
            .StatusCode.Should().Be(HttpStatusCode.Created);
    }

    [Fact]
    public async Task A_session_needs_the_key_and_a_valid_email()
    {
        (await Client(null).PostAsJsonAsync("/api/v1/diraco-pay/session", new { centralUserId = "x", email = "a@example.com" })).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await Client().PostAsJsonAsync("/api/v1/diraco-pay/session", new { centralUserId = "x", email = "nope" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await Client().PostAsJsonAsync("/api/v1/diraco-pay/session", new { centralUserId = "", email = "a@example.com" })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }
}
