using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.DTOs;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Application.Services;
using ArabicDiraco.Domain.Entities;
using ArabicDiraco.Domain.Enums;

namespace ArabicDiraco.Application.Identity;

/// <summary>
/// Settings for signing in through the central DIRACO auth platform (auth.diraco.com).
/// Each website that signs people in there is an app with its own id, secret and return address;
/// the secret comes from the environment (e.g. <c>CentralAuth__Apps__web__ClientSecret</c>), never from a file.
/// </summary>
public sealed class CentralAuthOptions
{
    public const string SectionName = "CentralAuth";

    /// <summary>Base address of the auth platform's API, e.g. <c>https://auth.diraco.com</c>.</summary>
    public string ApiBaseUrl { get; set; } = string.Empty;

    /// <summary>Apps by key (e.g. <c>web</c> for the main website).</summary>
    public Dictionary<string, CentralAuthApp> Apps { get; set; } = new(StringComparer.OrdinalIgnoreCase);

    public bool IsConfigured => Uri.TryCreate(ApiBaseUrl, UriKind.Absolute, out _);

    /// <summary>The host that issues identities, stored on each link.</summary>
    public string Issuer => Uri.TryCreate(ApiBaseUrl, UriKind.Absolute, out var uri) ? uri.Host.ToLowerInvariant() : string.Empty;
}

public sealed class CentralAuthApp
{
    public string AppId { get; set; } = string.Empty;
    public string ClientSecret { get; set; } = string.Empty;
    /// <summary>The website's return address registered at the auth platform, e.g. <c>https://diraco.com/auth/callback</c>.</summary>
    public string RedirectUri { get; set; } = string.Empty;

    public bool IsComplete => !string.IsNullOrWhiteSpace(AppId) && !string.IsNullOrWhiteSpace(ClientSecret)
                              && Uri.TryCreate(RedirectUri, UriKind.Absolute, out _);
}

/// <summary>The person as the auth platform returns them. Passed back to the website unchanged.</summary>
public sealed record CentralUser(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("email")] string Email,
    [property: JsonPropertyName("name")] string? Name = null,
    [property: JsonPropertyName("username")] string? Username = null,
    [property: JsonPropertyName("nickname")] string? Nickname = null,
    [property: JsonPropertyName("picture")] string? Picture = null,
    [property: JsonPropertyName("mobile")] string? Mobile = null,
    [property: JsonPropertyName("role")] string? Role = null,
    [property: JsonPropertyName("emailVerified")] bool? EmailVerified = null);

public enum CentralCodeOutcome { Success, InvalidCode, Blocked, Unavailable }

public sealed record CentralCodeResult(CentralCodeOutcome Outcome, CentralUser? User = null, string? Scopes = null);

/// <summary>Talks to the auth platform. Only the one-time code exchange is needed here.</summary>
public interface ICentralAuthClient
{
    Task<CentralCodeResult> ExchangeCodeAsync(string apiBaseUrl, CentralAuthApp app, string code, string? codeVerifier, CancellationToken ct);
}

public sealed record CentralExchangeRequest(string App, string Code, string? CodeVerifier);

/// <summary>
/// Result of a sign-in. <see cref="Central"/> is always the person the auth platform confirmed; <see cref="Api"/> holds
/// the API's own tokens when the person could be linked, otherwise <see cref="ApiUnavailableReason"/> says why.
/// </summary>
public sealed record CentralExchangeResponse(CentralUser Central, AuthResponse? Api, string? ApiUnavailableReason, string Scopes);

public sealed record CentralSignInError(int Status, string Code, string Message);

/// <summary>
/// Signs a person in to the API with the one-time code that auth.diraco.com gave their website. The API redeems the code
/// at the auth platform itself (with the website's app secret and the PKCE verifier), so it never takes anyone's word for
/// who the person is. The person's central id is linked to one API user row: a new customer account without a password,
/// or an existing customer account with the same email address when the auth platform has verified that address.
/// Staff accounts are never linked or given tokens this way: staff sign in to the admin as before.
/// </summary>
public sealed class CentralSignInService
{
    public const string OriginPrefix = "central:";
    public const string ReasonStaff = "STAFF_ACCOUNT";
    public const string ReasonEmailNotVerified = "EMAIL_NOT_VERIFIED";
    public const string ReasonNotActive = "ACCOUNT_NOT_ACTIVE";
    public const string ReasonEmailTaken = "EMAIL_LINKED_ELSEWHERE";

    private static readonly Regex UsernameChars = new("[^a-z0-9_-]+", RegexOptions.Compiled);
    private static readonly Regex AppKeyPattern = new("^[a-z0-9-]{1,40}$", RegexOptions.Compiled);

    private readonly IApplicationDbContext _db;
    private readonly ICentralAuthClient _client;
    private readonly ITokenService _tokens;
    private readonly IAuditService _audit;
    private readonly CentralAuthOptions _options;

    public CentralSignInService(IApplicationDbContext db, ICentralAuthClient client, ITokenService tokens, IAuditService audit, IOptions<CentralAuthOptions> options)
    {
        _db = db;
        _client = client;
        _tokens = tokens;
        _audit = audit;
        _options = options.Value;
    }

    public async Task<(CentralExchangeResponse? Response, CentralSignInError? Error)> ExchangeAsync(
        CentralExchangeRequest request, string? ipAddress, string? userAgent, CancellationToken ct)
    {
        var appKey = (request.App ?? string.Empty).Trim().ToLowerInvariant();
        if (!_options.IsConfigured)
            return (null, new CentralSignInError(503, "NOT_CONFIGURED", "Sign-in through auth.diraco.com is not set up on this server."));
        if (!AppKeyPattern.IsMatch(appKey) || !_options.Apps.TryGetValue(appKey, out var app) || !app.IsComplete)
            return (null, new CentralSignInError(400, "UNKNOWN_APP", "This website is not set up for sign-in through auth.diraco.com."));
        if (string.IsNullOrWhiteSpace(request.Code) || request.Code.Length > 512 || (request.CodeVerifier?.Length ?? 0) > 256)
            return (null, new CentralSignInError(400, "INVALID_CODE", "The sign-in code is missing or not valid."));

        var redeemed = await _client.ExchangeCodeAsync(_options.ApiBaseUrl, app, request.Code.Trim(), request.CodeVerifier?.Trim(), ct);
        switch (redeemed.Outcome)
        {
            case CentralCodeOutcome.InvalidCode:
                return (null, new CentralSignInError(400, "INVALID_CODE", "The sign-in code has expired or was already used."));
            case CentralCodeOutcome.Blocked:
                return (null, new CentralSignInError(403, "BLOCKED", "This account cannot sign in."));
            case CentralCodeOutcome.Unavailable:
                return (null, new CentralSignInError(503, "AUTH_UNAVAILABLE", "auth.diraco.com could not be reached."));
        }

        var central = redeemed.User!;
        var scopes = redeemed.Scopes ?? string.Empty;
        if (string.IsNullOrWhiteSpace(central.Id) || central.Id.Length > 128)
            return (null, new CentralSignInError(503, "AUTH_UNAVAILABLE", "auth.diraco.com returned an unexpected answer."));

        var issuer = _options.Issuer;
        var email = (central.Email ?? string.Empty).Trim().ToLowerInvariant();
        var verified = central.EmailVerified == true;

        var link = await _db.CentralIdentityLinks.Include(l => l.User)
            .FirstOrDefaultAsync(l => l.Issuer == issuer && l.Subject == central.Id, ct);
        User user;
        if (link is not null)
        {
            user = link.User;
        }
        else
        {
            var existing = email.Length == 0 ? null : await _db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);
            if (existing is not null)
            {
                if (await _db.CentralIdentityLinks.AnyAsync(l => l.UserId == existing.Id, ct))
                    return await Unlinked(central, scopes, ReasonEmailTaken, appKey, ct);
                if (!verified)
                    return await Unlinked(central, scopes, ReasonEmailNotVerified, appKey, ct);
                if (await IsStaffAsync(_db, existing, ct))
                    return await Unlinked(central, scopes, ReasonStaff, appKey, ct);
                user = existing;
                link = NewLink(user, central.Id, issuer, "verified-email", appKey);
            }
            else
            {
                if (email.Length == 0)
                    return await Unlinked(central, scopes, ReasonEmailNotVerified, appKey, ct);
                user = new User
                {
                    Email = email,
                    Username = await FreeUsernameAsync(central, email, ct),
                    DisplayName = Trim(central.Name, 100) ?? Trim(central.Username ?? central.Nickname, 100) ?? email.Split('@')[0],
                    AvatarUrl = SafeUrl(central.Picture),
                    // No password: the person signs in at auth.diraco.com only.
                    PasswordHash = string.Empty,
                    Role = UserRole.User,
                    Status = UserStatus.Active,
                    EmailConfirmed = verified
                };
                _db.Users.Add(user);
                link = NewLink(user, central.Id, issuer, "new-account", appKey);
                Events.PlatformEvents.Stage(_db, "user.registered", 2,
                    new { userId = user.Id, registeredAtUtc = user.CreatedAtUtc, method = "central" }, actorUserId: user.Id);
            }
            _db.CentralIdentityLinks.Add(link);
        }

        if (user.Status != UserStatus.Active)
            return await Unlinked(central, scopes, ReasonNotActive, appKey, ct, user.Id);
        if (await IsStaffAsync(_db, user, ct))
            return await Unlinked(central, scopes, ReasonStaff, appKey, ct, user.Id);

        // The auth platform is the source of the person's profile; keep the API row in step where it is safe.
        if (verified && email.Length > 0 && user.Email != email && !await _db.Users.AnyAsync(u => u.Email == email && u.Id != user.Id, ct))
            user.Email = email;
        if (verified) user.EmailConfirmed = true;
        if (Trim(central.Name, 100) is { } name) user.DisplayName = name;
        if (SafeUrl(central.Picture) is { } picture) user.AvatarUrl = picture;

        var now = DateTime.UtcNow;
        user.LastLoginAtUtc = now;
        link.LastSignInAtUtc = now;

        var access = _tokens.GenerateAccessToken(user);
        var refresh = _tokens.GenerateRefreshToken(user.Id, ipAddress, userAgent);
        refresh.Origin = OriginPrefix + appKey;
        _db.RefreshTokens.Add(refresh);
        await _db.SaveChangesAsync(ct);

        await _audit.LogAsync("UserSignedInCentral", nameof(User), user.Id.ToString(), new { app = appKey, linkedBy = link.LinkedBy }, ct);

        var api = new AuthResponse(access, refresh.Token, now.AddMinutes(15), AuthService.ToUserDto(user));
        return (new CentralExchangeResponse(central, api, null, scopes), null);
    }

    /// <summary>Staff: any role above a plain user, a custom admin role that hasn't ended, or temporary access that is still open.</summary>
    public static async Task<bool> IsStaffAsync(IApplicationDbContext db, User user, CancellationToken ct)
    {
        if (user.Role != UserRole.User) return true;
        var now = DateTime.UtcNow;
        if (await db.CmsUserRoles.AnyAsync(r => r.UserId == user.Id && (r.ExpiresAtUtc == null || r.ExpiresAtUtc > now), ct)) return true;
        return await db.CmsAccessGrants.AnyAsync(g => g.UserId == user.Id && g.RevokedAtUtc == null && g.ExpiresAtUtc > now, ct);
    }

    /// <summary>True when the account has no password of its own and signs in at auth.diraco.com only.</summary>
    public static async Task<bool> IsCentralOnlyAsync(IApplicationDbContext db, User user, CancellationToken ct) =>
        string.IsNullOrEmpty(user.PasswordHash) && await db.CentralIdentityLinks.AnyAsync(l => l.UserId == user.Id, ct);

    private async Task<(CentralExchangeResponse?, CentralSignInError?)> Unlinked(
        CentralUser central, string scopes, string reason, string appKey, CancellationToken ct, Guid? userId = null)
    {
        await _audit.LogAsync("CentralSignInWithoutApiAccess", nameof(User), userId?.ToString(), new { app = appKey, reason }, ct);
        return (new CentralExchangeResponse(central, null, reason, scopes), null);
    }

    private static CentralIdentityLink NewLink(User user, string subject, string issuer, string linkedBy, string appKey) => new()
    {
        UserId = user.Id,
        User = user,
        Issuer = issuer,
        Subject = subject,
        LinkedBy = linkedBy,
        AppKey = appKey
    };

    private async Task<string> FreeUsernameAsync(CentralUser central, string email, CancellationToken ct)
    {
        var wanted = UsernameChars.Replace((central.Username ?? central.Nickname ?? email.Split('@')[0]).ToLowerInvariant(), "-").Trim('-');
        if (wanted.Length < 3) wanted = ("user-" + wanted).Trim('-');
        if (wanted.Length > 40) wanted = wanted[..40].Trim('-');
        var candidate = wanted;
        for (var i = 2; await _db.Users.AnyAsync(u => u.Username == candidate, ct); i++)
            candidate = i < 50 ? $"{wanted}-{i}" : $"{wanted}-{Guid.NewGuid():N}"[..50];
        return candidate;
    }

    private static string? Trim(string? value, int max)
    {
        var text = value?.Trim();
        if (string.IsNullOrEmpty(text)) return null;
        return text.Length <= max ? text : text[..max];
    }

    private static string? SafeUrl(string? value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps && value!.Length <= 500 ? value : null;
}
