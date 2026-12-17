using ArabicDiraco.Domain.Common;

namespace ArabicDiraco.Domain.Entities;

// Crypto withdrawal security: the bank-like rules around sending crypto out (address whitelist with a waiting time,
// recipient questionnaire, risk score, holds, account lock, admin review). Every time that matters is the server's
// clock, stored as an absolute UTC time: the phone's clock, a reinstall or a new session can't move it.
// The server never holds a customer's private key or recovery phrase.

/// <summary>The rules in force. One row per key ("default"); a change bumps the version and is audited.</summary>
public class BankSecurityPolicy : BaseEntity
{
    public string Key { get; set; } = "default";
    public int Version { get; set; } = 1;
    /// <summary>A newly verified withdrawal address becomes active after this many minutes (default 60).</summary>
    public int AddressHoldMinutes { get; set; } = 60;
    /// <summary>After an email or phone change, no crypto leaves for this many hours.</summary>
    public int ContactChangeHoldHours { get; set; } = 24;
    /// <summary>After a password or recovery change, no crypto leaves for this many hours.</summary>
    public int CredentialChangeHoldHours { get; set; } = 24;
    /// <summary>A device seen for the first time less than this many hours ago counts as new.</summary>
    public int NewDeviceHours { get; set; } = 24;
    /// <summary>Optional hold on withdrawals from a new device (0 = no hold, only a higher risk score).</summary>
    public int NewDeviceHoldHours { get; set; }
    /// <summary>A security lock ends this many hours after the customer asks to unlock (with a code).</summary>
    public int UnlockDelayHours { get; set; } = 24;
    /// <summary>How long a one-time challenge stays usable.</summary>
    public int ChallengeMinutes { get; set; } = 5;
    public int MediumRiskFrom { get; set; } = 25;
    public int HighRiskFrom { get; set; } = 50;
    public int CriticalRiskFrom { get; set; } = 75;
    /// <summary>Risk factor weights as JSON (factor code → points); missing codes use the built-in weights.</summary>
    public string WeightsJson { get; set; } = "{}";
    /// <summary>Addresses refused outright (known scams), one per line, as "network:address".</summary>
    public string BlockedAddresses { get; set; } = string.Empty;
    public Guid? UpdatedByUserId { get; set; }
}

/// <summary>A customer's security state: their second factor for crypto, the lock, and recent sensitive changes.</summary>
public class BankSecurityProfile : BaseEntity
{
    public Guid CustomerId { get; set; }
    /// <summary>TOTP seed, encrypted (AES-256-GCM). Never returned after set-up.</summary>
    public string? MfaSecretCipher { get; set; }
    public DateTime? MfaConfirmedAtUtc { get; set; }
    /// <summary>The last 30-second step used, so a code can't be used twice.</summary>
    public long MfaLastStep { get; set; }
    public int FailedMfaCount { get; set; }
    public DateTime? FailedMfaSinceUtc { get; set; }
    public DateTime? LockedAtUtc { get; set; }
    public string? LockReason { get; set; }
    /// <summary>When an unlock was asked for, the lock ends at this time (server clock), not before.</summary>
    public DateTime? UnlockAtUtc { get; set; }
    public DateTime? ContactChangedAtUtc { get; set; }
    public DateTime? CredentialChangedAtUtc { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>A phone or browser a customer's member used for crypto. Only a hash of the app's device id is kept.</summary>
public class BankRegisteredDevice : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid UserId { get; set; }
    public string DeviceHash { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Platform { get; set; } = string.Empty;
    public DateTime FirstSeenUtc { get; set; }
    public DateTime LastSeenUtc { get; set; }
    /// <summary>active or revoked.</summary>
    public string Status { get; set; } = "active";
}

/// <summary>A whitelisted crypto destination. Status: pending, security_hold, active, suspended, blocked or removed.</summary>
public class BankWithdrawalAddress : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Network { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Status { get; set; } = "pending";
    public DateTime RegisteredAtUtc { get; set; }
    public DateTime? VerifiedAtUtc { get; set; }
    /// <summary>Server time from which the address may be used (verified + the policy's waiting time).</summary>
    public DateTime? ActivatesAtUtc { get; set; }
    public DateTime? ActivatedAtUtc { get; set; }
    /// <summary>The first send to this address was confirmed by the customer.</summary>
    public DateTime? FirstUseConfirmedAtUtc { get; set; }
    /// <summary>clear, flagged or blocked: the address screening result.</summary>
    public string Screening { get; set; } = "clear";
    public string? StatusReason { get; set; }
    public Guid RegisteredByUserId { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>Every change of a whitelisted address: append-only.</summary>
public class BankWithdrawalAddressApproval : BaseEntity
{
    public Guid AddressId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string FromStatus { get; set; } = string.Empty;
    public string ToStatus { get; set; } = string.Empty;
    public string ActorType { get; set; } = "customer";
    public Guid? ActorUserId { get; set; }
    public string? Reason { get; set; }
    public DateTime AtUtc { get; set; }
}

/// <summary>A hold that stops crypto leaving: on the whole customer, or on one withdrawal.</summary>
public class BankSecurityHold : BaseEntity
{
    public Guid CustomerId { get; set; }
    /// <summary>customer or withdrawal.</summary>
    public string Scope { get; set; } = "customer";
    public Guid? WithdrawalId { get; set; }
    /// <summary>contact_change, credential_change, new_device, risk_review, security_lock.</summary>
    public string Reason { get; set; } = string.Empty;
    public DateTime StartsAtUtc { get; set; }
    public DateTime? UntilUtc { get; set; }
    /// <summary>active, released or ended.</summary>
    public string Status { get; set; } = "active";
    public Guid? ReleasedByUserId { get; set; }
    public string? ReleaseNote { get; set; }
}

/// <summary>The customer's answers about a recipient: append-only. Answers alone never prove a send is safe.</summary>
public class BankRecipientQuestionnaire : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid AddressId { get; set; }
    public Guid? WithdrawalId { get; set; }
    public string AnswersJson { get; set; } = "{}";
    /// <summary>Warning signs found in the answers, comma-separated.</summary>
    public string Flags { get; set; } = string.Empty;
    public bool WarningShown { get; set; }
    public Guid AnsweredByUserId { get; set; }
    public DateTime AnsweredAtUtc { get; set; }
}

/// <summary>A crypto withdrawal and the checks it went through. See BankWithdrawalStates.</summary>
public class BankCryptoWithdrawal : BaseEntity
{
    public string Reference { get; set; } = string.Empty;
    public Guid CustomerId { get; set; }
    public Guid AccountId { get; set; }
    public Guid AddressId { get; set; }
    public string Network { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    public string Currency { get; set; } = string.Empty;
    public long AmountMinor { get; set; }
    public string Status { get; set; } = "created";
    public string? StatusReason { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public string RequestHash { get; set; } = string.Empty;
    public Guid? QuestionnaireId { get; set; }
    public int? RiskScore { get; set; }
    public string? RiskLevel { get; set; }
    public Guid? DeviceId { get; set; }
    /// <summary>The app reported an active phone call when the send was started.</summary>
    public bool OnCall { get; set; }
    public DateTime? HoldUntilUtc { get; set; }
    public DateTime? ApprovedAtUtc { get; set; }
    public Guid? TransferId { get; set; }
    public Guid CreatedByUserId { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>An explainable risk score of a withdrawal: append-only.</summary>
public class BankTransactionRiskAssessment : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid WithdrawalId { get; set; }
    public int Score { get; set; }
    public string Level { get; set; } = "low";
    /// <summary>JSON list of { code, points, detail }.</summary>
    public string FactorsJson { get; set; } = "[]";
    public int PolicyVersion { get; set; }
    /// <summary>confirm (at the customer's confirmation) or release (again when a hold ends).</summary>
    public string Stage { get; set; } = "confirm";
    public DateTime AtUtc { get; set; }
}

/// <summary>Something an analyst should look at.</summary>
public class BankFraudAlert : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid? WithdrawalId { get; set; }
    public Guid? AddressId { get; set; }
    /// <summary>medium, high or critical.</summary>
    public string Severity { get; set; } = "high";
    public string Type { get; set; } = string.Empty;
    public string Summary { get; set; } = string.Empty;
    /// <summary>open, investigating or closed.</summary>
    public string Status { get; set; } = "open";
    public Guid? AssignedToUserId { get; set; }
    public string? Resolution { get; set; }
    public DateTime? ClosedAtUtc { get; set; }
}

/// <summary>The security history of a customer: append-only, never changed or deleted.</summary>
public class BankSecurityEvent : BaseEntity
{
    public Guid? CustomerId { get; set; }
    public string Type { get; set; } = string.Empty;
    public string ActorType { get; set; } = "customer";
    public Guid? ActorUserId { get; set; }
    public string SubjectType { get; set; } = string.Empty;
    public Guid? SubjectId { get; set; }
    public string DataJson { get; set; } = "{}";
    public DateTime AtUtc { get; set; }
    /// <summary>The sender's event id for events from outside (the sign-in service): each is accepted once.</summary>
    public string? ExternalId { get; set; }
}

/// <summary>A fraud investigation an administrator opened, with its outcome.</summary>
public class BankAdminInvestigation : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid? AlertId { get; set; }
    public Guid OpenedByUserId { get; set; }
    /// <summary>open or closed.</summary>
    public string Status { get; set; } = "open";
    public string Notes { get; set; } = string.Empty;
    public string? Outcome { get; set; }
    public DateTime? ClosedAtUtc { get; set; }
}

/// <summary>Withdrawal limits for an asset, in its minor units. CustomerId null: the default for everyone.</summary>
public class BankWithdrawalLimit : BaseEntity
{
    public Guid? CustomerId { get; set; }
    public string Currency { get; set; } = string.Empty;
    /// <summary>Empty: every network.</summary>
    public string Network { get; set; } = string.Empty;
    public long PerTransactionMinor { get; set; }
    public long DailyMinor { get; set; }
    public long MonthlyMinor { get; set; }
}

/// <summary>A one-time step-up check: usable once, before it expires, by the person it was made for.</summary>
public class BankAuthenticationChallenge : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid UserId { get; set; }
    /// <summary>address_verify, withdrawal_confirm or unlock.</summary>
    public string Purpose { get; set; } = string.Empty;
    public Guid? SubjectId { get; set; }
    /// <summary>open, used, expired or failed.</summary>
    public string Status { get; set; } = "open";
    public DateTime IssuedAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public int Attempts { get; set; }
    public DateTime? UsedAtUtc { get; set; }
}
