using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Customer banking (sandbox). A signed-in user works with the customers they are a member of; what they may do
/// follows their member role. Amounts are decimal text in the currency's decimals. Payments need an idempotency key
/// (body field or <c>Idempotency-Key</c> header).
/// </summary>
[ApiController]
[Route("api/v1/banking")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class BankingController : ControllerBase
{
    private readonly BankingService _banking;

    public BankingController(BankingService banking) => _banking = banking;

    [HttpGet("sandbox")]
    public ActionResult<BankSandboxNoticeDto> SandboxNotice() => _banking.Sandbox();

    [HttpGet("customers")]
    public async Task<ActionResult<List<BankMembershipDto>>> Memberships(CancellationToken ct) => await _banking.MembershipsAsync(ct);

    [HttpPost("customers")]
    public async Task<ActionResult<BankCustomerDto>> Register([FromBody] BankRegisterInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _banking.RegisterAsync(input, ct));

    [HttpGet("customers/{customer}")]
    public async Task<ActionResult<BankCustomerDto>> Profile(string customer, CancellationToken ct) => await _banking.ProfileAsync(customer, ct);

    [HttpPatch("customers/{customer}")]
    public async Task<ActionResult<BankCustomerDto>> UpdateProfile(string customer, [FromBody] BankProfileInput input, CancellationToken ct) =>
        await _banking.UpdateProfileAsync(customer, input, ct);

    [HttpGet("customers/{customer}/overview")]
    public async Task<ActionResult<BankOverviewDto>> Overview(string customer, CancellationToken ct) => await _banking.OverviewAsync(customer, ct);

    [HttpGet("customers/{customer}/accounts")]
    public async Task<ActionResult<List<BankAccountDto>>> Accounts(string customer, CancellationToken ct) => await _banking.ListAccountsAsync(customer, ct);

    [HttpPost("customers/{customer}/accounts")]
    public async Task<ActionResult<BankAccountDto>> OpenAccount(string customer, [FromBody] BankOpenAccountInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _banking.OpenAccountAsync(customer, input, ct));

    [HttpGet("customers/{customer}/activity")]
    public async Task<ActionResult<BankPage<BankActivityDto>>> Activity(string customer, [FromQuery] Guid? accountId, [FromQuery] string? from,
        [FromQuery] string? to, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default) =>
        await _banking.ActivityAsync(customer, accountId, from, to, page, pageSize, ct);

    [HttpGet("customers/{customer}/accounts/{accountId:guid}/statement")]
    public async Task<IActionResult> Statement(string customer, Guid accountId, [FromQuery] string? from, [FromQuery] string? to,
        [FromQuery] string? format, CancellationToken ct)
    {
        var statement = await _banking.StatementAsync(customer, accountId, from, to, ct);
        if (string.Equals(format, "csv", StringComparison.OrdinalIgnoreCase))
            return File(Encoding.UTF8.GetBytes(BankingService.StatementCsv(statement)), "text/csv",
                $"statement-{statement.Account.Number}-{statement.From}-{statement.To}.csv");
        return Ok(statement);
    }

    /// <summary>How to receive on an account: the account number, or the crypto receive addresses per network.</summary>
    [HttpGet("customers/{customer}/accounts/{accountId:guid}/receive")]
    public async Task<ActionResult<BankReceiveDto>> Receive(string customer, Guid accountId, CancellationToken ct) =>
        await _banking.ReceiveAsync(customer, accountId, ct);

    /// <summary>Sandbox: simulates an incoming crypto deposit on a crypto account.</summary>
    [HttpPost("customers/{customer}/accounts/{accountId:guid}/simulate-deposit")]
    public async Task<ActionResult<BankActivityDto>> SimulateDeposit(string customer, Guid accountId, [FromBody] BankCryptoDepositInput input, CancellationToken ct) =>
        await _banking.SimulateCryptoDepositAsync(customer, accountId, input, ct);

    [HttpGet("customers/{customer}/members")]
    public async Task<ActionResult<List<BankMemberDto>>> Members(string customer, CancellationToken ct) => await _banking.MembersAsync(customer, ct);

    [HttpPost("customers/{customer}/members")]
    public async Task<ActionResult<BankMemberDto>> AddMember(string customer, [FromBody] BankMemberInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _banking.AddMemberAsync(customer, input, ct));

    [HttpPatch("customers/{customer}/members/{id:guid}")]
    public async Task<ActionResult<BankMemberDto>> UpdateMember(string customer, Guid id, [FromBody] BankMemberInput input, CancellationToken ct) =>
        await _banking.UpdateMemberAsync(customer, id, input, ct);

    [HttpDelete("customers/{customer}/members/{id:guid}")]
    public async Task<IActionResult> RemoveMember(string customer, Guid id, CancellationToken ct)
    {
        await _banking.RemoveMemberAsync(customer, id, ct);
        return NoContent();
    }

    [HttpGet("customers/{customer}/beneficiaries")]
    public async Task<ActionResult<List<BankBeneficiaryDto>>> Beneficiaries(string customer, CancellationToken ct) => await _banking.BeneficiariesAsync(customer, ct);

    [HttpPost("customers/{customer}/beneficiaries")]
    public async Task<ActionResult<BankBeneficiaryDto>> AddBeneficiary(string customer, [FromBody] BankBeneficiaryInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _banking.AddBeneficiaryAsync(customer, input, ct));

    [HttpDelete("customers/{customer}/beneficiaries/{id:guid}")]
    public async Task<IActionResult> RemoveBeneficiary(string customer, Guid id, CancellationToken ct)
    {
        await _banking.RemoveBeneficiaryAsync(customer, id, ct);
        return NoContent();
    }

    [HttpPost("customers/{customer}/quotes")]
    public async Task<ActionResult<BankQuoteDto>> Quote(string customer, [FromBody] BankQuoteInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _banking.QuoteAsync(customer, input, ct));

    [HttpGet("customers/{customer}/transfers")]
    public async Task<ActionResult<BankPage<BankTransferDto>>> Transfers(string customer, [FromQuery] string? status, [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25, CancellationToken ct = default) => await _banking.TransfersAsync(customer, status, page, pageSize, ct);

    [HttpPost("customers/{customer}/transfers")]
    public async Task<ActionResult<BankTransferDto>> CreateTransfer(string customer, [FromBody] BankTransferInput input,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey, CancellationToken ct)
    {
        input.IdempotencyKey ??= idempotencyKey;
        return StatusCode(StatusCodes.Status201Created, await _banking.CreateTransferAsync(customer, input, ct));
    }

    [HttpGet("customers/{customer}/transfers/{id:guid}")]
    public async Task<ActionResult<BankTransferDto>> Transfer(string customer, Guid id, CancellationToken ct) => await _banking.TransferAsync(customer, id, ct);

    [HttpPost("customers/{customer}/transfers/{id:guid}/approve")]
    public async Task<ActionResult<BankTransferDto>> Approve(string customer, Guid id, [FromBody] BankDecisionInput input, CancellationToken ct) =>
        await _banking.ApproveTransferAsync(customer, id, input, ct);

    [HttpPost("customers/{customer}/transfers/{id:guid}/reject")]
    public async Task<ActionResult<BankTransferDto>> Reject(string customer, Guid id, [FromBody] BankDecisionInput input, CancellationToken ct) =>
        await _banking.RejectTransferAsync(customer, id, input, ct);

    [HttpPost("customers/{customer}/transfers/{id:guid}/cancel")]
    public async Task<ActionResult<BankTransferDto>> Cancel(string customer, Guid id, CancellationToken ct) => await _banking.CancelTransferAsync(customer, id, ct);

    [HttpGet("customers/{customer}/cards")]
    public async Task<ActionResult<List<BankCardDto>>> Cards(string customer, CancellationToken ct) => await _banking.CardsAsync(customer, ct);

    [HttpPost("customers/{customer}/cards")]
    public async Task<ActionResult<BankCardDto>> RequestCard(string customer, [FromBody] BankCardInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _banking.RequestCardAsync(customer, input, ct));

    /// <summary>freeze, unfreeze, activate or cancel.</summary>
    [HttpPost("customers/{customer}/cards/{id:guid}/{change:regex(^(freeze|unfreeze|activate|cancel)$)}")]
    public async Task<ActionResult<BankCardDto>> CardAction(string customer, Guid id, string change, CancellationToken ct) =>
        await _banking.CardActionAsync(customer, id, change, ct);

    [HttpPatch("customers/{customer}/cards/{id:guid}")]
    public async Task<ActionResult<BankCardDto>> CardLimits(string customer, Guid id, [FromBody] BankCardLimitsInput input, CancellationToken ct) =>
        await _banking.CardLimitsAsync(customer, id, input, ct);

    /// <summary>Sandbox: simulates an online card payment (authorisation and hold).</summary>
    [HttpPost("customers/{customer}/cards/{id:guid}/simulate-payment")]
    public async Task<ActionResult<BankCardAuthorizationDto>> SimulatePayment(string customer, Guid id, [FromBody] BankCardAuthorizationInput input,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey, CancellationToken ct)
    {
        input.IdempotencyKey ??= idempotencyKey;
        return await _banking.SimulateCardPaymentAsync(customer, id, input, ct);
    }

    // Getting paid: payment links and QR codes, and the sales made on them.
    [HttpGet("customers/{customer}/payment-links")]
    public async Task<ActionResult<List<BankPaymentLinkDto>>> PaymentLinks(string customer, CancellationToken ct) =>
        await _banking.PaymentLinksAsync(customer, ct);

    [HttpPost("customers/{customer}/payment-links")]
    public async Task<ActionResult<BankPaymentLinkDto>> CreatePaymentLink(string customer, [FromBody] BankPaymentLinkInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _banking.CreatePaymentLinkAsync(customer, input, ct));

    [HttpPost("customers/{customer}/payment-links/{id:guid}/cancel")]
    public async Task<ActionResult<BankPaymentLinkDto>> CancelPaymentLink(string customer, Guid id, CancellationToken ct) =>
        await _banking.CancelPaymentLinkAsync(customer, id, ct);

    [HttpGet("customers/{customer}/sales")]
    public async Task<ActionResult<BankSalesDto>> Sales(string customer, CancellationToken ct) => await _banking.SalesAsync(customer, ct);

    [HttpGet("customers/{customer}/sales/payments")]
    public async Task<ActionResult<BankPage<BankLinkPaymentDto>>> SalesPayments(string customer, [FromQuery] Guid? linkId, [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25, CancellationToken ct = default) => await _banking.LinkPaymentsAsync(customer, linkId, page, pageSize, ct);

    /// <summary>Refunds a card payment made on a payment link, in full (through Hyperswitch when it processed the payment).</summary>
    [HttpPost("customers/{customer}/sales/payments/{id:guid}/refund")]
    public async Task<ActionResult<BankLinkPaymentDto>> RefundSale(string customer, Guid id, [FromBody] BankLinkRefundInput input, CancellationToken ct) =>
        await _banking.RefundLinkPaymentAsync(customer, id, input, ct);

    [HttpGet("customers/{customer}/notifications")]
    public async Task<ActionResult<List<BankNotificationDto>>> Notifications(string customer, CancellationToken ct) => await _banking.NotificationsAsync(customer, ct);

    [HttpPost("customers/{customer}/notifications/read")]
    public async Task<IActionResult> MarkRead(string customer, CancellationToken ct)
    {
        await _banking.MarkNotificationsReadAsync(customer, ct);
        return NoContent();
    }
}

/// <summary>
/// Banking operations, compliance and support (sandbox), checked by the platform permission engine on the
/// <c>banking.*</c> resources. Reversals run only through the <c>banking.reverse</c> approval operation.
/// </summary>
[ApiController]
[Route("api/v1/banking/ops")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class BankingOpsController : ControllerBase
{
    private readonly BankingOpsService _ops;

    public BankingOpsController(BankingOpsService ops) => _ops = ops;

    [HttpGet("summary")]
    public async Task<ActionResult<BankOpsSummaryDto>> Summary(CancellationToken ct) => await _ops.SummaryAsync(ct);

    [HttpGet("customers")]
    public async Task<ActionResult<BankPage<BankCustomerDto>>> Customers([FromQuery] string? search, [FromQuery] string? status,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default) => await _ops.CustomersAsync(search, status, page, pageSize, ct);

    [HttpGet("customers/{reference}")]
    public async Task<ActionResult<BankOpsCustomerDto>> Customer(string reference, CancellationToken ct) => await _ops.CustomerAsync(reference, ct);

    [HttpPost("customers/{reference}/status")]
    public async Task<ActionResult<BankCustomerDto>> CustomerStatus(string reference, [FromBody] BankCustomerStatusInput input, CancellationToken ct) =>
        await _ops.UpdateCustomerStatusAsync(reference, input, ct);

    [HttpPost("customers/{reference}/rescreen")]
    public async Task<ActionResult<BankCaseDto?>> Rescreen(string reference, CancellationToken ct) => await _ops.RescreenAsync(reference, ct);

    [HttpPost("accounts/{id:guid}/status")]
    public async Task<ActionResult<BankAccountDto>> AccountStatus(Guid id, [FromBody] BankAccountStatusInput input, CancellationToken ct) =>
        await _ops.UpdateAccountStatusAsync(id, input, ct);

    [HttpGet("cases")]
    public async Task<ActionResult<BankPage<BankCaseDto>>> Cases([FromQuery] string? status, [FromQuery] string? type, [FromQuery] int page = 1,
        [FromQuery] int pageSize = 25, CancellationToken ct = default) => await _ops.CasesAsync(status, type, page, pageSize, ct);

    [HttpGet("cases/{id:guid}")]
    public async Task<ActionResult<BankCaseDto>> Case(Guid id, CancellationToken ct) => await _ops.CaseAsync(id, ct);

    [HttpPatch("cases/{id:guid}")]
    public async Task<ActionResult<BankCaseDto>> UpdateCase(Guid id, [FromBody] BankCaseUpdateInput input, CancellationToken ct) => await _ops.UpdateCaseAsync(id, input, ct);

    [HttpPost("cases/{id:guid}/decide")]
    public async Task<ActionResult<BankCaseDto>> DecideCase(Guid id, [FromBody] BankCaseDecisionInput input, CancellationToken ct) => await _ops.DecideCaseAsync(id, input, ct);

    // Security holds: Wireless blocked after a second failed pairing; money out is held until the fraud desk lifts it.

    [HttpGet("security-holds")]
    public async Task<ActionResult<BankPage<WirelessSecurityHoldDto>>> SecurityHolds([FromQuery] string? status, [FromServices] WirelessSecurityService wave,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default) => await wave.HoldsAsync(status, page, pageSize, ct);

    [HttpGet("security-holds/{id:guid}")]
    public async Task<ActionResult<WirelessSecurityHoldDto>> SecurityHold(Guid id, [FromServices] WirelessSecurityService wave, CancellationToken ct) =>
        await wave.HoldAsync(id, ct);

    [HttpPost("security-holds/{id:guid}/contact")]
    public async Task<ActionResult<WirelessSecurityHoldDto>> SecurityHoldContact(Guid id, [FromBody] WirelessSecurityHoldContactInput input,
        [FromServices] WirelessSecurityService wave, CancellationToken ct) => await wave.ContactAsync(id, input, ct);

    [HttpPost("security-holds/{id:guid}/release")]
    public async Task<ActionResult<WirelessSecurityHoldDto>> SecurityHoldRelease(Guid id, [FromBody] WirelessSecurityHoldReleaseInput input,
        [FromServices] WirelessSecurityService wave, CancellationToken ct) => await wave.ReleaseAsync(id, input, ct);

    /// <summary>The full record of a hold as a JSON file, for the fraud desk and, when the law requires it, the authorities.</summary>
    [HttpGet("security-holds/{id:guid}/report")]
    public async Task<IActionResult> SecurityHoldReport(Guid id, [FromServices] WirelessSecurityService wave, CancellationToken ct)
    {
        var (name, content) = await wave.ReportAsync(id, ct);
        Response.Headers.CacheControl = "no-store";
        return File(content, "application/json", name);
    }

    [HttpGet("transfers")]
    public async Task<ActionResult<BankPage<BankTransferDto>>> Transfers([FromQuery] string? status, [FromQuery] int page = 1, [FromQuery] int pageSize = 25,
        CancellationToken ct = default) => await _ops.TransfersAsync(status, page, pageSize, ct);

    [HttpGet("transfers/{id:guid}")]
    public async Task<ActionResult<BankTransferDto>> Transfer(Guid id, CancellationToken ct) => await _ops.TransferAsync(id, ct);

    /// <summary>Sandbox: records what the payment rail reports for an external payment (completed, failed, returned).</summary>
    [HttpPost("transfers/{id:guid}/rail-outcome")]
    public async Task<ActionResult<BankTransferDto>> RailOutcome(Guid id, [FromBody] BankRailOutcomeInput input, CancellationToken ct) =>
        await _ops.RecordRailOutcomeAsync(id, input, ct);

    [HttpPost("card-holds/{id:guid}/capture")]
    public async Task<IActionResult> CaptureCardHold(Guid id, CancellationToken ct)
    {
        await _ops.CaptureCardHoldAsync(id, ct);
        return NoContent();
    }

    [HttpPost("card-holds/{id:guid}/release")]
    public async Task<IActionResult> ReleaseCardHold(Guid id, CancellationToken ct)
    {
        await _ops.ReleaseCardHoldAsync(id, ct);
        return NoContent();
    }

    /// <summary>Sandbox: adds simulated money to a customer account through a ledger transaction.</summary>
    [HttpPost("sandbox/fund")]
    public async Task<ActionResult<BankActivityDto>> Fund([FromBody] BankFundingInput input, [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
        CancellationToken ct)
    {
        input.IdempotencyKey ??= idempotencyKey;
        return StatusCode(StatusCodes.Status201Created, await _ops.FundAsync(input, ct));
    }

    [HttpGet("ledger/system-accounts")]
    public async Task<ActionResult<List<BankAccountDto>>> SystemAccounts(CancellationToken ct) => await _ops.SystemAccountsAsync(ct);

    [HttpGet("ledger/postings")]
    public async Task<ActionResult<BankPage<BankActivityDto>>> Postings([FromQuery] string? account, [FromQuery] int page = 1, [FromQuery] int pageSize = 50,
        CancellationToken ct = default) => await _ops.PostingsAsync(account, page, pageSize, ct);

    [HttpPost("ledger/reconcile")]
    public async Task<ActionResult<BankReconciliationDto>> Reconcile(CancellationToken ct) => await _ops.ReconcileAsync(ct);

    /// <summary>The copy of the ledger in the self-hosted Formance ledger: how far it is, and whether the balances match.</summary>
    [HttpGet("ledger/mirror")]
    public async Task<ActionResult<BankLedgerMirrorStatusDto>> Mirror([FromServices] BankLedgerMirror mirror, CancellationToken ct) => await mirror.StatusAsync(ct);

    /// <summary>Signed events received from the payment switch (Hyperswitch), newest first.</summary>
    [HttpGet("provider-events")]
    public async Task<ActionResult<List<BankProviderEventDto>>> ProviderEvents([FromQuery] string? outcome, CancellationToken ct) =>
        await _ops.ProviderEventsAsync(outcome, ct);
}
