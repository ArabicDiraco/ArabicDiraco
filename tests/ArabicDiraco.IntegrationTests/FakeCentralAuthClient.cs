using System.Collections.Concurrent;
using ArabicDiraco.Application.Identity;

namespace ArabicDiraco.IntegrationTests;

/// <summary>
/// Stands in for auth.diraco.com in tests: a code is issued for a person (and optionally a PKCE verifier) and can be
/// redeemed once, only with the configured app secret and return address, like the real auth platform.
/// </summary>
public sealed class FakeCentralAuthClient : ICentralAuthClient
{
    public const string AppKey = "web";
    public const string AppId = "diraco-web-test";
    public const string ClientSecret = "test-only-not-a-real-secret";
    public const string RedirectUri = "https://diraco.test/auth/callback";
    public const string ApiBaseUrl = "https://auth.diraco.test";

    private readonly ConcurrentDictionary<string, (CentralCodeResult Result, string? Verifier)> _codes = new();
    private int _calls;

    public int Calls => _calls;

    public string Issue(CentralUser user, string? verifier = null)
    {
        var code = "code-" + Guid.NewGuid().ToString("N");
        _codes[code] = (new CentralCodeResult(CentralCodeOutcome.Success, user, "profile email role"), verifier);
        return code;
    }

    public string IssueOutcome(CentralCodeOutcome outcome)
    {
        var code = "code-" + Guid.NewGuid().ToString("N");
        _codes[code] = (new CentralCodeResult(outcome), null);
        return code;
    }

    public Task<CentralCodeResult> ExchangeCodeAsync(string apiBaseUrl, CentralAuthApp app, string code, string? codeVerifier, CancellationToken ct)
    {
        Interlocked.Increment(ref _calls);
        if (apiBaseUrl != ApiBaseUrl || app.AppId != AppId || app.ClientSecret != ClientSecret || app.RedirectUri != RedirectUri)
            return Task.FromResult(new CentralCodeResult(CentralCodeOutcome.InvalidCode));
        if (!_codes.TryRemove(code, out var issued))
            return Task.FromResult(new CentralCodeResult(CentralCodeOutcome.InvalidCode));
        if (issued.Verifier is not null && issued.Verifier != codeVerifier)
            return Task.FromResult(new CentralCodeResult(CentralCodeOutcome.InvalidCode));
        return Task.FromResult(issued.Result);
    }
}
