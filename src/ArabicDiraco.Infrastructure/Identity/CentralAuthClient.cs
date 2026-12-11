using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;
using ArabicDiraco.Application.Identity;

namespace ArabicDiraco.Infrastructure.Identity;

/// <summary>
/// Redeems a one-time sign-in code at the central auth platform (<c>POST /api/sso/token</c>, the same call the official
/// DIRACO SSO SDK makes). The app secret is sent only to the configured auth platform address.
/// </summary>
public sealed class CentralAuthClient : ICentralAuthClient
{
    private readonly HttpClient _http;
    private readonly ILogger<CentralAuthClient> _logger;

    public CentralAuthClient(HttpClient http, ILogger<CentralAuthClient> logger)
    {
        _http = http;
        _logger = logger;
        _http.Timeout = TimeSpan.FromSeconds(15);
        _http.MaxResponseContentBufferSize = 256 * 1024;
    }

    public async Task<CentralCodeResult> ExchangeCodeAsync(string apiBaseUrl, CentralAuthApp app, string code, string? codeVerifier, CancellationToken ct)
    {
        var body = new Dictionary<string, string>
        {
            ["code"] = code,
            ["app_id"] = app.AppId,
            ["client_secret"] = app.ClientSecret,
            ["redirect_uri"] = app.RedirectUri
        };
        if (!string.IsNullOrEmpty(codeVerifier)) body["code_verifier"] = codeVerifier;

        HttpResponseMessage response;
        try
        {
            response = await _http.PostAsJsonAsync(new Uri(new Uri(apiBaseUrl.TrimEnd('/') + "/"), "api/sso/token"), body, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            _logger.LogWarning("The auth platform could not be reached for a sign-in: {Error}", ex.GetType().Name);
            return new CentralCodeResult(CentralCodeOutcome.Unavailable);
        }

        using (response)
        {
            if (response.StatusCode == HttpStatusCode.Forbidden) return new CentralCodeResult(CentralCodeOutcome.Blocked);
            if ((int)response.StatusCode is >= 400 and < 500) return new CentralCodeResult(CentralCodeOutcome.InvalidCode);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("The auth platform answered {Status} to a sign-in.", (int)response.StatusCode);
                return new CentralCodeResult(CentralCodeOutcome.Unavailable);
            }

            try
            {
                var payload = await response.Content.ReadFromJsonAsync<TokenPayload>(ct);
                return payload?.User is { } user && !string.IsNullOrWhiteSpace(user.Id)
                    ? new CentralCodeResult(CentralCodeOutcome.Success, user, payload.Scopes)
                    : new CentralCodeResult(CentralCodeOutcome.Unavailable);
            }
            catch (JsonException)
            {
                return new CentralCodeResult(CentralCodeOutcome.Unavailable);
            }
        }
    }

    private sealed record TokenPayload(
        [property: JsonPropertyName("user")] CentralUser? User,
        [property: JsonPropertyName("scopes")] string? Scopes);
}
