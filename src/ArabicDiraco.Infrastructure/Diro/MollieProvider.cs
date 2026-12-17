using System.Globalization;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using ArabicDiraco.Application.Diro;
using Microsoft.Extensions.Options;

namespace ArabicDiraco.Infrastructure.Diro;

/// <summary>
/// Mollie Payments API v2 (https://api.mollie.com/v2/). Field names and status values follow Mollie's official SDK
/// (@mollie/api-client): payment statuses open, pending, authorized, paid, canceled, expired, failed; refund statuses
/// queued, pending, processing, refunded, failed, canceled. A Mollie webhook only carries the payment id, unsigned:
/// its state is always read back from Mollie with DIRO's own key, so a forged call can't change anything.
/// </summary>
public sealed partial class MollieProvider : IDiroPaymentProvider
{
    private readonly HttpClient _http;
    private readonly DiroOptions _options;

    public MollieProvider(HttpClient http, IOptions<DiroOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public string Name => DiroProviders.Mollie;

    public bool IsConfigured(string mode) =>
        !string.IsNullOrWhiteSpace(_options.Mollie.Key(mode)) && (mode == DiroModes.Test || _options.LiveApproved);

    // DIRO method ids are Mollie's, except that cards are "card" everywhere.
    public static string ToDiroMethod(string mollie) => mollie == "creditcard" ? "card" : mollie;
    public static string ToMollieMethod(string diro) => diro switch { "card" => "creditcard", _ => diro };

    public async Task<ProviderPayment> CreatePaymentAsync(ProviderCreateRequest r, CancellationToken ct)
    {
        var body = new JsonObject
        {
            ["amount"] = Amount(r.AmountMinor, r.Currency),
            ["description"] = r.Description.Length > 255 ? r.Description[..255] : r.Description,
            ["redirectUrl"] = r.ReturnUrl,
            ["cancelUrl"] = r.ReturnUrl,
            ["metadata"] = new JsonObject { ["diro_payment"] = r.InternalId },
        };
        if (r.WebhookUrl is not null) body["webhookUrl"] = r.WebhookUrl;
        if (r.Method is not null) body["method"] = ToMollieMethod(r.Method);
        if (r.CustomerEmail is not null) body["billingEmail"] = r.CustomerEmail;
        var json = await SendAsync(r.Mode, HttpMethod.Post, "payments", body, r.IdempotencyKey, ct);
        return Map(json, null);
    }

    public async Task<ProviderPayment> GetPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct)
    {
        RequireId(paymentId, "tr_");
        var json = await SendAsync(mode, HttpMethod.Get, $"payments/{paymentId}", null, null, ct);
        JsonNode? chargebacks = null;
        if (Minor(json["amountChargedBack"]) > 0)
            chargebacks = (await SendAsync(mode, HttpMethod.Get, $"payments/{paymentId}/chargebacks", null, null, ct))["_embedded"]?["chargebacks"];
        return Map(json, chargebacks);
    }

    public async Task<ProviderPayment> CancelPaymentAsync(string mode, string paymentId, string? checkoutId, CancellationToken ct)
    {
        var current = await SendAsync(mode, HttpMethod.Get, $"payments/{RequireId(paymentId, "tr_")}", null, null, ct);
        if (current["isCancelable"]?.GetValue<bool>() != true)
            throw new ProviderException("Mollie says this payment can't be cancelled any more.", 422, "not_cancelable");
        return Map(await SendAsync(mode, HttpMethod.Delete, $"payments/{paymentId}", null, null, ct), null);
    }

    public async Task<ProviderRefund> RefundPaymentAsync(string mode, string paymentId, long amountMinor, string currency, string idempotencyKey, string? reason, CancellationToken ct)
    {
        var body = new JsonObject { ["amount"] = Amount(amountMinor, currency), ["metadata"] = new JsonObject { ["diro_refund"] = idempotencyKey } };
        if (!string.IsNullOrWhiteSpace(reason)) body["description"] = reason.Length > 140 ? reason[..140] : reason;
        return MapRefund(await SendAsync(mode, HttpMethod.Post, $"payments/{RequireId(paymentId, "tr_")}/refunds", body, idempotencyKey, ct));
    }

    public async Task<ProviderRefund> GetRefundAsync(string mode, string paymentId, string refundId, CancellationToken ct) =>
        MapRefund(await SendAsync(mode, HttpMethod.Get, $"payments/{RequireId(paymentId, "tr_")}/refunds/{RequireId(refundId, "re_")}", null, null, ct));

    /// <summary>The methods activated on the Mollie account for this amount, as Mollie reports them (GET /v2/methods).</summary>
    public async Task<IReadOnlyList<ProviderMethod>> GetAvailableMethodsAsync(string mode, long? amountMinor, string currency, CancellationToken ct)
    {
        var path = "methods?resource=payments";
        if (amountMinor is > 0)
            path += $"&amount[value]={Uri.EscapeDataString(Major(amountMinor.Value))}&amount[currency]={Uri.EscapeDataString(currency)}";
        var json = await SendAsync(mode, HttpMethod.Get, path, null, null, ct);
        var list = new List<ProviderMethod>();
        foreach (var m in json["_embedded"]?["methods"]?.AsArray() ?? new JsonArray())
        {
            if (m is null) continue;
            var status = m["status"]?.GetValue<string>();
            if (status is not null && status != "activated") continue;
            var id = m["id"]?.GetValue<string>();
            if (string.IsNullOrEmpty(id)) continue;
            if (amountMinor is null && m["minimumAmount"]?["currency"]?.GetValue<string>() is { } c && c != currency) continue;
            list.Add(new ProviderMethod(ToDiroMethod(id), m["description"]?.GetValue<string>() ?? id, Name,
                m["minimumAmount"] is { } min ? Minor(min) : null, m["maximumAmount"] is { } max ? Minor(max) : null,
                m["image"]?["svg"]?.GetValue<string>()));
        }
        return list;
    }

    /// <summary>Mollie posts <c>id=tr_...</c> as a form, unsigned. It is accepted only as a hint to read the payment back.</summary>
    public ProviderWebhook? VerifyWebhook(IReadOnlyDictionary<string, string> headers, byte[] body)
    {
        if (body.Length is 0 or > 2048) return null;
        var form = Encoding.UTF8.GetString(body);
        string? id = null;
        foreach (var pair in form.Split('&'))
        {
            var kv = pair.Split('=', 2);
            if (kv.Length == 2 && kv[0] == "id") id = Uri.UnescapeDataString(kv[1].Replace('+', ' '));
        }
        if (id is null || !MollieId().IsMatch(id)) return null;
        // Mollie calls again with the same id on every change, so each call is its own event: the read-back makes repeats harmless.
        return new ProviderWebhook($"{id}@{DateTime.UtcNow:yyyyMMddHHmmssfffffff}", "payment.updated", id, null, null);
    }

    [GeneratedRegex("^tr_[A-Za-z0-9]{4,40}$")]
    private static partial Regex MollieId();

    // ---------------------------------------------------------------- Mapping

    public static string MapStatus(string mollie) => mollie switch
    {
        "open" => DiroPaymentStatuses.Pending,
        "pending" => DiroPaymentStatuses.Processing,
        "authorized" => DiroPaymentStatuses.Authorized,
        "paid" => DiroPaymentStatuses.Paid,
        "canceled" => DiroPaymentStatuses.Cancelled,
        "expired" => DiroPaymentStatuses.Expired,
        "failed" => DiroPaymentStatuses.Failed,
        _ => DiroPaymentStatuses.Pending
    };

    public static ProviderPayment Map(JsonNode json, JsonNode? chargebacks)
    {
        var status = json["status"]?.GetValue<string>() ?? "open";
        var disputes = new List<ProviderDispute>();
        foreach (var c in chargebacks?.AsArray() ?? new JsonArray())
        {
            if (c is null) continue;
            var reversed = c["reversedAt"] is JsonValue;
            disputes.Add(new ProviderDispute(c["id"]!.GetValue<string>(), Minor(c["amount"]) ?? 0, c["amount"]?["currency"]?.GetValue<string>() ?? "EUR",
                reversed ? "reversed" : "charged_back", c["reason"]?["description"]?.GetValue<string>() ?? c["reason"]?["code"]?.GetValue<string>(),
                Closed: reversed, Won: reversed));
        }
        return new ProviderPayment(
            json["id"]!.GetValue<string>(), null, MapStatus(status), status, json["_links"]?["checkout"]?["href"]?.GetValue<string>(),
            Minor(json["amount"]) ?? 0, json["amount"]?["currency"]?.GetValue<string>() ?? "EUR",
            json["method"] is JsonValue m ? ToDiroMethod(m.GetValue<string>()) : null,
            Minor(json["amountRefunded"]) ?? 0, Minor(json["amountChargedBack"]) ?? 0, null,
            status == "failed" ? json["details"]?["failureMessage"]?.GetValue<string>() ?? "The payment failed." : null,
            disputes);
    }

    public static ProviderRefund MapRefund(JsonNode json)
    {
        var s = json["status"]?.GetValue<string>() ?? "pending";
        var status = s switch { "refunded" => "succeeded", "failed" or "canceled" => "failed", _ => "pending" };
        return new ProviderRefund(json["id"]!.GetValue<string>(), status, Minor(json["amount"]) ?? 0, status == "failed" ? $"Mollie: {s}" : null);
    }

    private static JsonObject Amount(long minor, string currency) => new() { ["currency"] = currency, ["value"] = Major(minor) };
    public static string Major(long minor) => (minor / 100m).ToString("0.00", CultureInfo.InvariantCulture);

    public static long? Minor(JsonNode? amount)
    {
        var v = amount?["value"]?.GetValue<string>();
        return v is not null && decimal.TryParse(v, NumberStyles.Number, CultureInfo.InvariantCulture, out var d) ? (long)Math.Round(d * 100m) : null;
    }

    private static string RequireId(string id, string prefix) =>
        id.StartsWith(prefix, StringComparison.Ordinal) && id.Length < 60 && id.All(c => char.IsAsciiLetterOrDigit(c) || c == '_')
            ? id : throw new ProviderException("Not a Mollie id.", 400, "bad_id");

    private async Task<JsonNode> SendAsync(string mode, HttpMethod method, string path, JsonNode? body, string? idempotencyKey, CancellationToken ct)
    {
        var key = _options.Mollie.Key(mode);
        if (string.IsNullOrWhiteSpace(key) || !IsConfigured(mode)) throw new ProviderException($"Mollie isn't set up for {mode} mode.", 503, "not_configured");
        var baseUrl = _options.Mollie.BaseUrl.EndsWith('/') ? _options.Mollie.BaseUrl : _options.Mollie.BaseUrl + "/";
        using var req = new HttpRequestMessage(method, new Uri(new Uri(baseUrl), path));
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
        if (idempotencyKey is not null) req.Headers.TryAddWithoutValidation("Idempotency-Key", idempotencyKey);
        if (body is not null) req.Content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
        using var res = await _http.SendAsync(req, ct);
        var text = await res.Content.ReadAsStringAsync(ct);
        if (!res.IsSuccessStatusCode)
        {
            string? detail = null;
            try { detail = JsonNode.Parse(text)?["detail"]?.GetValue<string>(); } catch (JsonException) { }
            throw new ProviderException($"Mollie: {detail ?? res.ReasonPhrase ?? "request failed"}", (int)res.StatusCode, "mollie_error");
        }
        return (text.Length == 0 ? null : JsonNode.Parse(text)) ?? new JsonObject();
    }
}
