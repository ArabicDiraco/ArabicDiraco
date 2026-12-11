namespace ArabicDiraco.Application.Banking;

// Requests. Amounts are strings ("1250.50") so they never pass through floating point.

public sealed class BankRegisterInput
{
    public string? Type { get; set; }
    public string? DisplayName { get; set; }
    public string? LegalName { get; set; }
    public string? Phone { get; set; }
    public string? CountryCode { get; set; }
    public string? DateOfBirth { get; set; }
    public string? RegistrationNumber { get; set; }
    /// <summary>Currency of the first account; AED when left out.</summary>
    public string? Currency { get; set; }
}

public sealed class BankProfileInput
{
    public string? DisplayName { get; set; }
    public string? Phone { get; set; }
    /// <summary>Business only: amounts at or above this need a second authorised user. Empty removes the rule.</summary>
    public string? DualApprovalThreshold { get; set; }
}

public sealed class BankOpenAccountInput
{
    public string? Currency { get; set; }
    public string? Name { get; set; }
}

public sealed class BankMemberInput
{
    public string? Email { get; set; }
    public string? Role { get; set; }
}

public sealed class BankBeneficiaryInput
{
    public string? Name { get; set; }
    public string? Type { get; set; }
    public string? AccountNumber { get; set; }
    public string? Iban { get; set; }
    public string? Bic { get; set; }
    public string? BankName { get; set; }
    public string? CountryCode { get; set; }
    public string? Currency { get; set; }
}

public sealed class BankQuoteInput
{
    public string? SellCurrency { get; set; }
    public string? BuyCurrency { get; set; }
    public string? SellAmount { get; set; }
}

public sealed class BankTransferInput
{
    public string? Type { get; set; }
    public Guid? FromAccountId { get; set; }
    /// <summary>Internal: the receiving account number. FX: one of the customer's own accounts.</summary>
    public string? ToAccountNumber { get; set; }
    public Guid? BeneficiaryId { get; set; }
    public string? Amount { get; set; }
    public Guid? QuoteId { get; set; }
    public string? Description { get; set; }
    /// <summary>Required: a retry with the same key returns the first transfer.</summary>
    public string? IdempotencyKey { get; set; }
}

public sealed class BankDecisionInput
{
    public string? Note { get; set; }
}

public sealed class BankCardInput
{
    public Guid? AccountId { get; set; }
    public string? Form { get; set; }
    public Guid? HolderUserId { get; set; }
}

public sealed class BankCardLimitsInput
{
    public string? DailyLimit { get; set; }
    public string? MonthlyLimit { get; set; }
    public bool? OnlinePayments { get; set; }
    public bool? Contactless { get; set; }
}

public sealed class BankCardAuthorizationInput
{
    public string? Amount { get; set; }
    public string? Merchant { get; set; }
    public string? IdempotencyKey { get; set; }
}

public sealed class BankFundingInput
{
    public string? AccountNumber { get; set; }
    public string? Amount { get; set; }
    public string? Description { get; set; }
    public string? IdempotencyKey { get; set; }
}

public sealed class BankRailOutcomeInput
{
    /// <summary>completed, failed or returned.</summary>
    public string? Outcome { get; set; }
    public string? Reason { get; set; }
}

public sealed class BankCaseDecisionInput
{
    public string? Outcome { get; set; }
    public string? Note { get; set; }
}

public sealed class BankCaseUpdateInput
{
    /// <summary>in_review or escalated.</summary>
    public string? Status { get; set; }
    public bool? AssignToMe { get; set; }
    public string? Note { get; set; }
}

public sealed class BankCustomerStatusInput
{
    public string? Status { get; set; }
    public string? RiskRating { get; set; }
    public string? Reason { get; set; }
}

public sealed class BankAccountStatusInput
{
    public string? Status { get; set; }
    public string? Reason { get; set; }
}

public sealed class BankReverseInput
{
    public string? Reason { get; set; }
}

// Results.

public sealed record BankSandboxNoticeDto(string Mode, bool Simulated, string Notice);

public sealed record BankMembershipDto(Guid CustomerId, string Reference, string Type, string DisplayName, string Status,
    string VerificationStatus, string Role);

public sealed record BankCustomerDto(
    Guid Id, string Reference, string Type, string DisplayName, string LegalName, string Email, string? Phone, string CountryCode,
    string? DateOfBirth, string? RegistrationNumber, string Status, string VerificationStatus, string RiskRating, int RiskScore,
    string? DualApprovalThreshold, bool IsSynthetic, string MyRole, DateTime CreatedAtUtc);

public sealed record BankBalanceDto(string Ledger, string Available, string Held, long LedgerMinor, long AvailableMinor, long HeldMinor);

public sealed record BankAccountDto(Guid Id, string Number, string Name, string Currency, string Kind, string Status, BankBalanceDto Balance,
    DateTime CreatedAtUtc);

public sealed record BankTotalDto(string Currency, string Available, long AvailableMinor);

public sealed record BankOverviewDto(BankCustomerDto Customer, List<BankAccountDto> Accounts, List<BankTotalDto> Totals,
    List<BankActivityDto> Recent, int PendingApprovals, int UnreadNotifications, BankSandboxNoticeDto Sandbox);

public sealed record BankActivityDto(Guid PostingId, Guid TransactionId, string TransactionReference, string Kind, string Description,
    string Amount, long AmountMinor, string Currency, string BalanceAfter, Guid AccountId, string AccountNumber, DateTime PostedAtUtc,
    Guid? TransferId, Guid? CardId);

public sealed record BankStatementDto(BankAccountDto Account, string From, string To, string OpeningBalance, string ClosingBalance,
    string TotalIn, string TotalOut, List<BankActivityDto> Lines, bool Truncated);

public sealed record BankMemberDto(Guid Id, Guid UserId, string Email, string Name, string Role, string Status, DateTime CreatedAtUtc);

public sealed record BankBeneficiaryDto(Guid Id, string Name, string Type, string? AccountNumber, string? Iban, string? Bic,
    string? BankName, string CountryCode, string Currency, string ScreeningStatus, DateTime CreatedAtUtc);

public sealed record BankQuoteDto(Guid Id, string SellCurrency, string BuyCurrency, string SellAmount, string BuyAmount,
    string MidRate, string CustomerRate, int SpreadBasisPoints, string Fee, DateTime ExpiresAtUtc, string Provider);

public sealed record BankTransferEventDto(string FromStatus, string ToStatus, string? Reason, string ActorType, DateTime AtUtc);

public sealed record BankTransferDto(
    Guid Id, string Reference, Guid CustomerId, string Type, Guid FromAccountId, string FromAccountNumber, string? ToAccountNumber,
    string? BeneficiaryName, string Amount, string Currency, string CreditAmount, string CreditCurrency, string? FxRate, string Fee,
    string? Description, string Status, string? StatusReason, string? Rail, string? ProviderReference, Guid? TransactionId,
    bool NeedsMyApproval, bool CanCancel, DateTime CreatedAtUtc, DateTime? CompletedAtUtc, List<BankTransferEventDto> History);

public sealed record BankCardDto(Guid Id, Guid AccountId, string AccountNumber, string HolderName, string Form, string Brand,
    string Last4, string Expiry, string Status, string? DailyLimit, string? MonthlyLimit, bool OnlinePayments, bool Contactless,
    string Currency, DateTime CreatedAtUtc);

public sealed record BankCardAuthorizationDto(Guid HoldId, string Status, string? DeclineReason, string Amount, string Currency);

public sealed record BankNotificationDto(Guid Id, string Type, string Title, string Body, string? Link, bool Read, DateTime CreatedAtUtc);

public sealed record BankCaseDto(
    Guid Id, string Reference, Guid CustomerId, string CustomerReference, string CustomerName, Guid? TransferId, string? TransferReference,
    string Type, string Status, string Severity, string Reason, string? Evidence, string? Provider, string? ProviderReference,
    Guid? AssignedToUserId, string? Outcome, string? DecisionNote, Guid? DecidedByUserId, DateTime? DecidedAtUtc,
    IReadOnlyList<string> AllowedOutcomes, DateTime CreatedAtUtc);

public sealed record BankOpsCustomerDto(BankCustomerDto Customer, List<BankAccountDto> Accounts, List<BankMemberDto> Members,
    List<BankCaseDto> Cases, BankRiskResult Risk);

public sealed record BankPage<T>(List<T> Items, int Total, int Page, int PageSize);

public sealed record BankReconciliationIssue(string Check, string Severity, string Subject, string Detail);

public sealed record BankReconciliationDto(DateTime RanAtUtc, int AccountsChecked, int TransactionsChecked, int TransfersChecked,
    int RailRecordsChecked, bool Balanced, List<BankReconciliationIssue> Issues, List<BankTotalDto> CustomerFundsByCurrency);

public sealed record BankOpsSummaryDto(int Customers, int ActiveCustomers, int PendingVerification, int OpenCases, int HighSeverityCases,
    int TransfersInReview, int TransfersProcessing, List<BankTotalDto> CustomerFunds, BankSandboxNoticeDto Sandbox);

public sealed record BankReversalDto(Guid OriginalId, string OriginalReference, Guid ReversalId, string ReversalReference);
