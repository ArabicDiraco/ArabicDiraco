using Microsoft.AspNetCore.Mvc;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Payment links on Diraco Pay: a payer opens the link on Diraco Diro, the checkout (<c>{DIRO_URL}/l/{code}</c>), and pays a business. Only the Pay and Diro sites'
/// server calls these, with the shared key. The payer sees the business's display name and the link, never its account.
/// Card and Wero go to Mollie's or Stripe's hosted page when one is on, so no card or bank details pass through DIRACO.
/// </summary>
public partial class DiracoPayController
{
    [HttpGet("links/{code}")]
    [TypeFilter(typeof(CmsExceptionFilter))]
    public async Task<IActionResult> Link(string code, [FromServices] BankingService banking, CancellationToken ct)
    {
        if (KeyProblem() is { } problem) return problem;
        return Ok(await banking.PublicLinkAsync(code, ct));
    }

    [HttpPost("links/{code}/pay")]
    [TypeFilter(typeof(CmsExceptionFilter))]
    public async Task<IActionResult> PayLink(string code, [FromBody] BankLinkPayInput input, [FromServices] BankingService banking, CancellationToken ct)
    {
        if (KeyProblem() is { } problem) return problem;
        return StatusCode(StatusCodes.Status201Created, await banking.PayLinkAsync(code, input, ct));
    }

    /// <summary>
    /// Where a payer stands after coming back from Mollie or Stripe to Diro (<c>{DIRO_URL}/l/{code}/done</c>): paid with the
    /// receipt, pending, or failed. Asked with the payment's key, which only that payer's browser holds.
    /// </summary>
    [HttpGet("links/{code}/payments/{key}")]
    [TypeFilter(typeof(CmsExceptionFilter))]
    public async Task<IActionResult> LinkPaymentStatus(string code, string key, [FromServices] BankingService banking, CancellationToken ct)
    {
        if (KeyProblem() is { } problem) return problem;
        return Ok(await banking.LinkPaymentStatusAsync(code, key, ct));
    }

    /// <summary>
    /// Mollie's webhook: a form post with only <c>id</c>. No key: the status is read back from Mollie with DIRACO's own
    /// key, so nothing in the call itself is trusted. 404 when Mollie isn't switched on.
    /// </summary>
    [HttpPost("webhooks/mollie")]
    [TypeFilter(typeof(CmsExceptionFilter))]
    [RequestSizeLimit(16 * 1024)]
    public async Task<IActionResult> MollieWebhook([FromForm] string? id, [FromServices] BankingService banking, CancellationToken ct)
    {
        var outcome = await banking.HandleMollieWebhookAsync(id, ct);
        return Ok(new { received = true, outcome });
    }

    /// <summary>Stripe's webhook: the body must carry a recent <c>Stripe-Signature</c> made with the endpoint secret.</summary>
    [HttpPost("webhooks/stripe")]
    [TypeFilter(typeof(CmsExceptionFilter))]
    [RequestSizeLimit(512 * 1024)]
    public async Task<IActionResult> StripeWebhook([FromServices] BankingService banking, CancellationToken ct)
    {
        using var buffer = new MemoryStream();
        await Request.Body.CopyToAsync(buffer, ct);
        var outcome = await banking.HandleStripeWebhookAsync(buffer.ToArray(), Request.Headers[StripeWebhooks.SignatureHeader].FirstOrDefault(), ct);
        return Ok(new { received = true, outcome });
    }

    /// <summary>
    /// Webhooks from the self-hosted Hyperswitch switch. Hyperswitch calls this directly, so there is no Pay site key: the
    /// body must carry Hyperswitch's HMAC-SHA512 signature. 404 when Hyperswitch isn't switched on.
    /// </summary>
    [HttpPost("webhooks/hyperswitch")]
    [TypeFilter(typeof(CmsExceptionFilter))]
    [RequestSizeLimit(256 * 1024)]
    public async Task<IActionResult> HyperswitchWebhook([FromServices] BankingService banking, CancellationToken ct)
    {
        using var buffer = new MemoryStream();
        await Request.Body.CopyToAsync(buffer, ct);
        var outcome = await banking.HandleHyperswitchWebhookAsync(buffer.ToArray(), Request.Headers[HyperswitchWebhooks.SignatureHeader].FirstOrDefault(), ct);
        return Ok(new { received = true, outcome });
    }
}
