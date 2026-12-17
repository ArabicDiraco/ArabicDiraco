using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ArabicDiraco.Application.LiveChat;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Interface texts and languages of websites that keep their own text catalogue (Diraco Pay: <c>diraco-pay</c>).
/// Public: the snapshot (languages, default, overrides). The website itself: registering its catalogue, with its
/// service key (<c>SiteTexts:ServiceKeys:{key}</c>; for <c>diraco-pay</c> also <c>DiracoPay:ServiceKey</c>).
/// </summary>
[ApiController]
[Route("api/v1/sites/{key}/texts")]
[EnableRateLimiting("public")]
[Produces("application/json")]
public class SiteTextsController : ControllerBase
{
    private readonly SiteTextService _texts;
    private readonly IConfiguration _config;

    public SiteTextsController(SiteTextService texts, IConfiguration config)
    {
        _texts = texts;
        _config = config;
    }

    [HttpGet]
    public async Task<IActionResult> Get(string key, CancellationToken ct)
    {
        if (!SiteTextService.IsValidSiteKey(key)) return NotFound(new { error = "SITE_NOT_FOUND" });
        return Ok(await _texts.SnapshotAsync(key, ct));
    }

    [HttpPut("catalogue")]
    [RequestSizeLimit(4_000_000)]
    public Task<IActionResult> Catalogue(string key, [FromBody] SiteTextCatalogueDto? catalogue, CancellationToken ct) => SiteTextHttp.Run(async () =>
    {
        if (!SiteTextService.IsValidSiteKey(key)) return NotFound(new { error = "SITE_NOT_FOUND" });
        var expected = _config[$"SiteTexts:ServiceKeys:{key}"] ?? (key == "diraco-pay" ? _config["DiracoPay:ServiceKey"] : null);
        if (string.IsNullOrEmpty(expected) || expected.Length < 32)
            return StatusCode(StatusCodes.Status503ServiceUnavailable, new { error = "NOT_CONFIGURED", message = "No service key is configured for this website." });
        var given = Request.Headers["X-Site-Key"].FirstOrDefault() ?? Request.Headers["X-Diraco-Pay-Key"].FirstOrDefault() ?? "";
        if (!CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(expected)), SHA256.HashData(Encoding.UTF8.GetBytes(given))))
            return Unauthorized(new { error = "INVALID_KEY" });
        return Ok(await _texts.RegisterCatalogueAsync(key, catalogue, ct));
    });
}

/// <summary>Editors change a website's interface texts and languages from the admin.</summary>
[ApiController]
[Route("api/v1/admin/site-texts/{key}")]
[Authorize(Policy = "Editorial")]
[Produces("application/json")]
public class AdminSiteTextsController : ControllerBase
{
    private readonly SiteTextService _texts;

    public AdminSiteTextsController(SiteTextService texts) => _texts = texts;

    private string Actor => User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email") ?? User.Identity?.Name ?? "editor";

    [HttpGet]
    public Task<IActionResult> Get(string key, CancellationToken ct) => SiteTextHttp.Run(async () =>
        SiteTextService.IsValidSiteKey(key) ? Ok(await _texts.AdminAsync(key, ct)) : NotFound(new { error = "SITE_NOT_FOUND" }));

    /// <summary>Texts of one language: <c>{ lang, entries: { key: text } }</c>. An empty text or the default removes the override.</summary>
    [HttpPut("translations")]
    public Task<IActionResult> Translations(string key, [FromBody] SiteTextUpdateInput input, CancellationToken ct) => SiteTextHttp.Run(async () =>
        Ok(await _texts.UpdateTranslationsAsync(key, input.Lang ?? "", input.Entries, Actor, ct)));

    /// <summary>Languages: <c>action</c> is <c>add</c>, <c>toggle</c>, <c>default</c> or <c>reset</c> (a section of one language).</summary>
    [HttpPost("languages")]
    public Task<IActionResult> Languages(string key, [FromBody] SiteTextLanguageInput input, CancellationToken ct) => SiteTextHttp.Run(async () =>
        Ok(input.Action switch
        {
            "add" => await _texts.AddLanguageAsync(key, input.Code, input.Name, input.NativeName, input.Dir, Actor, ct),
            "toggle" => await _texts.ToggleLanguageAsync(key, input.Code, input.Enabled == true, Actor, ct),
            "default" => await _texts.SetDefaultLanguageAsync(key, input.Code, Actor, ct),
            "reset" => await _texts.ResetSectionAsync(key, input.Lang ?? "", input.Section ?? "", Actor, ct),
            _ => throw new SiteTextException(400, "INVALID_ACTION", "Action must be add, toggle, default or reset."),
        }));
}

internal static class SiteTextHttp
{
    public static async Task<IActionResult> Run(Func<Task<IActionResult>> action)
    {
        try { return await action(); }
        catch (SiteTextException e) { return new ObjectResult(new { error = e.Code, message = e.Message }) { StatusCode = e.Status }; }
    }
}
