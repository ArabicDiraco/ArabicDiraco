using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Hosted checkouts for payment links: the payer is sent to Mollie's or Stripe's own payment page (card, Wero, ...), so
/// DIRACO never sees card or bank details. When the provider confirms the payment (webhook, or the payer coming back),
/// the money is booked on the business's account, minus the acceptance fee, exactly like any other link payment.
/// Each provider is off unless its <c>Enabled</c> is true. While banking runs in the sandbox only test keys are accepted
/// (<c>test_</c> for Mollie, <c>sk_test_</c> for Stripe): no real card or bank account is charged.
/// </summary>
public sealed class HostedCheckoutOptions
{
    public const string SectionName = "Banking:Checkout";
    /// <summary>Public address of Diraco Diro, the checkout; the payer comes back to <c>{ReturnBaseUrl}/l/{code}/done</c>.</summary>
    public string ReturnBaseUrl { get; set; } = "http://localhost:3006";
    /// <summary>Public address of this API, for Mollie's per-payment webhook URL. Stripe's webhook is set in its dashboard.</summary>
    public string? WebhookBaseUrl { get; set; }
    /// <summary>Which provider takes card payments when more than one is on: <c>stripe</c> or <c>mollie</c>.</summary>
    public string CardProvider { get; set; } = "stripe";
    /// <summary>Which provider takes Wero when more than one is on: <c>mollie</c> or <c>stripe</c>.</summary>
    public string WeroProvider { get; set; } = "mollie";
    /// <summary>How long a started checkout keeps a one-off link reserved for that payer.</summary>
    public int ReserveMinutes { get; set; } = 15;
    public MollieOptions Mollie { get; set; } = new();
    public StripeOptions Stripe { get; set; } = new();

    public string? Problem(string bankingMode)
    {
        if (!Mollie.Enabled && !Stripe.Enabled) return null;
        if (!IsHttpUrl(ReturnBaseUrl)) return "Banking:Checkout:ReturnBaseUrl must be the http(s) address of Diraco Diro.";
        if (Mollie.Enabled)
        {
            if (string.IsNullOrWhiteSpace(Mollie.ApiKey)) return "Banking:Checkout:Mollie:ApiKey is empty.";
            if (bankingMode == BankingOptions.SandboxMode && !Mollie.ApiKey.StartsWith("test_", StringComparison.Ordinal))
                return "Banking runs in the sandbox: use a Mollie test key (test_). Live keys need the founder's approval.";
            if (!IsHttpUrl(WebhookBaseUrl)) return "Banking:Checkout:WebhookBaseUrl must be this API's public http(s) address, so Mollie can report payments.";
        }
        if (Stripe.Enabled)
        {
            if (string.IsNullOrWhiteSpace(Stripe.SecretKey)) return "Banking:Checkout:Stripe:SecretKey is empty.";
            if (bankingMode == BankingOptions.SandboxMode && !(Stripe.SecretKey.StartsWith("sk_test_", StringComparison.Ordinal) || Stripe.SecretKey.StartsWith("rk_test_", StringComparison.Ordinal)))
                return "Banking runs in the sandbox: use a Stripe test key (sk_test_). Live keys need the founder's approval.";
            if (string.IsNullOrWhiteSpace(Stripe.WebhookSecret)) return "Banking:Checkout:Stripe:WebhookSecret is empty: webhooks can't be checked.";
        }
        return null;
    }

    private static bool IsHttpUrl(string? s) => Uri.TryCreate(s, UriKind.Absolute, out var u) && (u.Scheme == "http" || u.Scheme == "https");
}

public sealed class MollieOptions
{
    public bool Enabled { get; set; }
    public string BaseUrl { get; set; } = "https://api.mollie.com/v2/";
    /// <summary>The API key (test_... or live_...). From the environment, never committed.</summary>
    public string? ApiKey { get; set; }
}

public sealed class StripeOptions
{
    public bool Enabled { get; set; }
    public string BaseUrl { get; set; } = "https://api.stripe.com/v1/";
    /// <summary>The secret key (sk_test_... or sk_live_...). From the environment, never committed.</summary>
    public string? SecretKey { get; set; }
    /// <summary>The webhook endpoint's signing secret (whsec_...). From the environment.</summary>
    public string? WebhookSecret { get; set; }
}

public static class HostedProviders
{
    public const string Mollie = "mollie", Stripe = "stripe";
}

/// <summary>The payment methods a payer can pick on Diro: card and Wero go to a hosted checkout, crypto stays inside DIRACO.</summary>
public static class LinkMethods
{
    public const string Card = "card", Wero = "wero", Crypto = "crypto";
    public static readonly IReadOnlyList<string> All = new[] { Card, Wero, Crypto };
}

/// <summary>Status of a hosted checkout as DIRACO keeps it.</summary>
public static class CheckoutStatuses
{
    public const string Open = "open", Paid = "paid", Failed = "failed", Canceled = "canceled", Expired = "expired";
    public static bool IsFinal(string s) => s is Paid or Failed or Canceled or Expired;
}

public sealed record HostedCheckoutRequest(string Reference, string IdempotencyKey, long AmountMinor, string Currency, string Method,
    string Description, string ReturnUrl, string CancelUrl, string? WebhookUrl, string? PayerEmail, IReadOnlyDictionary<string, string> Metadata);

/// <summary>
/// A hosted checkout at the provider. <c>Id</c> is what DIRACO looks it up by (Mollie <c>tr_</c>, Stripe <c>cs_</c>);
/// <c>PaymentId</c> is what a refund needs (Mollie <c>tr_</c>, Stripe <c>pi_</c>, once paid).
/// </summary>
public sealed record HostedCheckoutSession(string Id, string? PaymentId, string Status, string? CheckoutUrl, long AmountMinor, string Currency);

public sealed record HostedRefund(string Id, string Status);

public sealed class HostedCheckoutException : Exception
{
    public HostedCheckoutException(string message, int status = 0) : base(message) { Status = status; }
    public int Status { get; }
}

public interface IHostedCheckoutClient
{
    string Provider { get; }
    bool Supports(string method, string currency);
    Task<HostedCheckoutSession> CreateAsync(HostedCheckoutRequest request, CancellationToken ct);
    Task<HostedCheckoutSession> GetAsync(string id, CancellationToken ct);
    Task<HostedRefund> RefundAsync(string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct);
}

public static class HostedCheckoutRules
{
    /// <summary>Currencies with two decimals the providers take for link payments.</summary>
    public static readonly IReadOnlyList<string> Currencies = new[] { "EUR", "AED", "USD", "GBP" };

    /// <summary>Wero is a European wallet: euros only (Mollie and Stripe both say so).</summary>
    public static bool Supports(string provider, string method, string currency)
    {
        if (!Currencies.Contains(currency)) return false;
        return method switch
        {
            LinkMethods.Card => true,
            LinkMethods.Wero => currency == "EUR",
            _ => false
        };
    }

    /// <summary>Mollie wants amounts as text with exactly two decimals: 12345 → "123.45".</summary>
    public static string MajorText(long minor) =>
        (minor / 100).ToString(CultureInfo.InvariantCulture) + "." + Math.Abs(minor % 100).ToString("00", CultureInfo.InvariantCulture);

    /// <summary>"123.45" → 12345; null when it isn't such an amount.</summary>
    public static long? ParseMajor(string? text) =>
        decimal.TryParse(text, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var d) && d * 100 == decimal.Truncate(d * 100)
            ? (long)(d * 100) : null;

    /// <summary>Mollie's payment status → DIRACO's.</summary>
    public static string FromMollie(string? status) => status switch
    {
        "paid" => CheckoutStatuses.Paid,
        "failed" => CheckoutStatuses.Failed,
        "canceled" => CheckoutStatuses.Canceled,
        "expired" => CheckoutStatuses.Expired,
        _ => CheckoutStatuses.Open // open, pending, authorized
    };

    /// <summary>A Stripe Checkout Session's status and payment_status → DIRACO's.</summary>
    public static string FromStripe(string? status, string? paymentStatus) => (status, paymentStatus) switch
    {
        (_, "paid") => CheckoutStatuses.Paid,
        (_, "no_payment_required") => CheckoutStatuses.Paid,
        ("expired", _) => CheckoutStatuses.Expired,
        _ => CheckoutStatuses.Open // open; complete + unpaid means an async method (Wero, SEPA) is still on its way
    };
}

/// <summary>A Stripe event, after its signature was checked.</summary>
public sealed record StripeEvent(string Id, string Type, string? SessionId);

public static class StripeWebhooks
{
    public const string SignatureHeader = "Stripe-Signature";
    /// <summary>Events older than this are refused, so a captured webhook can't be replayed later.</summary>
    public static readonly TimeSpan Tolerance = TimeSpan.FromMinutes(5);

    public static string Sign(string secret, long timestamp, byte[] body)
    {
        var payload = Encoding.UTF8.GetBytes(timestamp.ToString(CultureInfo.InvariantCulture) + ".").Concat(body).ToArray();
        return Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), payload)).ToLowerInvariant();
    }

    /// <summary>Checks a <c>Stripe-Signature</c> header (<c>t=...,v1=...</c>): HMAC-SHA256 of "t.body" with the endpoint secret.</summary>
    public static bool Verify(string? secret, byte[] body, string? header, DateTimeOffset now)
    {
        if (string.IsNullOrEmpty(secret) || string.IsNullOrWhiteSpace(header)) return false;
        long? t = null;
        var given = new List<byte[]>();
        foreach (var part in header.Split(','))
        {
            var kv = part.Split('=', 2);
            if (kv.Length != 2) continue;
            var (k, v) = (kv[0].Trim(), kv[1].Trim());
            if (k == "t" && long.TryParse(v, NumberStyles.None, CultureInfo.InvariantCulture, out var ts)) t = ts;
            else if (k == "v1")
            {
                try { given.Add(Convert.FromHexString(v)); }
                catch (FormatException) { }
            }
        }
        if (t is null || given.Count == 0) return false;
        if ((now - DateTimeOffset.FromUnixTimeSeconds(t.Value)).Duration() > Tolerance) return false;
        var expected = Convert.FromHexString(Sign(secret, t.Value, body));
        return given.Any(g => CryptographicOperations.FixedTimeEquals(expected, g));
    }

    public static StripeEvent? Parse(byte[] body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;
            var id = Str(root, "id");
            var type = Str(root, "type");
            if (id is null || type is null) return null;
            string? session = null;
            if (root.TryGetProperty("data", out var data) && data.TryGetProperty("object", out var obj) && obj.ValueKind == JsonValueKind.Object
                && Str(obj, "object") == "checkout.session")
                session = Str(obj, "id");
            return new StripeEvent(id, type, session);
        }
        catch (JsonException) { return null; }
    }

    private static string? Str(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
