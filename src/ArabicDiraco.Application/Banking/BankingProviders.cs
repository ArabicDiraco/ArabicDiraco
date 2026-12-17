using System.Collections.Concurrent;
using System.Security.Cryptography;

namespace ArabicDiraco.Application.Banking;

// Provider interfaces of the banking platform. Each regulated capability (identity verification, sanctions screening,
// exchange rates, payment rails, card issuing) is reached through one of these, so a licensed partner can be plugged
// in without touching the ledger or the workflows. Only the sandbox implementations below exist: production adapters
// are added after the founder approves a partner and a contract (APPROVAL_REQUIRED.md).

public sealed record KycSubject(Guid CustomerId, string Type, string LegalName, string CountryCode, DateOnly? DateOfBirth, string? RegistrationNumber);

/// <summary>A verification provider's finding. It is evidence for a compliance officer, never a decision by itself.</summary>
public sealed record KycResult(string Provider, string Reference, string Recommendation, IReadOnlyList<string> Checks, string? Note);

/// <summary>Identity (KYC) and business (KYB) verification.</summary>
public interface IKycProvider
{
    string Name { get; }
    Task<KycResult> VerifyAsync(KycSubject subject, CancellationToken ct);
}

public sealed record ScreeningSubject(string Name, string CountryCode, string Kind);

public sealed record ScreeningMatch(string ListName, string MatchedName, int Score);

public sealed record ScreeningResult(string Provider, string Reference, IReadOnlyList<ScreeningMatch> Matches)
{
    public bool PotentialMatch => Matches.Count > 0;
}

/// <summary>Sanctions, PEP and adverse-media screening.</summary>
public interface IScreeningProvider
{
    string Name { get; }
    Task<ScreeningResult> ScreenAsync(ScreeningSubject subject, CancellationToken ct);
}

public sealed record FxRate(string From, string To, decimal Rate, string Provider, DateTime AsOfUtc);

/// <summary>Mid-market exchange rates.</summary>
public interface IFxRateProvider
{
    string Name { get; }
    Task<FxRate> GetRateAsync(string from, string to, CancellationToken ct);
}

public sealed record RailPayment(string TransferReference, string Iban, string? Bic, string BeneficiaryName, long AmountMinor, string Currency);

public sealed record RailSubmission(string Rail, string ProviderReference, string Status);

public sealed record RailRecord(string ProviderReference, string TransferReference, long AmountMinor, string Currency, string Status);

/// <summary>A payment rail through a licensed partner bank or payment institution (for example UAEFTS, SEPA, SWIFT).</summary>
public interface IPaymentRailProvider
{
    string Name { get; }
    Task<RailSubmission> SubmitAsync(RailPayment payment, CancellationToken ct);
    /// <summary>The provider's own record of payments, for reconciliation.</summary>
    Task<IReadOnlyList<RailRecord>> RecordsAsync(CancellationToken ct);
    /// <summary>Sandbox only: record the outcome the rail would report.</summary>
    Task RecordOutcomeAsync(string providerReference, string status, CancellationToken ct);
}

public sealed record CardIssueRequest(Guid CardId, string HolderName, string Form, string Currency);

/// <summary>What an issuer returns. It never includes the card number or security code.</summary>
public sealed record IssuedCard(string Provider, string Token, string Brand, string Last4, int ExpiryMonth, int ExpiryYear);

/// <summary>Card issuing and processing through a PCI DSS certified issuer-processor.</summary>
public interface ICardIssuingProvider
{
    string Name { get; }
    Task<IssuedCard> IssueAsync(CardIssueRequest request, CancellationToken ct);
    Task SetStatusAsync(string token, string status, CancellationToken ct);
}

// ---------------------------------------------------------------- Sandbox implementations

/// <summary>
/// Sandbox verification. It recommends; a compliance officer decides. Names containing "Review" are recommended for
/// review and names containing "Reject" for rejection, so every path can be tested with synthetic data.
/// </summary>
public sealed class SandboxKycProvider : IKycProvider
{
    public string Name => "sandbox-kyc";

    public Task<KycResult> VerifyAsync(KycSubject subject, CancellationToken ct)
    {
        var name = subject.LegalName;
        var recommendation = name.Contains("Reject", StringComparison.OrdinalIgnoreCase) ? BankVerificationStatuses.Rejected
            : name.Contains("Review", StringComparison.OrdinalIgnoreCase) ? BankVerificationStatuses.Review
            : BankVerificationStatuses.Approved;
        var checks = subject.Type == BankCustomerTypes.Business
            ? new[] { "registry_lookup", "ubo_declaration", "document_check" }
            : new[] { "document_check", "liveness", "address" };
        return Task.FromResult(new KycResult(Name, BankIdentifiers.Reference("KYC", 10), recommendation, checks,
            "Simulated result: no identity documents were checked."));
    }
}

/// <summary>
/// Sandbox screening against a fictitious list. A name containing "Sanction Test" matches, so the review path can be
/// tested; nothing here is a real sanctions list.
/// </summary>
public sealed class SandboxScreeningProvider : IScreeningProvider
{
    public string Name => "sandbox-screening";

    public Task<ScreeningResult> ScreenAsync(ScreeningSubject subject, CancellationToken ct)
    {
        var matches = subject.Name.Contains("Sanction Test", StringComparison.OrdinalIgnoreCase)
            ? new[] { new ScreeningMatch("SANDBOX-TEST-LIST", subject.Name, 92) }
            : Array.Empty<ScreeningMatch>();
        return Task.FromResult(new ScreeningResult(Name, BankIdentifiers.Reference("SCR", 10), matches));
    }
}

/// <summary>Fixed sandbox rates (AED is pegged at 3.6725 to the US dollar; the others are illustrative).</summary>
public sealed class SandboxFxRateProvider : IFxRateProvider
{
    public string Name => "sandbox-fx";

    /// <summary>AED per unit of each currency.</summary>
    private static readonly Dictionary<string, decimal> AedPer = new(StringComparer.Ordinal)
    {
        ["AED"] = 1m, ["USD"] = 3.6725m, ["EUR"] = 3.98m, ["GBP"] = 4.65m,
        // Illustrative sandbox prices, not market data.
        ["USDC"] = 3.6725m, ["BTC"] = 350_000m, ["ETH"] = 12_000m
    };

    public Task<FxRate> GetRateAsync(string from, string to, CancellationToken ct)
    {
        if (!AedPer.TryGetValue(from, out var a) || !AedPer.TryGetValue(to, out var b))
            throw new InvalidOperationException($"No sandbox rate for {from}/{to}.");
        var rate = from == to ? 1m : decimal.Round(a / b, 18, MidpointRounding.AwayFromZero);
        return Task.FromResult(new FxRate(from, to, rate, Name, DateTime.UtcNow));
    }
}

/// <summary>A sandbox payment rail that accepts every payment and keeps its own record for reconciliation.</summary>
public sealed class SandboxPaymentRailProvider : IPaymentRailProvider
{
    private readonly ConcurrentDictionary<string, RailRecord> _records = new(StringComparer.Ordinal);

    public string Name => "sandbox-rail";

    public Task<RailSubmission> SubmitAsync(RailPayment payment, CancellationToken ct)
    {
        var rail = payment.Iban.StartsWith("AE", StringComparison.Ordinal) ? "uaefts-sandbox"
            : payment.Currency == "EUR" ? "sepa-sandbox" : "swift-sandbox";
        var reference = BankIdentifiers.Reference("RAIL", 12);
        _records[reference] = new RailRecord(reference, payment.TransferReference, payment.AmountMinor, payment.Currency, "accepted");
        return Task.FromResult(new RailSubmission(rail, reference, "accepted"));
    }

    public Task<IReadOnlyList<RailRecord>> RecordsAsync(CancellationToken ct) =>
        Task.FromResult<IReadOnlyList<RailRecord>>(_records.Values.ToList());

    public Task RecordOutcomeAsync(string providerReference, string status, CancellationToken ct)
    {
        if (_records.TryGetValue(providerReference, out var record)) _records[providerReference] = record with { Status = status };
        return Task.CompletedTask;
    }
}

/// <summary>A sandbox card issuer. It makes up a token and last four digits; no card number ever exists.</summary>
public sealed class SandboxCardIssuingProvider : ICardIssuingProvider
{
    public string Name => "sandbox-cards";

    public Task<IssuedCard> IssueAsync(CardIssueRequest request, CancellationToken ct)
    {
        var last4 = RandomNumberGenerator.GetInt32(0, 10_000).ToString("D4", System.Globalization.CultureInfo.InvariantCulture);
        var expiry = DateTime.UtcNow.AddYears(3);
        return Task.FromResult(new IssuedCard(Name, $"tok_sbx_{Guid.NewGuid():N}", "Sandbox", last4, expiry.Month, expiry.Year));
    }

    public Task SetStatusAsync(string token, string status, CancellationToken ct) => Task.CompletedTask;
}
