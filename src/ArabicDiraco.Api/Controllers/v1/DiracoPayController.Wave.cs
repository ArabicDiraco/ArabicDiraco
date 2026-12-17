using Microsoft.AspNetCore.Mvc;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Wireless Gateway security for the Diraco Pay website: the site's server asks where a person stands, reports each failed
/// pairing, and forwards the gateway's audit events. Only the site's server calls these, with the shared key. The rules
/// (1-hour lock, security hold and fraud case on a second failure within 30 days) are applied here, not by the caller.
/// </summary>
public partial class DiracoPayController
{
    [HttpGet("wave/status")]
    [TypeFilter(typeof(CmsExceptionFilter))]
    public async Task<IActionResult> WaveStatus([FromQuery] string? centralUserId, [FromServices] WirelessSecurityService wave, CancellationToken ct)
    {
        if (KeyProblem() is { } problem) return problem;
        return Ok(await wave.StateAsync(centralUserId, ct));
    }

    [HttpPost("wave/failures")]
    [TypeFilter(typeof(CmsExceptionFilter))]
    public async Task<IActionResult> WaveFailure([FromBody] WaveFailureInput input, [FromServices] WirelessSecurityService wave, CancellationToken ct)
    {
        if (KeyProblem() is { } problem) return problem;
        return Ok(await wave.FailureAsync(input, ct));
    }

    [HttpPost("wave/audit")]
    [RequestSizeLimit(512 * 1024)]
    [TypeFilter(typeof(CmsExceptionFilter))]
    public async Task<IActionResult> WaveAudit([FromBody] WaveAuditInput input, [FromServices] WirelessSecurityService wave, CancellationToken ct)
    {
        if (KeyProblem() is { } problem) return problem;
        return Ok(await wave.AuditAsync(input, ct));
    }
}
