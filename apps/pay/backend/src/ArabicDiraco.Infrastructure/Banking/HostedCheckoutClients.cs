using System.Globalization;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Infrastructure.Banking;

/// <summary>
/// Mollie Payments API v2: a payment with a hosted checkout page (<c>_links.checkout.href</c>). Methods: <c>creditcard</c>
/// for card, <c>wero</c> for Wero. Mollie calls the per-payment webhook URL with only the payment id; the status is always
/// read back from Mollie, so a forged webhook can't mark anything paid.
/// </summary>
public sealed class MollieCheckoutClient : IHostedCheckoutClient
{
    private readonly HttpClient _http;

    public MollieCheckoutClient(HttpClient http, IOptions<HostedCheckoutOptions> options)
    {
        _http = http;
        var o = options.Value.Mollie;
        _http.BaseAddress = new Uri(o.BaseUrl.TrimEnd('/') + "/");
        _http.Timeout = TimeSpan.FromSeconds(20);
        if (!string.IsNullOrWhiteSpace(o.ApiKey)) _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", o.ApiKey);
    }

    public string Provider => HostedProviders.Mollie;
    public bool Supports(string method, string currency) => HostedCheckoutRules.Supports(Provider, method, currency);

    public async Task<HostedCheckoutSession> CreateAsync(HostedCheckoutRequest r, CancellationToken ct)
    {
        var payload = new JsonObject
        {
            ["amount"] = new JsonObject { ["currency"] = r.Currency, ["value"] = HostedCheckoutRules.MajorText(r.AmountMinor) },
            ["description"] = Cut(r.Description, 255),
            ["redirectUrl"] = r.ReturnUrl,
            ["cancelUrl"] = r.CancelUrl,
            ["method"] = r.Method == LinkMethods.Wero ? "wero" : "creditcard",
            ["metadata"] = new JsonObject(r.Metadata.Select(kv => KeyValuePair.Create(kv.Key, (JsonNode?)JsonValue.Create(kv.Value))))
        };
        if (r.WebhookUrl is not null) payload["webhookUrl"] = r.WebhookUrl;
        using var req = new HttpRequestMessage(HttpMethod.Post, "payments") { Content = Json(payload) };
        // Same key, same payment: a retry never opens a second checkout.
        req.Headers.TryAddWithoutValidation("Idempotency-Key", r.IdempotencyKey);
        return Session(await SendAsync(req, ct));
    }

    public async Task<HostedCheckoutSession> GetAsync(string id, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, $"payments/{Uri.EscapeDataString(id)}");
        return Session(await SendAsync(req, ct));
    }

    public async Task<HostedRefund> RefundAsync(string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct)
    {
        var payload = new JsonObject
        {
            ["amount"] = new JsonObject { ["currency"] = currency, ["value"] = HostedCheckoutRules.MajorText(amountMinor) },
            ["description"] = Cut(reason ?? "Refund", 140)
        };
        using var req = new HttpRequestMessage(HttpMethod.Post, $"payments/{Uri.EscapeDataString(paymentId)}/refunds") { Content = Json(payload) };
        req.Headers.TryAddWithoutValidation("Idempotency-Key", idempotencyKey);
        using var doc = JsonDocument.Parse(await SendAsync(req, ct));
        var status = Str(doc.RootElement, "status");
        return new HostedRefund(Str(doc.RootElement, "id") ?? "", status == "failed" ? "failed" : status == "refunded" ? "succeeded" : "pending");
    }

    private async Task<string> SendAsync(HttpRequestMessage req, CancellationToken ct)
    {
        using var res = await _http.SendAsync(req, ct);
        var body = await res.Content.ReadAsStringAsync(ct);
        if (res.IsSuccessStatusCode) return body;
        string message = "Mollie refused the request.";
        try
        {
            using var doc = JsonDocument.Parse(body);
            message = Str(doc.RootElement, "detail") ?? Str(doc.RootElement, "title") ?? message;
        }
        catch (JsonException) { }
        throw new HostedCheckoutException(message, (int)res.StatusCode);
    }

    private static HostedCheckoutSession Session(string body)
    {
        using var doc = JsonDocument.Parse(body);
        var r = doc.RootElement;
        string? url = null;
        if (r.TryGetProperty("_links", out var links) && links.TryGetProperty("checkout", out var checkout)) url = Str(checkout, "href");
        long amount = 0;
        string currency = "";
        if (r.TryGetProperty("amount", out var a))
        {
            amount = HostedCheckoutRules.ParseMajor(Str(a, "value")) ?? 0;
            currency = Str(a, "currency") ?? "";
        }
        var id = Str(r, "id") ?? "";
        return new HostedCheckoutSession(id, id, HostedCheckoutRules.FromMollie(Str(r, "status")), url, amount, currency);
    }

    private static StringContent Json(JsonObject o) => new(o.ToJsonString(), System.Text.Encoding.UTF8, "application/json");
    private static string Cut(string s, int max) => s.Length > max ? s[..max] : s;
    private static string? Str(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}

/// <summary>
/// Stripe Checkout: a Checkout Session in payment mode, one line item, <c>payment_method_types</c> card or wero. The
/// session id is what DIRACO keeps; the PaymentIntent (for refunds) is read once the session is paid.
/// </summary>
public sealed class StripeCheckoutClient : IHostedCheckoutClient
{
    private readonly HttpClient _http;

    public StripeCheckoutClient(HttpClient http, IOptions<HostedCheckoutOptions> options)
    {
        _http = http;
        var o = options.Value.Stripe;
        _http.BaseAddress = new Uri(o.BaseUrl.TrimEnd('/') + "/");
        _http.Timeout = TimeSpan.FromSeconds(20);
        if (!string.IsNullOrWhiteSpace(o.SecretKey)) _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", o.SecretKey);
    }

    public string Provider => HostedProviders.Stripe;
    public bool Supports(string method, string currency) => HostedCheckoutRules.Supports(Provider, method, currency);

    public async Task<HostedCheckoutSession> CreateAsync(HostedCheckoutRequest r, CancellationToken ct)
    {
        var form = new List<KeyValuePair<string, string>>
        {
            new("mode", "payment"),
            new("client_reference_id", r.Reference),
            new("line_items[0][quantity]", "1"),
            new("line_items[0][price_data][currency]", r.Currency.ToLowerInvariant()),
            new("line_items[0][price_data][unit_amount]", r.AmountMinor.ToString(CultureInfo.InvariantCulture)),
            new("line_items[0][price_data][product_data][name]", r.Description.Length > 250 ? r.Description[..250] : r.Description),
            new("payment_method_types[0]", r.Method == LinkMethods.Wero ? "wero" : "card"),
            new("success_url", r.ReturnUrl),
            new("cancel_url", r.CancelUrl)
        };
        if (r.PayerEmail is not null) form.Add(new("customer_email", r.PayerEmail));
        foreach (var (k, v) in r.Metadata)
        {
            form.Add(new($"metadata[{k}]", v));
            form.Add(new($"payment_intent_data[metadata][{k}]", v));
        }
        using var req = new HttpRequestMessage(HttpMethod.Post, "checkout/sessions") { Content = new FormUrlEncodedContent(form) };
        req.Headers.TryAddWithoutValidation("Idempotency-Key", r.IdempotencyKey);
        return Session(await SendAsync(req, ct));
    }

    public async Task<HostedCheckoutSession> GetAsync(string id, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Get, $"checkout/sessions/{Uri.EscapeDataString(id)}");
        return Session(await SendAsync(req, ct));
    }

    public async Task<HostedRefund> RefundAsync(string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct)
    {
        var form = new List<KeyValuePair<string, string>>
        {
            new("payment_intent", paymentId),
            new("amount", amountMinor.ToString(CultureInfo.InvariantCulture)),
            new("reason", "requested_by_customer")
        };
        if (reason is not null) form.Add(new("metadata[reason]", reason.Length > 140 ? reason[..140] : reason));
        using var req = new HttpRequestMessage(HttpMethod.Post, "refunds") { Content = new FormUrlEncodedContent(form) };
        req.Headers.TryAddWithoutValidation("Idempotency-Key", idempotencyKey);
        using var doc = JsonDocument.Parse(await SendAsync(req, ct));
        var status = Str(doc.RootElement, "status");
        return new HostedRefund(Str(doc.RootElement, "id") ?? "", status is "failed" or "canceled" ? "failed" : status == "succeeded" ? "succeeded" : "pending");
    }

    private async Task<string> SendAsync(HttpRequestMessage req, CancellationToken ct)
    {
        using var res = await _http.SendAsync(req, ct);
        var body = await res.Content.ReadAsStringAsync(ct);
        if (res.IsSuccessStatusCode) return body;
        string message = "Stripe refused the request.";
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("error", out var e)) message = Str(e, "message") ?? message;
        }
        catch (JsonException) { }
        throw new HostedCheckoutException(message, (int)res.StatusCode);
    }

    private static HostedCheckoutSession Session(string body)
    {
        using var doc = JsonDocument.Parse(body);
        var r = doc.RootElement;
        long amount = r.TryGetProperty("amount_total", out var a) && a.ValueKind == JsonValueKind.Number ? a.GetInt64() : 0;
        // payment_intent is an id, or an object when expanded.
        string? intent = null;
        if (r.TryGetProperty("payment_intent", out var pi))
            intent = pi.ValueKind == JsonValueKind.String ? pi.GetString() : pi.ValueKind == JsonValueKind.Object ? Str(pi, "id") : null;
        return new HostedCheckoutSession(Str(r, "id") ?? "", intent, HostedCheckoutRules.FromStripe(Str(r, "status"), Str(r, "payment_status")),
            Str(r, "url"), amount, (Str(r, "currency") ?? "").ToUpperInvariant());
    }

    private static string? Str(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
}
