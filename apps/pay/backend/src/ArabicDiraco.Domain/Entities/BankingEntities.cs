using ArabicDiraco.Domain.Common;

namespace ArabicDiraco.Domain.Entities;

// Arabic Diraco banking: the customer sub-ledger and the workflows around it. Arabic Diraco is not a licensed bank;
// regulated activities run through licensed partners behind the provider interfaces of the banking module, and every
// environment without an approved partner is a sandbox with simulated balances.

/// <summary>A personal or business customer of the banking platform.</summary>
public class BankCustomer : BaseEntity
{
    /// <summary>Short public reference, for example C-7K2M9Q.</summary>
    public string Reference { get; set; } = string.Empty;
    /// <summary>personal or business.</summary>
    public string Type { get; set; } = "personal";
    /// <summary>Name shown in the app: the person's name, or the company's trading name.</summary>
    public string DisplayName { get; set; } = string.Empty;
    /// <summary>Registered company name (business), or the full legal name (personal).</summary>
    public string LegalName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string? Phone { get; set; }
    /// <summary>ISO 3166-1 alpha-2 country of residence or incorporation.</summary>
    public string CountryCode { get; set; } = "AE";
    public DateOnly? DateOfBirth { get; set; }
    /// <summary>Business: trade licence or company registration number.</summary>
    public string? RegistrationNumber { get; set; }
    /// <summary>pending, active, restricted or closed. Only an active customer moves money.</summary>
    public string Status { get; set; } = "pending";
    /// <summary>Identity (KYC) or business (KYB) verification: not_started, pending, approved, rejected or review.</summary>
    public string VerificationStatus { get; set; } = "not_started";
    /// <summary>low, medium or high; worked out by the risk rules and only raised by a compliance officer.</summary>
    public string RiskRating { get; set; } = "medium";
    public int RiskScore { get; set; }
    /// <summary>The legal entity that books this customer's accounts (its operating or partner arrangement).</summary>
    public Guid? LegalEntityId { get; set; }
    /// <summary>Business: amounts at or above this (in the account's minor units) need a second authorised user.</summary>
    public long? DualApprovalThresholdMinor { get; set; }
    /// <summary>Always true outside an approved production environment: the customer and balances are simulated.</summary>
    public bool IsSynthetic { get; set; } = true;
    public Guid? CreatedById { get; set; }
}

/// <summary>A person who may use a customer's banking: the holder of a personal customer, or a business's authorised user.</summary>
public class BankCustomerMember : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid UserId { get; set; }
    /// <summary>owner, admin, approver, initiator or viewer.</summary>
    public string Role { get; set; } = "owner";
    /// <summary>active or removed.</summary>
    public string Status { get; set; } = "active";
    public Guid? AddedById { get; set; }
}

/// <summary>
/// An account in the banking sub-ledger. Customer accounts belong to a customer; system accounts (settlement, FX
/// position, fees, sandbox funding, suspense) are the other side of every posting. The balance is never stored here:
/// it is the running balance of the account's last posting.
/// </summary>
public class BankAccount : BaseEntity
{
    public Guid? CustomerId { get; set; }
    /// <summary>customer or system.</summary>
    public string Kind { get; set; } = "customer";
    /// <summary>System accounts: settlement, fx-position, fees, sandbox-funding, suspense.</summary>
    public string? SystemKey { get; set; }
    /// <summary>Account number, unique: ADC + 13 digits for customers, SYS-… for system accounts.</summary>
    public string Number { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Currency { get; set; } = "AED";
    /// <summary>active, frozen or closed. A frozen account receives but doesn't send.</summary>
    public string Status { get; set; } = "active";
    /// <summary>Whether the balance may go below zero: only system accounts.</summary>
    public bool AllowNegative { get; set; }
    /// <summary>Last posting sequence number. Bumped with every posting and hold, so two writers can't both pass the funds check.</summary>
    public long Sequence { get; set; }
    /// <summary>Concurrency token, changed with every posting or hold on the account.</summary>
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>
/// One balanced banking transaction: the postings that belong together. Immutable once saved; a mistake is corrected
/// by a compensating transaction that refers to it.
/// </summary>
public class BankTransaction : BaseEntity
{
    /// <summary>Unique random reference, for example TX-7K2M9QH4ZD.</summary>
    public string Reference { get; set; } = string.Empty;
    /// <summary>funding, transfer, fx, fee, external_out, external_return, card, reversal.</summary>
    public string Kind { get; set; } = "transfer";
    public string Description { get; set; } = string.Empty;
    public Guid? TransferId { get; set; }
    /// <summary>The card, for card payments.</summary>
    public Guid? CardId { get; set; }
    public Guid? ReversalOfId { get; set; }
    public DateTime PostedAtUtc { get; set; } = DateTime.UtcNow;
    public Guid? PostedById { get; set; }
    /// <summary>Unique: retries with the same key never post twice.</summary>
    public string IdempotencyKey { get; set; } = string.Empty;
    public ICollection<BankPosting> Postings { get; set; } = new List<BankPosting>();
}

/// <summary>
/// One movement on one account, in that account's currency. Positive adds to the balance, negative takes from it.
/// The postings of a transaction add up to zero in each currency.
/// </summary>
public class BankPosting : BaseEntity
{
    public Guid TransactionId { get; set; }
    public BankTransaction Transaction { get; set; } = null!;
    public Guid AccountId { get; set; }
    /// <summary>The account's sequence number for this posting: 1, 2, 3 … without gaps.</summary>
    public long Sequence { get; set; }
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "AED";
    /// <summary>The account's balance after this posting.</summary>
    public long BalanceAfterMinor { get; set; }
    public string? Description { get; set; }
}

/// <summary>Money set aside on an account for a pending transfer or card authorisation; it lowers the available balance.</summary>
public class BankHold : BaseEntity
{
    public Guid AccountId { get; set; }
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "AED";
    /// <summary>transfer or card.</summary>
    public string Reason { get; set; } = "transfer";
    public Guid? TransferId { get; set; }
    public Guid? CardId { get; set; }
    /// <summary>active, released or captured.</summary>
    public string Status { get; set; } = "active";
    public DateTime? ExpiresAtUtc { get; set; }
    public DateTime? ClosedAtUtc { get; set; }
}

/// <summary>Someone a customer pays: another Arabic Diraco account, or an external bank account.</summary>
public class BankBeneficiary : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Name { get; set; } = string.Empty;
    /// <summary>internal or external.</summary>
    public string Type { get; set; } = "internal";
    /// <summary>Internal: the Arabic Diraco account number.</summary>
    public string? AccountNumber { get; set; }
    /// <summary>External: IBAN, checked with the mod-97 rule.</summary>
    public string? Iban { get; set; }
    public string? Bic { get; set; }
    public string? BankName { get; set; }
    public string CountryCode { get; set; } = "AE";
    public string Currency { get; set; } = "AED";
    /// <summary>active or removed.</summary>
    public string Status { get; set; } = "active";
    /// <summary>Result of the latest sanctions screening of the beneficiary: clear, potential_match or not_screened.</summary>
    public string ScreeningStatus { get; set; } = "not_screened";
    public Guid? CreatedById { get; set; }
}

/// <summary>An exchange-rate quote a customer can accept until it expires.</summary>
public class BankFxQuote : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string SellCurrency { get; set; } = "AED";
    public string BuyCurrency { get; set; } = "EUR";
    public long SellAmountMinor { get; set; }
    public long BuyAmountMinor { get; set; }
    /// <summary>Mid-market rate from the provider: units of buy currency per unit of sell currency.</summary>
    public decimal MidRate { get; set; }
    /// <summary>The rate the customer gets, after the spread.</summary>
    public decimal CustomerRate { get; set; }
    public int SpreadBasisPoints { get; set; }
    public string Provider { get; set; } = "sandbox";
    public DateTime ExpiresAtUtc { get; set; }
    /// <summary>open, used or expired.</summary>
    public string Status { get; set; } = "open";
}

/// <summary>
/// A payment instruction and its state machine. Money moves only through banking transactions; the transfer records
/// what was asked, what was checked and where it stands.
/// </summary>
public class BankTransfer : BaseEntity
{
    public string Reference { get; set; } = string.Empty;
    public Guid CustomerId { get; set; }
    /// <summary>internal (between Arabic Diraco accounts), fx (between a customer's own accounts), external (to a bank) or crypto (to an outside wallet).</summary>
    public string Type { get; set; } = "internal";
    public Guid FromAccountId { get; set; }
    public Guid? ToAccountId { get; set; }
    public Guid? BeneficiaryId { get; set; }
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "AED";
    /// <summary>Amount credited, in <see cref="CreditCurrency"/> (differs from the amount for FX).</summary>
    public long CreditAmountMinor { get; set; }
    public string CreditCurrency { get; set; } = "AED";
    public Guid? FxQuoteId { get; set; }
    public decimal? FxRate { get; set; }
    public long FeeMinor { get; set; }
    public string? Description { get; set; }
    /// <summary>
    /// created, pending_approval, compliance_review, processing, completed, rejected, failed, cancelled, returned.
    /// See BankTransferStates for the allowed moves.
    /// </summary>
    public string Status { get; set; } = "created";
    public string? StatusReason { get; set; }
    /// <summary>Unique per customer: a retried request returns the first transfer.</summary>
    public string IdempotencyKey { get; set; } = string.Empty;
    /// <summary>SHA-256 of the request, to refuse a reused key with a different request.</summary>
    public string RequestHash { get; set; } = string.Empty;
    public Guid InitiatedByUserId { get; set; }
    public Guid? ApprovedByUserId { get; set; }
    public Guid? ComplianceCaseId { get; set; }
    /// <summary>Payment rail of an external transfer, and its reference there.</summary>
    public string? Rail { get; set; }
    public string? ProviderReference { get; set; }
    /// <summary>Crypto send: the network (ethereum, solana, bitcoin) and the outside address. The tx hash is the ProviderReference.</summary>
    public string? CryptoNetwork { get; set; }
    public string? CryptoAddress { get; set; }
    public Guid? TransactionId { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>One change of a transfer's state, kept for good (append-only).</summary>
public class BankTransferEvent : BaseEntity
{
    public Guid TransferId { get; set; }
    public string FromStatus { get; set; } = string.Empty;
    public string ToStatus { get; set; } = string.Empty;
    public string? Reason { get; set; }
    public Guid? ActorUserId { get; set; }
    /// <summary>customer, staff, provider or system.</summary>
    public string ActorType { get; set; } = "system";
}

/// <summary>
/// A payment card. Card numbers and security codes stay with the issuing provider (a PCI DSS certified service):
/// the platform keeps the provider's token and the last four digits only.
/// </summary>
public class BankCard : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid AccountId { get; set; }
    /// <summary>The member the card is for.</summary>
    public Guid HolderUserId { get; set; }
    public string HolderName { get; set; } = string.Empty;
    /// <summary>virtual or physical.</summary>
    public string Form { get; set; } = "virtual";
    public string Brand { get; set; } = "sandbox";
    public string Last4 { get; set; } = "0000";
    public int ExpiryMonth { get; set; }
    public int ExpiryYear { get; set; }
    /// <summary>The issuing provider's reference for the card. Never a card number.</summary>
    public string ProviderToken { get; set; } = string.Empty;
    public string Provider { get; set; } = "sandbox";
    /// <summary>requested, active, frozen or cancelled.</summary>
    public string Status { get; set; } = "requested";
    public long? DailyLimitMinor { get; set; }
    public long? MonthlyLimitMinor { get; set; }
    public bool OnlinePayments { get; set; } = true;
    public bool Contactless { get; set; } = true;
    /// <summary>
    /// What the front looks like, as the card maker writes it (packages/card-studio): pattern, four colours, variation,
    /// finish, background and sticker. Null is the standard white card. The name isn't in it: that is <see cref="HolderName"/>.
    /// </summary>
    public string? Design { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>
/// A compliance case: an identity or business verification to decide, a screening match, a monitoring alert, or a
/// suspicious-activity review. The platform records the evidence and the human decision; it never decides alone.
/// </summary>
public class BankComplianceCase : BaseEntity
{
    public string Reference { get; set; } = string.Empty;
    public Guid CustomerId { get; set; }
    public Guid? TransferId { get; set; }
    /// <summary>kyc, kyb, screening, monitoring or sar_review.</summary>
    public string Type { get; set; } = "monitoring";
    /// <summary>open, in_review, escalated or closed.</summary>
    public string Status { get; set; } = "open";
    /// <summary>low, medium, high or critical.</summary>
    public string Severity { get; set; } = "medium";
    /// <summary>The rule or provider result that opened the case.</summary>
    public string Reason { get; set; } = string.Empty;
    /// <summary>JSON with the provider result or rule details.</summary>
    public string? EvidenceJson { get; set; }
    public string? Provider { get; set; }
    public string? ProviderReference { get; set; }
    public Guid? AssignedToUserId { get; set; }
    /// <summary>When closed: cleared, confirmed, verified, rejected or reported (a report filed outside the platform).</summary>
    public string? Outcome { get; set; }
    public string? DecisionNote { get; set; }
    public Guid? DecidedByUserId { get; set; }
    public DateTime? DecidedAtUtc { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>A message to a customer in the app (synthetic sandbox notifications are never sent outside it).</summary>
public class BankNotification : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid? UserId { get; set; }
    public string Type { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public string? Link { get; set; }
    public DateTime? ReadAtUtc { get; set; }
}

/// <summary>
/// A payment link (or QR code) a customer, usually a business, shares to get paid: by card or with crypto. Payments
/// land on <see cref="AccountId"/>, a money account, minus the acceptance fee. In the sandbox no card network or crypto
/// network is connected: paying a link is simulated.
/// </summary>
public class BankPaymentLink : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid AccountId { get; set; }
    /// <summary>Public code in the link and QR code, for example <c>K2M9Q7XB4H</c>. Unique, hard to guess.</summary>
    public string Code { get; set; } = string.Empty;
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    /// <summary>Fixed amount, or null when the payer types the amount (tips, donations, open invoices).</summary>
    public long? AmountMinor { get; set; }
    public string Currency { get; set; } = "AED";
    /// <summary>A reusable link (a QR code at the till) takes many payments; a one-off link is done after one.</summary>
    public bool Reusable { get; set; }
    public bool AcceptCard { get; set; } = true;
    public bool AcceptCrypto { get; set; } = true;
    /// <summary>active, paid (one-off link that was paid) or cancelled.</summary>
    public string Status { get; set; } = "active";
    public int PaymentCount { get; set; }
    public long PaidMinor { get; set; }
    public DateTime? ExpiresAtUtc { get; set; }
    public Guid CreatedById { get; set; }
}

/// <summary>One payment made on a payment link: a sale, as the business sees it.</summary>
public class BankLinkPayment : BaseEntity
{
    public Guid LinkId { get; set; }
    public Guid CustomerId { get; set; }
    public Guid AccountId { get; set; }
    public Guid TransactionId { get; set; }
    /// <summary>Shown to payer and business, for example <c>LP-7K2M9Q4D</c>.</summary>
    public string Reference { get; set; } = string.Empty;
    /// <summary>What the payer paid, in the link's currency.</summary>
    public long AmountMinor { get; set; }
    /// <summary>The acceptance fee kept by Diraco; the business receives amount minus fee.</summary>
    public long FeeMinor { get; set; }
    public string Currency { get; set; } = "AED";
    /// <summary>card or crypto.</summary>
    public string Method { get; set; } = "card";
    /// <summary>Crypto: the asset, the amount in that asset and the network the payer paid on.</summary>
    public string? CryptoAsset { get; set; }
    public string? CryptoAmount { get; set; }
    public string? CryptoNetwork { get; set; }
    public string? ProviderReference { get; set; }
    public string PayerName { get; set; } = string.Empty;
    public string? PayerEmail { get; set; }
    /// <summary>The Pay site's key for this payment, so a double click never pays twice. Unique.</summary>
    public string IdempotencyKey { get; set; } = string.Empty;
    /// <summary>Who processed it: <c>sandbox</c> (simulated inside DIRACO) or <c>hyperswitch</c> (the self-hosted payment switch).</summary>
    public string Provider { get; set; } = "sandbox";
    /// <summary>The provider's last known status of the payment (succeeded, refunded, ...).</summary>
    public string? ProviderStatus { get; set; }
    /// <summary>Refund: how much went back to the payer, the refund's reference and ledger transaction.</summary>
    public long RefundedMinor { get; set; }
    public string? RefundReference { get; set; }
    public string? RefundProviderReference { get; set; }
    public Guid? RefundTransactionId { get; set; }
    public DateTime? RefundedAtUtc { get; set; }
}

/// <summary>
/// A payer sent to a hosted checkout (Mollie or Stripe) for a payment link. Nothing is booked while it is open; when the
/// provider confirms it, a <see cref="BankLinkPayment"/> is made and the business's account is credited. One row per
/// payer attempt: the Diro site's idempotency key is unique, so a double click reopens the same checkout.
/// </summary>
public class BankCheckout : BaseEntity
{
    public Guid LinkId { get; set; }
    public Guid CustomerId { get; set; }
    public Guid AccountId { get; set; }
    /// <summary>mollie or stripe.</summary>
    public string Provider { get; set; } = "mollie";
    /// <summary>card or wero.</summary>
    public string Method { get; set; } = "card";
    /// <summary>Shown to the payer, for example <c>CO-7K2M9Q4D</c>.</summary>
    public string Reference { get; set; } = string.Empty;
    /// <summary>The provider's checkout id (Mollie <c>tr_</c>, Stripe <c>cs_</c>).</summary>
    public string? ProviderCheckoutId { get; set; }
    /// <summary>The provider's payment id refunds use (Mollie <c>tr_</c>, Stripe <c>pi_</c>), once known.</summary>
    public string? ProviderPaymentId { get; set; }
    public string? CheckoutUrl { get; set; }
    /// <summary>open, paid, failed, canceled or expired.</summary>
    public string Status { get; set; } = "open";
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "EUR";
    public string PayerName { get; set; } = string.Empty;
    public string? PayerEmail { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    /// <summary>The booked link payment, once paid.</summary>
    public Guid? PaymentId { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
}

/// <summary>
/// One ledger transaction copied to the outside ledger (Formance). DIRACO's own ledger stays the book of record; the copy
/// is checked against it. One row per transaction; a failed copy is retried.
/// </summary>
public class BankLedgerExport : BaseEntity
{
    public Guid TransactionId { get; set; }
    /// <summary>sent or failed.</summary>
    public string Status { get; set; } = "sent";
    public int Attempts { get; set; }
    public string? LastError { get; set; }
    /// <summary>The outside ledger's id for the copy.</summary>
    public string? RemoteId { get; set; }
    public DateTime? SentAtUtc { get; set; }
    public DateTime? NextAttemptAtUtc { get; set; }
}

/// <summary>A signed event from a payment provider (Hyperswitch webhook), kept once per provider event id.</summary>
public class BankProviderEvent : BaseEntity
{
    public string Provider { get; set; } = "hyperswitch";
    public string EventId { get; set; } = string.Empty;
    public string EventType { get; set; } = string.Empty;
    /// <summary>The provider's payment or refund id the event is about.</summary>
    public string? ObjectId { get; set; }
    public string? ObjectStatus { get; set; }
    /// <summary>What DIRACO did with it: matched, unmatched or ignored.</summary>
    public string Outcome { get; set; } = "unmatched";
}
