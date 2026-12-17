using System.Text.Json;

namespace ArabicDiraco.Application.Banking;

/// <summary>What an account package can include. A customer without a plan keeps everything they had before plans.</summary>
public static class BillingFeatures
{
    public const string Payments = "payments", Receive = "receive", Savings = "savings", DebitCard = "debit_card", CreditCard = "credit_card",
        VirtualCards = "virtual_cards", MultiCurrency = "multi_currency", CryptoWallet = "crypto_wallet", TransfersAbroad = "transfers_abroad",
        Pos = "pos", PaymentLinks = "payment_links", Invoices = "invoices", MultiUser = "multi_user", DualApproval = "dual_approval",
        Payroll = "payroll", ParentalControls = "parental_controls", JointHolders = "joint_holders", Budgets = "budgets",
        Donations = "donations", PrioritySupport = "priority_support", HigherLimits = "higher_limits";

    public static readonly IReadOnlyDictionary<string, string> Labels = new Dictionary<string, string>
    {
        [Payments] = "Pay and send money", [Receive] = "Receive money", [Savings] = "Savings accounts", [DebitCard] = "Debit card",
        [CreditCard] = "Credit card (with the card partner's approval)", [VirtualCards] = "Virtual cards", [MultiCurrency] = "AED, USD, EUR and more",
        [CryptoWallet] = "Crypto wallet", [TransfersAbroad] = "Transfers abroad", [Pos] = "Card terminal and Tap to Pay (Diraco POS)",
        [PaymentLinks] = "Payment links and QR codes", [Invoices] = "Invoices", [MultiUser] = "Several users with roles",
        [DualApproval] = "Two approvals for large payments", [Payroll] = "Salary payments", [ParentalControls] = "Parental controls",
        [JointHolders] = "Two account holders", [Budgets] = "Budgets and reports", [Donations] = "Donations and project budgets",
        [PrioritySupport] = "Personal service", [HigherLimits] = "Higher limits",
    };
}

public static class BillingAudiences
{
    public const string Personal = "personal", Business = "business", Institutional = "institutional";
    public static readonly string[] All = { Personal, Business, Institutional };

    /// <summary>Institutional plans (foundation, government) are for business customers after a manual review.</summary>
    public static bool Fits(string audience, string customerType) =>
        audience == Personal ? customerType == BankCustomerTypes.Personal : customerType == BankCustomerTypes.Business;
}

public static class BillingInvoiceStates
{
    public const string Pending = "pending", Paid = "paid", Failed = "failed", Overdue = "overdue", Waived = "waived", Cancelled = "cancelled";
    public static bool Payable(string s) => s is Pending or Failed or Overdue;
}

public static class BillingSubscriptionStates
{
    /// <summary>Chosen and agreed; starts when the customer is approved and has an AED account.</summary>
    public const string PendingActivation = "pending_activation";
    /// <summary>A plan priced per customer (corporate, foundation, government) waiting for the billing team.</summary>
    public const string PendingReview = "pending_review";
    public const string Active = "active", Cancelled = "cancelled";
}

/// <summary>Billing dates in Gulf time (UTC+4, no daylight saving).</summary>
public static class BillingDates
{
    public static readonly TimeSpan Gulf = TimeSpan.FromHours(4);
    public static DateOnly Today(DateTime utc) => DateOnly.FromDateTime(utc + Gulf);
    /// <summary>The same day next month, kept within 1–28 so every month has it.</summary>
    public static DateOnly Next(DateOnly from, int billingDay)
    {
        var next = from.AddMonths(1);
        return new DateOnly(next.Year, next.Month, Math.Clamp(billingDay, 1, 28));
    }
    public static string Period(DateOnly d) => d.ToString("yyyy-MM");
    public static DateTime StartUtc(DateOnly d) => d.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc) - Gulf;
}

/// <summary>The plans a new installation starts with. Illustrative prices: the billing team changes them in the admin app.</summary>
public static class BillingCatalog
{
    public sealed record Seed(string Key, string Name, string Audience, string Type, long? FeeMinor, string[] Features, string? Conditions = null, bool Review = false);

    private static readonly string[] Basic = { BillingFeatures.Payments, BillingFeatures.Receive, BillingFeatures.Savings };

    public static readonly Seed[] Plans =
    {
        new("student-basic", "Student", BillingAudiences.Personal, "student", 0, [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards],
            "Free for students with a valid student ID; switches to Private Basic after your studies, with notice first."),
        new("youth-basic", "Youth", BillingAudiences.Personal, "youth", 0, [.. Basic, BillingFeatures.DebitCard, BillingFeatures.ParentalControls],
            "Free for customers under 18, opened and supervised by a parent or guardian."),
        new("savings", "Savings", BillingAudiences.Personal, "savings", 0, Basic, "Free while you keep a savings account; no card."),
        new("salary", "Salary", BillingAudiences.Personal, "salary", 0, [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.TransfersAbroad],
            "Free while your monthly salary is paid into this account; otherwise Private Basic applies from the next month."),
        new("private-basic", "Private Basic", BillingAudiences.Personal, "private", 1500,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.CreditCard, BillingFeatures.TransfersAbroad, BillingFeatures.CryptoWallet, BillingFeatures.PaymentLinks]),
        new("joint", "Joint", BillingAudiences.Personal, "joint", 2500,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.TransfersAbroad, BillingFeatures.JointHolders]),
        new("multi-currency", "Multi-Currency", BillingAudiences.Personal, "multi_currency", 2500,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.TransfersAbroad, BillingFeatures.MultiCurrency]),
        new("premium", "Premium", BillingAudiences.Personal, "premium", 15000,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.CreditCard, BillingFeatures.TransfersAbroad, BillingFeatures.MultiCurrency,
             BillingFeatures.CryptoWallet, BillingFeatures.PaymentLinks, BillingFeatures.PrioritySupport, BillingFeatures.HigherLimits]),
        new("freelancer", "Freelancer", BillingAudiences.Business, "freelancer", 3500,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.TransfersAbroad, BillingFeatures.PaymentLinks, BillingFeatures.Invoices, BillingFeatures.Pos]),
        new("business-basic", "Business Basic", BillingAudiences.Business, "business", 4900,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.TransfersAbroad, BillingFeatures.PaymentLinks, BillingFeatures.Invoices, BillingFeatures.Pos,
             BillingFeatures.MultiUser]),
        new("business-pro", "Business Pro", BillingAudiences.Business, "business", 9900,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.TransfersAbroad, BillingFeatures.PaymentLinks, BillingFeatures.Invoices, BillingFeatures.Pos,
             BillingFeatures.MultiUser, BillingFeatures.DualApproval, BillingFeatures.MultiCurrency, BillingFeatures.Payroll, BillingFeatures.CryptoWallet]),
        new("corporate", "Corporate", BillingAudiences.Business, "corporate", null,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.VirtualCards, BillingFeatures.TransfersAbroad, BillingFeatures.PaymentLinks, BillingFeatures.Invoices, BillingFeatures.Pos,
             BillingFeatures.MultiUser, BillingFeatures.DualApproval, BillingFeatures.MultiCurrency, BillingFeatures.Payroll, BillingFeatures.HigherLimits, BillingFeatures.PrioritySupport],
            "Price agreed with you after a review of your company.", Review: true),
        new("foundation", "Foundation / Non-profit", BillingAudiences.Institutional, "foundation", null,
            [.. Basic, BillingFeatures.DebitCard, BillingFeatures.TransfersAbroad, BillingFeatures.PaymentLinks, BillingFeatures.MultiUser, BillingFeatures.DualApproval,
             BillingFeatures.Donations, BillingFeatures.Budgets],
            "For registered foundations and non-profits: we check your registration, authorised signatories and beneficial owners first.", Review: true),
        new("government", "Government", BillingAudiences.Institutional, "government", null,
            [.. Basic, BillingFeatures.TransfersAbroad, BillingFeatures.MultiUser, BillingFeatures.DualApproval, BillingFeatures.Budgets, BillingFeatures.Payroll],
            "Only for authorised government entities; price set by contract.", Review: true),
    };

    /// <summary>Other charges, shown before activation. Card and transfer fees come from the card and payment partners.</summary>
    public static readonly Dictionary<string, string> Disclosures = new()
    {
        ["billingFrequency"] = "Monthly, on the same day each month",
        ["firstBilling"] = "One month after your plan starts; the first month is included",
        ["collection"] = "Taken automatically from your AED account. Never more than your balance: no overdraft, no late fees.",
        ["cardIssuance"] = "Virtual card free; physical card and renewal: as shown when you order it",
        ["internationalTransfers"] = "Fee shown before you confirm each transfer",
        ["currencyConversion"] = "0.5% margin included in the rate shown",
        ["taxes"] = "Prices include 5% UAE VAT",
        ["changes"] = "A new plan starts at your next billing date, so you never pay twice in one month",
    };

    public static string Json(object value) => JsonSerializer.Serialize(value);
}

// ---------------------------------------------------------------- Inputs

public sealed class BillingChooseInput
{
    public string? PlanKey { get; set; }
    /// <summary>The pricing version the customer saw; refused when the price changed in the meantime.</summary>
    public int? PricingVersion { get; set; }
    public bool AcceptTerms { get; set; }
    public bool AcceptAutomaticCollection { get; set; }
}

public sealed class BillingPlanInput
{
    public string? Key { get; set; }
    public string? Name { get; set; }
    public string? Audience { get; set; }
    public string? AccountType { get; set; }
    /// <summary>AED, e.g. "49.00"; empty for a custom price.</summary>
    public string? MonthlyFee { get; set; }
    public bool? CustomPrice { get; set; }
    public List<string>? Features { get; set; }
    public Dictionary<string, string>? Disclosures { get; set; }
    public string? Conditions { get; set; }
    public bool? RequiresReview { get; set; }
    public int? SortOrder { get; set; }
    public string? Status { get; set; }
    public string? Reason { get; set; }
}

public sealed class BillingPolicyInput
{
    public List<int>? RetryDays { get; set; }
    public int? ReminderDaysBefore { get; set; }
}

public sealed class BillingWaiverInput
{
    public string? Kind { get; set; }
    public int? DiscountPercent { get; set; }
    public string? From { get; set; }
    public string? Until { get; set; }
    public string? Reason { get; set; }
}

public sealed class BillingReasonInput
{
    public string? Reason { get; set; }
}

public sealed class BillingApproveInput
{
    /// <summary>The agreed monthly fee in AED for a custom-priced plan.</summary>
    public string? MonthlyFee { get; set; }
    public string? Note { get; set; }
}

// ---------------------------------------------------------------- DTOs

public sealed record BillingFeatureDto(string Key, string Label);
public sealed record BillingPlanDto(Guid Id, string Key, string Name, string Audience, string AccountType, string? MonthlyFee, bool CustomPrice, string Currency,
    int PricingVersion, List<BillingFeatureDto> Features, Dictionary<string, string> Disclosures, string? Conditions, bool RequiresReview, string Status, int SortOrder);
public sealed record BillingQuoteDto(BillingPlanDto Plan, string? MonthlyFee, string BillingFrequency, string? FirstBillingDate, string EffectiveFrom,
    bool IsChange, string? CurrentPlan, string? CurrentFee, List<string> Notes);
public sealed record BillingInvoiceDto(Guid Id, string Reference, string Period, string BillingDate, string PlanName, string PlanKey, int PricingVersion,
    string Amount, string Currency, string Status, int Attempts, DateTime? NextAttemptAtUtc, DateTime? PaidAtUtc, Guid? BankTransactionId, string? WaiverReason,
    string? CustomerReference);
public sealed record BillingSubscriptionDto(Guid Id, string Status, BillingPlanDto Plan, string MonthlyFee, int PricingVersion, string? NextBillingDate, int BillingDay,
    DateTime? ActivatedAtUtc, DateTime ConsentAtUtc, string? PendingPlan, string? PendingFee, string? PendingFrom, string? ActiveDiscount);
public sealed record BillingOverviewDto(BillingSubscriptionDto? Subscription, List<BillingInvoiceDto> Invoices, string? AmountDue, List<string> Notes);
public sealed record BillingPolicyDto(List<int> RetryDays, int ReminderDaysBefore);
public sealed record BillingWaiverDto(Guid Id, string CustomerReference, string Kind, int? DiscountPercent, string From, string? Until, string Reason, string Status);
public sealed record BillingSummaryDto(int ActiveSubscriptions, int PendingReview, int Paid, string PaidAmount, int Failed, int Overdue, string OutstandingAmount,
    int Waived, List<BillingInvoiceDto> Attention);
public sealed record BillingRunDto(int Activated, int Invoiced, int Collected, int Failed, int Reminders);
