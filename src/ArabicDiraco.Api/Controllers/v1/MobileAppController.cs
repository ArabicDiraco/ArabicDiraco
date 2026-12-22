using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ArabicDiraco.Application.MobileApp;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>What the iPhone app shows. Checked on <c>mobile.app</c>.</summary>
[ApiController]
[Route("api/v1/mobile-app")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class MobileAppController : ControllerBase
{
    private readonly MobileAppService _app;

    public MobileAppController(MobileAppService app) => _app = app;

    [HttpGet]
    public async Task<ActionResult<MobileAppAdminDto>> Get(CancellationToken ct) => await _app.GetAdminAsync(ct);

    /// <summary>Replaces the whole document. <c>revision</c> must be the one that was read; otherwise 409.</summary>
    [HttpPut]
    public async Task<ActionResult<MobileAppAdminDto>> Update([FromBody] MobileAppUpdateInput input, CancellationToken ct) =>
        await _app.UpdateAsync(input, ct);

    /// <summary>The document for the app. Called by the website's server, which caches it.</summary>
    [HttpGet("public")]
    [AllowAnonymous]
    [EnableRateLimiting("resolve")]
    public async Task<ActionResult<MobileAppDocument>> GetPublic(CancellationToken ct)
    {
        Response.Headers.CacheControl = "public, max-age=30";
        return await _app.GetPublicAsync(ct);
    }
}
