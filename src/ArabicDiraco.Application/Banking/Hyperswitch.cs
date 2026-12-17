using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// The self-hosted Hyperswitch payment switch (Apache-2.0, by Juspay) for card payments on payment links. DIRACO keeps
/// its own ledger: Hyperswitch processes the card payment, and only a payment Hyperswitch reports as succeeded is posted.
/// Off unless <c>Banking:Hyperswitch:Enabled</c> is true; without it link card payments stay simulated inside DIRACO.
/// While banking runs in the sandbox only a sandbox key (<c>snd_</c> or <c>dev_</c>) is accepted, and Hyperswitch must
/// point at a test processor: no real card is charged.
/// </summary>
public sealed class HyperswitchOptions
{
    public const string SectionName = "Banking:Hyperswitch";
    public bool Enabled { get; set; }
    /// <summary>Where the Hyperswitch router listens, for example <c>http://hyperswitch:8080</c>. Self-hosted.</summary>
    public string BaseUrl { get; set; } = "http://127.0.0.1:8080";
    /// <summary>The merchant API key. From the environment, never committed.</summary>
    public string? ApiKey { get; set; }
    /// <summary>The business profile's payment response hash key, used to check webhook signatures. From the environment.</summary>
    public string? WebhookKey { get; set; }
    /// <summary>Optional business profile to process under; Hyperswitch's default profile otherwise.</summary>
    public string? ProfileId { get; set; }
    public int TimeoutSeconds { get; set; } = 30;

    /// <summary>Why these settings can't be used, or null.</summary>
    public string? Problem(string bankingMode)
    {
        if (!Enabled) return null;
        if (!Uri.TryCreate(BaseUrl, UriKind.Absolute, out var u) || (u.Scheme != "http" && u.Scheme != "https")) return "Banking:Hyperswitch:BaseUrl must be an http(s) URL.";
        if (string.IsNullOrWhiteSpace(ApiKey)) return "Banking:Hyperswitch:ApiKey is empty.";
        if (bankingMode == BankingOptions.SandboxMode && !(ApiKey.StartsWith("snd_", StringComparison.Ordinal) || ApiKey.StartsWith("dev_", StringComparison.Ordinal)))
            return "Banking runs in the sandbox: use a Hyperswitch sandbox key (snd_ or dev_). Live keys need licensed partners and the founder's approval.";
        if (string.IsNullOrWhiteSpace(WebhookKey)) return "Banking:Hyperswitch:WebhookKey is empty: webhooks can't be checked.";
        return null;
    }
}

public sealed record HyperswitchPayment(string PaymentId, string Status, long Amount, string Currency, string? Connector,
    string? ErrorCode, string? ErrorMessage);

public sealed record HyperswitchRefund(string RefundId, string PaymentId, string Status, long Amount, string? ErrorMessage);

/// <summary>A Hyperswitch error the caller can show (declined, invalid request).</summary>
public sealed class HyperswitchException : Exception
{
    public HyperswitchException(string message, string? code = null, int status = 0) : base(message) { Code = code; Status = status; }
    public string? Code { get; }
    public int Status { get; }
}

public interface IHyperswitchClient
{
    /// <summary>
    /// Creates and confirms a card payment with Hyperswitch's documented test card (sandbox only: the payer never types
    /// card details into DIRACO). The payment id is DIRACO's, so a retry returns the payment already made.
    /// </summary>
    Task<HyperswitchPayment> CreateSandboxCardPaymentAsync(string paymentId, long amountMinor, string currency, string description,
        IReadOnlyDictionary<string, string> metadata, CancellationToken ct);
    Task<HyperswitchPayment> GetPaymentAsync(string paymentId, CancellationToken ct);
    /// <summary>Refunds; the refund id is DIRACO's, so a retry returns the refund already made.</summary>
    Task<HyperswitchRefund> RefundAsync(string refundId, string paymentId, long amountMinor, string reason, CancellationToken ct);
}

public static class HyperswitchStatuses
{
    public const string Succeeded = "succeeded", Failed = "failed", Pending = "pending";
}

/// <summary>A webhook from Hyperswitch, after its signature was checked.</summary>
public sealed record HyperswitchWebhook(string EventId, string EventType, string ContentType, string? PaymentId, string? RefundId, string? Status);

public static class HyperswitchWebhooks
{
    /// <summary>The header Hyperswitch puts the signature in: hex HMAC-SHA512 of the raw body with the profile's hash key.</summary>
    public const string SignatureHeader = "X-Webhook-Signature-512";

    public static string Sign(string key, byte[] body) => Convert.ToHexString(HMACSHA512.HashData(Encoding.UTF8.GetBytes(key), body)).ToLowerInvariant();

    public static bool Verify(string? key, byte[] body, string? signature)
    {
        if (string.IsNullOrEmpty(key) || string.IsNullOrWhiteSpace(signature)) return false;
        byte[] given;
        try { given = Convert.FromHexString(signature.Trim()); }
        catch (FormatException) { return false; }
        var expected = HMACSHA512.HashData(Encoding.UTF8.GetBytes(key), body);
        return CryptographicOperations.FixedTimeEquals(expected, given);
    }

    /// <summary>Reads the parts DIRACO uses. Null when the body isn't a Hyperswitch webhook.</summary>
    public static HyperswitchWebhook? Parse(byte[] body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;
            var eventId = Str(root, "event_id");
            var eventType = Str(root, "event_type");
            if (eventId is null || eventType is null) return null;
            string contentType = "", status = "";
            string? paymentId = null, refundId = null;
            if (root.TryGetProperty("content", out var content) && content.ValueKind == JsonValueKind.Object)
            {
                contentType = Str(content, "type") ?? "";
                if (content.TryGetProperty("object", out var obj) && obj.ValueKind == JsonValueKind.Object)
                {
                    paymentId = Str(obj, "payment_id");
                    refundId = Str(obj, "refund_id");
                    status = Str(obj, "status") ?? "";
                }
            }
            return new HyperswitchWebhook(eventId, eventType, contentType, paymentId, refundId, status.Length == 0 ? null : status);
        }
        catch (JsonException) { return null; }
    }

    private static string? Str(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    /// <summary>A stable id for DIRACO's side of a provider object, so a retry reuses it. Hyperswitch allows 64 characters.</summary>
    public static string StableId(string prefix, string seed) =>
        prefix + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(seed)))[..32].ToLowerInvariant();
}
