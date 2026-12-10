using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Domain.Enums;

namespace ArabicDiraco.Infrastructure.Services;

/// <summary>The signed-in user and environment of the current HTTP request, read from the validated JWT.</summary>
public sealed class CmsRequestContext : ICmsRequestContext
{
    private readonly IHttpContextAccessor _http;
    private readonly IHostEnvironment _environment;

    public CmsRequestContext(IHttpContextAccessor http, IHostEnvironment environment)
    {
        _http = http;
        _environment = environment;
    }

    private ClaimsPrincipal? User => _http.HttpContext?.User;

    public bool IsAuthenticated => User?.Identity?.IsAuthenticated ?? false;

    public Guid? UserId
    {
        get
        {
            if (!IsAuthenticated) return null;
            var sub = User?.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? User?.FindFirst("sub")?.Value;
            return Guid.TryParse(sub, out var id) ? id : null;
        }
    }

    public string? Email => IsAuthenticated ? User?.FindFirst(ClaimTypes.Email)?.Value ?? User?.FindFirst("email")?.Value : null;

    public UserRole? Role =>
        IsAuthenticated && Enum.TryParse<UserRole>(User?.FindFirst(ClaimTypes.Role)?.Value, out var role) ? role : null;

    public string? IpAddress => _http.HttpContext?.Connection.RemoteIpAddress?.ToString();

    public string? UserAgent
    {
        get
        {
            var agent = _http.HttpContext?.Request.Headers.UserAgent.ToString();
            return string.IsNullOrEmpty(agent) ? null : agent.Length > 500 ? agent[..500] : agent;
        }
    }

    public string Environment => _environment.EnvironmentName;
}
