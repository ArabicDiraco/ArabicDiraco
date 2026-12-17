using ArabicDiraco.Domain.Common;

namespace ArabicDiraco.Domain.Entities;

// Arabic Diraco POS: a business customer's shops, staff, devices, catalogue, stock, orders, payments, refunds and
// settlements. Amounts are in minor units (fils for AED). Card details never reach these tables: only the provider's
// references, the brand and the last four digits.

/// <summary>A shop or branch of a business customer.</summary>
public class PosLocation : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Address { get; set; } = string.Empty;
    /// <summary>abu_dhabi, dubai, sharjah, ajman, umm_al_quwain, ras_al_khaimah, fujairah.</summary>
    public string Emirate { get; set; } = "dubai";
    /// <summary>active or closed.</summary>
    public string Status { get; set; } = "active";
}

/// <summary>An employee who works the till. Signs in to a shift with a PIN (stored as a PBKDF2 hash).</summary>
public class PosStaff : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Name { get; set; } = string.Empty;
    /// <summary>cashier, supervisor or manager.</summary>
    public string Role { get; set; } = "cashier";
    public string PinHash { get; set; } = string.Empty;
    public int FailedPins { get; set; }
    public DateTime? LockedUntilUtc { get; set; }
    /// <summary>active or disabled.</summary>
    public string Status { get; set; } = "active";
}

/// <summary>A phone, terminal or reader that takes payments at a location.</summary>
public class PosDevice : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid LocationId { get; set; }
    public string Name { get; set; } = string.Empty;
    /// <summary>iphone_tap, android_softpos, android_terminal, card_reader or counter (cash and QR only).</summary>
    public string Kind { get; set; } = "counter";
    /// <summary>The payment provider whose certified SDK or terminal this device uses (sandbox until a contract exists).</summary>
    public string Provider { get; set; } = "sandbox";
    public string? ProviderTerminalId { get; set; }
    /// <summary>unverified, verified or failed (App Attest / Play Integrity). Live card payments need verified.</summary>
    public string Integrity { get; set; } = "unverified";
    public DateTime? IntegrityCheckedAtUtc { get; set; }
    /// <summary>active or revoked.</summary>
    public string Status { get; set; } = "active";
}

public class PosProduct : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Sku { get; set; } = string.Empty;
    public string? Barcode { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    /// <summary>Shelf price including VAT, in fils.</summary>
    public long PriceMinor { get; set; }
    /// <summary>standard (5%), zero or exempt.</summary>
    public string VatRate { get; set; } = "standard";
    public bool TrackStock { get; set; }
    /// <summary>active or archived.</summary>
    public string Status { get; set; } = "active";
}

/// <summary>Units of a product on hand at a location.</summary>
public class PosStock : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid ProductId { get; set; }
    public Guid LocationId { get; set; }
    public long Quantity { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>Every change to stock, with its reason. Append-only.</summary>
public class PosStockMovement : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid ProductId { get; set; }
    public Guid LocationId { get; set; }
    public long Change { get; set; }
    public long QuantityAfter { get; set; }
    /// <summary>sale, refund, receive, adjust or count.</summary>
    public string Reason { get; set; } = string.Empty;
    public Guid? OrderId { get; set; }
    public Guid? StaffId { get; set; }
    public string? Note { get; set; }
    public DateTime AtUtc { get; set; }
}

/// <summary>A shopper the business keeps on file (optional on a sale).</summary>
public class PosCustomer : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Notes { get; set; }
}

/// <summary>One person's working session on one device, with the cash drawer.</summary>
public class PosShift : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid LocationId { get; set; }
    public Guid DeviceId { get; set; }
    public Guid StaffId { get; set; }
    public DateTime OpenedAtUtc { get; set; }
    public long OpeningFloatMinor { get; set; }
    public DateTime? ClosedAtUtc { get; set; }
    public Guid? ClosedByStaffId { get; set; }
    public long? CountedCashMinor { get; set; }
    public long? ExpectedCashMinor { get; set; }
    public long? DifferenceMinor { get; set; }
    /// <summary>open or closed.</summary>
    public string Status { get; set; } = "open";
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>Money into or out of a shift's cash drawer. Append-only.</summary>
public class PosCashMovement : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid ShiftId { get; set; }
    /// <summary>float, sale, refund, pay_in or pay_out.</summary>
    public string Type { get; set; } = string.Empty;
    /// <summary>Positive into the drawer, negative out of it.</summary>
    public long AmountMinor { get; set; }
    public Guid? OrderId { get; set; }
    public Guid? StaffId { get; set; }
    public string? Note { get; set; }
    public DateTime AtUtc { get; set; }
}

public class PosOrder : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Reference { get; set; } = string.Empty;
    public Guid LocationId { get; set; }
    public Guid ShiftId { get; set; }
    public Guid StaffId { get; set; }
    public Guid? PosCustomerId { get; set; }
    /// <summary>open, paid, void, partially_refunded or refunded.</summary>
    public string Status { get; set; } = "open";
    public string Currency { get; set; } = "AED";
    /// <summary>Lines at shelf price before discounts (VAT included).</summary>
    public long SubtotalMinor { get; set; }
    public long DiscountMinor { get; set; }
    public long VatMinor { get; set; }
    /// <summary>What the shopper pays (VAT included).</summary>
    public long TotalMinor { get; set; }
    public long PaidMinor { get; set; }
    public long RefundedMinor { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public string RequestHash { get; set; } = string.Empty;
    public DateTime? PaidAtUtc { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
    public List<PosOrderLine> Lines { get; set; } = new();
}

public class PosOrderLine : BaseEntity
{
    public Guid OrderId { get; set; }
    public int Position { get; set; }
    public Guid? ProductId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Sku { get; set; }
    public long Quantity { get; set; }
    public long UnitPriceMinor { get; set; }
    /// <summary>Line and share of the order discount.</summary>
    public long DiscountMinor { get; set; }
    public string VatRate { get; set; } = "standard";
    public long VatMinor { get; set; }
    public long TotalMinor { get; set; }
    public long RefundedQuantity { get; set; }
}

/// <summary>
/// One payment towards an order. A card payment is approved only by its provider's signed result, never by Diraco.
/// Captured is not settled: the money reaches the business's account with the provider's settlement report.
/// </summary>
public class PosPayment : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid OrderId { get; set; }
    public string Reference { get; set; } = string.Empty;
    /// <summary>cash or card (card covers Apple Pay, Google Pay and other wallets tapped like a card).</summary>
    public string Method { get; set; } = "cash";
    /// <summary>cash, sandbox or a provider key.</summary>
    public string Provider { get; set; } = "cash";
    /// <summary>test or live. Test payments move no money.</summary>
    public string Mode { get; set; } = "test";
    public long AmountMinor { get; set; }
    public long RefundedMinor { get; set; }
    /// <summary>pending, captured, declined, failed, cancelled or settled.</summary>
    public string Status { get; set; } = "pending";
    public string? ProviderSessionId { get; set; }
    public string? ProviderReference { get; set; }
    public string? CardBrand { get; set; }
    public string? CardLast4 { get; set; }
    /// <summary>apple_pay, google_pay, samsung_pay or null for a plain card.</summary>
    public string? Wallet { get; set; }
    public string? AuthCode { get; set; }
    public string? DeclineReason { get; set; }
    public long? CashTenderedMinor { get; set; }
    public long? ChangeMinor { get; set; }
    public Guid? DeviceId { get; set; }
    public Guid? StaffId { get; set; }
    public long FeeMinor { get; set; }
    public Guid? SettlementId { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public DateTime? CapturedAtUtc { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

public class PosRefund : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid OrderId { get; set; }
    public Guid PaymentId { get; set; }
    public string Reference { get; set; } = string.Empty;
    public long AmountMinor { get; set; }
    public string Reason { get; set; } = string.Empty;
    /// <summary>pending, succeeded or failed.</summary>
    public string Status { get; set; } = "pending";
    public Guid RequestedByStaffId { get; set; }
    public Guid ApprovedByStaffId { get; set; }
    public string? ProviderReference { get; set; }
    /// <summary>Lines returned to stock: [{lineId, quantity}].</summary>
    public string LinesJson { get; set; } = "[]";
    public string IdempotencyKey { get; set; } = string.Empty;
    public Guid? SettlementId { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
}

/// <summary>A payout from a provider, booked on the business's Diraco account (gross − fees − refunds).</summary>
public class PosSettlement : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Provider { get; set; } = string.Empty;
    public string Mode { get; set; } = "test";
    public string ProviderPayoutId { get; set; } = string.Empty;
    public string Currency { get; set; } = "AED";
    public long GrossMinor { get; set; }
    public long FeesMinor { get; set; }
    public long RefundsMinor { get; set; }
    public long NetMinor { get; set; }
    public Guid AccountId { get; set; }
    public Guid? BankTransactionId { get; set; }
    public DateTime SettledAtUtc { get; set; }
}

public class PosSettlementLine : BaseEntity
{
    public Guid SettlementId { get; set; }
    public Guid? PaymentId { get; set; }
    public Guid? RefundId { get; set; }
    public long GrossMinor { get; set; }
    public long FeeMinor { get; set; }
    public long NetMinor { get; set; }
}

/// <summary>A provider's signed event, kept once per event id.</summary>
public class PosProviderEvent : BaseEntity
{
    public string Provider { get; set; } = string.Empty;
    public string EventId { get; set; } = string.Empty;
    public string Type { get; set; } = string.Empty;
    /// <summary>processed, ignored or rejected.</summary>
    public string Outcome { get; set; } = string.Empty;
    public string? Detail { get; set; }
    public DateTime ReceivedAtUtc { get; set; }
}

/// <summary>What happened in the POS, for the audit trail. Append-only.</summary>
public class PosEvent : BaseEntity
{
    public Guid CustomerId { get; set; }
    public string Type { get; set; } = string.Empty;
    public string SubjectType { get; set; } = string.Empty;
    public Guid? SubjectId { get; set; }
    public Guid? StaffId { get; set; }
    public Guid? UserId { get; set; }
    public string DataJson { get; set; } = "{}";
    public DateTime AtUtc { get; set; }
}
