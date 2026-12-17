using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using ArabicDiraco.Application.Diro;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

public static class PosStaffRoles
{
    public const string Cashier = "cashier", Supervisor = "supervisor", Manager = "manager";
    public static readonly string[] All = { Cashier, Supervisor, Manager };
    /// <summary>Refunds, bigger discounts, cash paid in or out, closing someone else's shift.</summary>
    public static bool CanAuthorise(string role) => role is Supervisor or Manager;
}

public static class PosDeviceKinds
{
    public const string IphoneTap = "iphone_tap", AndroidSoftPos = "android_softpos", AndroidTerminal = "android_terminal",
        CardReader = "card_reader", Counter = "counter";
    public static readonly string[] All = { IphoneTap, AndroidSoftPos, AndroidTerminal, CardReader, Counter };
    public static bool TakesCards(string kind) => kind != Counter;
}

public static class PosOrderStates
{
    public const string Open = "open", Paid = "paid", Void = "void", PartiallyRefunded = "partially_refunded", Refunded = "refunded";
}

public static class PosPaymentStates
{
    public const string Pending = "pending", Captured = "captured", Declined = "declined", Failed = "failed", Cancelled = "cancelled",
        Settled = "settled";
    public static bool Counts(string status) => status is Captured or Settled;
}

public static class PosEmirates
{
    public static readonly string[] All = { "abu_dhabi", "dubai", "sharjah", "ajman", "umm_al_quwain", "ras_al_khaimah", "fujairah" };
}

/// <summary>
/// UAE VAT on shelf prices that include it (as the law requires for consumer prices). Standard rate 5%, zero-rated and
/// exempt supplies 0%. Discounts come off before VAT; an order discount is shared over the lines by value, the rounding
/// remainder going to the largest line, so line totals always add up to the order total.
/// </summary>
public static class PosVat
{
    public const string Standard = "standard", Zero = "zero", Exempt = "exempt";
    public static readonly string[] Rates = { Standard, Zero, Exempt };
    public static int Percent(string rate) => rate == Standard ? 5 : 0;

    /// <summary>VAT inside a VAT-inclusive amount, rounded half away from zero to the fils.</summary>
    public static long Included(long grossMinor, string rate)
    {
        var p = Percent(rate);
        return p == 0 ? 0 : (long)Math.Round(grossMinor * (decimal)p / (100 + p), MidpointRounding.AwayFromZero);
    }

    public sealed record Line(long UnitPriceMinor, long Quantity, long DiscountMinor, string Rate);
    public sealed record LineResult(long GrossMinor, long DiscountMinor, long TotalMinor, long VatMinor);
    public sealed record Totals(long SubtotalMinor, long DiscountMinor, long VatMinor, long TotalMinor, List<LineResult> Lines);

    public static Totals Compute(IReadOnlyList<Line> lines, long orderDiscountMinor)
    {
        var after = lines.Select(l => checked(l.UnitPriceMinor * l.Quantity) - l.DiscountMinor).ToList();
        if (after.Any(a => a < 0)) throw new ArgumentException("A line discount can't be more than the line.");
        var sum = after.Sum();
        if (orderDiscountMinor < 0 || orderDiscountMinor > sum) throw new ArgumentException("The order discount can't be more than the order.");
        var shares = new long[lines.Count];
        if (orderDiscountMinor > 0 && sum > 0)
        {
            for (var i = 0; i < lines.Count; i++) shares[i] = (long)Math.Floor((decimal)orderDiscountMinor * after[i] / sum);
            var rest = orderDiscountMinor - shares.Sum();
            var largest = after.IndexOf(after.Max());
            shares[largest] += rest;
        }
        var results = new List<LineResult>();
        for (var i = 0; i < lines.Count; i++)
        {
            var gross = lines[i].UnitPriceMinor * lines[i].Quantity;
            var total = after[i] - shares[i];
            results.Add(new LineResult(gross, lines[i].DiscountMinor + shares[i], total, Included(total, lines[i].Rate)));
        }
        return new Totals(results.Sum(r => r.GrossMinor), results.Sum(r => r.DiscountMinor), results.Sum(r => r.VatMinor), results.Sum(r => r.TotalMinor), results);
    }
}

/// <summary>Staff PINs: 4 to 8 digits, kept only as PBKDF2-SHA256 hashes with their own salt.</summary>
public static class PosPins
{
    private const int Iterations = 100_000;

    public static bool IsValid(string? pin) => pin is { Length: >= 4 and <= 8 } && pin.All(char.IsAsciiDigit);

    public static string Hash(string pin)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(pin, salt, Iterations, HashAlgorithmName.SHA256, 32);
        return $"pbkdf2${Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }

    public static bool Verify(string? pin, string stored)
    {
        if (pin is null) return false;
        var parts = stored.Split('$');
        if (parts.Length != 4 || parts[0] != "pbkdf2" || !int.TryParse(parts[1], out var iterations)) return false;
        var expected = Convert.FromBase64String(parts[3]);
        var actual = Rfc2898DeriveBytes.Pbkdf2(pin, Convert.FromBase64String(parts[2]), iterations, HashAlgorithmName.SHA256, expected.Length);
        return CryptographicOperations.FixedTimeEquals(expected, actual);
    }
}

// ---------------------------------------------------------------- Payment providers

public sealed class PosOptions
{
    public const string SectionName = "Pos";
    /// <summary>
    /// Key the sandbox test acquirer signs its events with. Empty switches card payments off. From the environment,
    /// never committed.
    /// </summary>
    public string SandboxWebhookSecret { get; set; } = string.Empty;
    /// <summary>A refund at or above this many fils needs a manager (not a supervisor).</summary>
    public long ManagerRefundFromMinor { get; set; } = 100_000;
    /// <summary>Discounts above this share of the order (percent) need a supervisor or manager.</summary>
    public int DiscountApprovalAbovePercent { get; set; } = 10;
}

/// <summary>What a provider gives the device to collect the tap with its certified SDK.</summary>
public sealed record PosProviderSession(string SessionId, string Mode, Dictionary<string, string> ClientData);
public sealed record PosProviderRefundResult(string ProviderReference, string Status);

/// <summary>A provider's event once its signature is checked. Amounts in minor units.</summary>
public sealed class PosProviderEventData
{
    public string? EventId { get; set; }
    /// <summary>payment.captured, payment.declined, payment.failed, refund.succeeded, refund.failed or settlement.paid.</summary>
    public string? Type { get; set; }
    public string? SessionId { get; set; }
    public string? ProviderReference { get; set; }
    public string? Brand { get; set; }
    public string? Last4 { get; set; }
    public string? Wallet { get; set; }
    public string? AuthCode { get; set; }
    public long? AmountMinor { get; set; }
    public string? DeclineReason { get; set; }
    public string? RefundReference { get; set; }
    public string? PayoutId { get; set; }
    public string? Currency { get; set; }
    public List<PosSettlementItem>? Payments { get; set; }
    public List<PosSettlementRefundItem>? Refunds { get; set; }
}

public sealed class PosSettlementItem
{
    public string? PaymentReference { get; set; }
    public long GrossMinor { get; set; }
    public long FeeMinor { get; set; }
}

public sealed class PosSettlementRefundItem
{
    public string? RefundReference { get; set; }
    public long AmountMinor { get; set; }
}

/// <summary>
/// One payment service provider (acquirer or payment facilitator) for card-present payments. Each provider is a separate
/// adapter with its own mode. The provider's certified SDK or terminal reads the card; Diraco never sees card data and
/// never decides that a card was approved: only <see cref="ParseEvent"/> on a correctly signed event does.
/// </summary>
public interface IPosPaymentProvider
{
    string Key { get; }
    string Name { get; }
    /// <summary>test or live.</summary>
    string Mode { get; }
    /// <summary>Empty when it can take payments; otherwise why not (not configured, no contract).</summary>
    string? Problem { get; }
    IReadOnlyCollection<string> DeviceKinds { get; }
    Task<PosProviderSession> StartAsync(PosPayment payment, PosDevice device, CancellationToken ct);
    Task CancelAsync(PosPayment payment, CancellationToken ct);
    Task<PosProviderRefundResult> RefundAsync(PosPayment payment, PosRefund refund, CancellationToken ct);
    /// <summary>The event, or null when the signature or timestamp isn't valid.</summary>
    PosProviderEventData? ParseEvent(string body, string? signature, DateTimeOffset now);
}

/// <summary>
/// The sandbox test acquirer: stands in for a real PSP's test environment. Everything it touches is mode <c>test</c> and
/// moves no money. It approves nothing by itself: outcomes come only as events signed with
/// <see cref="PosOptions.SandboxWebhookSecret"/>, like a PSP's test environment sends them.
/// </summary>
public sealed class SandboxPosProvider : IPosPaymentProvider
{
    private readonly PosOptions _options;
    public SandboxPosProvider(Microsoft.Extensions.Options.IOptions<PosOptions> options) => _options = options.Value;

    public string Key => "sandbox";
    public string Name => "Sandbox test acquirer (no money moves)";
    public string Mode => "test";
    public string? Problem => string.IsNullOrWhiteSpace(_options.SandboxWebhookSecret) ? "Pos:SandboxWebhookSecret isn't set." : null;
    public IReadOnlyCollection<string> DeviceKinds { get; } = new[] { PosDeviceKinds.IphoneTap, PosDeviceKinds.AndroidSoftPos, PosDeviceKinds.AndroidTerminal, PosDeviceKinds.CardReader };

    public Task<PosProviderSession> StartAsync(PosPayment payment, PosDevice device, CancellationToken ct) =>
        Task.FromResult(new PosProviderSession("sbx_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(12)).ToLowerInvariant(), Mode,
            new Dictionary<string, string> { ["environment"] = "test", ["notice"] = "TEST — no money moves. Use the provider's test cards." }));

    public Task CancelAsync(PosPayment payment, CancellationToken ct) => Task.CompletedTask;

    public Task<PosProviderRefundResult> RefundAsync(PosPayment payment, PosRefund refund, CancellationToken ct) =>
        Task.FromResult(new PosProviderRefundResult("sbx_rf_" + Convert.ToHexString(RandomNumberGenerator.GetBytes(10)).ToLowerInvariant(), "pending"));

    public PosProviderEventData? ParseEvent(string body, string? signature, DateTimeOffset now)
    {
        if (Problem is not null || !DiroSignatures.Verify(_options.SandboxWebhookSecret, body, signature, now)) return null;
        try { return JsonSerializer.Deserialize<PosProviderEventData>(body, new JsonSerializerOptions(JsonSerializerDefaults.Web)); }
        catch (JsonException) { return null; }
    }
}

// ---------------------------------------------------------------- Inputs

public sealed class PosLocationInput
{
    public string? Name { get; set; }
    public string? Address { get; set; }
    public string? Emirate { get; set; }
    public string? Status { get; set; }
}

public sealed class PosStaffInput
{
    public string? Name { get; set; }
    public string? Role { get; set; }
    public string? Pin { get; set; }
    public string? Status { get; set; }
}

public sealed class PosDeviceInput
{
    public Guid? LocationId { get; set; }
    public string? Name { get; set; }
    public string? Kind { get; set; }
    public string? Provider { get; set; }
    public string? ProviderTerminalId { get; set; }
}

public sealed class PosProductInput
{
    public string? Sku { get; set; }
    public string? Barcode { get; set; }
    public string? Name { get; set; }
    public string? Category { get; set; }
    /// <summary>AED with VAT included, e.g. "12.50".</summary>
    public string? Price { get; set; }
    public string? VatRate { get; set; }
    public bool? TrackStock { get; set; }
    public string? Status { get; set; }
}

public sealed class PosStockInput
{
    public Guid? ProductId { get; set; }
    public Guid? LocationId { get; set; }
    /// <summary>receive (add), adjust (add or remove) or count (set to).</summary>
    public string? Reason { get; set; }
    public long Quantity { get; set; }
    public string? Note { get; set; }
}

public sealed class PosCustomerInput
{
    public string? Name { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    public string? Notes { get; set; }
}

/// <summary>Who authorises something above a cashier: a supervisor or manager and their PIN.</summary>
public sealed class PosApproval
{
    public Guid? StaffId { get; set; }
    public string? Pin { get; set; }
}

public sealed class PosShiftOpenInput
{
    public Guid? DeviceId { get; set; }
    public Guid? StaffId { get; set; }
    public string? Pin { get; set; }
    public string? OpeningFloat { get; set; }
}

public sealed class PosShiftCloseInput
{
    public string? CountedCash { get; set; }
    /// <summary>The staff member closing: the one who opened it, or a supervisor/manager.</summary>
    public Guid? StaffId { get; set; }
    public string? Pin { get; set; }
}

public sealed class PosCashInput
{
    /// <summary>pay_in or pay_out.</summary>
    public string? Type { get; set; }
    public string? Amount { get; set; }
    public string? Note { get; set; }
    public PosApproval? Approval { get; set; }
}

public sealed class PosOrderLineInput
{
    public Guid? ProductId { get; set; }
    /// <summary>For an item that isn't in the catalogue.</summary>
    public string? Name { get; set; }
    public string? Price { get; set; }
    public string? VatRate { get; set; }
    public long Quantity { get; set; } = 1;
    public decimal? DiscountPercent { get; set; }
    public string? DiscountAmount { get; set; }
}

public sealed class PosOrderInput
{
    public Guid? ShiftId { get; set; }
    public Guid? PosCustomerId { get; set; }
    public List<PosOrderLineInput>? Lines { get; set; }
    public decimal? DiscountPercent { get; set; }
    public string? DiscountAmount { get; set; }
    public PosApproval? Approval { get; set; }
    public string? IdempotencyKey { get; set; }
}

public sealed class PosPaymentInput
{
    /// <summary>cash or card.</summary>
    public string? Method { get; set; }
    /// <summary>Defaults to what is left to pay.</summary>
    public string? Amount { get; set; }
    public string? CashTendered { get; set; }
    public Guid? DeviceId { get; set; }
    public string? IdempotencyKey { get; set; }
}

public sealed class PosRefundLineInput
{
    public Guid? LineId { get; set; }
    public long Quantity { get; set; }
}

public sealed class PosRefundInput
{
    public Guid? PaymentId { get; set; }
    /// <summary>The open shift whose drawer pays a cash refund.</summary>
    public Guid? ShiftId { get; set; }
    /// <summary>Defaults to the value of the returned lines.</summary>
    public string? Amount { get; set; }
    public List<PosRefundLineInput>? Lines { get; set; }
    public string? Reason { get; set; }
    public PosApproval? Approval { get; set; }
    public string? IdempotencyKey { get; set; }
}

// ---------------------------------------------------------------- DTOs

public sealed record PosLocationDto(Guid Id, string Name, string Address, string Emirate, string Status);
public sealed record PosStaffDto(Guid Id, string Name, string Role, string Status, bool Locked);
public sealed record PosDeviceDto(Guid Id, Guid LocationId, string Name, string Kind, string Provider, string? ProviderTerminalId, string Integrity, string Status, bool TakesCards);
public sealed record PosProductDto(Guid Id, string Sku, string? Barcode, string Name, string Category, string Price, string VatRate, bool TrackStock, string Status,
    Dictionary<Guid, long>? Stock);
public sealed record PosCustomerDto(Guid Id, string Name, string? Phone, string? Email, string? Notes);
public sealed record PosShiftDto(Guid Id, Guid LocationId, Guid DeviceId, Guid StaffId, string StaffName, string Status, DateTime OpenedAtUtc, DateTime? ClosedAtUtc,
    string OpeningFloat, string ExpectedCash, string? CountedCash, string? Difference);
public sealed record PosOrderLineDto(Guid Id, Guid? ProductId, string Name, string? Sku, long Quantity, string UnitPrice, string Discount, string VatRate, string Vat,
    string Total, long RefundedQuantity);
public sealed record PosPaymentDto(Guid Id, string Reference, string Method, string Provider, string Mode, bool Test, string Amount, string Refunded, string Status,
    string? SessionId, Dictionary<string, string>? ClientData, string? CardBrand, string? CardLast4, string? Wallet, string? AuthCode, string? DeclineReason,
    string? CashTendered, string? Change, bool Settled, DateTime CreatedAtUtc);
public sealed record PosRefundDto(Guid Id, string Reference, Guid PaymentId, string Amount, string Status, string Reason, DateTime CreatedAtUtc);
public sealed record PosOrderDto(Guid Id, string Reference, Guid LocationId, Guid ShiftId, string Status, string Currency, string Subtotal, string Discount, string Vat,
    string Total, string Paid, string Due, string Refunded, bool Test, List<PosOrderLineDto> Lines, List<PosPaymentDto> Payments, List<PosRefundDto> Refunds,
    DateTime CreatedAtUtc, DateTime? PaidAtUtc);
/// <summary>A digital receipt. A test receipt says so at the top.</summary>
public sealed record PosReceiptDto(string Header, string Business, string Location, string? TaxRegistrationNumber, string OrderReference, DateTime IssuedAtUtc,
    List<PosOrderLineDto> Lines, string Subtotal, string Discount, string Vat, string Total, List<PosPaymentDto> Payments, string Footer);
public sealed record PosProviderDto(string Key, string Name, string Mode, bool Available, string? Problem, IReadOnlyCollection<string> DeviceKinds);
public sealed record PosMethodTotal(string Method, int Count, string Amount);
public sealed record PosDailyReportDto(string Date, Guid? LocationId, int Orders, string Gross, string Discounts, string Vat, string Sales, List<PosMethodTotal> ByMethod,
    int Refunds, string Refunded, string CardCapturedNotSettled, string Fees, string SettledToAccount, bool IncludesTest);
public sealed record PosSettlementDto(Guid Id, string Provider, string Mode, string PayoutId, string Gross, string Fees, string Refunds, string Net, Guid? BankTransactionId,
    int Payments, DateTime SettledAtUtc);
public sealed record PosReconciliationDto(bool Balanced, int CapturedNotSettled, string CapturedNotSettledAmount, int OldestUnsettledHours, int PendingRefunds,
    string SettledNet, string LedgerCredited, List<string> Problems);
