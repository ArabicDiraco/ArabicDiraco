using ArabicDiraco.Domain.Common;

namespace ArabicDiraco.Domain.Entities;

// DIRO payment platform: payments through outside providers (Mollie, Stripe, Wero), refunds, disputes, payment requests,
// merchant API keys, merchant-scoped webhooks and a memo ledger of what the providers hold for merchants.
// Merchants and DIRO account holders are banking customers (BankCustomer): business = merchant, personal = account holder.

/// <summary>
/// A payment taken through a provider for a merchant. <c>Mode</c> keeps test and live apart everywhere.
/// The status only moves along <c>DiroPaymentStatuses.Allowed</c>; every move is kept in <see cref="DiroPaymentTransition"/>.
/// </summary>
public class DiroPayment : BaseEntity
{
    /// <summary>Public id, for example <c>pay_7k2m9q4d...</c>.</summary>
    public string PublicId { get; set; } = string.Empty;
    /// <summary>test or live.</summary>
    public string Mode { get; set; } = "test";
    /// <summary>The merchant (a business customer).</summary>
    public Guid MerchantId { get; set; }
    /// <summary>The paying DIRO account holder, when known (signed-in payer or a payment request).</summary>
    public Guid? CustomerId { get; set; }
    /// <summary>mollie, stripe or wero.</summary>
    public string Provider { get; set; } = string.Empty;
    /// <summary>card, ideal, bancontact, wero, ... as the provider calls it in DIRO's words.</summary>
    public string? Method { get; set; }
    /// <summary>The provider's payment id (Mollie tr_, Stripe pi_, Wero payment id).</summary>
    public string? ProviderPaymentId { get; set; }
    /// <summary>The provider's checkout object, when separate (Stripe Checkout Session cs_).</summary>
    public string? ProviderCheckoutId { get; set; }
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "EUR";
    public long FeeMinor { get; set; }
    public long RefundedMinor { get; set; }
    public long DisputedMinor { get; set; }
    public string Status { get; set; } = "created";
    /// <summary>The merchant's own reference (order number).</summary>
    public string? Reference { get; set; }
    public string Description { get; set; } = string.Empty;
    public string? MetadataJson { get; set; }
    /// <summary>The caller's idempotency key; unique per merchant and mode.</summary>
    public string IdempotencyKey { get; set; } = string.Empty;
    /// <summary>A hash of the request body sent with the idempotency key, so reusing a key for a different payment is refused.</summary>
    public string RequestHash { get; set; } = string.Empty;
    /// <summary>Where the payer finishes paying (provider page). Never stored for a final payment.</summary>
    public string? CheckoutUrl { get; set; }
    /// <summary>Where the provider sends the payer back to.</summary>
    public string? ReturnUrl { get; set; }
    /// <summary>Stripe Payment Element: the PaymentIntent's client secret (only for flow=elements).</summary>
    public string? ProviderClientSecret { get; set; }
    /// <summary>SHA-256 of the DIRO client secret a mobile app uses to read the status (shown once, at creation).</summary>
    public string ClientSecretHash { get; set; } = string.Empty;
    /// <summary>api, link, request or checkout: how the payment came about.</summary>
    public string Source { get; set; } = "api";
    public Guid? PaymentRequestId { get; set; }
    public Guid? PaymentLinkId { get; set; }
    public string? FailureCode { get; set; }
    public string? FailureMessage { get; set; }
    public DateTime? ExpiresAtUtc { get; set; }
    public DateTime? PaidAtUtc { get; set; }
    /// <summary>The ledger transaction that recorded the money once paid.</summary>
    public Guid? LedgerTransactionId { get; set; }
    /// <summary>Optimistic concurrency: two webhooks for the same payment can't both apply a transition.</summary>
    public int Version { get; set; }
}

/// <summary>Every status change of a payment, with who caused it. Append-only.</summary>
public class DiroPaymentTransition : BaseEntity
{
    public Guid PaymentId { get; set; }
    public string FromStatus { get; set; } = string.Empty;
    public string ToStatus { get; set; } = string.Empty;
    /// <summary>api, provider_webhook, provider_sync, admin, system.</summary>
    public string Source { get; set; } = "system";
    public string? ProviderStatus { get; set; }
    public string? Note { get; set; }
}

public class DiroRefund : BaseEntity
{
    public string PublicId { get; set; } = string.Empty;
    public Guid PaymentId { get; set; }
    public Guid MerchantId { get; set; }
    public string Mode { get; set; } = "test";
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "EUR";
    /// <summary>pending, succeeded or failed.</summary>
    public string Status { get; set; } = "pending";
    public string? Reason { get; set; }
    public string? ProviderRefundId { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public Guid? LedgerTransactionId { get; set; }
    public string? FailureMessage { get; set; }
}

public class DiroDispute : BaseEntity
{
    public Guid PaymentId { get; set; }
    public Guid MerchantId { get; set; }
    public string Provider { get; set; } = string.Empty;
    public string ProviderDisputeId { get; set; } = string.Empty;
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "EUR";
    /// <summary>The provider's status (needs_response, under_review, won, lost, ... or Mollie's chargeback).</summary>
    public string Status { get; set; } = "open";
    public string? Reason { get; set; }
    public Guid? LedgerTransactionId { get; set; }
    public Guid? ReleaseLedgerTransactionId { get; set; }
}

/// <summary>A request for money: a DIRO account holder or merchant asks someone to pay them. Paying it makes a payment.</summary>
public class DiroPaymentRequest : BaseEntity
{
    public string PublicId { get; set; } = string.Empty;
    /// <summary>request (one payer, one payment) or link (a payment link or QR code anyone with it can pay).</summary>
    public string Kind { get; set; } = "request";
    /// <summary>Links only: can be paid more than once.</summary>
    public bool Reusable { get; set; }
    public string? Title { get; set; }
    /// <summary>Links with an open amount: the payer types it.</summary>
    public bool OpenAmount { get; set; }
    public int PaymentCount { get; set; }
    public string Mode { get; set; } = "test";
    /// <summary>Who asks for the money.</summary>
    public Guid RequesterId { get; set; }
    /// <summary>Who is asked, when they are a DIRO account holder.</summary>
    public Guid? PayerId { get; set; }
    /// <summary>The payer's email when they aren't (yet) a DIRO account holder.</summary>
    public string? PayerEmail { get; set; }
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "EUR";
    public string Description { get; set; } = string.Empty;
    /// <summary>open, paid, cancelled, declined or expired.</summary>
    public string Status { get; set; } = "open";
    public DateTime ExpiresAtUtc { get; set; }
    public Guid? PaymentId { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    /// <summary>
    /// Links only: the secret token of the account's personal pay link (diro.../t/{token}), a reusable open-amount
    /// link anyone with the address can pay. Random, so it can't be guessed; one per account and mode, unique per mode.
    /// </summary>
    public string? Handle { get; set; }
}

/// <summary>
/// A merchant's API key. Secret keys (<c>sk_</c>) are for servers only; publishable keys (<c>pk_</c>) may sit in a mobile
/// app and can only read a payment's status with its client secret and list payment methods. Only a hash is kept.
/// </summary>
public class DiroApiKey : BaseEntity
{
    public Guid MerchantId { get; set; }
    public string Mode { get; set; } = "test";
    /// <summary>secret or publishable.</summary>
    public string Kind { get; set; } = "secret";
    public string Name { get; set; } = string.Empty;
    /// <summary>The first characters, shown in lists (for example <c>diro_sk_test_4f2a</c>).</summary>
    public string Prefix { get; set; } = string.Empty;
    public string SecretHash { get; set; } = string.Empty;
    public DateTime? LastUsedAtUtc { get; set; }
    public DateTime? RevokedAtUtc { get; set; }
    /// <summary>After a rotation the old key keeps working until then.</summary>
    public DateTime? ExpiresAtUtc { get; set; }
    public Guid CreatedById { get; set; }
}

/// <summary>A merchant's webhook endpoint. The signing secret is kept encrypted (it must be readable to sign).</summary>
public class DiroWebhookEndpoint : BaseEntity
{
    public Guid MerchantId { get; set; }
    public string Mode { get; set; } = "test";
    public string Url { get; set; } = string.Empty;
    /// <summary>Comma-separated event types, or <c>*</c>.</summary>
    public string Events { get; set; } = "*";
    public string SecretCipher { get; set; } = string.Empty;
    public string SecretPrefix { get; set; } = string.Empty;
    /// <summary>active or disabled.</summary>
    public string Status { get; set; } = "active";
    public string? Description { get; set; }
}

/// <summary>An event that happened to a merchant's payment or request. One per event; deliveries fan out from it.</summary>
public class DiroWebhookEvent : BaseEntity
{
    public string PublicId { get; set; } = string.Empty;
    public Guid MerchantId { get; set; }
    public string Mode { get; set; } = "test";
    public string Type { get; set; } = string.Empty;
    public string PayloadJson { get; set; } = string.Empty;
    /// <summary>The payment or request it is about.</summary>
    public string? ObjectId { get; set; }
}

/// <summary>Delivery of one event to one endpoint, with retries and exponential back-off; after the last try it is dead.</summary>
public class DiroWebhookDelivery : BaseEntity
{
    public Guid EventId { get; set; }
    public Guid EndpointId { get; set; }
    /// <summary>pending, delivered, retrying or dead.</summary>
    public string Status { get; set; } = "pending";
    public int Attempts { get; set; }
    public DateTime NextAttemptAtUtc { get; set; } = DateTime.UtcNow;
    public int? ResponseStatus { get; set; }
    public long? DurationMs { get; set; }
    public string? LastError { get; set; }
    public DateTime? DeliveredAtUtc { get; set; }
}

/// <summary>
/// The memo ledger. Each row is one line of a balanced transaction (lines of one <c>TransactionId</c> sum to zero per
/// currency). Rows are never changed or deleted: corrections are new, reversing transactions. Accounts are named, for
/// example <c>provider:mollie:test:EUR</c> (money the provider holds) and <c>merchant:{id}:test:EUR</c> (what it owes
/// the merchant). This is a record of what providers hold and settle, not a DIRO balance anyone can spend.
/// </summary>
public class DiroLedgerEntry : BaseEntity
{
    public Guid TransactionId { get; set; }
    public string Account { get; set; } = string.Empty;
    public string Currency { get; set; } = "EUR";
    /// <summary>Positive = debit, negative = credit.</summary>
    public long AmountMinor { get; set; }
    /// <summary>payment, fee, refund, dispute, dispute_release, settlement, adjustment.</summary>
    public string Kind { get; set; } = string.Empty;
    public Guid? PaymentId { get; set; }
    public string Mode { get; set; } = "test";
    public string Description { get; set; } = string.Empty;
    /// <summary>Unique per transaction kind and object: a second booking of the same thing is refused by the database.</summary>
    public string IdempotencyKey { get; set; } = string.Empty;
    public int Line { get; set; }
}

/// <summary>A provider paying out to a merchant (recorded from the provider's settlement report).</summary>
public class DiroSettlement : BaseEntity
{
    public Guid MerchantId { get; set; }
    public string Mode { get; set; } = "test";
    public string Provider { get; set; } = string.Empty;
    public string ProviderSettlementId { get; set; } = string.Empty;
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "EUR";
    public DateTime SettledAtUtc { get; set; }
    public Guid LedgerTransactionId { get; set; }
}

/// <summary>An administrator's switch for a provider or one of its methods, per mode. Credentials stay in the environment.</summary>
public class DiroProviderSetting : BaseEntity
{
    public string Provider { get; set; } = string.Empty;
    public string Mode { get; set; } = "test";
    /// <summary>Null for the provider itself; a method id for one method.</summary>
    public string? Method { get; set; }
    public bool Enabled { get; set; } = true;
    public Guid? ChangedById { get; set; }
}

/// <summary>A provider event received (signed webhook or Mollie id ping), kept once, for the admin's webhook log.</summary>
public class DiroProviderEvent : BaseEntity
{
    public string Provider { get; set; } = string.Empty;
    public string EventId { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    public string? ObjectId { get; set; }
    /// <summary>applied, ignored, unmatched, duplicate or rejected.</summary>
    public string Outcome { get; set; } = string.Empty;
    public string? Detail { get; set; }
}

/// <summary>An administrator's second factor (TOTP) for sensitive DIRO admin actions. The seed is kept encrypted.</summary>
public class DiroAdminMfa : BaseEntity
{
    public Guid UserId { get; set; }
    public string SecretCipher { get; set; } = string.Empty;
    public DateTime? ConfirmedAtUtc { get; set; }
    public DateTime? LastUsedAtUtc { get; set; }
    /// <summary>The last time step used, so one code can't be used twice.</summary>
    public long LastStep { get; set; }
}
