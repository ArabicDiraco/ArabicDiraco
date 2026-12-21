using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Numerics;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Infrastructure.Banking;

/// <summary>HTTP client for a self-hosted Formance Ledger v2 (<c>/v2/{ledger}/...</c>).</summary>
public sealed class FormanceLedgerClient : IFormanceLedgerClient
{
    private readonly HttpClient _http;
    private readonly FormanceOptions _options;

    public FormanceLedgerClient(HttpClient http, IOptions<FormanceOptions> options)
    {
        _http = http;
        _options = options.Value;
        _http.BaseAddress = new Uri(_options.BaseUrl.TrimEnd('/') + "/");
        _http.Timeout = TimeSpan.FromSeconds(20);
        if (!string.IsNullOrWhiteSpace(_options.Token)) _http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", _options.Token);
    }

    private string Ledger => Uri.EscapeDataString(_options.Ledger);

    public async Task EnsureLedgerAsync(CancellationToken ct)
    {
        using var res = await _http.PostAsync($"v2/{Ledger}", new StringContent("{}", System.Text.Encoding.UTF8, "application/json"), ct);
        if (res.IsSuccessStatusCode) return;
        var body = await res.Content.ReadAsStringAsync(ct);
        if (body.Contains("LEDGER_ALREADY_EXISTS", StringComparison.Ordinal)) return;
        throw new InvalidOperationException($"Formance refused to create ledger '{_options.Ledger}': {(int)res.StatusCode} {Short(body)}");
    }

    public async Task<FormancePostResult> PostAsync(FormanceTransaction tx, CancellationToken ct)
    {
        var payload = new JsonObject
        {
            ["reference"] = tx.Reference,
            ["timestamp"] = tx.Timestamp.ToString("yyyy-MM-ddTHH:mm:ss.ffffffZ", CultureInfo.InvariantCulture),
            ["metadata"] = new JsonObject(tx.Metadata.Select(kv => KeyValuePair.Create(kv.Key, (JsonNode?)JsonValue.Create(kv.Value)))),
            ["postings"] = new JsonArray(tx.Postings.Select(p => (JsonNode)new JsonObject
            {
                ["source"] = p.Source, ["destination"] = p.Destination, ["amount"] = p.Amount, ["asset"] = p.Asset
            }).ToArray())
        };
        // force: DIRACO's ledger already checked the balances; the copy must take system accounts below zero as they are.
        using var req = new HttpRequestMessage(HttpMethod.Post, $"v2/{Ledger}/transactions?force=true")
        {
            Content = new StringContent(payload.ToJsonString(), System.Text.Encoding.UTF8, "application/json")
        };
        req.Headers.TryAddWithoutValidation("Idempotency-Key", tx.Reference);
        using var res = await _http.SendAsync(req, ct);
        var body = await res.Content.ReadAsStringAsync(ct);
        if (res.IsSuccessStatusCode)
        {
            string? id = null;
            try { id = JsonNode.Parse(body)?["data"]?["id"]?.ToJsonString(); } catch (JsonException) { }
            return new FormancePostResult(true, false, id, null);
        }
        // The same reference again: the copy is already there.
        if (res.StatusCode == HttpStatusCode.Conflict || body.Contains("duplicate reference", StringComparison.OrdinalIgnoreCase))
            return new FormancePostResult(false, true, null, null);
        return new FormancePostResult(false, false, null, $"{(int)res.StatusCode} {Short(body)}");
    }

    public async Task<IReadOnlyList<FormanceBalance>> BalancesAsync(string prefix, CancellationToken ct)
    {
        var result = new List<FormanceBalance>();
        string? cursor = null;
        for (var page = 0; page < 10_000; page++)
        {
            var url = cursor is null ? $"v2/{Ledger}/accounts?expand=volumes&pageSize=100" : $"v2/{Ledger}/accounts?cursor={Uri.EscapeDataString(cursor)}";
            using var res = await _http.GetAsync(url, ct);
            var body = await res.Content.ReadAsStringAsync(ct);
            if (!res.IsSuccessStatusCode) throw new InvalidOperationException($"{(int)res.StatusCode} {Short(body)}");
            using var doc = JsonDocument.Parse(body);
            var c = doc.RootElement.GetProperty("cursor");
            foreach (var acc in c.GetProperty("data").EnumerateArray())
            {
                var address = acc.GetProperty("address").GetString() ?? "";
                if (!address.StartsWith(prefix, StringComparison.Ordinal)) continue;
                if (!acc.TryGetProperty("volumes", out var vols) || vols.ValueKind != JsonValueKind.Object) continue;
                foreach (var v in vols.EnumerateObject())
                    result.Add(new FormanceBalance(address, v.Name, BigInteger.Parse(v.Value.GetProperty("balance").GetRawText(), CultureInfo.InvariantCulture)));
            }
            if (!(c.TryGetProperty("hasMore", out var more) && more.GetBoolean()) || !c.TryGetProperty("next", out var next)) break;
            cursor = next.GetString();
        }
        return result;
    }

    private static string Short(string s) => s.Length > 300 ? s[..300] : s;
}

/// <summary>HTTP client for a self-hosted Hyperswitch router (v1 API, merchant <c>api-key</c> header).</summary>
public sealed class HyperswitchClient : IHyperswitchClient
{
    // Hyperswitch's documented test card. Only ever sent to a sandbox key's test processor (see HyperswitchOptions.Problem).
    private const string SandboxCard = "4242424242424242";
    private readonly HttpClient _http;
    private readonly HyperswitchOptions _options;

    public HyperswitchClient(HttpClient http, IOptions<HyperswitchOptions> options)
    {
        _http = http;
        _options = options.Value;
        _http.BaseAddress = new Uri(_options.BaseUrl.TrimEnd('/') + "/");
        _http.Timeout = TimeSpan.FromSeconds(Math.Clamp(_options.TimeoutSeconds, 5, 120));
        if (!string.IsNullOrWhiteSpace(_options.ApiKey)) _http.DefaultRequestHeaders.TryAddWithoutValidation("api-key", _options.ApiKey);
    }

    public async Task<HyperswitchPayment> CreateSandboxCardPaymentAsync(string paymentId, long amountMinor, string currency, string description,
        IReadOnlyDictionary<string, string> metadata, CancellationToken ct)
    {
        if (!(_options.ApiKey ?? "").StartsWith("snd_", StringComparison.Ordinal) && !(_options.ApiKey ?? "").StartsWith("dev_", StringComparison.Ordinal))
            throw new HyperswitchException("Only a sandbox key may send the test card.");
        var payload = new JsonObject
        {
            ["payment_id"] = paymentId, ["amount"] = amountMinor, ["currency"] = currency, ["confirm"] = true, ["capture_method"] = "automatic",
            ["description"] = description.Length > 255 ? description[..255] : description,
            ["metadata"] = new JsonObject(metadata.Select(kv => KeyValuePair.Create(kv.Key, (JsonNode?)JsonValue.Create(kv.Value)))),
            ["payment_method"] = "card", ["payment_method_type"] = "credit",
            ["payment_method_data"] = new JsonObject
            {
                ["card"] = new JsonObject
                {
                    ["card_number"] = SandboxCard, ["card_exp_month"] = "12", ["card_exp_year"] = (DateTime.UtcNow.Year + 3).ToString(CultureInfo.InvariantCulture),
                    ["card_holder_name"] = "Sandbox payer", ["card_cvc"] = "123"
                }
            }
        };
        if (!string.IsNullOrWhiteSpace(_options.ProfileId)) payload["profile_id"] = _options.ProfileId;
        using var res = await _http.PostAsync("payments", Json(payload), ct);
        var body = await res.Content.ReadAsStringAsync(ct);
        if (res.IsSuccessStatusCode) return Payment(body);
        var (code, message) = Error(body);
        // The same payment id again (a retry): return the payment already made, never charge twice.
        if (code == "HE_01" || message.Contains("already exists", StringComparison.OrdinalIgnoreCase)) return await GetPaymentAsync(paymentId, ct);
        throw new HyperswitchException(message, code, (int)res.StatusCode);
    }

    public async Task<HyperswitchPayment> GetPaymentAsync(string paymentId, CancellationToken ct)
    {
        using var res = await _http.GetAsync($"payments/{Uri.EscapeDataString(paymentId)}", ct);
        var body = await res.Content.ReadAsStringAsync(ct);
        if (!res.IsSuccessStatusCode) { var (code, message) = Error(body); throw new HyperswitchException(message, code, (int)res.StatusCode); }
        return Payment(body);
    }

    public async Task<HyperswitchRefund> RefundAsync(string refundId, string paymentId, long amountMinor, string reason, CancellationToken ct)
    {
        var payload = new JsonObject
        {
            ["refund_id"] = refundId, ["payment_id"] = paymentId, ["amount"] = amountMinor, ["reason"] = reason.Length > 255 ? reason[..255] : reason
        };
        using var res = await _http.PostAsync("refunds", Json(payload), ct);
        var body = await res.Content.ReadAsStringAsync(ct);
        if (res.IsSuccessStatusCode) return Refund(body);
        var (code, message) = Error(body);
        // A retry of a refund already made: Hyperswitch answers "exceeds the amount captured"; read the refund by its id.
        using var existing = await _http.GetAsync($"refunds/{Uri.EscapeDataString(refundId)}", ct);
        if (existing.IsSuccessStatusCode) return Refund(await existing.Content.ReadAsStringAsync(ct));
        throw new HyperswitchException(message, code, (int)res.StatusCode);
    }

    private static StringContent Json(JsonObject o) => new(o.ToJsonString(), System.Text.Encoding.UTF8, "application/json");

    private static HyperswitchPayment Payment(string body)
    {
        using var doc = JsonDocument.Parse(body);
        var r = doc.RootElement;
        return new HyperswitchPayment(Str(r, "payment_id") ?? "", Str(r, "status") ?? "unknown", Long(r, "amount"), Str(r, "currency") ?? "",
            Str(r, "connector"), Str(r, "error_code"), Str(r, "error_message"));
    }

    private static HyperswitchRefund Refund(string body)
    {
        using var doc = JsonDocument.Parse(body);
        var r = doc.RootElement;
        return new HyperswitchRefund(Str(r, "refund_id") ?? "", Str(r, "payment_id") ?? "", Str(r, "status") ?? "unknown", Long(r, "amount"), Str(r, "error_message"));
    }

    private static (string? Code, string Message) Error(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("error", out var e))
                return (Str(e, "code"), Str(e, "message") ?? "Hyperswitch refused the request.");
        }
        catch (JsonException) { }
        return (null, "Hyperswitch couldn't be reached or answered unexpectedly.");
    }

    private static string? Str(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    private static long Long(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt64() : 0;
}
