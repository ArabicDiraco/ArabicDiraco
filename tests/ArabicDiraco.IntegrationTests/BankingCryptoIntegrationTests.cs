using System.Net;
using System.Text.Json.Nodes;
using FluentAssertions;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>
/// Crypto in the banking sub-ledger (sandbox): USDC, BTC and ETH accounts, receive addresses per network, simulated
/// deposits, sends to outside addresses with a network fee, exchange between money and crypto, and what crypto
/// accounts can't do (cards, bank beneficiaries).
/// </summary>
public class BankingCryptoIntegrationTests : BankingSecurityTestBase
{
    public BankingCryptoIntegrationTests(BankingSecurityWebApplicationFactory factory) : base(factory) { }

    /// <summary>Sets up the security code app on a customer made here (crypto leaves only through a checked withdrawal).</summary>
    private async Task<Customer> Secure(HttpClient owner, string reference, string accountId)
    {
        var setup = await Post(owner, $"/api/v1/banking/customers/{reference}/security/mfa");
        var c = new Customer { Owner = owner, Reference = reference, AccountId = accountId, Secret = setup.Json["secret"]!.GetValue<string>() };
        (await Post(owner, c.Url("/mfa/confirm"), new { code = Code(c) })).Status.Should().Be(HttpStatusCode.NoContent);
        return c;
    }

    private async Task<(HttpClient Owner, string Reference, string AedAccountId, string AedNumber)> NewBankCustomer(string name)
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
        return (owner, reference, aed["id"]!.GetValue<string>(), aed["number"]!.GetValue<string>());
    }

    private static async Task<string> Open(HttpClient owner, string reference, string currency)
    {
        var r = await Post(owner, $"/api/v1/banking/customers/{reference}/accounts", new { currency, name = $"{currency} wallet" });
        r.Status.Should().Be(HttpStatusCode.Created, r.Body?.ToJsonString());
        r.Json["currency"]!.GetValue<string>().Should().Be(currency);
        return r.Json["id"]!.GetValue<string>();
    }

    private static async Task<string> Available(HttpClient owner, string reference, string accountId) =>
        (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray()
            .First(a => a!["id"]!.GetValue<string>() == accountId)!["balance"]!["available"]!.GetValue<string>();

    [Fact]
    public async Task A_usdc_wallet_receives_on_two_networks_and_sends_to_an_outside_address_with_a_network_fee()
    {
        var (owner, reference, _, _) = await NewBankCustomer("Crypto Send Trading LLC");
        var usdc = await Open(owner, reference, "USDC");

        var receive = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts/{usdc}/receive")).Json;
        receive["isCrypto"]!.GetValue<bool>().Should().BeTrue();
        var addresses = receive["addresses"]!.AsArray();
        addresses.Select(a => a!["network"]!.GetValue<string>()).Should().Equal("ethereum", "solana");
        var ownEth = addresses[0]!["address"]!.GetValue<string>();
        ownEth.Should().MatchRegex("^0x[0-9a-f]{40}$");
        addresses[1]!["address"]!.GetValue<string>().Should().MatchRegex("^[1-9A-HJ-NP-Za-km-z]{44}$");
        // The same address every time.
        (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts/{usdc}/receive")).Json["addresses"]![0]!["address"]!.GetValue<string>().Should().Be(ownEth);

        var deposit = await Post(owner, $"/api/v1/banking/customers/{reference}/accounts/{usdc}/simulate-deposit", new { amount = "100", network = "solana" });
        deposit.Status.Should().Be(HttpStatusCode.OK, deposit.Body?.ToJsonString());
        deposit.Json["amount"]!.GetValue<string>().Should().Be("100.000000");
        (await Available(owner, reference, usdc)).Should().Be("100.000000");

        // Crypto leaves only through a checked withdrawal to a whitelisted address, never as a plain transfer.
        (await Post(owner, $"/api/v1/banking/customers/{reference}/transfers",
            new { type = "crypto", fromAccountId = usdc, toAddress = EthAddress, network = "ethereum", amount = "40.5", idempotencyKey = Key() })).ErrorCode.Should().Be("WITHDRAWAL_REQUIRED");
        var c = await Secure(owner, reference, usdc);
        var address = await ActiveAddress(c, EthAddress);
        var w = await Start(c, address, "40.5");
        var sent = await Confirm(c, w, EthAddress);
        sent.Json["status"]!.GetValue<string>().Should().Be("confirmed", sent.Body?.ToJsonString());
        var transfer = (await Get(owner, $"/api/v1/banking/customers/{reference}/transfers/{sent.Json["transferId"]}")).Json;
        transfer["status"]!.GetValue<string>().Should().Be("completed");
        transfer["fee"]!.GetValue<string>().Should().Be("1.000000");
        transfer["cryptoNetwork"]!.GetValue<string>().Should().Be("ethereum");
        transfer["cryptoAddress"]!.GetValue<string>().Should().Be(EthAddress);
        transfer["providerReference"]!.GetValue<string>().Should().MatchRegex("^0x[0-9a-f]{64}$");
        (await Available(owner, reference, usdc)).Should().Be("58.500000");

        // Wrong shapes, a network the asset doesn't use, your own address and too much are refused before any money moves.
        (await Post(owner, c.Url("/addresses"), new { network = "ethereum", address = "0x123" })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(owner, c.Url("/addresses"), new { network = "ethereum", address = ownEth })).Status.Should().Be(HttpStatusCode.BadRequest);
        var btcAddress = await ActiveAddress(c, "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq", "bitcoin");
        (await Post(owner, c.Url("/withdrawals"), new { accountId = usdc, addressId = btcAddress, amount = "1", idempotencyKey = Key() })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(owner, c.Url("/withdrawals"), new { accountId = usdc, addressId = address, amount = "1000", idempotencyKey = Key() })).Status.Should().NotBe(HttpStatusCode.Created);
        (await Available(owner, reference, usdc)).Should().Be("58.500000");

        var report = (await Post(await As(Officer), "/api/v1/banking/ops/ledger/reconcile")).Json;
        report["balanced"]!.GetValue<bool>().Should().BeTrue(report.ToJsonString());
    }

    [Fact]
    public async Task Money_is_exchanged_into_bitcoin_with_eight_decimals_and_bitcoin_is_sent_on_the_bitcoin_network()
    {
        var (owner, reference, aedId, aedNumber) = await NewBankCustomer("Crypto Exchange Trading LLC");
        (await Post(await As(Officer), "/api/v1/banking/ops/sandbox/fund", new { accountNumber = aedNumber, amount = "10000", idempotencyKey = Key() }))
            .Status.Should().Be(HttpStatusCode.Created);
        var btc = await Open(owner, reference, "BTC");
        var btcNumber = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts")).Json.AsArray()
            .First(a => a!["id"]!.GetValue<string>() == btc)!["number"]!.GetValue<string>();

        var quote = await Post(owner, $"/api/v1/banking/customers/{reference}/quotes", new { sellCurrency = "AED", buyCurrency = "BTC", sellAmount = "3500" });
        quote.Status.Should().Be(HttpStatusCode.Created, quote.Body?.ToJsonString());
        // 3500 AED at 350,000 AED per BTC is 0.01 BTC, less the 0.5% spread.
        quote.Json["buyAmount"]!.GetValue<string>().Should().Be("0.00995000");

        var fx = await Post(owner, $"/api/v1/banking/customers/{reference}/transfers",
            new { type = "fx", fromAccountId = aedId, toAccountNumber = btcNumber, amount = "3500", quoteId = quote.Json["id"]!.GetValue<string>(), idempotencyKey = Key() });
        fx.Status.Should().Be(HttpStatusCode.Created, fx.Body?.ToJsonString());
        (await Available(owner, reference, btc)).Should().Be("0.00995000");

        var receive = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts/{btc}/receive")).Json;
        receive["addresses"]!.AsArray().Single()!["address"]!.GetValue<string>().Should().StartWith("tb1q");

        var c = await Secure(owner, reference, btc);
        var to = await ActiveAddress(c, "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq", "bitcoin");
        var sent = await Confirm(c, await Start(c, to, "0.005"), "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq");
        sent.Json["status"]!.GetValue<string>().Should().Be("confirmed", sent.Body?.ToJsonString());
        sent.Json["network"]!.GetValue<string>().Should().Be("bitcoin");
        (await Available(owner, reference, btc)).Should().Be("0.00490000"); // 0.00995 - 0.005 - 0.00005 fee
    }

    [Fact]
    public async Task Crypto_wallets_have_no_cards_or_bank_beneficiaries_and_money_accounts_get_no_test_deposits()
    {
        var (owner, reference, aedId, _) = await NewBankCustomer("Crypto Limits Trading LLC");
        var eth = await Open(owner, reference, "ETH");

        (await Post(owner, $"/api/v1/banking/customers/{reference}/cards", new { accountId = eth, form = "virtual" })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(owner, $"/api/v1/banking/customers/{reference}/beneficiaries",
            new { type = "external", name = "Some Wallet", iban = "AE070331234567890123456", currency = "ETH" })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(owner, $"/api/v1/banking/customers/{reference}/accounts/{aedId}/simulate-deposit", new { amount = "10" })).Status.Should().Be(HttpStatusCode.BadRequest);
        (await Post(owner, $"/api/v1/banking/customers/{reference}/accounts/{eth}/simulate-deposit", new { amount = "0.0000000001" })).Status.Should().Be(HttpStatusCode.BadRequest);

        var aedReceive = (await Get(owner, $"/api/v1/banking/customers/{reference}/accounts/{aedId}/receive")).Json;
        aedReceive["isCrypto"]!.GetValue<bool>().Should().BeFalse();
        aedReceive["addresses"]!.AsArray().Should().BeEmpty();

        // Another person can't see this customer's addresses or make deposits on it.
        var stranger = await As("listener@diraco.com");
        (await Get(stranger, $"/api/v1/banking/customers/{reference}/accounts/{eth}/receive")).Status.Should().BeOneOf(HttpStatusCode.NotFound, HttpStatusCode.Forbidden);
    }
}
