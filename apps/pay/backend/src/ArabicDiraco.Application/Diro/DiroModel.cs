using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace ArabicDiraco.Application.Diro;

/// <summary>The states of a DIRO payment and the only moves allowed between them.</summary>
public static class DiroPaymentStatuses
{
    public const string Created = "created", Pending = "pending", Processing = "processing", Authorized = "authorized", Paid = "paid",
        Failed = "failed", Cancelled = "cancelled", Expired = "expired", PartiallyRefunded = "partially_refunded", Refunded = "refunded",
        Disputed = "disputed";

    public static readonly IReadOnlyList<string> All = new[]
    {
        Created, Pending, Processing, Authorized, Paid, Failed, Cancelled, Expired, PartiallyRefunded, Refunded, Disputed
    };

    private static readonly Dictionary<string, string[]> Moves = new()
    {
        [Created] = new[] { Pending, Processing, Authorized, Paid, Failed, Cancelled, Expired },
        [Pending] = new[] { Processing, Authorized, Paid, Failed, Cancelled, Expired },
        [Processing] = new[] { Authorized, Paid, Failed, Cancelled, Expired },
        [Authorized] = new[] { Paid, Failed, Cancelled, Expired },
        [Paid] = new[] { PartiallyRefunded, Refunded, Disputed },
        [PartiallyRefunded] = new[] { PartiallyRefunded, Refunded, Disputed },
        [Refunded] = new[] { Disputed },
        // A dispute ends: won → back to what the money was before; lost → stays disputed (money went back to the payer).
        [Disputed] = new[] { Paid, PartiallyRefunded, Refunded },
        [Failed] = Array.Empty<string>(),
        [Cancelled] = Array.Empty<string>(),
        [Expired] = Array.Empty<string>()
    };

    public static bool CanMove(string from, string to) => Moves.TryGetValue(from, out var next) && next.Contains(to);
    /// <summary>Money was taken: paid, or anything that follows from paid.</summary>
    public static bool IsSettled(string s) => s is Paid or PartiallyRefunded or Refunded or Disputed;
    public static bool IsFinalUnpaid(string s) => s is Failed or Cancelled or Expired;
    public static bool IsOpen(string s) => s is Created or Pending or Processing or Authorized;
}

public static class DiroModes
{
    public const string Test = "test", Live = "live";
    public static bool Valid(string? m) => m is Test or Live;
}

public static class DiroProviders
{
    public const string Mollie = "mollie", Stripe = "stripe", Wero = "wero";
    public static readonly IReadOnlyList<string> All = new[] { Mollie, Stripe, Wero };
}

/// <summary>Event types sent to merchants' webhook endpoints.</summary>
public static class DiroEvents
{
    public const string PaymentCreated = "payment.created", PaymentPending = "payment.pending", PaymentProcessing = "payment.processing",
        PaymentAuthorized = "payment.authorized", PaymentPaid = "payment.paid", PaymentFailed = "payment.failed",
        PaymentCancelled = "payment.cancelled", PaymentExpired = "payment.expired", PaymentRefunded = "payment.refunded",
        PaymentPartiallyRefunded = "payment.partially_refunded", PaymentDisputed = "payment.disputed",
        RequestCreated = "payment_request.created", RequestPaid = "payment_request.paid";

    public static readonly IReadOnlyList<string> All = new[]
    {
        PaymentCreated, PaymentPending, PaymentProcessing, PaymentAuthorized, PaymentPaid, PaymentFailed, PaymentCancelled, PaymentExpired,
        PaymentRefunded, PaymentPartiallyRefunded, PaymentDisputed, RequestCreated, RequestPaid
    };

    public static string ForStatus(string status) => status switch
    {
        DiroPaymentStatuses.Pending => PaymentPending,
        DiroPaymentStatuses.Processing => PaymentProcessing,
        DiroPaymentStatuses.Authorized => PaymentAuthorized,
        DiroPaymentStatuses.Paid => PaymentPaid,
        DiroPaymentStatuses.Failed => PaymentFailed,
        DiroPaymentStatuses.Cancelled => PaymentCancelled,
        DiroPaymentStatuses.Expired => PaymentExpired,
        DiroPaymentStatuses.Refunded => PaymentRefunded,
        DiroPaymentStatuses.PartiallyRefunded => PaymentPartiallyRefunded,
        DiroPaymentStatuses.Disputed => PaymentDisputed,
        _ => PaymentCreated
    };
}

// ---------------------------------------------------------------- Options

/// <summary>
/// DIRO settings (section <c>Diro</c>). Provider keys come from the environment, never from a committed file. Live mode is
/// off until <c>LiveApproved</c> is set, which needs the licensing and provider approvals listed in DIRO_DEPLOYMENT.md.
/// </summary>
public sealed class DiroOptions
{
    public const string SectionName = "Diro";
    /// <summary>Live payments allowed at all. Off until licensing and provider onboarding are done.</summary>
    public bool LiveApproved { get; set; }
    /// <summary>Paying another DIRO account holder (send money, pay a person's request) in live mode. Needs a payment licence.</summary>
    public bool LivePeerToPeerApproved { get; set; }
    /// <summary>DIRO's fee on a payment, in basis points of the amount. 0 unless an agreement says otherwise.</summary>
    public int FeeBasisPoints { get; set; }
    /// <summary>Diro, the hosted checkout: payers come back to <c>{CheckoutBaseUrl}/p/{id}</c>.</summary>
    public string CheckoutBaseUrl { get; set; } = "http://localhost:3006";
    /// <summary>This API's public address, for provider webhooks that are set per payment (Mollie).</summary>
    public string? PublicApiBaseUrl { get; set; }
    /// <summary>Base64 key (32 bytes) that encrypts webhook signing secrets and admin TOTP secrets at rest.</summary>
    public string? EncryptionKey { get; set; }
    public int PaymentExpiryMinutes { get; set; } = 60;
    public int RequestExpiryDays { get; set; } = 14;
    public MollieProviderOptions Mollie { get; set; } = new();
    public StripeProviderOptions Stripe { get; set; } = new();
    public WeroProviderOptions Wero { get; set; } = new();

    public string? Problem()
    {
        if (!Uri.TryCreate(CheckoutBaseUrl, UriKind.Absolute, out _)) return "Diro:CheckoutBaseUrl must be an absolute URL.";
        if (!string.IsNullOrEmpty(Mollie.LiveApiKey) && !Mollie.LiveApiKey.StartsWith("live_", StringComparison.Ordinal)) return "Diro:Mollie:LiveApiKey must start with live_.";
        if (!string.IsNullOrEmpty(Mollie.TestApiKey) && !Mollie.TestApiKey.StartsWith("test_", StringComparison.Ordinal)) return "Diro:Mollie:TestApiKey must start with test_.";
        if (!string.IsNullOrEmpty(Stripe.TestSecretKey) && !(Stripe.TestSecretKey.StartsWith("sk_test_") || Stripe.TestSecretKey.StartsWith("rk_test_"))) return "Diro:Stripe:TestSecretKey must start with sk_test_.";
        if (!string.IsNullOrEmpty(Stripe.LiveSecretKey) && !(Stripe.LiveSecretKey.StartsWith("sk_live_") || Stripe.LiveSecretKey.StartsWith("rk_live_"))) return "Diro:Stripe:LiveSecretKey must start with sk_live_.";
        if (!LiveApproved && (!string.IsNullOrEmpty(Mollie.LiveApiKey) || !string.IsNullOrEmpty(Stripe.LiveSecretKey)))
            return "Live provider keys are set but Diro:LiveApproved is false. Remove them until live payments are approved.";
        if (!string.IsNullOrEmpty(EncryptionKey))
        {
            try { if (Convert.FromBase64String(EncryptionKey).Length != 32) return "Diro:EncryptionKey must be 32 bytes, base64."; }
            catch (FormatException) { return "Diro:EncryptionKey must be base64."; }
        }
        return null;
    }
}

public sealed class MollieProviderOptions
{
    public string BaseUrl { get; set; } = "https://api.mollie.com/v2/";
    public string? TestApiKey { get; set; }
    public string? LiveApiKey { get; set; }
    public string? Key(string mode) => mode == DiroModes.Live ? LiveApiKey : TestApiKey;
}

public sealed class StripeProviderOptions
{
    public string? BaseUrl { get; set; }
    public string? TestSecretKey { get; set; }
    public string? LiveSecretKey { get; set; }
    public string? TestPublishableKey { get; set; }
    public string? LivePublishableKey { get; set; }
    public string? TestWebhookSecret { get; set; }
    public string? LiveWebhookSecret { get; set; }
    public string? Key(string mode) => mode == DiroModes.Live ? LiveSecretKey : TestSecretKey;
    public string? Publishable(string mode) => mode == DiroModes.Live ? LivePublishableKey : TestPublishableKey;
    public string? WebhookSecret(string mode) => mode == DiroModes.Live ? LiveWebhookSecret : TestWebhookSecret;
}

/// <summary>
/// Wero. <c>Route</c> = <c>mollie</c> or <c>stripe</c> sends Wero payments through that acquirer (both support Wero in
/// euros). <c>direct</c> would use the EPI merchant API, which needs a merchant agreement and its specification; it stays
/// off (<c>DirectApproved</c>) until both exist.
/// </summary>
public sealed class WeroProviderOptions
{
    public string Route { get; set; } = DiroProviders.Mollie;
    public bool DirectApproved { get; set; }
}

// ---------------------------------------------------------------- Providers

public sealed record ProviderCreateRequest(string Mode, string InternalId, string IdempotencyKey, long AmountMinor, string Currency,
    string? Method, string Description, string ReturnUrl, string? WebhookUrl, string? CustomerEmail,
    IReadOnlyDictionary<string, string> Metadata, string Flow, DateTime ExpiresAtUtc);

/// <summary>A payment as the provider reports it, in DIRO's words.</summary>
public sealed record ProviderPayment(string Id, string? CheckoutId, string Status, string ProviderStatus, string? CheckoutUrl,
    long AmountMinor, string Currency, string? Method, long RefundedMinor = 0, long ChargedBackMinor = 0, string? ClientSecret = null,
    string? FailureMessage = null, IReadOnlyList<ProviderDispute>? Disputes = null);

public sealed record ProviderDispute(string Id, long AmountMinor, string Currency, string Status, string? Reason, bool Closed, bool Won);

public sealed record ProviderRefund(string Id, string Status, long AmountMinor, string? FailureMessage = null);

/// <summary>A payment method the provider will take for this amount and currency, from the provider itself.</summary>
public sealed record ProviderMethod(string Id, string Name, string Provider, long? MinimumMinor, long? MaximumMinor, string? ImageUrl);

/// <summary>A provider webhook after its authenticity was checked: what it is about. The state is always read back from the provider.</summary>
public sealed record ProviderWebhook(string EventId, string Type, string? PaymentId, string? CheckoutId, string? Mode);

public sealed class ProviderException : Exception
{
    public ProviderException(string message, int status = 0, string? code = null) : base(message) { Status = status; Code = code; }
    public int Status { get; }
    public string? Code { get; }
    /// <summary>The provider refused the request itself (not a network or server problem).</summary>
    public bool Refused => Status is >= 400 and < 500;
}

/// <summary>
/// One payment provider behind DIRO. Every adapter speaks the same internal payment object. Reconciling is done by the
/// engine: it reads the payment back (<see cref="GetPaymentAsync"/>) and applies what changed.
/// </summary>
public interface IDiroPaymentProvider
{
    string Name { get; }
    /// <summary>Has credentials for this mode (and, for live, approval).</summary>
    bool IsConfigured(string mode);
    Task<ProviderPayment> CreatePaymentAsync(ProviderCreateRequest request, CancellationToken ct);
    Task<ProviderPayment> GetPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct);
    Task<ProviderPayment> CancelPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct);
    Task<ProviderRefund> RefundPaymentAsync(string mode, string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct);
    Task<ProviderRefund> GetRefundAsync(string mode, string paymentId, string refundId, CancellationToken ct);
    Task<IReadOnlyList<ProviderMethod>> GetAvailableMethodsAsync(string mode, long? amountMinor, string currency, CancellationToken ct);
    /// <summary>Checks a webhook's authenticity and says what it is about; null when it can't be trusted.</summary>
    ProviderWebhook? VerifyWebhook(IReadOnlyDictionary<string, string> headers, byte[] body);
}

// ---------------------------------------------------------------- Money and ids

public static class DiroMoney
{
    /// <summary>Currencies DIRO takes through providers, all with two decimals.</summary>
    public static readonly IReadOnlyList<string> Currencies = new[] { "EUR", "USD", "GBP", "AED", "CHF", "SEK", "DKK", "NOK", "PLN" };
    public const long MaxAmountMinor = 1_000_000_00;

    public static bool ValidCurrency(string? c) => c is not null && Currencies.Contains(c);

    public static string Major(long minor) =>
        (minor < 0 ? "-" : "") + (Math.Abs(minor) / 100).ToString(CultureInfo.InvariantCulture) + "." + (Math.Abs(minor) % 100).ToString("00", CultureInfo.InvariantCulture);

    /// <summary>"12.30" → 1230. Null when it isn't a positive amount with at most two decimals.</summary>
    public static long? ParseMajor(string? text)
    {
        if (!decimal.TryParse(text, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var d)) return null;
        var minor = d * 100;
        return minor != decimal.Truncate(minor) || minor <= 0 || minor > MaxAmountMinor ? null : (long)minor;
    }

    public static long Fee(long amount, int bps) => (amount * bps + 5_000) / 10_000;
}

public static class DiroIds
{
    private const string Alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";

    public static string New(string prefix, int length = 24)
    {
        var bytes = RandomNumberGenerator.GetBytes(length);
        var sb = new StringBuilder(prefix);
        foreach (var b in bytes) sb.Append(Alphabet[b % Alphabet.Length]);
        return sb.ToString();
    }

    public static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value))).ToLowerInvariant();

    public static bool SameHash(string value, string hash)
    {
        var a = Encoding.ASCII.GetBytes(Hash(value));
        var b = Encoding.ASCII.GetBytes(hash);
        return a.Length == b.Length && CryptographicOperations.FixedTimeEquals(a, b);
    }
}

/// <summary>Merchant webhook signatures: <c>Diro-Signature: t=..,v1=..</c>, HMAC-SHA256 of "t.body" with the endpoint secret.</summary>
public static class DiroSignatures
{
    public const string Header = "Diro-Signature";
    public static readonly TimeSpan Tolerance = TimeSpan.FromMinutes(5);

    public static string Sign(string secret, long timestamp, string body) =>
        Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), Encoding.UTF8.GetBytes($"{timestamp.ToString(CultureInfo.InvariantCulture)}.{body}"))).ToLowerInvariant();

    public static string HeaderValue(string secret, long timestamp, string body) => $"t={timestamp},v1={Sign(secret, timestamp, body)}";

    /// <summary>What a merchant's server does with a delivery (also in the SDKs).</summary>
    public static bool Verify(string secret, string body, string? header, DateTimeOffset now)
    {
        if (string.IsNullOrWhiteSpace(header)) return false;
        long? t = null;
        var sigs = new List<string>();
        foreach (var part in header.Split(','))
        {
            var kv = part.Split('=', 2);
            if (kv.Length != 2) continue;
            if (kv[0].Trim() == "t" && long.TryParse(kv[1].Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var ts)) t = ts;
            else if (kv[0].Trim() == "v1") sigs.Add(kv[1].Trim());
        }
        if (t is null || sigs.Count == 0 || (now - DateTimeOffset.FromUnixTimeSeconds(t.Value)).Duration() > Tolerance) return false;
        var expected = Encoding.ASCII.GetBytes(Sign(secret, t.Value, body));
        return sigs.Any(s => { var g = Encoding.ASCII.GetBytes(s); return g.Length == expected.Length && CryptographicOperations.FixedTimeEquals(g, expected); });
    }
}

/// <summary>Encrypts secrets DIRO must be able to read back (webhook signing secrets, TOTP seeds): AES-256-GCM.</summary>
public interface IDiroSecretBox
{
    string Protect(string plain);
    string Unprotect(string cipher);
}

public sealed class DiroSecretBox : IDiroSecretBox
{
    private readonly byte[] _key;

    public DiroSecretBox(byte[] key)
    {
        if (key.Length != 32) throw new ArgumentException("The key must be 32 bytes.", nameof(key));
        _key = key;
    }

    public string Protect(string plain)
    {
        var nonce = RandomNumberGenerator.GetBytes(12);
        var data = Encoding.UTF8.GetBytes(plain);
        var cipher = new byte[data.Length];
        var tag = new byte[16];
        using var aes = new AesGcm(_key, 16);
        aes.Encrypt(nonce, data, cipher, tag);
        return "v1." + Convert.ToBase64String(nonce.Concat(tag).Concat(cipher).ToArray());
    }

    public string Unprotect(string value)
    {
        if (!value.StartsWith("v1.", StringComparison.Ordinal)) throw new CryptographicException("Unknown secret format.");
        var all = Convert.FromBase64String(value[3..]);
        var plain = new byte[all.Length - 28];
        using var aes = new AesGcm(_key, 16);
        aes.Decrypt(all[..12], all[28..], all[12..28], plain);
        return Encoding.UTF8.GetString(plain);
    }
}

/// <summary>RFC 6238 time-based one-time codes (6 digits, 30 seconds, SHA-1) for administrators' second factor.</summary>
public static class DiroTotp
{
    private const string Base32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    public static string NewSecret()
    {
        var bytes = RandomNumberGenerator.GetBytes(20);
        var sb = new StringBuilder();
        int buffer = 0, bits = 0;
        foreach (var b in bytes)
        {
            buffer = (buffer << 8) | b;
            bits += 8;
            while (bits >= 5) { sb.Append(Base32[(buffer >> (bits - 5)) & 31]); bits -= 5; }
        }
        if (bits > 0) sb.Append(Base32[(buffer << (5 - bits)) & 31]);
        return sb.ToString();
    }

    public static byte[] Decode(string secret)
    {
        var output = new List<byte>();
        int buffer = 0, bits = 0;
        foreach (var c in secret.TrimEnd('=').ToUpperInvariant())
        {
            var v = Base32.IndexOf(c);
            if (v < 0) throw new FormatException("Not base32.");
            buffer = (buffer << 5) | v;
            bits += 5;
            if (bits >= 8) { output.Add((byte)((buffer >> (bits - 8)) & 0xFF)); bits -= 8; }
        }
        return output.ToArray();
    }

    public static string Code(string secret, DateTimeOffset at)
    {
        var counter = at.ToUnixTimeSeconds() / 30;
        var msg = BitConverter.GetBytes(counter);
        if (BitConverter.IsLittleEndian) Array.Reverse(msg);
        var hash = HMACSHA1.HashData(Decode(secret), msg);
        var offset = hash[^1] & 0x0F;
        var bin = ((hash[offset] & 0x7F) << 24) | (hash[offset + 1] << 16) | (hash[offset + 2] << 8) | hash[offset + 3];
        return (bin % 1_000_000).ToString("000000", CultureInfo.InvariantCulture);
    }

    /// <summary>Accepts the current code and one step either side (clock drift).</summary>
    public static bool Verify(string secret, string? code, DateTimeOffset now) => MatchStep(secret, code, now) is not null;

    /// <summary>The 30-second step the code belongs to (current or one either side), or null when it doesn't match.</summary>
    public static long? MatchStep(string secret, string? code, DateTimeOffset now)
    {
        if (code is null || code.Length != 6 || !code.All(char.IsDigit)) return null;
        for (var i = -1; i <= 1; i++)
        {
            var at = now.AddSeconds(30 * i);
            var expected = Encoding.ASCII.GetBytes(Code(secret, at));
            if (CryptographicOperations.FixedTimeEquals(expected, Encoding.ASCII.GetBytes(code))) return at.ToUnixTimeSeconds() / 30;
        }
        return null;
    }

    public static string OtpAuthUri(string issuer, string account, string secret) =>
        $"otpauth://totp/{Uri.EscapeDataString(issuer)}:{Uri.EscapeDataString(account)}?secret={secret}&issuer={Uri.EscapeDataString(issuer)}&digits=6&period=30";
}
