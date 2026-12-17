using System.Text.Json;

namespace ArabicDiraco.Application.Banking;

// Crypto withdrawal security: the pure rules (no database), so they can be tested on their own.

public static class BankAddressStatuses
{
    public const string Pending = "pending", SecurityHold = "security_hold", Active = "active", Suspended = "suspended",
        Blocked = "blocked", Removed = "removed";
}

/// <summary>The states of a crypto withdrawal. Nothing leaves before approved; holds are never released blindly.</summary>
public static class BankWithdrawalStates
{
    public const string Created = "created", QuestionnairePending = "questionnaire_pending", VerificationPending = "verification_pending",
        SecurityHold = "security_hold", RiskReview = "risk_review", Approved = "approved", SigningPending = "signing_pending",
        Broadcast = "broadcast", Confirmed = "confirmed", Rejected = "rejected", Cancelled = "cancelled";

    private static readonly Dictionary<string, string[]> Moves = new()
    {
        [Created] = new[] { QuestionnairePending, VerificationPending, Rejected, Cancelled },
        [QuestionnairePending] = new[] { VerificationPending, Rejected, Cancelled },
        [VerificationPending] = new[] { SecurityHold, RiskReview, Approved, Rejected, Cancelled },
        [SecurityHold] = new[] { Approved, RiskReview, Rejected, Cancelled },
        [RiskReview] = new[] { Approved, Rejected, Cancelled },
        [Approved] = new[] { SigningPending, Broadcast, Cancelled },
        [SigningPending] = new[] { Broadcast, Cancelled, Rejected },
        [Broadcast] = new[] { Confirmed, Rejected },
        [Confirmed] = Array.Empty<string>(),
        [Rejected] = Array.Empty<string>(),
        [Cancelled] = Array.Empty<string>(),
    };

    public static bool CanMove(string from, string to) => Moves.TryGetValue(from, out var next) && next.Contains(to);
    /// <summary>The customer may cancel until the withdrawal is on the network.</summary>
    public static bool CanCancel(string status) => CanMove(status, Cancelled);
    public static bool IsFinal(string status) => Moves.TryGetValue(status, out var next) && next.Length == 0;
}

public static class BankRiskLevels
{
    public const string Low = "low", Medium = "medium", High = "high", Critical = "critical";

    public static string For(int score, int mediumFrom, int highFrom, int criticalFrom) =>
        score >= criticalFrom ? Critical : score >= highFrom ? High : score >= mediumFrom ? Medium : Low;
}

public static class BankHoldReasons
{
    public const string ContactChange = "contact_change", CredentialChange = "credential_change", NewDevice = "new_device",
        RiskReview = "risk_review", SecurityLock = "security_lock";
}

public static class BankChallengePurposes
{
    public const string AddressVerify = "address_verify", WithdrawalConfirm = "withdrawal_confirm", Unlock = "unlock";
}

/// <summary>One reason a withdrawal scored higher: shown to the customer (in plain words) and to analysts.</summary>
public sealed record BankRiskFactor(string Code, int Points, string Detail);

/// <summary>What the risk engine knows about one withdrawal. Unknown signals are left null and say so in the result.</summary>
public sealed record BankRiskInput(
    bool FirstSendToAddress,
    bool NewDevice,
    bool UnknownDevice,
    bool RecentCredentialChange,
    bool RecentContactChange,
    int FailedMfaLast24h,
    bool UnusualAmount,
    int WithdrawalsLast24h,
    bool OnCall,
    string AddressScreening,
    IReadOnlyCollection<string> QuestionnaireFlags);

/// <summary>
/// The withdrawal risk score: 0 to 100, the sum of the factors that apply, capped at 100. Every point has a reason.
/// Weights come from the policy (<c>WeightsJson</c>); codes it doesn't set use these defaults. A score is a reason to
/// ask more or to hold, never on its own a reason to close an account.
/// </summary>
public static class BankRiskEngine
{
    public static readonly IReadOnlyDictionary<string, int> DefaultWeights = new Dictionary<string, int>
    {
        ["new_address"] = 15,
        ["new_device"] = 20,
        ["unknown_device"] = 10,
        ["credential_change"] = 25,
        ["contact_change"] = 25,
        ["failed_mfa"] = 15,
        ["unusual_amount"] = 15,
        ["frequency"] = 10,
        ["on_call"] = 15,
        ["address_flagged"] = 50,
        ["address_blocked"] = 100,
        ["q_pressured"] = 40,
        ["q_guaranteed_profit"] = 40,
        ["q_profit_unsure"] = 15,
        ["q_unknown_recipient"] = 20,
        ["q_identity_unverified"] = 10,
        ["q_not_irreversible"] = 30,
        ["q_address_from_chat"] = 15,
        ["q_unregulated_investment"] = 20,
    };

    private static readonly Dictionary<string, string> Details = new()
    {
        ["new_address"] = "First send to this address.",
        ["new_device"] = "Sent from a device first used recently.",
        ["unknown_device"] = "The device isn't registered.",
        ["credential_change"] = "Password or recovery details changed recently.",
        ["contact_change"] = "Email or phone number changed recently.",
        ["failed_mfa"] = "Several wrong security codes in the last 24 hours.",
        ["unusual_amount"] = "Much larger than this customer's usual sends.",
        ["frequency"] = "Many sends in the last 24 hours.",
        ["on_call"] = "The customer was on a phone call while sending.",
        ["address_flagged"] = "The address screening found a warning.",
        ["address_blocked"] = "The address is on the scam or sanctions list.",
        ["q_pressured"] = "Someone is instructing or pressuring the customer.",
        ["q_guaranteed_profit"] = "Someone promises guaranteed profits.",
        ["q_profit_unsure"] = "The customer isn't sure whether profits were promised.",
        ["q_unknown_recipient"] = "The recipient is an unknown third party.",
        ["q_identity_unverified"] = "The recipient's identity wasn't checked independently.",
        ["q_not_irreversible"] = "The customer doesn't understand that crypto sends can't be reversed.",
        ["q_address_from_chat"] = "The address came from social media, a chat app or an email.",
        ["q_unregulated_investment"] = "An investment with a provider that isn't regulated or checked.",
    };

    public static Dictionary<string, int> Weights(string? weightsJson)
    {
        var weights = new Dictionary<string, int>(DefaultWeights);
        if (string.IsNullOrWhiteSpace(weightsJson)) return weights;
        try
        {
            foreach (var (code, points) in JsonSerializer.Deserialize<Dictionary<string, int>>(weightsJson) ?? new())
                if (weights.ContainsKey(code)) weights[code] = Math.Clamp(points, 0, 100);
        }
        catch (JsonException) { }
        return weights;
    }

    public static (int Score, List<BankRiskFactor> Factors) Score(BankRiskInput input, IReadOnlyDictionary<string, int> weights)
    {
        var codes = new List<string>();
        if (input.FirstSendToAddress) codes.Add("new_address");
        if (input.NewDevice) codes.Add("new_device");
        else if (input.UnknownDevice) codes.Add("unknown_device");
        if (input.RecentCredentialChange) codes.Add("credential_change");
        if (input.RecentContactChange) codes.Add("contact_change");
        if (input.FailedMfaLast24h >= 3) codes.Add("failed_mfa");
        if (input.UnusualAmount) codes.Add("unusual_amount");
        if (input.WithdrawalsLast24h >= 5) codes.Add("frequency");
        if (input.OnCall) codes.Add("on_call");
        if (input.AddressScreening == "blocked") codes.Add("address_blocked");
        else if (input.AddressScreening == "flagged") codes.Add("address_flagged");
        codes.AddRange(input.QuestionnaireFlags.Where(weights.ContainsKey));
        var factors = codes.Distinct().Select(c => new BankRiskFactor(c, weights.GetValueOrDefault(c), Details.GetValueOrDefault(c, c)))
            .Where(f => f.Points > 0).ToList();
        return (Math.Min(100, factors.Sum(f => f.Points)), factors);
    }
}

/// <summary>The recipient questionnaire: the allowed answers and the warning signs in them.</summary>
public sealed class BankQuestionnaireAnswers
{
    /// <summary>own_wallet, known_person, business, exchange, unknown.</summary>
    public string? Owner { get; set; }
    /// <summary>personal, investment, goods_services, business, exchange_deposit, other.</summary>
    public string? Purpose { get; set; }
    /// <summary>from_recipient, official_website, official_exchange_app, social_media, chat_app, email, other.</summary>
    public string? AddressSource { get; set; }
    public bool? Pressured { get; set; }
    /// <summary>no, yes, not_sure.</summary>
    public string? GuaranteedProfit { get; set; }
    public bool? IdentityVerified { get; set; }
    public bool? UnderstandsIrreversible { get; set; }
    // Investment
    public string? InvestmentWhat { get; set; }
    /// <summary>yes, no, not_sure.</summary>
    public string? InvestmentRegulated { get; set; }
    public bool? InvestmentProviderVerified { get; set; }
    // Business payment
    public string? BusinessName { get; set; }
    public string? InvoiceReference { get; set; }
    public string? BusinessCountry { get; set; }
    // Exchange
    public string? ExchangeName { get; set; }
    public string? ExchangeNetwork { get; set; }
    public bool? ExchangeAccountOwned { get; set; }
    public string? OtherDetail { get; set; }

    private static readonly string[] Owners = { "own_wallet", "known_person", "business", "exchange", "unknown" };
    private static readonly string[] Purposes = { "personal", "investment", "goods_services", "business", "exchange_deposit", "other" };
    private static readonly string[] Sources = { "from_recipient", "official_website", "official_exchange_app", "social_media", "chat_app", "email", "other" };
    private static readonly string[] YesNoUnsure = { "yes", "no", "not_sure" };

    /// <summary>Field → problem, for every missing or unknown answer (the 7 questions, then the follow-ups for the purpose).</summary>
    public Dictionary<string, string> Problems()
    {
        var p = new Dictionary<string, string>();
        if (!Owners.Contains(Owner)) p["owner"] = "Who owns the receiving wallet?";
        if (!Purposes.Contains(Purpose)) p["purpose"] = "What is the purpose of this transfer?";
        if (!Sources.Contains(AddressSource)) p["addressSource"] = "How did you get the receiving address?";
        if (Pressured is null) p["pressured"] = "Has anyone instructed or pressured you to make this payment?";
        if (!YesNoUnsure.Contains(GuaranteedProfit)) p["guaranteedProfit"] = "Is anyone promising guaranteed crypto profits?";
        if (IdentityVerified is null) p["identityVerified"] = "Have you independently verified the recipient's identity?";
        if (UnderstandsIrreversible is null) p["understandsIrreversible"] = "Do you understand that crypto transfers usually can't be reversed?";
        if (Purpose == "investment")
        {
            if (string.IsNullOrWhiteSpace(InvestmentWhat)) p["investmentWhat"] = "What investment are you buying?";
            if (!YesNoUnsure.Contains(InvestmentRegulated)) p["investmentRegulated"] = "Is the investment provider regulated?";
            if (InvestmentProviderVerified is null) p["investmentProviderVerified"] = "Have you checked the provider yourself?";
        }
        if (Purpose == "business")
        {
            if (string.IsNullOrWhiteSpace(BusinessName)) p["businessName"] = "The business's name.";
            if (string.IsNullOrWhiteSpace(InvoiceReference)) p["invoiceReference"] = "The invoice or payment reference.";
            if (string.IsNullOrWhiteSpace(BusinessCountry)) p["businessCountry"] = "The business's country.";
        }
        if (Purpose == "exchange_deposit" || Owner == "exchange")
        {
            if (string.IsNullOrWhiteSpace(ExchangeName)) p["exchangeName"] = "The exchange's name.";
            if (string.IsNullOrWhiteSpace(ExchangeNetwork)) p["exchangeNetwork"] = "The deposit network.";
            if (ExchangeAccountOwned is null) p["exchangeAccountOwned"] = "Is the exchange account yours?";
        }
        return p;
    }

    /// <summary>The warning signs (risk factor codes). They raise the risk; their absence proves nothing.</summary>
    public List<string> Flags()
    {
        var f = new List<string>();
        if (Pressured == true) f.Add("q_pressured");
        if (GuaranteedProfit == "yes") f.Add("q_guaranteed_profit");
        else if (GuaranteedProfit == "not_sure") f.Add("q_profit_unsure");
        if (Owner == "unknown") f.Add("q_unknown_recipient");
        if (IdentityVerified == false && Owner != "own_wallet") f.Add("q_identity_unverified");
        if (UnderstandsIrreversible == false) f.Add("q_not_irreversible");
        if (AddressSource is "social_media" or "chat_app" or "email") f.Add("q_address_from_chat");
        if (Purpose == "investment" && (InvestmentRegulated != "yes" || InvestmentProviderVerified == false)) f.Add("q_unregulated_investment");
        return f;
    }

    /// <summary>Show the fraud warning: pressure, promised profits, an unknown recipient or a doubtful investment.</summary>
    public static bool NeedsWarning(IEnumerable<string> flags) =>
        flags.Any(f => f is "q_pressured" or "q_guaranteed_profit" or "q_unknown_recipient" or "q_unregulated_investment" or "q_not_irreversible");
}

// ---------------------------------------------------------------- Inputs and DTOs

public sealed class BankSecurityCodeInput
{
    public Guid? ChallengeId { get; set; }
    public string? Code { get; set; }
}

public sealed class BankDeviceInput
{
    /// <summary>The app's own random install id (not a hardware id). Only its hash is kept.</summary>
    public string? DeviceId { get; set; }
    public string? Name { get; set; }
    public string? Platform { get; set; }
}

public sealed class BankLockInput { public string? Reason { get; set; } }

public sealed class BankAddressInput
{
    public string? Network { get; set; }
    public string? Address { get; set; }
    public string? Label { get; set; }
}

public sealed class BankWithdrawalInput
{
    public Guid? AccountId { get; set; }
    public Guid? AddressId { get; set; }
    public string? Amount { get; set; }
    public string? IdempotencyKey { get; set; }
    /// <summary>The app saw an active phone call (or the customer said so). Only this yes/no is sent, never a number.</summary>
    public bool OnCall { get; set; }
}

public sealed class BankWithdrawalConfirmInput
{
    public Guid? ChallengeId { get; set; }
    public string? Code { get; set; }
    /// <summary>The destination typed or pasted again, so a swapped address is caught before signing.</summary>
    public string? ConfirmAddress { get; set; }
    /// <summary>Medium risk: the customer read the warning and still wants to send.</summary>
    public bool AcceptRisk { get; set; }
}

public sealed class BankSecurityDecisionInput
{
    /// <summary>approve or reject (withdrawals); suspend, block or reinstate (addresses).</summary>
    public string? Outcome { get; set; }
    public string? Reason { get; set; }
}

public sealed class BankIdentityEventInput
{
    public string? EventId { get; set; }
    /// <summary>password_changed, recovery_changed, email_changed, phone_changed, new_device_login.</summary>
    public string? Type { get; set; }
    public Guid? UserId { get; set; }
    public DateTime? AtUtc { get; set; }
}

public sealed class BankSecurityPolicyInput
{
    public int? AddressHoldMinutes { get; set; }
    public int? ContactChangeHoldHours { get; set; }
    public int? CredentialChangeHoldHours { get; set; }
    public int? NewDeviceHours { get; set; }
    public int? NewDeviceHoldHours { get; set; }
    public int? UnlockDelayHours { get; set; }
    public int? MediumRiskFrom { get; set; }
    public int? HighRiskFrom { get; set; }
    public int? CriticalRiskFrom { get; set; }
    public Dictionary<string, int>? Weights { get; set; }
    public List<string>? BlockedAddresses { get; set; }
    public string? Reason { get; set; }
}

public sealed record BankChallengeDto(Guid Id, string Purpose, DateTime ExpiresAtUtc);
public sealed record BankMfaSetupDto(string Secret, string OtpAuthUri);
public sealed record BankHoldDto(Guid Id, string Scope, Guid? WithdrawalId, string Reason, DateTime StartsAtUtc, DateTime? UntilUtc, string Status);
public sealed record BankDeviceDto(Guid Id, string Name, string Platform, DateTime FirstSeenUtc, DateTime LastSeenUtc, bool IsNew, string Status);

public sealed record BankSecurityDto(
    bool MfaOn, bool Locked, string? LockReason, DateTime? UnlockAtUtc, List<BankHoldDto> Holds, List<BankDeviceDto> Devices,
    int AddressHoldMinutes, DateTime ServerTimeUtc);

public sealed record BankWithdrawalAddressDto(
    Guid Id, string Network, string Address, string Label, string Status, string? StatusReason, DateTime RegisteredAtUtc,
    DateTime? ActivatesAtUtc, DateTime? ActivatedAtUtc, bool FirstUseConfirmed, BankChallengeDto? Challenge);

public sealed record BankQuestionnaireResultDto(List<string> Flags, bool Warning, string? WarningText);

public sealed record BankWithdrawalDto(
    Guid Id, string Reference, Guid AccountId, Guid AddressId, string Network, string Address, string Amount, string Currency,
    string Status, string? StatusReason, int? RiskScore, string? RiskLevel, List<BankRiskFactor> RiskFactors, bool NeedsQuestionnaire,
    BankChallengeDto? Challenge, BankQuestionnaireResultDto? Questionnaire, DateTime? HoldUntilUtc, Guid? TransferId, bool CanCancel,
    DateTime CreatedAtUtc, DateTime ServerTimeUtc);

public sealed record BankFraudAlertDto(Guid Id, string CustomerReference, Guid? WithdrawalId, Guid? AddressId, string Severity, string Type,
    string Summary, string Status, DateTime CreatedAtUtc);

public sealed record BankSecurityQueueDto(
    List<BankWithdrawalDto> RiskReview, List<BankWithdrawalDto> OnHold, List<BankFraudAlertDto> OpenAlerts,
    List<BankWithdrawalAddressDto> NewAddresses, int FailedChallenges24h);

/// <summary>Customer-facing text of the fraud warning (the app shows its own translated version).</summary>
public static class BankFraudWarning
{
    public const string Text =
        "Stop and check. Scammers pressure people, promise guaranteed profits and send addresses through chats. " +
        "Crypto sent to a scammer can't be recovered. Arabic Diraco will never call you to ask for a transfer, your recovery phrase or your screen.";
}

/// <summary>
/// The clock the crypto security rules use (waiting times, holds, challenges). Always the server's own time; tests swap
/// it for one they can move forward. Kept apart from the app-wide <see cref="TimeProvider"/> so that sign-in is unaffected.
/// </summary>
public sealed class BankSecurityClock
{
    public BankSecurityClock(TimeProvider time) => Time = time;
    public TimeProvider Time { get; }
    public DateTimeOffset GetUtcNow() => Time.GetUtcNow();
}
