using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ArabicDiraco.Application.Banking;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Crypto withdrawal security for a customer (sandbox): security code app, devices, lock, the whitelist of withdrawal
/// addresses and the withdrawal flow (questionnaire, confirmation, risk, holds). All times come from the server.
/// The app sends its device id in <c>X-Diraco-Device</c>.
/// </summary>
[ApiController]
[Route("api/v1/banking/customers/{customer}/security")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class BankingSecurityController : ControllerBase
{
    public const string DeviceHeader = "X-Diraco-Device";
    private readonly BankSecurityService _security;

    public BankingSecurityController(BankSecurityService security) => _security = security;

    [HttpGet]
    public async Task<ActionResult<BankSecurityDto>> Overview(string customer, CancellationToken ct) => await _security.SecurityAsync(customer, ct);

    [HttpPost("mfa")]
    public async Task<ActionResult<BankMfaSetupDto>> StartMfa(string customer, CancellationToken ct) => await _security.StartMfaAsync(customer, ct);

    [HttpPost("mfa/confirm")]
    public async Task<IActionResult> ConfirmMfa(string customer, [FromBody] BankSecurityCodeInput input, CancellationToken ct)
    {
        await _security.ConfirmMfaAsync(customer, input, ct);
        return NoContent();
    }

    /// <summary>A new code request: purpose address_verify (subject = address), withdrawal_confirm (subject = withdrawal) or unlock.</summary>
    [HttpPost("challenges")]
    public async Task<ActionResult<BankChallengeDto>> Challenge(string customer, [FromQuery] string purpose, [FromQuery] Guid? subject, CancellationToken ct) =>
        await _security.NewChallengeAsync(customer, purpose, subject, ct);

    [HttpPost("devices")]
    public async Task<ActionResult<BankDeviceDto>> RegisterDevice(string customer, [FromBody] BankDeviceInput input, CancellationToken ct) =>
        await _security.RegisterDeviceAsync(customer, input, ct);

    [HttpDelete("devices/{id:guid}")]
    public async Task<IActionResult> RevokeDevice(string customer, Guid id, CancellationToken ct)
    {
        await _security.RevokeDeviceAsync(customer, id, ct);
        return NoContent();
    }

    [HttpPost("lock")]
    public async Task<ActionResult<BankSecurityDto>> Lock(string customer, [FromBody] BankLockInput input, CancellationToken ct) =>
        await _security.LockAsync(customer, input, ct);

    [HttpPost("unlock")]
    public async Task<ActionResult<BankSecurityDto>> Unlock(string customer, [FromBody] BankSecurityCodeInput input, CancellationToken ct) =>
        await _security.RequestUnlockAsync(customer, input, ct);

    [HttpGet("addresses")]
    public async Task<ActionResult<List<BankWithdrawalAddressDto>>> Addresses(string customer, CancellationToken ct) => await _security.AddressesAsync(customer, ct);

    [HttpPost("addresses")]
    public async Task<ActionResult<BankWithdrawalAddressDto>> AddAddress(string customer, [FromBody] BankAddressInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _security.AddAddressAsync(customer, input, ct));

    [HttpPost("addresses/{id:guid}/verify")]
    public async Task<ActionResult<BankWithdrawalAddressDto>> VerifyAddress(string customer, Guid id, [FromBody] BankSecurityCodeInput input, CancellationToken ct) =>
        await _security.VerifyAddressAsync(customer, id, input, ct);

    [HttpDelete("addresses/{id:guid}")]
    public async Task<IActionResult> RemoveAddress(string customer, Guid id, CancellationToken ct)
    {
        await _security.RemoveAddressAsync(customer, id, ct);
        return NoContent();
    }

    [HttpGet("withdrawals")]
    public async Task<ActionResult<List<BankWithdrawalDto>>> Withdrawals(string customer, CancellationToken ct) => await _security.WithdrawalsAsync(customer, ct);

    [HttpPost("withdrawals")]
    public async Task<ActionResult<BankWithdrawalDto>> CreateWithdrawal(string customer, [FromBody] BankWithdrawalInput input, CancellationToken ct)
    {
        input.IdempotencyKey ??= Request.Headers["Idempotency-Key"].FirstOrDefault();
        return StatusCode(StatusCodes.Status201Created, await _security.CreateWithdrawalAsync(customer, input, Request.Headers[DeviceHeader].FirstOrDefault(), ct));
    }

    [HttpGet("withdrawals/{id:guid}")]
    public async Task<ActionResult<BankWithdrawalDto>> Withdrawal(string customer, Guid id, CancellationToken ct) => await _security.WithdrawalAsync(customer, id, ct);

    [HttpPost("withdrawals/{id:guid}/questionnaire")]
    public async Task<ActionResult<BankWithdrawalDto>> Questionnaire(string customer, Guid id, [FromBody] BankQuestionnaireAnswers input, CancellationToken ct) =>
        await _security.SubmitQuestionnaireAsync(customer, id, input, ct);

    [HttpPost("withdrawals/{id:guid}/confirm")]
    public async Task<ActionResult<BankWithdrawalDto>> Confirm(string customer, Guid id, [FromBody] BankWithdrawalConfirmInput input, CancellationToken ct) =>
        await _security.ConfirmWithdrawalAsync(customer, id, input, ct);

    [HttpPost("withdrawals/{id:guid}/cancel")]
    public async Task<ActionResult<BankWithdrawalDto>> Cancel(string customer, Guid id, CancellationToken ct) =>
        await _security.CancelWithdrawalAsync(customer, id, ct);
}

/// <summary>The fraud team's console for crypto withdrawals (resource <c>banking.security</c>).</summary>
[ApiController]
[Route("api/v1/banking/ops/security")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class BankingSecurityOpsController : ControllerBase
{
    private readonly BankSecurityOpsService _ops;

    public BankingSecurityOpsController(BankSecurityOpsService ops) => _ops = ops;

    [HttpGet("queue")]
    public async Task<ActionResult<BankSecurityQueueDto>> Queue(CancellationToken ct) => await _ops.QueueAsync(ct);

    [HttpGet("withdrawals/{id:guid}")]
    public async Task<ActionResult<object>> Withdrawal(Guid id, CancellationToken ct) => await _ops.WithdrawalAsync(id, ct);

    [HttpPost("withdrawals/{id:guid}/reject")]
    public async Task<ActionResult<BankWithdrawalDto>> Reject(Guid id, [FromBody] BankSecurityDecisionInput input, CancellationToken ct) =>
        await _ops.RejectAsync(id, input, ct);

    /// <summary>suspend, block or reinstate.</summary>
    [HttpPost("addresses/{id:guid}/{change}")]
    public async Task<ActionResult<BankWithdrawalAddressDto>> Address(Guid id, string change, [FromBody] BankSecurityDecisionInput input, CancellationToken ct) =>
        await _ops.SetAddressAsync(id, change, input, ct);

    /// <summary>investigating or closed.</summary>
    [HttpPost("alerts/{id:guid}/{status}")]
    public async Task<ActionResult<BankFraudAlertDto>> Alert(Guid id, string status, [FromBody] BankSecurityDecisionInput input, CancellationToken ct) =>
        await _ops.UpdateAlertAsync(id, status, input, ct);

    [HttpPost("alerts/{id:guid}/investigations")]
    public async Task<ActionResult<object>> Investigate(Guid id, [FromBody] BankSecurityDecisionInput input, CancellationToken ct) =>
        await _ops.OpenInvestigationAsync(id, input, ct);

    [HttpGet("policy")]
    public async Task<ActionResult<BankSecurityPolicy>> Policy(CancellationToken ct) => await _ops.PolicyAsync(ct);

    [HttpPut("policy")]
    public async Task<ActionResult<BankSecurityPolicy>> UpdatePolicy([FromBody] BankSecurityPolicyInput input, CancellationToken ct) =>
        await _ops.UpdatePolicyAsync(input, ct);
}

/// <summary>
/// Identity events from the sign-in service (password, recovery, email or phone changed; new-device sign-in). No user
/// token: the body must carry a recent <c>Diro-Signature</c> made with <c>Banking:IdentityEventsSecret</c>.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/v1/banking/security/identity-events")]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
public sealed class BankingIdentityEventsController : ControllerBase
{
    [HttpPost]
    [RequestSizeLimit(16 * 1024)]
    public async Task<IActionResult> Receive([FromServices] BankSecurityService security, CancellationToken ct)
    {
        using var reader = new StreamReader(Request.Body, Encoding.UTF8);
        var body = await reader.ReadToEndAsync(ct);
        var customers = await security.IdentityEventAsync(body, Request.Headers["Diro-Signature"].FirstOrDefault(), ct);
        return Ok(new { received = true, customers });
    }
}
