namespace ArabicDiraco.Application.Diro;

public sealed class DiroCreatePaymentInput
{
    /// <summary>Amount in minor units (cents): 1250 = 12.50.</summary>
    public long Amount { get; set; }
    public string? Currency { get; set; }
    public string? Description { get; set; }
    /// <summary>The merchant's own reference, for example an order number.</summary>
    public string? Reference { get; set; }
    /// <summary>Optional: card, wero, ideal, bancontact, applepay, googlepay, ... Omit to let the payer choose on the provider's page.</summary>
    public string? Method { get; set; }
    /// <summary>Optional: mollie or stripe. Omit to let DIRO choose by method, currency and what is switched on.</summary>
    public string? Provider { get; set; }
    /// <summary>Where the payer goes after paying: https, or an app's deep link (myapp://...).</summary>
    public string? ReturnUrl { get; set; }
    public string? CustomerEmail { get; set; }
    /// <summary>A DIRO account holder's reference (C-...) when the payer is one; the payment then shows in their history too.</summary>
    public string? Customer { get; set; }
    public Dictionary<string, string>? Metadata { get; set; }
    /// <summary>hosted (default: the payer is sent to the provider's page) or elements (Stripe Payment Element in your own page).</summary>
    public string? Flow { get; set; }
}

public sealed class DiroRefundInput
{
    /// <summary>Minor units; omit for the whole remaining amount.</summary>
    public long? Amount { get; set; }
    public string? Reason { get; set; }
}

public sealed class DiroPaymentRequestInput
{
    public long? Amount { get; set; }
    public string? Currency { get; set; }
    public string? Description { get; set; }
    /// <summary>The payer: a DIRO account reference (C-...) or an email address.</summary>
    public string? Payer { get; set; }
    public int? ExpiresInDays { get; set; }
}

public sealed class DiroPaymentLinkInput
{
    public long? Amount { get; set; }
    public string? Currency { get; set; }
    public string? Title { get; set; }
    public string? Description { get; set; }
    public bool Reusable { get; set; }
    public int? ExpiresInDays { get; set; }
}

public sealed class DiroWebhookEndpointInput
{
    public string? Url { get; set; }
    public List<string>? Events { get; set; }
    public string? Description { get; set; }
}

public sealed class DiroApiKeyInput
{
    public string? Name { get; set; }
    public string? Mode { get; set; }
    /// <summary>secret or publishable.</summary>
    public string? Kind { get; set; }
}

public sealed record DiroMoneyDto(long Value, string Currency, string Display);

public sealed record DiroPaymentDto(string Id, string Object, string Mode, string Status, long Amount, string Currency, string AmountDisplay,
    string? Method, string Provider, string Description, string? Reference, IReadOnlyDictionary<string, string> Metadata, string? CheckoutUrl,
    long AmountRefunded, long AmountDisputed, string MerchantId, string MerchantName, string? CustomerId, string Source,
    string? PaymentRequestId, string? ProviderPaymentId, string? FailureCode, string? FailureMessage, DateTime CreatedAt, DateTime UpdatedAt,
    DateTime? PaidAt, DateTime? ExpiresAt, IReadOnlyList<DiroRefundDto>? Refunds = null, IReadOnlyList<DiroTransitionDto>? History = null,
    string? ClientSecret = null, string? ProviderClientSecret = null, string? ProviderPublishableKey = null);

public sealed record DiroRefundDto(string Id, string PaymentId, long Amount, string Currency, string Status, string? Reason, DateTime CreatedAt);

public sealed record DiroTransitionDto(string From, string To, string Source, string? ProviderStatus, string? Note, DateTime At);

/// <summary>What a mobile app or Diro may see with a publishable key and the payment's client secret.</summary>
public sealed record DiroClientPaymentDto(string Id, string Status, long Amount, string Currency, string AmountDisplay, string? Method,
    string Provider, string MerchantName, string Description, string? CheckoutUrl, string? ReturnUrl, DateTime? PaidAt);

public sealed record DiroMethodDto(string Id, string Name, string Provider, long? Minimum, long? Maximum, string? Image);

public sealed record DiroPaymentRequestDto(string Id, string Mode, string Status, long Amount, string Currency, string AmountDisplay,
    string Description, string RequesterId, string RequesterName, string? PayerId, string? PayerEmail, DateTime ExpiresAt,
    string? PaymentId, DateTime CreatedAt, string PayUrl, string Kind = "request", string? Title = null, bool OpenAmount = false,
    bool Reusable = false, int PaymentCount = 0, string? Note = null, string? PayToken = null);

public sealed record DiroApiKeyDto(Guid Id, string Name, string Mode, string Kind, string Prefix, DateTime CreatedAt, DateTime? LastUsedAt,
    DateTime? RevokedAt, DateTime? ExpiresAt);

/// <summary>Returned once, when a key is made: the only time the full key is shown.</summary>
public sealed record DiroCreatedApiKeyDto(DiroApiKeyDto Key, string Secret);

public sealed record DiroWebhookEndpointDto(Guid Id, string Mode, string Url, IReadOnlyList<string> Events, string Status, string SecretPrefix,
    string? Description, DateTime CreatedAt);

public sealed record DiroCreatedWebhookEndpointDto(DiroWebhookEndpointDto Endpoint, string Secret);

public sealed record DiroWebhookDeliveryDto(Guid Id, string EventId, string EventType, Guid EndpointId, string Url, string Status, int Attempts,
    int? ResponseStatus, long? DurationMs, string? LastError, DateTime NextAttemptAt, DateTime? DeliveredAt, DateTime CreatedAt);

public sealed record DiroTransactionDto(string Id, string Kind, string Direction, string Status, long Amount, string Currency,
    string AmountDisplay, string Counterparty, string Description, string? Method, string Provider, DateTime CreatedAt, DateTime? PaidAt);

public sealed record DiroPage<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

public sealed record DiroCurrencyTotalDto(string Currency, long Gross, long Refunded, long Disputed, long Fees, long Net, int Count,
    long PendingSettlement);

public sealed record DiroDayDto(DateOnly Day, string Currency, long Gross, int Count);

public sealed record DiroMerchantOverviewDto(string Mode, IReadOnlyList<DiroCurrencyTotalDto> Totals, IReadOnlyList<DiroDayDto> Days,
    IReadOnlyDictionary<string, int> ByStatus, IReadOnlyList<DiroPaymentDto> Recent, int OpenRequests, int ActiveKeys, int Endpoints,
    int FailedDeliveries, string Notice);

public sealed record DiroProviderStatusDto(string Provider, string Mode, bool Configured, bool Enabled, bool LiveApproved,
    IReadOnlyList<DiroMethodSwitchDto> Methods, string? Problem);

public sealed record DiroMethodSwitchDto(string Method, bool Enabled);

public sealed record DiroAdminOverviewDto(int Merchants, int Customers, IReadOnlyDictionary<string, int> PaymentsByStatus,
    IReadOnlyList<DiroCurrencyTotalDto> Volume, int DeliveriesPending, int DeliveriesDead, int DisputesOpen, int FailedLast24h,
    bool LedgerBalanced, IReadOnlyList<DiroProviderStatusDto> Providers, bool LiveApproved);

public sealed record DiroLedgerCheckDto(bool Balanced, int Transactions, IReadOnlyList<string> Problems,
    IReadOnlyList<DiroLedgerBalanceDto> Balances);

public sealed record DiroLedgerBalanceDto(string Account, string Currency, long Balance);

public sealed record DiroProviderEventDto(Guid Id, string Provider, string EventId, string Type, string? ObjectId, string Outcome, string? Detail, DateTime At);

public sealed record DiroDisputeDto(Guid Id, string PaymentId, string MerchantName, string Provider, string ProviderDisputeId, long Amount,
    string Currency, string Status, string? Reason, DateTime CreatedAt);

public sealed record DiroSettlementInput(string? Provider, string? ProviderSettlementId, long Amount, string? Currency, string? Mode, DateTime? SettledAt);

public sealed record DiroMfaSetupDto(string Secret, string OtpAuthUri);
