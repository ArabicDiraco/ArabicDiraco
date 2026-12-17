using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Account Plan &amp; Fees for a customer: the plans they can choose (prices come from here, never from the app), a quote
/// with every charge before agreeing, choosing or changing the plan, invoices, paying a failed fee and the invoice document.
/// </summary>
[ApiController]
[Route("api/v1/banking/customers/{customer}/billing")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class BillingController : ControllerBase
{
    private readonly BillingService _billing;

    public BillingController(BillingService billing) => _billing = billing;

    [HttpGet]
    public async Task<ActionResult<BillingOverviewDto>> Overview(string customer, CancellationToken ct) => await _billing.OverviewAsync(customer, ct);

    [HttpGet("plans")]
    public async Task<ActionResult<List<BillingPlanDto>>> Plans(string customer, CancellationToken ct) => await _billing.PlansAsync(customer, ct);

    [HttpGet("quote")]
    public async Task<ActionResult<BillingQuoteDto>> Quote(string customer, [FromQuery] string plan, CancellationToken ct) => await _billing.QuoteAsync(customer, plan, ct);

    [HttpPost("subscription")]
    public async Task<ActionResult<BillingOverviewDto>> Subscribe(string customer, [FromBody] BillingChooseInput input, CancellationToken ct) =>
        await _billing.SubscribeAsync(customer, input, ct);

    [HttpPost("subscription/change")]
    public async Task<ActionResult<BillingOverviewDto>> Change(string customer, [FromBody] BillingChooseInput input, CancellationToken ct) =>
        await _billing.ChangeAsync(customer, input, ct);

    [HttpDelete("subscription/change")]
    public async Task<ActionResult<BillingOverviewDto>> CancelChange(string customer, CancellationToken ct) => await _billing.CancelChangeAsync(customer, ct);

    [HttpPost("invoices/{id:guid}/pay")]
    public async Task<ActionResult<BillingInvoiceDto>> Pay(string customer, Guid id, CancellationToken ct) => await _billing.PayInvoiceAsync(customer, id, ct);

    [HttpGet("invoices/{id:guid}/document")]
    [Produces("text/html")]
    public async Task<IActionResult> Document(string customer, Guid id, CancellationToken ct) =>
        Content(await _billing.InvoiceDocumentAsync(customer, id, ct), "text/html", Encoding.UTF8);
}

/// <summary>Subscription &amp; Billing Management (staff, resource <c>banking.billing</c>).</summary>
[ApiController]
[Route("api/v1/banking/ops/billing")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class BillingOpsController : ControllerBase
{
    private readonly BillingOpsService _ops;

    public BillingOpsController(BillingOpsService ops) => _ops = ops;

    [HttpGet("summary")]
    public async Task<ActionResult<BillingSummaryDto>> Summary(CancellationToken ct) => await _ops.SummaryAsync(ct);

    [HttpGet("plans")]
    public async Task<ActionResult<List<BillingPlanDto>>> Plans(CancellationToken ct) => await _ops.PlansAsync(ct);

    [HttpPost("plans")]
    public async Task<ActionResult<BillingPlanDto>> CreatePlan([FromBody] BillingPlanInput input, CancellationToken ct) => await _ops.SavePlanAsync(null, input, ct);

    [HttpPut("plans/{id:guid}")]
    public async Task<ActionResult<BillingPlanDto>> SavePlan(Guid id, [FromBody] BillingPlanInput input, CancellationToken ct) => await _ops.SavePlanAsync(id, input, ct);

    [HttpGet("plans/{id:guid}/history")]
    public async Task<ActionResult<List<object>>> History(Guid id, CancellationToken ct) => await _ops.PricingHistoryAsync(id, ct);

    [HttpGet("policy")]
    public async Task<ActionResult<BillingPolicyDto>> Policy(CancellationToken ct) => await _ops.PolicyAsync(ct);

    [HttpPut("policy")]
    public async Task<ActionResult<BillingPolicyDto>> SavePolicy([FromBody] BillingPolicyInput input, CancellationToken ct) => await _ops.SavePolicyAsync(input, ct);

    [HttpGet("invoices")]
    public async Task<ActionResult<List<BillingInvoiceDto>>> Invoices([FromQuery] string? status, [FromQuery] string? customer, [FromQuery] string? period, CancellationToken ct) =>
        await _ops.InvoicesAsync(status, customer, period, ct);

    [HttpGet("invoices/export")]
    public async Task<IActionResult> Export([FromQuery] string? status, [FromQuery] string? customer, [FromQuery] string? period, CancellationToken ct) =>
        File(Encoding.UTF8.GetBytes(await _ops.ExportAsync(status, customer, period, ct)), "text/csv", "billing-invoices.csv");

    [HttpPost("invoices/{id:guid}/waive")]
    public async Task<ActionResult<BillingInvoiceDto>> Waive(Guid id, [FromBody] BillingReasonInput input, CancellationToken ct) => await _ops.WaiveInvoiceAsync(id, input, ct);

    [HttpGet("waivers")]
    public async Task<ActionResult<List<BillingWaiverDto>>> Waivers([FromQuery] string? customer, CancellationToken ct) => await _ops.WaiversAsync(customer, ct);

    [HttpPost("customers/{customer}/waivers")]
    public async Task<ActionResult<BillingWaiverDto>> AddWaiver(string customer, [FromBody] BillingWaiverInput input, CancellationToken ct) =>
        await _ops.AddWaiverAsync(customer, input, ct);

    [HttpDelete("waivers/{id:guid}")]
    public async Task<IActionResult> EndWaiver(Guid id, CancellationToken ct)
    {
        await _ops.EndWaiverAsync(id, ct);
        return NoContent();
    }

    [HttpGet("reviews")]
    public async Task<ActionResult<List<object>>> Reviews(CancellationToken ct) => await _ops.ReviewsAsync(ct);

    [HttpPost("subscriptions/{id:guid}/approve")]
    public async Task<ActionResult<BillingSubscriptionDto>> Approve(Guid id, [FromBody] BillingApproveInput input, CancellationToken ct) => await _ops.ApproveAsync(id, input, ct);

    [HttpPost("run")]
    public async Task<ActionResult<BillingRunDto>> Run(CancellationToken ct) => await _ops.RunAsync(ct);
}
