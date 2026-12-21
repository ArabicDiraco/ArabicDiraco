using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>
/// Getting paid (sandbox): a business makes payment links, a payer pays them through the Pay site (service key) by card
/// or with crypto, the business receives the amount minus the fee, and its sales add up.
/// </summary>
public class BankingPaymentLinkIntegrationTests : PlatformApiTestBase, IClassFixture<DiracoPayWebApplicationFactory>
{
    private const string Officer = "superadmin@diraco.com";

    public BankingPaymentLinkIntegrationTests(DiracoPayWebApplicationFactory factory) : base(factory) { }

    private static string Key() => "test-" + Guid.NewGuid().ToString("N");

    private HttpClient Pay(string? key = DiracoPayWebApplicationFactory.Key)
    {
        var client = Factory.CreateClient();
        if (key is not null) client.DefaultRequestHeaders.Add("X-Diraco-Pay-Key", key);
        return client;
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

    private static async Task<(HttpStatusCode Status, JsonNode? Json)> Call(Task<HttpResponseMessage> request)
    {
        var response = await request;
        var text = await response.Content.ReadAsStringAsync();
        return (response.StatusCode, string.IsNullOrEmpty(text) ? null : JsonNode.Parse(text));
    }

    [Fact]
    public async Task A_one_off_link_is_paid_once_by_card_and_the_business_gets_the_amount_minus_the_fee()
    {
        var (owner, reference, aed) = await Business("Link Card Cafe LLC");
        var created = await Post(owner, $"/api/v1/banking/customers/{reference}/payment-links",
            new { accountId = aed, title = "Invoice 1042", description = "Catering, 11 December", amount = "100", reusable = false });
        created.Status.Should().Be(HttpStatusCode.Created, created.Body?.ToJsonString());
        var code = created.Json["code"]!.GetValue<string>();
        code.Should().MatchRegex("^[2-9A-HJ-NP-Z]{10}$");

        var link = await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}"));
        link.Status.Should().Be(HttpStatusCode.OK);
        link.Json!["businessName"]!.GetValue<string>().Should().Be("Link Card Cafe LLC");
        link.Json["amount"]!.GetValue<string>().Should().Be("100.00");
        link.Json["status"]!.GetValue<string>().Should().Be("active");
        link.Json["crypto"]!.AsArray().Select(c => c!["asset"]!.GetValue<string>()).Should().Equal("USDC", "BTC", "ETH");
        // A payer never sees the account.
        link.Json.ToJsonString().Should().NotContain("ADC").And.NotContain(aed);

        var key = Key();
        var paid = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Mariam Saeed", payerEmail = "mariam@example.com", idempotencyKey = key }));
        paid.Status.Should().Be(HttpStatusCode.Created, paid.Json?.ToJsonString());
        var receipt = paid.Json!["reference"]!.GetValue<string>();
        receipt.Should().StartWith("LP-");
        paid.Json["amount"]!.GetValue<string>().Should().Be("100.00");
        paid.Json["sandbox"]!.GetValue<bool>().Should().BeTrue();

        // A retry with the same key gives the same payment; a new payment is refused because the link is paid.
        var again = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Mariam Saeed", idempotencyKey = key }));
        again.Json!["reference"]!.GetValue<string>().Should().Be(receipt);
        var second = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Someone Else", idempotencyKey = Key() }));
        second.Status.Should().Be(HttpStatusCode.Conflict);
        (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}"))).Json!["status"]!.GetValue<string>().Should().Be("paid");

        // 1.5% card fee: 98.50 lands on the account.
        (await Available(owner, reference, aed)).Should().Be("98.50");
        var sales = (await Get(owner, $"/api/v1/banking/customers/{reference}/sales")).Json;
        var aedTotals = sales["totals"]!.AsArray().First(t => t!["currency"]!.GetValue<string>() == "AED")!;
        aedTotals["today"]!.GetValue<string>().Should().Be("100.00");
        aedTotals["netMonth"]!.GetValue<string>().Should().Be("98.50");
        aedTotals["countMonth"]!.GetValue<int>().Should().Be(1);
        sales["days"]!.AsArray().Should().HaveCount(14);
        sales["recent"]!.AsArray()[0]!["payerName"]!.GetValue<string>().Should().Be("Mariam Saeed");
        var activity = (await Get(owner, $"/api/v1/banking/customers/{reference}/activity?page=1&pageSize=5")).Json["items"]!.AsArray();
        activity[0]!["kind"]!.GetValue<string>().Should().Be("link_payment");

        var report = (await Post(await As(Officer), "/api/v1/banking/ops/ledger/reconcile")).Json;
        report["balanced"]!.GetValue<bool>().Should().BeTrue(report.ToJsonString());
    }

    [Fact]
    public async Task A_reusable_qr_link_takes_crypto_and_open_amounts_until_it_is_cancelled()
    {
        var (owner, reference, aed) = await Business("Link Crypto Store LLC");
        var created = await Post(owner, $"/api/v1/banking/customers/{reference}/payment-links",
            new { accountId = aed, title = "Shop counter", reusable = true, acceptCard = false, acceptCrypto = true });
        created.Status.Should().Be(HttpStatusCode.Created, created.Body?.ToJsonString());
        var code = created.Json["code"]!.GetValue<string>();
        var id = created.Json["id"]!.GetValue<string>();
        created.Json["amount"].Should().BeNull();

        // The payer types the amount; card is off on this link.
        (await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "Omar", amount = "50", idempotencyKey = Key() })))
            .Status.Should().Be(HttpStatusCode.BadRequest);
        var noAmount = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "crypto", payerName = "Omar", asset = "USDC", idempotencyKey = Key() }));
        noAmount.Status.Should().Be(HttpStatusCode.BadRequest);
        noAmount.Json!["error"]!["details"]!["amount"].Should().NotBeNull();
        (await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "crypto", payerName = "Omar", amount = "50", asset = "DOGE", idempotencyKey = Key() })))
            .Status.Should().Be(HttpStatusCode.BadRequest);

        var paid = await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay",
            new { method = "crypto", payerName = "Omar Saleh", amount = "200", asset = "USDC", network = "solana", idempotencyKey = Key() }));
        paid.Status.Should().Be(HttpStatusCode.Created, paid.Json?.ToJsonString());
        paid.Json!["cryptoAsset"]!.GetValue<string>().Should().Be("USDC");
        paid.Json["cryptoNetwork"]!.GetValue<string>().Should().Be("solana");
        decimal.Parse(paid.Json["cryptoAmount"]!.GetValue<string>(), System.Globalization.CultureInfo.InvariantCulture).Should().BeInRange(54m, 55m);
        (await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay",
            new { method = "crypto", payerName = "Lina", amount = "100", asset = "BTC", idempotencyKey = Key() }))).Status.Should().Be(HttpStatusCode.Created);

        // 1% crypto fee on 300: 297.00. The link stays open and counts both payments.
        (await Available(owner, reference, aed)).Should().Be("297.00");
        var links = (await Get(owner, $"/api/v1/banking/customers/{reference}/payment-links")).Json.AsArray();
        var link = links.First(l => l!["code"]!.GetValue<string>() == code)!;
        link["paymentCount"]!.GetValue<int>().Should().Be(2);
        link["paid"]!.GetValue<string>().Should().Be("300.00");
        link["status"]!.GetValue<string>().Should().Be("active");

        (await Post(owner, $"/api/v1/banking/customers/{reference}/payment-links/{id}/cancel")).Status.Should().Be(HttpStatusCode.OK);
        (await Call(Pay().GetAsync($"/api/v1/diraco-pay/links/{code}"))).Json!["status"]!.GetValue<string>().Should().Be("cancelled");
        (await Call(Pay().PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay",
            new { method = "crypto", payerName = "Late", amount = "10", asset = "ETH", idempotencyKey = Key() }))).Status.Should().Be(HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task Links_need_a_money_account_the_key_and_a_known_code()
    {
        var (owner, reference, aed) = await Business("Link Rules Trading LLC");
        var usdc = (await Post(owner, $"/api/v1/banking/customers/{reference}/accounts", new { currency = "USDC", name = "USDC wallet" })).Json["id"]!.GetValue<string>();
        (await Post(owner, $"/api/v1/banking/customers/{reference}/payment-links", new { accountId = usdc, title = "Crypto account link" }))
            .Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(owner, $"/api/v1/banking/customers/{reference}/payment-links", new { accountId = aed, title = "No methods", acceptCard = false, acceptCrypto = false }))
            .Status.Should().Be(HttpStatusCode.BadRequest);

        var code = (await Post(owner, $"/api/v1/banking/customers/{reference}/payment-links", new { accountId = aed, title = "Deposit", amount = "25" })).Json["code"]!.GetValue<string>();
        (await Pay(null).GetAsync($"/api/v1/diraco-pay/links/{code}")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await Pay("wrong").PostAsJsonAsync($"/api/v1/diraco-pay/links/{code}/pay", new { method = "card", payerName = "X Y", idempotencyKey = Key() }))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await Pay().GetAsync("/api/v1/diraco-pay/links/ZZZZZZZZZZ")).StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Another user can't see or cancel this business's links.
        var stranger = await As("listener@diraco.com");
        (await Get(stranger, $"/api/v1/banking/customers/{reference}/payment-links")).Status.Should().Be(HttpStatusCode.NotFound);
        (await Get(stranger, $"/api/v1/banking/customers/{reference}/sales")).Status.Should().Be(HttpStatusCode.NotFound);
    }
}
