using Microsoft.AspNetCore.Mvc;
using ArabicDiraco.Application.DTOs;
using ArabicDiraco.Application.Interfaces;

namespace ArabicDiraco.Api.Controllers.v1;

[ApiController]
[Route("api/v1/sandbox")]
[Produces("application/json")]
public class SandboxController : ControllerBase
{
    private readonly ISandboxService _sandboxService;
    private readonly IHostEnvironment _environment;

    public SandboxController(ISandboxService sandboxService, IHostEnvironment environment)
    {
        _sandboxService = sandboxService;
        _environment = environment;
    }

    /// <summary>
    /// Creates a developer test user with any role, without signing in. Only on a development or test server.
    /// </summary>
    [HttpPost("test-users")]
    public async Task<IActionResult> CreateTestUser([FromBody] SandboxTestUserRequest request, CancellationToken ct)
    {
        if (!_environment.IsDevelopment() && !_environment.IsEnvironment("Testing"))
            return NotFound();

        var response = await _sandboxService.CreateTestUserAsync(request, ct);
        return Ok(response);
    }
}
