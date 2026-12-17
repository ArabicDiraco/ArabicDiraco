using System.Globalization;
using System.Numerics;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace ArabicDiraco.Application.Banking;

// ---------------------------------------------------------------- Vocabulary

public static class BankingResources
{
    /// <summary>Customer records, onboarding and account status (operations and support).</summary>
    public const string Customers = "banking.customers";
    /// <summary>KYC, KYB, screening and monitoring cases. publish = decide a case.</summary>
    public const string Compliance = "banking.compliance";
    /// <summary>Transfers. update = handle a payment-rail result; publish = reverse a posted transaction.</summary>
    public const string Payments = "banking.payments";
    public const string Cards = "banking.cards";
    /// <summary>The sub-ledger: accounts, transactions, reconciliation. manage = sandbox funding.</summary>
    public const string Ledger = "banking.ledger";
    /// <summary>
    /// Crypto withdrawal security. read = security analyst; update = fraud investigator (alerts, investigations, suspend
    /// an address); publish = compliance officer (reject, block, ask to release: a second person approves);
    /// manage = security administrator (the policy).
    /// </summary>
    public const string Security = "banking.security";
    /// <summary>
    /// Account plans and monthly fees. read = billing reports; update = waive invoices, fee exceptions;
    /// publish = approve plans that need review (and set a custom price); manage = plans, prices, retry schedule.
    /// </summary>
    public const string Billing = "banking.billing";
}

public static class BankCustomerTypes
{
    public const string Personal = "personal", Business = "business";
    public static readonly IReadOnlyList<string> All = new[] { Personal, Business };
}

public static class BankCustomerStatuses
{
    public const string Pending = "pending", Active = "active", Restricted = "restricted", Closed = "closed";
}

public static class BankVerificationStatuses
{
    public const string NotStarted = "not_started", Pending = "pending", Approved = "approved", Rejected = "rejected", Review = "review";
}

/// <summary>What each member role may do for a customer.</summary>
public static class BankMemberRoles
{
    public const string Owner = "owner", Admin = "admin", Approver = "approver", Initiator = "initiator", Viewer = "viewer";
    public static readonly IReadOnlyList<string> All = new[] { Owner, Admin, Approver, Initiator, Viewer };

    public static bool CanInitiate(string role) => role is Owner or Admin or Initiator;
    public static bool CanApprove(string role) => role is Owner or Admin or Approver;
    public static bool CanManageMembers(string role) => role is Owner or Admin;
    public static bool CanManageCards(string role) => role is Owner or Admin;
}

public static class BankAccountKinds
{
    public const string Customer = "customer", System = "system";
}

public static class BankSystemAccounts
{
    /// <summary>Money owed to or by the payment rails and card schemes, per currency.</summary>
    public const string Settlement = "settlement";
    /// <summary>The platform's currency position from customer exchanges.</summary>
    public const string FxPosition = "fx-position";
    public const string Fees = "fees";
    /// <summary>Where simulated money comes from in the sandbox. Never exists in production.</summary>
    public const string SandboxFunding = "sandbox-funding";
    public static readonly IReadOnlyList<string> All = new[] { Settlement, FxPosition, Fees, SandboxFunding };
}

public static class BankAccountStatuses
{
    public const string Active = "active", Frozen = "frozen", Closed = "closed";
}

public static class BankTransactionKinds
{
    public const string Funding = "funding", Transfer = "transfer", Fx = "fx", ExternalOut = "external_out",
        ExternalReturn = "external_return", Card = "card", Reversal = "reversal", CryptoOut = "crypto_out", CryptoIn = "crypto_in",
        LinkPayment = "link_payment", LinkRefund = "link_refund", PosSettlement = "pos_settlement", AccountFee = "account_fee";
}

public static class BankTransferTypes
{
    public const string Internal = "internal", Fx = "fx", External = "external", Crypto = "crypto";
    public static readonly IReadOnlyList<string> All = new[] { Internal, Fx, External, Crypto };
}

/// <summary>The transfer state machine. Every change goes through <see cref="CanMove"/> and is recorded as an event.</summary>
public static class BankTransferStates
{
    public const string Created = "created", PendingApproval = "pending_approval", ComplianceReview = "compliance_review",
        Processing = "processing", Completed = "completed", Rejected = "rejected", Failed = "failed",
        Cancelled = "cancelled", Returned = "returned";

    private static readonly Dictionary<string, string[]> Moves = new(StringComparer.Ordinal)
    {
        [Created] = new[] { PendingApproval, ComplianceReview, Processing, Completed, Rejected },
        [ComplianceReview] = new[] { PendingApproval, Processing, Completed, Rejected },
        [PendingApproval] = new[] { ComplianceReview, Processing, Completed, Rejected, Cancelled },
        [Processing] = new[] { Completed, Failed },
        [Completed] = new[] { Returned },
        [Rejected] = Array.Empty<string>(),
        [Failed] = Array.Empty<string>(),
        [Cancelled] = Array.Empty<string>(),
        [Returned] = Array.Empty<string>()
    };

    public static IReadOnlyCollection<string> All => Moves.Keys;

    public static bool CanMove(string from, string to) => Moves.TryGetValue(from, out var next) && next.Contains(to);

    /// <summary>States in which the transfer's money is still held on the sender's account.</summary>
    public static bool HoldsFunds(string status) => status is Created or PendingApproval or ComplianceReview or Processing;

    public static bool IsFinal(string status) => Moves.TryGetValue(status, out var next) && next.Length == 0;
}

public static class BankHoldStatuses
{
    public const string Active = "active", Released = "released", Captured = "captured";
}

public static class BankCardStatuses
{
    public const string Requested = "requested", Active = "active", Frozen = "frozen", Cancelled = "cancelled";
}

public static class BankCaseTypes
{
    public const string Kyc = "kyc", Kyb = "kyb", Screening = "screening", Monitoring = "monitoring", SarReview = "sar_review";
    public static readonly IReadOnlyList<string> All = new[] { Kyc, Kyb, Screening, Monitoring, SarReview };
}

public static class BankCaseStatuses
{
    public const string Open = "open", InReview = "in_review", Escalated = "escalated", Closed = "closed";
}

/// <summary>How a case ends. A filed report happens outside the platform (with the FIU); the platform records that it was filed.</summary>
public static class BankCaseOutcomes
{
    public const string Cleared = "cleared", Confirmed = "confirmed", Verified = "verified", Rejected = "rejected", Reported = "reported";

    public static IReadOnlyList<string> For(string type) => type switch
    {
        BankCaseTypes.Kyc or BankCaseTypes.Kyb => new[] { Verified, Rejected },
        BankCaseTypes.Screening => new[] { Cleared, Confirmed },
        BankCaseTypes.Monitoring => new[] { Cleared, Confirmed },
        BankCaseTypes.SarReview => new[] { Cleared, Reported },
        _ => Array.Empty<string>()
    };
}

public static class BankRiskRatings
{
    public const string Low = "low", Medium = "medium", High = "high";
}

// ---------------------------------------------------------------- Options

/// <summary>
/// Settings under <c>Banking</c>. The only mode is <c>sandbox</c>: production providers, real money and real customers
/// need the founder's approval first (see APPROVAL_REQUIRED.md), and the application refuses to start in any other mode.
/// </summary>
public sealed class BankingOptions
{
    public const string SectionName = "Banking";
    public const string SandboxMode = "sandbox";

    public string Mode { get; set; } = SandboxMode;
    /// <summary>Currencies customers can hold.</summary>
    public string[] Currencies { get; set; } = { "AED", "EUR", "USD", "GBP", "USDC", "BTC", "ETH" };
    /// <summary>Base currency for limits and monitoring thresholds.</summary>
    public string ReportingCurrency { get; set; } = "AED";
    /// <summary>A transfer at or above this many units of the reporting currency opens a monitoring alert.</summary>
    public decimal LargeTransferThreshold { get; set; } = 50_000m;
    /// <summary>More outgoing transfers than this in one hour open a monitoring alert.</summary>
    public int VelocityPerHour { get; set; } = 5;
    /// <summary>A payment to a beneficiary added less than a day ago, at or above this amount, opens an alert.</summary>
    public decimal NewBeneficiaryThreshold { get; set; } = 10_000m;
    /// <summary>ISO country codes compliance treats as high risk. Set from the compliance policy; empty by default.</summary>
    public string[] HighRiskCountries { get; set; } = Array.Empty<string>();
    /// <summary>FX spread charged on customer exchanges, in basis points.</summary>
    public int FxSpreadBasisPoints { get; set; } = 50;
    public int FxQuoteSeconds { get; set; } = 30;
    /// <summary>Fee for an external transfer, per currency, in major units.</summary>
    public Dictionary<string, decimal> ExternalTransferFees { get; set; } = new(StringComparer.OrdinalIgnoreCase)
    {
        ["AED"] = 10m, ["EUR"] = 2.5m, ["USD"] = 3m, ["GBP"] = 2.5m
    };
    /// <summary>Network fee for sending a crypto asset to an outside wallet, in the asset's units (sandbox values).</summary>
    public Dictionary<string, decimal> CryptoNetworkFees { get; set; } = new(StringComparer.OrdinalIgnoreCase)
    {
        ["USDC"] = 1m, ["BTC"] = 0.00005m, ["ETH"] = 0.0005m
    };
    /// <summary>
    /// Shared secret the sign-in service signs its identity events with (password, recovery, email or phone changed,
    /// new-device sign-in). Empty turns the endpoint off. From the environment, never committed.
    /// </summary>
    public string IdentityEventsSecret { get; set; } = string.Empty;
    /// <summary>Most a single sandbox funding may add, in major units.</summary>
    public decimal SandboxFundingLimit { get; set; } = 1_000_000m;
    /// <summary>Acceptance fee on payment links paid by card, in basis points of the amount (150 = 1.5%).</summary>
    public int LinkCardFeeBasisPoints { get; set; } = 150;
    /// <summary>Acceptance fee on payment links paid with crypto, in basis points of the amount.</summary>
    public int LinkCryptoFeeBasisPoints { get; set; } = 100;
}

// ---------------------------------------------------------------- Money

/// <summary>Decimal-only money helpers for banking. Amounts are whole minor units (long); nothing uses floating point.</summary>
public static class BankMoney
{
    public static int MinorUnits(string currency) => currency switch
    {
        // Crypto assets: USDC has 6 decimals on chain; BTC 8 (satoshi); ETH is kept to 9 (gwei), because 18 decimals
        // (wei) don't fit a ledger line. Amounts smaller than a gwei can't be held or sent.
        "USDC" => 6,
        "BTC" => 8,
        "ETH" => 9,
        "JPY" => 0,
        "KWD" or "BHD" or "OMR" or "JOD" => 3,
        _ => 2
    };

    public static long? Parse(string? text, string currency, out string? error) =>
        Ledger.LedgerMoney.ParseMinor(text, MinorUnits(currency), out error);

    public static string Format(long minor, string currency) => Ledger.LedgerMoney.Format(minor, MinorUnits(currency));

    public static long ToMinor(decimal major, string currency)
    {
        var scaled = major;
        for (var i = 0; i < MinorUnits(currency); i++) scaled *= 10m;
        return decimal.ToInt64(decimal.Round(scaled, 0, MidpointRounding.AwayFromZero));
    }

    /// <summary>
    /// Converts minor units of one currency to another at <paramref name="rate"/> (units of target per unit of source),
    /// rounding half away from zero once. Rounding down instead would favour the platform; this rounds evenly.
    /// </summary>
    public static long Convert(long amountMinor, string from, decimal rate, string to) =>
        Ledger.LedgerMoney.Convert(amountMinor, MinorUnits(from), rate, MinorUnits(to));

    /// <summary>The customer rate after a spread: the customer receives less of the target currency.</summary>
    public static decimal ApplySpread(decimal midRate, int basisPoints) =>
        decimal.Round(midRate * (10_000m - basisPoints) / 10_000m, 18, MidpointRounding.AwayFromZero);

    /// <summary>A rate as text with up to 18 decimals (crypto rates such as AED → BTC are very small numbers).</summary>
    public static string FormatRate(decimal rate) => rate.ToString("0.##################", CultureInfo.InvariantCulture);
}

// ---------------------------------------------------------------- Identifiers

public static partial class BankIdentifiers
{
    private const string Alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

    /// <summary>A short random reference with a prefix: C-7K2M9Q.</summary>
    public static string Reference(string prefix, int length = 8)
    {
        var chars = new char[length];
        for (var i = 0; i < length; i++) chars[i] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];
        return $"{prefix}-{new string(chars)}";
    }

    /// <summary>An internal account number: ADC, 12 random digits and a Luhn check digit.</summary>
    public static string AccountNumber()
    {
        var digits = new StringBuilder();
        for (var i = 0; i < 12; i++) digits.Append((char)('0' + RandomNumberGenerator.GetInt32(10)));
        return "ADC" + digits + LuhnCheckDigit(digits.ToString());
    }

    public static bool IsAccountNumber(string? number) =>
        number is { Length: 16 } && number.StartsWith("ADC", StringComparison.Ordinal) && number[3..].All(char.IsAsciiDigit) &&
        LuhnCheckDigit(number[3..15]) == number[15];

    public static char LuhnCheckDigit(string digits)
    {
        var sum = 0;
        for (var i = 0; i < digits.Length; i++)
        {
            var d = digits[digits.Length - 1 - i] - '0';
            if (i % 2 == 0) { d *= 2; if (d > 9) d -= 9; }
            sum += d;
        }
        return (char)('0' + (10 - sum % 10) % 10);
    }

    [GeneratedRegex("^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$")]
    private static partial Regex IbanShape();

    [GeneratedRegex("^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$")]
    private static partial Regex BicShape();

    public static string NormaliseIban(string? iban) => Regex.Replace(iban ?? string.Empty, "\\s", string.Empty).ToUpperInvariant();

    /// <summary>ISO 13616: the shape and the mod-97 check. A valid IBAN can still be wrong; the rail confirms the name.</summary>
    public static bool IsValidIban(string? iban)
    {
        var value = NormaliseIban(iban);
        if (!IbanShape().IsMatch(value)) return false;
        if (value.StartsWith("AE", StringComparison.Ordinal) && value.Length != 23) return false;
        var rearranged = value[4..] + value[..4];
        var numeric = new StringBuilder();
        foreach (var c in rearranged) numeric.Append(char.IsAsciiDigit(c) ? c.ToString() : (c - 'A' + 10).ToString(CultureInfo.InvariantCulture));
        return BigInteger.Parse(numeric.ToString(), CultureInfo.InvariantCulture) % 97 == 1;
    }

    public static bool IsValidBic(string? bic) => BicShape().IsMatch((bic ?? string.Empty).Trim().ToUpperInvariant());

    /// <summary>Hash of a request body, to tell a retry from a different request with the same idempotency key.</summary>
    public static string RequestHash(params object?[] parts)
    {
        var text = string.Join("\u001f", parts.Select(p => Convert.ToString(p, CultureInfo.InvariantCulture) ?? string.Empty));
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text)));
    }

    public static string Mask(string? value, int visible = 4) =>
        string.IsNullOrEmpty(value) ? string.Empty : value.Length <= visible ? value : new string('•', 4) + value[^visible..];
}

// ---------------------------------------------------------------- Risk and monitoring rules

/// <summary>What the risk rules look at for one customer.</summary>
public sealed record BankRiskFactors(string CustomerType, string CountryCode, string VerificationStatus, int OpenScreeningMatches,
    int ConfirmedAlerts, bool HighRiskCountry);

public sealed record BankRiskResult(int Score, string Rating, IReadOnlyList<string> Reasons);

/// <summary>
/// Customer risk scoring. A transparent points model the compliance team can read and change; it suggests a rating,
/// and only a compliance officer can lower one that was raised by hand.
/// </summary>
public static class BankRiskScorer
{
    public static BankRiskResult Score(BankRiskFactors f)
    {
        var score = 10;
        var reasons = new List<string>();
        if (f.CustomerType == BankCustomerTypes.Business) { score += 10; reasons.Add("Business customer"); }
        if (f.VerificationStatus != BankVerificationStatuses.Approved) { score += 25; reasons.Add("Verification not completed"); }
        if (f.HighRiskCountry) { score += 30; reasons.Add($"High-risk country ({f.CountryCode})"); }
        if (f.OpenScreeningMatches > 0) { score += 40; reasons.Add("Open screening match"); }
        if (f.ConfirmedAlerts > 0) { score += Math.Min(30, 15 * f.ConfirmedAlerts); reasons.Add("Confirmed monitoring alerts"); }
        score = Math.Min(score, 100);
        var rating = score >= 60 ? BankRiskRatings.High : score >= 30 ? BankRiskRatings.Medium : BankRiskRatings.Low;
        return new BankRiskResult(score, rating, reasons);
    }
}

/// <summary>What the monitoring rules look at for one outgoing transfer.</summary>
public sealed record BankMonitoringInput(
    string TransferType, decimal AmountInReportingCurrency, int TransfersInLastHour, string CustomerRiskRating,
    string? BeneficiaryScreening, DateTime? BeneficiaryAddedAtUtc, string? BeneficiaryCountry, DateTime NowUtc);

public sealed record BankMonitoringAlert(string Rule, string Severity, string Description);

/// <summary>Transaction monitoring rules, run before money moves. Any alert sends the transfer to compliance review.</summary>
public static class BankTransactionMonitor
{
    public static IReadOnlyList<BankMonitoringAlert> Evaluate(BankMonitoringInput input, BankingOptions options)
    {
        var alerts = new List<BankMonitoringAlert>();
        if (input.AmountInReportingCurrency >= options.LargeTransferThreshold)
            alerts.Add(new("large_amount", "medium", $"Amount at or above {options.LargeTransferThreshold:N0} {options.ReportingCurrency}."));
        if (input.TransfersInLastHour >= options.VelocityPerHour)
            alerts.Add(new("velocity", "medium", $"More than {options.VelocityPerHour} outgoing transfers in an hour."));
        if (input.BeneficiaryScreening == "potential_match")
            alerts.Add(new("beneficiary_screening", "high", "The beneficiary has an unresolved sanctions screening match."));
        if (input.TransferType == BankTransferTypes.External && input.CustomerRiskRating == BankRiskRatings.High)
            alerts.Add(new("high_risk_external", "high", "External transfer by a high-risk customer."));
        if (input.BeneficiaryAddedAtUtc is { } added && input.NowUtc - added < TimeSpan.FromHours(24) &&
            input.AmountInReportingCurrency >= options.NewBeneficiaryThreshold)
            alerts.Add(new("new_beneficiary", "medium", "Large payment to a beneficiary added in the last 24 hours."));
        if (input.BeneficiaryCountry is { } country && options.HighRiskCountries.Contains(country, StringComparer.OrdinalIgnoreCase))
            alerts.Add(new("high_risk_country", "high", $"Payment to a high-risk country ({country})."));
        return alerts;
    }

    public static string HighestSeverity(IEnumerable<BankMonitoringAlert> alerts)
    {
        var order = new[] { "low", "medium", "high", "critical" };
        return alerts.Select(a => a.Severity).OrderByDescending(s => Array.IndexOf(order, s)).FirstOrDefault() ?? "low";
    }
}

// ---------------------------------------------------------------- Crypto assets

/// <summary>
/// Crypto assets held in the sub-ledger like any currency (USDC, BTC, ETH), with the networks each can be received on
/// and sent over. Sandbox only: receive addresses are made up from the account id, deposits are simulated and sends are
/// confirmed by a simulated network. Real custody needs a licensed virtual-asset partner (APPROVAL_REQUIRED.md).
/// </summary>
public static partial class BankCrypto
{
    public const string Ethereum = "ethereum", Solana = "solana", Bitcoin = "bitcoin";

    /// <summary>The network as people write it: "ethereum" → "Ethereum".</summary>
    public static string NetworkName(string network) => network switch
    {
        Ethereum => "Ethereum", Solana => "Solana", Bitcoin => "Bitcoin", _ => network
    };

    /// <summary>Asset → the networks it moves on, first one the default.</summary>
    public static readonly IReadOnlyDictionary<string, string[]> Networks = new Dictionary<string, string[]>(StringComparer.Ordinal)
    {
        ["USDC"] = new[] { Ethereum, Solana },
        ["BTC"] = new[] { Bitcoin },
        ["ETH"] = new[] { Ethereum }
    };

    public static bool IsCrypto(string? currency) => currency is not null && Networks.ContainsKey(currency);

    public static string? Network(string currency, string? requested)
    {
        if (!Networks.TryGetValue(currency, out var networks)) return null;
        var n = (requested ?? string.Empty).Trim().ToLowerInvariant();
        return n.Length == 0 ? networks[0] : networks.Contains(n) ? n : null;
    }

    /// <summary>The address shape of each network. A valid shape can still be a wrong address: crypto sends can't be recalled.</summary>
    public static bool IsValidAddress(string network, string? address)
    {
        var a = (address ?? string.Empty).Trim();
        return network switch
        {
            Ethereum => EthereumAddress().IsMatch(a),
            Solana => SolanaAddress().IsMatch(a),
            Bitcoin => BitcoinBech32().IsMatch(a) || BitcoinLegacy().IsMatch(a),
            _ => false
        };
    }

    private const string Base58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    private const string Bech32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

    /// <summary>
    /// The sandbox receive address of an account on a network: the same every time, made from the account id. Bitcoin
    /// addresses use the test-network prefix (tb1) so nobody mistakes them for real ones.
    /// </summary>
    public static string SandboxAddress(Guid accountId, string network)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes($"diraco-sandbox:{network}:{accountId:N}"));
        return network switch
        {
            Ethereum => "0x" + Convert.ToHexString(bytes, 0, 20).ToLowerInvariant(),
            Bitcoin => "tb1q" + new string(bytes.Take(32).Select(b => Bech32[b % 32]).Take(38).ToArray()) + new string(bytes.Select(b => Bech32[(b >> 3) % 32]).Take(6).ToArray()),
            Solana => new string(bytes.Concat(SHA256.HashData(bytes)).Select(b => Base58[b % 58]).Take(44).ToArray()),
            _ => throw new ArgumentOutOfRangeException(nameof(network))
        };
    }

    /// <summary>A made-up transaction hash for a simulated network transfer.</summary>
    public static string SandboxTxHash(string network) => network == Solana
        ? new string(RandomNumberGenerator.GetBytes(64).Select(b => Base58[b % 58]).Take(88).ToArray())
        : "0x" + Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

    [GeneratedRegex("^0x[0-9a-fA-F]{40}$")] private static partial Regex EthereumAddress();
    [GeneratedRegex("^[1-9A-HJ-NP-Za-km-z]{32,44}$")] private static partial Regex SolanaAddress();
    [GeneratedRegex("^(bc1|tb1)[02-9ac-hj-np-z]{11,71}$")] private static partial Regex BitcoinBech32();
    [GeneratedRegex("^[13mn2][1-9A-HJ-NP-Za-km-z]{25,34}$")] private static partial Regex BitcoinLegacy();
}
