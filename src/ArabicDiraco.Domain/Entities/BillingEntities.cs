using ArabicDiraco.Domain.Common;

namespace ArabicDiraco.Domain.Entities;

/// <summary>
/// An account package (Private, Student, Business Pro…) with its monthly fee and what it includes. Prices live here and
/// are changed by the billing team; the apps only show what the server sends. Each price change bumps
/// <see cref="PricingVersion"/> and is kept in <see cref="BillingPricingHistory"/>.
/// </summary>
public class BillingPlan : BaseEntity
{
    /// <summary>Stable key, e.g. private-basic, business-pro.</summary>
    public string Key { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    /// <summary>personal, business or institutional: who may choose it.</summary>
    public string Audience { get; set; } = "personal";
    /// <summary>private, student, youth, salary, savings, joint, freelancer, business, corporate, foundation, government, premium, multi_currency.</summary>
    public string AccountType { get; set; } = "private";
    /// <summary>Monthly fee in fils (AED). Null: priced per customer (custom or contract).</summary>
    public long? MonthlyFeeMinor { get; set; }
    public string Currency { get; set; } = "AED";
    public int PricingVersion { get; set; } = 1;
    /// <summary>What the plan includes, as capability keys (payments, savings, debit_card, credit_card, multi_user…).</summary>
    public string FeaturesJson { get; set; } = "[]";
    /// <summary>Other charges shown before activation (card, transfers abroad, currency conversion, VAT).</summary>
    public string DisclosuresJson { get; set; } = "{}";
    /// <summary>Conditions, e.g. for a free plan ("for students under 26 with a valid student ID").</summary>
    public string? Conditions { get; set; }
    /// <summary>Opened only after a manual review (government, foundation, corporate).</summary>
    public bool RequiresReview { get; set; }
    public int SortOrder { get; set; }
    /// <summary>active or retired (existing subscribers keep it, nobody new can choose it).</summary>
    public string Status { get; set; } = "active";
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>Every version of a plan's price and terms (append-only).</summary>
public class BillingPricingHistory : BaseEntity
{
    public Guid PlanId { get; set; }
    public int PricingVersion { get; set; }
    public long? MonthlyFeeMinor { get; set; }
    public string FeaturesJson { get; set; } = "[]";
    public string DisclosuresJson { get; set; } = "{}";
    public Guid? ChangedByUserId { get; set; }
    public string Reason { get; set; } = string.Empty;
    public DateTime AtUtc { get; set; }
}

/// <summary>The retry schedule for failed fee collections (one row, key "default").</summary>
public class BillingPolicy : BaseEntity
{
    public string Key { get; set; } = "default";
    /// <summary>Days after the billing date to try again, e.g. [1,3,7]. After the last one the invoice is overdue.</summary>
    public string RetryDaysJson { get; set; } = "[1,3,7]";
    /// <summary>Reminder this many days before the billing date.</summary>
    public int ReminderDaysBefore { get; set; } = 3;
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>A customer's plan: what they agreed to pay, from when, and on which day of the month.</summary>
public class BillingSubscription : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid PlanId { get; set; }
    public string PlanKey { get; set; } = string.Empty;
    /// <summary>The pricing version the customer agreed to.</summary>
    public int PricingVersion { get; set; }
    /// <summary>The agreed monthly fee in fils (the plan's, or the customer's own price for custom plans).</summary>
    public long FeeMinor { get; set; }
    public string Currency { get; set; } = "AED";
    /// <summary>The AED account the fee is collected from.</summary>
    public Guid AccountId { get; set; }
    /// <summary>active or cancelled. pending_review while a plan that needs review waits.</summary>
    public string Status { get; set; } = "active";
    public DateTime ActivatedAtUtc { get; set; }
    /// <summary>Day of the month the fee is collected (1–28).</summary>
    public int BillingDay { get; set; }
    public DateOnly NextBillingDate { get; set; }
    /// <summary>When the customer accepted the price and automatic collection, who, and the exact terms shown.</summary>
    public DateTime ConsentAtUtc { get; set; }
    public Guid ConsentUserId { get; set; }
    public string ConsentTermsJson { get; set; } = "{}";
    /// <summary>A plan change that starts at the next billing date (never charged twice in one period).</summary>
    public Guid? PendingPlanId { get; set; }
    public int? PendingPricingVersion { get; set; }
    public long? PendingFeeMinor { get; set; }
    public DateOnly? PendingFrom { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>One month's fee. Keeps the plan name, pricing version and amount that applied when it was made.</summary>
public class BillingInvoice : BaseEntity
{
    public Guid CustomerId { get; set; }
    public Guid SubscriptionId { get; set; }
    public string Reference { get; set; } = string.Empty;
    /// <summary>The month billed, e.g. 2027-01.</summary>
    public string Period { get; set; } = string.Empty;
    public DateOnly BillingDate { get; set; }
    public string PlanKey { get; set; } = string.Empty;
    public string PlanName { get; set; } = string.Empty;
    public int PricingVersion { get; set; }
    public long AmountMinor { get; set; }
    public string Currency { get; set; } = "AED";
    /// <summary>pending, paid, failed, overdue, waived or cancelled.</summary>
    public string Status { get; set; } = "pending";
    public int Attempts { get; set; }
    public DateTime? NextAttemptAtUtc { get; set; }
    public DateTime? PaidAtUtc { get; set; }
    public Guid? BankTransactionId { get; set; }
    public string? WaiverReason { get; set; }
    /// <summary>billing:{subscription}:{period}, unique: a month can't be billed twice.</summary>
    public string IdempotencyKey { get; set; } = string.Empty;
    public Guid Version { get; set; } = Guid.NewGuid();
}

/// <summary>Each try to collect an invoice (append-only).</summary>
public class BillingPaymentAttempt : BaseEntity
{
    public Guid InvoiceId { get; set; }
    public int Number { get; set; }
    /// <summary>automatic or manual.</summary>
    public string Trigger { get; set; } = "automatic";
    /// <summary>succeeded or failed.</summary>
    public string Outcome { get; set; } = string.Empty;
    public string? Reason { get; set; }
    public long AvailableMinor { get; set; }
    public Guid? BankTransactionId { get; set; }
    public DateTime AtUtc { get; set; }
}

/// <summary>
/// A billing notification that was sent. <see cref="Key"/> is unique (e.g. reminder:{subscription}:{period},
/// failed:{invoice}:{attempt}), so each one goes out once.
/// </summary>
public class BillingNotification : BaseEntity
{
    public string Key { get; set; } = string.Empty;
    public Guid CustomerId { get; set; }
    public Guid? InvoiceId { get; set; }
    /// <summary>reminder, billing_day, paid or failed.</summary>
    public string Kind { get; set; } = string.Empty;
    public DateTime SentAtUtc { get; set; }
}

/// <summary>A fee exception for one customer: no fee (waive) or a discount, for a while or for good.</summary>
public class BillingWaiver : BaseEntity
{
    public Guid CustomerId { get; set; }
    /// <summary>waive (no fee) or discount (percent off).</summary>
    public string Kind { get; set; } = "waive";
    public int? DiscountPercent { get; set; }
    public DateOnly FromDate { get; set; }
    public DateOnly? UntilDate { get; set; }
    public string Reason { get; set; } = string.Empty;
    public Guid CreatedByUserId { get; set; }
    /// <summary>active or ended.</summary>
    public string Status { get; set; } = "active";
}

/// <summary>The billing audit trail (append-only).</summary>
public class BillingEvent : BaseEntity
{
    public Guid? CustomerId { get; set; }
    public string Type { get; set; } = string.Empty;
    public string SubjectType { get; set; } = string.Empty;
    public Guid? SubjectId { get; set; }
    /// <summary>customer, staff or system.</summary>
    public string ActorType { get; set; } = "system";
    public Guid? ActorUserId { get; set; }
    public string DataJson { get; set; } = "{}";
    public DateTime AtUtc { get; set; }
}
