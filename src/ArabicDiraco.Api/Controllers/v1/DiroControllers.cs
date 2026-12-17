using System.Security.Cryptography;
using System.Text;
using ArabicDiraco.Application.Banking;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Diro;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// DIRO's public payments API, for merchants' servers (secret key <c>diro_sk_...</c>) and, for a few read-only calls,
/// their apps (publishable key <c>diro_pk_...</c> plus a payment's client secret). Served at
/// <c>/api/v1/diro</c>, and at <c>https://api.diro.com/v1</c> behind the proxy. The key decides the merchant and the
/// mode (test or live); test keys never touch live data. Amounts are integers in minor units (cents).
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/v1/diro")]
[EnableRateLimiting("diro")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class DiroApiController : ControllerBase
{
    private readonly DiroEngine _engine;
    private readonly DiroKeyService _keys;

    public DiroApiController(DiroEngine engine, DiroKeyService keys)
    {
        _engine = engine;
        _keys = keys;
    }

    private string? IdempotencyKey => Request.Headers["Idempotency-Key"].FirstOrDefault();

    private async Task<DiroCaller> CallerAsync(bool secret, CancellationToken ct)
    {
        var header = Request.Headers.Authorization.FirstOrDefault() ?? "";
        var key = header.StartsWith("Bearer ", StringComparison.Ordinal) ? header[7..].Trim() : null;
        var caller = await _keys.AuthenticateAsync(key, ct)
            ?? throw new CmsException(401, "INVALID_API_KEY", "Send a valid DIRO API key: Authorization: Bearer diro_sk_...");
        if (secret && caller.Kind != "secret")
            throw new CmsException(403, "SECRET_KEY_REQUIRED", "This call needs a secret key (diro_sk_...), from a server. Publishable keys can only read a payment with its client secret.");
        return caller;
    }

    /// <summary>Checks the key and says which merchant and mode it belongs to (verifyIntegration in the SDKs).</summary>
    [HttpGet("ping")]
    public async Task<IActionResult> Ping(CancellationToken ct)
    {
        var c = await CallerAsync(false, ct);
        var providers = (await _engine.UsableProvidersAsync(c.Mode, ct)).Select(p => p.Name).ToList();
        return Ok(new { ok = true, mode = c.Mode, keyKind = c.Kind, merchant = new { id = c.Merchant.Reference, name = c.Merchant.DisplayName }, providers, liveApproved = _engine.Options.LiveApproved });
    }

    [HttpPost("payments")]
    public async Task<IActionResult> CreatePayment([FromBody] DiroCreatePaymentInput input, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return StatusCode(StatusCodes.Status201Created, await _engine.CreatePaymentAsync(c.Merchant, c.Mode, input, IdempotencyKey, "api", ct));
    }

    [HttpGet("payments")]
    public async Task<IActionResult> Payments([FromQuery] string? status, [FromQuery] string? search, [FromQuery] DateTime? from, [FromQuery] DateTime? to,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
    {
        var c = await CallerAsync(true, ct);
        return Ok(await _engine.ListAsync(c.Merchant.Id, c.Mode, status, search, from, to, page, pageSize, ct));
    }

    [HttpGet("payments/{id}")]
    public async Task<IActionResult> Payment(string id, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return Ok(await _engine.DtoAsync(await _engine.PaymentAsync(c.Merchant.Id, c.Mode, id, ct), ct));
    }

    /// <summary>Reads the payment back from the provider now and applies what changed (reconcilePayment).</summary>
    [HttpPost("payments/{id}/sync")]
    public async Task<IActionResult> Sync(string id, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        var p = await _engine.PaymentAsync(c.Merchant.Id, c.Mode, id, ct);
        return Ok(await _engine.DtoAsync(await _engine.SyncAsync(p.Id, "api_sync", ct), ct));
    }

    [HttpPost("payments/{id}/refund")]
    public async Task<IActionResult> Refund(string id, [FromBody] DiroRefundInput? input, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return StatusCode(StatusCodes.Status201Created, await _engine.RefundAsync(c.Merchant.Id, c.Mode, id, input ?? new DiroRefundInput(), IdempotencyKey, ct));
    }

    [HttpPost("payments/{id}/cancel")]
    public async Task<IActionResult> Cancel(string id, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return Ok(await _engine.CancelAsync(c.Merchant.Id, c.Mode, id, ct));
    }

    /// <summary>
    /// A payment's status for the payer's app: publishable key plus the payment's client secret in <c>Diro-Client-Secret</c>.
    /// Gives only what the payer may see.
    /// </summary>
    [HttpGet("client/payments/{id}")]
    public async Task<IActionResult> ClientPayment(string id, [FromServices] IApplicationDbContext db, CancellationToken ct)
    {
        var c = await CallerAsync(false, ct);
        var secret = Request.Headers["Diro-Client-Secret"].FirstOrDefault();
        var p = await db.DiroPayments.AsNoTracking().FirstOrDefaultAsync(x => x.PublicId == id && x.MerchantId == c.Merchant.Id && x.Mode == c.Mode, ct);
        if (p is null || string.IsNullOrEmpty(secret) || !DiroIds.SameHash(secret, p.ClientSecretHash)) throw CmsException.NotFound("The payment");
        return Ok(DiroDto.Client(p, c.Merchant.DisplayName));
    }

    [HttpGet("payment-methods")]
    public async Task<IActionResult> Methods([FromQuery] long? amount, [FromQuery] string? currency, CancellationToken ct)
    {
        var c = await CallerAsync(false, ct);
        var cur = (currency ?? "EUR").Trim().ToUpperInvariant();
        if (!DiroMoney.ValidCurrency(cur)) throw CmsException.Invalid("Check the currency.", new { currency = $"Use one of {string.Join(", ", DiroMoney.Currencies)}." });
        return Ok(new { mode = c.Mode, currency = cur, methods = await _engine.MethodsAsync(c.Mode, amount, cur, ct) });
    }

    [HttpPost("payment-links")]
    public async Task<IActionResult> CreateLink([FromBody] DiroPaymentLinkInput input, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return StatusCode(StatusCodes.Status201Created, await requests.CreateAsync(c.Merchant, c.Mode, "link", new DiroPaymentRequestInput(), input, IdempotencyKey, ct));
    }

    [HttpPost("payment-requests")]
    public async Task<IActionResult> CreateRequest([FromBody] DiroPaymentRequestInput input, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return StatusCode(StatusCodes.Status201Created, await requests.CreateAsync(c.Merchant, c.Mode, "request", input, null, IdempotencyKey, ct));
    }

    [HttpGet("payment-requests")]
    public async Task<IActionResult> Requests([FromQuery] string? kind, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return Ok((await requests.ListAsync(c.Merchant.Id, kind, ct)).Where(r => r.Mode == c.Mode));
    }

    [HttpGet("payment-requests/{id}")]
    public async Task<IActionResult> GetRequest(string id, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        var r = await requests.FindAsync(id, ct);
        if (r.RequesterId != c.Merchant.Id || r.Mode != c.Mode) throw CmsException.NotFound("The request");
        return Ok(await requests.DtoAsync(r, ct));
    }

    [HttpPost("webhooks")]
    public async Task<IActionResult> CreateWebhook([FromBody] DiroWebhookEndpointInput input, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return StatusCode(StatusCodes.Status201Created, await hooks.CreateAsync(c.Merchant.Id, c.Mode, input, ct));
    }

    [HttpGet("webhooks")]
    public async Task<IActionResult> Webhooks([FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        return Ok((await hooks.ListAsync(c.Merchant.Id, ct)).Where(e => e.Mode == c.Mode));
    }

    [HttpDelete("webhooks/{id:guid}")]
    public async Task<IActionResult> DeleteWebhook(Guid id, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var c = await CallerAsync(true, ct);
        await hooks.DeleteAsync(c.Merchant.Id, id, ct);
        return NoContent();
    }

    [HttpGet("account/transactions")]
    public async Task<IActionResult> Transactions([FromServices] DiroReportService reports, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
    {
        var c = await CallerAsync(true, ct);
        return Ok(await reports.TransactionsAsync(c.Merchant.Id, c.Mode, page, pageSize, ct));
    }

    /// <summary>
    /// Provider webhooks: Mollie (a form with the payment id, read back from Mollie) and Stripe (signed with the
    /// endpoint secret). Only verified events can change a payment, and only after reading it back from the provider.
    /// </summary>
    [HttpPost("providers/{provider}/webhook")]
    [RequestSizeLimit(512 * 1024)]
    public async Task<IActionResult> ProviderWebhook(string provider, CancellationToken ct)
    {
        if (provider is not (DiroProviders.Mollie or DiroProviders.Stripe)) return NotFound();
        byte[] body;
        if (Request.HasFormContentType)
        {
            // Mollie posts a form; ASP.NET may already have read it, so take it from the parsed form.
            var form = await Request.ReadFormAsync(ct);
            body = Encoding.UTF8.GetBytes(string.Join("&", form.Select(kv => $"{Uri.EscapeDataString(kv.Key)}={Uri.EscapeDataString(kv.Value.ToString())}")));
        }
        else
        {
            // Stripe signs the exact bytes it sent.
            using var buffer = new MemoryStream();
            await Request.Body.CopyToAsync(buffer, ct);
            body = buffer.ToArray();
        }
        var headers = Request.Headers.ToDictionary(h => h.Key.ToLowerInvariant(), h => h.Value.ToString());
        var outcome = await _engine.HandleProviderWebhookAsync(provider, headers, body, ct);
        return Ok(new { received = true, outcome });
    }
}

/// <summary>
/// For Diro, the hosted checkout (diro.com): the payer's return page <c>/p/{id}</c> and the page that pays a request or
/// link <c>/r/{id}</c>. Only Diro's server calls these, with the Diraco Pay service key; the payer never holds a key.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/v1/diro/checkout")]
[EnableRateLimiting("diro")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class DiroCheckoutController : ControllerBase
{
    private readonly DiroEngine _engine;
    private readonly IApplicationDbContext _db;
    private readonly IConfiguration _config;

    public DiroCheckoutController(DiroEngine engine, IApplicationDbContext db, IConfiguration config)
    {
        _engine = engine;
        _db = db;
        _config = config;
    }

    private void RequireServiceKey()
    {
        var expected = _config["DiracoPay:ServiceKey"];
        if (string.IsNullOrEmpty(expected) || expected.Length < 32) throw new CmsException(503, "NOT_CONFIGURED", "Diraco Pay is not configured on this API.");
        var given = Request.Headers[DiracoPayController.KeyHeader].FirstOrDefault() ?? "";
        if (!CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(expected)), SHA256.HashData(Encoding.UTF8.GetBytes(given))))
            throw new CmsException(401, "INVALID_KEY", "Invalid Diraco Pay key.");
    }

    /// <summary>
    /// Where a payer stands after the provider's page. A payment still open is read back from the provider first (at
    /// most every few seconds), so the page shows the provider's answer, never a guess.
    /// </summary>
    [HttpGet("payments/{id}")]
    public async Task<IActionResult> Payment(string id, CancellationToken ct)
    {
        RequireServiceKey();
        var p = await _db.DiroPayments.AsNoTracking().FirstOrDefaultAsync(x => x.PublicId == id, ct) ?? throw CmsException.NotFound("The payment");
        if (DiroPaymentStatuses.IsOpen(p.Status) && p.UpdatedAtUtc < DateTime.UtcNow.AddSeconds(-4) && p.ProviderPaymentId is not null)
        {
            try { p = await _engine.SyncAsync(p.Id, "checkout_return", ct); }
            catch (Exception e) when (e is ProviderException or HttpRequestException or CmsException) { }
        }
        var merchant = await _db.BankCustomers.AsNoTracking().Where(c => c.Id == p.MerchantId).Select(c => c.DisplayName).FirstAsync(ct);
        return Ok(DiroDto.Client(p, merchant));
    }

    [HttpGet("requests/{id}")]
    public async Task<IActionResult> GetRequest(string id, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        RequireServiceKey();
        return await RequestView(await requests.FindAsync(id, ct), requests, ct);
    }

    /// <summary>A personal pay link (diro.../t/{token}): the account's reusable open-amount link, as the payer sees it.</summary>
    [HttpGet("pay-links/{token}")]
    public async Task<IActionResult> GetPayLink(string token, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        RequireServiceKey();
        return await RequestView(await requests.FindByPayTokenAsync(token, ct), requests, ct);
    }

    private async Task<IActionResult> RequestView(DiroPaymentRequest r, DiroRequestService requests, CancellationToken ct)
    {
        var dto = await requests.DtoAsync(r, ct);
        var methods = dto.Status == "open"
            ? await _engine.MethodsAsync(r.Mode, r.OpenAmount ? null : r.AmountMinor, r.Currency, ct)
            : new List<DiroMethodDto>();
        // The payer sees the requester's name, never their account or email.
        return Ok(new { request = dto with { PayerEmail = null }, methods, sandbox = r.Mode == DiroModes.Test });
    }

    public sealed record PayInput(string? Method, long? Amount, string? Email, string? Payer, string? IdempotencyKey);

    [HttpPost("requests/{id}/pay")]
    public async Task<IActionResult> Pay(string id, [FromBody] PayInput input, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        RequireServiceKey();
        var key = input.IdempotencyKey ?? Request.Headers["Idempotency-Key"].FirstOrDefault() ?? "";
        var email = string.IsNullOrWhiteSpace(input.Email) ? null : input.Email.Trim();
        if (email is not null && (email.Length > 254 || !email.Contains('@'))) throw CmsException.Invalid("Check the payment.", new { email = "Enter a valid email address." });
        var p = await requests.PayAsync(id, input.Method, input.Amount, email, input.Payer, key, null, ct);
        return StatusCode(StatusCodes.Status201Created, new { id = p.Id, status = p.Status, checkoutUrl = p.CheckoutUrl, provider = p.Provider, failure = p.FailureMessage });
    }
}

/// <summary>
/// The signed-in side: a DIRO account holder or merchant (a banking customer the user is a member of) works with their
/// payments, refunds, links, requests, keys, webhooks and reports. Used by the Diraco Pay site's dashboard. The mode
/// (test or live) is a query parameter; live is refused until DIRO is approved for live payments.
/// </summary>
[ApiController]
[Authorize]
[Route("api/v1/diro/accounts/{customer}")]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class DiroAccountController : ControllerBase
{
    private static readonly string[] Readers = { "owner", "admin", "approver", "initiator", "viewer" };
    private static readonly string[] Initiators = { "owner", "admin", "approver", "initiator" };
    private static readonly string[] Approvers = { "owner", "admin", "approver" };
    private static readonly string[] Admins = { "owner", "admin" };

    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly DiroEngine _engine;

    public DiroAccountController(IApplicationDbContext db, CmsAccessService access, DiroEngine engine)
    {
        _db = db;
        _access = access;
        _engine = engine;
    }

    private async Task<(BankCustomer Customer, string Role, Guid UserId)> MemberAsync(string reference, string[] roles, CancellationToken ct)
    {
        var userId = _access.RequireUserId();
        var customer = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Reference == reference, ct) ?? throw CmsException.NotFound("The account");
        var role = await _db.BankCustomerMembers.AsNoTracking().Where(m => m.CustomerId == customer.Id && m.UserId == userId && m.Status == "active")
            .Select(m => m.Role).FirstOrDefaultAsync(ct) ?? throw CmsException.NotFound("The account");
        if (!roles.Contains(role)) throw CmsException.Forbidden($"Your role ({role}) can't do this.");
        return (customer, role, userId);
    }

    private string Mode(string? mode)
    {
        var m = (mode ?? DiroModes.Test).Trim().ToLowerInvariant();
        if (m is not (DiroModes.Test or DiroModes.Live)) throw CmsException.Invalid("Use mode test or live.", new { mode = "test or live" });
        _engine.RequireMode(m);
        return m;
    }

    private string? IdempotencyKey => Request.Headers["Idempotency-Key"].FirstOrDefault();

    [HttpGet("overview")]
    public async Task<IActionResult> Overview(string customer, [FromQuery] string? mode, [FromServices] DiroReportService reports, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        return Ok(await reports.OverviewAsync(c.Id, Mode(mode), ct));
    }

    [HttpGet("payments")]
    public async Task<IActionResult> Payments(string customer, [FromQuery] string? mode, [FromQuery] string? status, [FromQuery] string? search,
        [FromQuery] DateTime? from, [FromQuery] DateTime? to, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        return Ok(await _engine.ListAsync(c.Id, Mode(mode), status, search, from, to, page, pageSize, ct));
    }

    [HttpGet("payments/{id}")]
    public async Task<IActionResult> Payment(string customer, string id, [FromQuery] string? mode, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        return Ok(await _engine.DtoAsync(await _engine.PaymentAsync(c.Id, Mode(mode), id, ct), ct));
    }

    [HttpPost("payments/{id}/refund")]
    public async Task<IActionResult> Refund(string customer, string id, [FromQuery] string? mode, [FromBody] DiroRefundInput? input, CancellationToken ct)
    {
        var (c, _, userId) = await MemberAsync(customer, Approvers, ct);
        await WirelessSecurityHolds.RequireNoneAsync(_db, userId, ct);
        return StatusCode(StatusCodes.Status201Created, await _engine.RefundAsync(c.Id, Mode(mode), id, input ?? new DiroRefundInput(), IdempotencyKey, ct));
    }

    [HttpPost("payments/{id}/cancel")]
    public async Task<IActionResult> Cancel(string customer, string id, [FromQuery] string? mode, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Initiators, ct);
        return Ok(await _engine.CancelAsync(c.Id, Mode(mode), id, ct));
    }

    [HttpGet("payments.csv")]
    public async Task<IActionResult> Csv(string customer, [FromQuery] string? mode, [FromQuery] DateTime? from, [FromQuery] DateTime? to,
        [FromServices] DiroReportService reports, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        var m = Mode(mode);
        return File(Encoding.UTF8.GetBytes(await reports.CsvAsync(c.Id, m, from, to, ct)), "text/csv", $"diro-payments-{m}-{DateTime.UtcNow:yyyyMMdd}.csv");
    }

    [HttpGet("transactions")]
    public async Task<IActionResult> Transactions(string customer, [FromQuery] string? mode, [FromServices] DiroReportService reports,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        return Ok(await reports.TransactionsAsync(c.Id, Mode(mode), page, pageSize, ct));
    }

    [HttpGet("customers")]
    public async Task<IActionResult> Customers(string customer, [FromQuery] string? mode, [FromServices] DiroReportService reports, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        return Ok(await reports.CustomersAsync(c.Id, Mode(mode), ct));
    }

    [HttpGet("settlements")]
    public async Task<IActionResult> Settlements(string customer, [FromServices] DiroReportService reports, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        return Ok(await reports.SettlementsAsync(c.Id, ct));
    }

    [HttpGet("payment-methods")]
    public async Task<IActionResult> Methods(string customer, [FromQuery] string? mode, [FromQuery] long? amount, [FromQuery] string? currency, CancellationToken ct)
    {
        await MemberAsync(customer, Readers, ct);
        var cur = (currency ?? "EUR").Trim().ToUpperInvariant();
        if (!DiroMoney.ValidCurrency(cur)) throw CmsException.Invalid("Check the currency.", new { currency = "Not supported." });
        return Ok(await _engine.MethodsAsync(Mode(mode), amount, cur, ct));
    }

    // ---------------------------------------------------------------- Links, requests, sending money

    /// <summary>The account's personal pay link (diro.../t/{token}), or null when it has none.</summary>
    [HttpGet("pay-link")]
    public async Task<IActionResult> PayLink(string customer, [FromQuery] string? mode, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        return Ok(new { payLink = await requests.PayLinkAsync(c.Id, Mode(mode), ct) });
    }

    /// <summary>Makes the personal pay link, or gives it a new secret token (the old address stops working). Owners and admins only.</summary>
    [HttpPost("pay-link")]
    public async Task<IActionResult> NewPayLink(string customer, [FromQuery] string? mode, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        return Ok(await requests.NewPayLinkAsync(c, Mode(mode), ct));
    }

    [HttpGet("requests")]
    public async Task<IActionResult> Requests(string customer, [FromQuery] string? kind, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Readers, ct);
        return Ok(await requests.ListAsync(c.Id, kind, ct));
    }

    [HttpPost("links")]
    public async Task<IActionResult> CreateLink(string customer, [FromQuery] string? mode, [FromBody] DiroPaymentLinkInput input, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Initiators, ct);
        return StatusCode(StatusCodes.Status201Created, await requests.CreateAsync(c, Mode(mode), "link", new DiroPaymentRequestInput(), input, IdempotencyKey, ct));
    }

    [HttpPost("requests")]
    public async Task<IActionResult> CreateRequest(string customer, [FromQuery] string? mode, [FromBody] DiroPaymentRequestInput input, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Initiators, ct);
        return StatusCode(StatusCodes.Status201Created, await requests.CreateAsync(c, Mode(mode), "request", input, null, IdempotencyKey, ct));
    }

    [HttpPost("requests/{id}/cancel")]
    public async Task<IActionResult> CancelRequest(string customer, string id, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Initiators, ct);
        return Ok(await requests.SetStatusAsync(c.Id, id, "cancelled", ct));
    }

    [HttpPost("requests/{id}/decline")]
    public async Task<IActionResult> DeclineRequest(string customer, string id, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Initiators, ct);
        return Ok(await requests.SetStatusAsync(c.Id, id, "declined", ct));
    }

    /// <summary>Pays a request addressed to this account: starts the provider payment and returns where to pay.</summary>
    [HttpPost("requests/{id}/pay")]
    public async Task<IActionResult> PayRequest(string customer, string id, [FromBody] DiroCheckoutController.PayInput input, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, userId) = await MemberAsync(customer, Initiators, ct);
        await WirelessSecurityHolds.RequireNoneAsync(_db, userId, ct);
        var key = input.IdempotencyKey ?? IdempotencyKey ?? "";
        return StatusCode(StatusCodes.Status201Created, await requests.PayAsync(id, input.Method, input.Amount, c.Email, null, key, c.Id, ct));
    }

    public sealed record SendInput(string? To, long Amount, string? Currency, string? Description, string? Method);

    /// <summary>
    /// Sends money to another DIRO account: the sender pays through a provider and the provider owes it to the recipient.
    /// Returns where the sender completes the payment. It is not taken from a DIRO balance: DIRO holds none.
    /// </summary>
    [HttpPost("send")]
    public async Task<IActionResult> Send(string customer, [FromQuery] string? mode, [FromBody] SendInput input, [FromServices] DiroRequestService requests, CancellationToken ct)
    {
        var (c, _, userId) = await MemberAsync(customer, Initiators, ct);
        await WirelessSecurityHolds.RequireNoneAsync(_db, userId, ct);
        return StatusCode(StatusCodes.Status201Created, await requests.SendAsync(c, Mode(mode), input.To ?? "", input.Amount, (input.Currency ?? "EUR").ToUpperInvariant(),
            input.Description, input.Method, IdempotencyKey ?? "", ct));
    }

    // ---------------------------------------------------------------- Developers: keys and webhooks

    [HttpGet("api-keys")]
    public async Task<IActionResult> Keys(string customer, [FromServices] DiroKeyService keys, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        return Ok(await keys.ListAsync(c.Id, ct));
    }

    [HttpPost("api-keys")]
    public async Task<IActionResult> CreateKey(string customer, [FromBody] DiroApiKeyInput input, [FromServices] DiroKeyService keys, CancellationToken ct)
    {
        var (c, _, user) = await MemberAsync(customer, Admins, ct);
        if ((input.Mode ?? DiroModes.Test) == DiroModes.Live) _engine.RequireMode(DiroModes.Live);
        return StatusCode(StatusCodes.Status201Created, await keys.CreateAsync(c.Id, user, input, ct));
    }

    [HttpPost("api-keys/{id:guid}/rotate")]
    public async Task<IActionResult> RotateKey(string customer, Guid id, [FromQuery] int graceHours, [FromServices] DiroKeyService keys, CancellationToken ct)
    {
        var (c, _, user) = await MemberAsync(customer, Admins, ct);
        return StatusCode(StatusCodes.Status201Created, await keys.RotateAsync(c.Id, user, id, graceHours, ct));
    }

    [HttpDelete("api-keys/{id:guid}")]
    public async Task<IActionResult> RevokeKey(string customer, Guid id, [FromServices] DiroKeyService keys, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        await keys.RevokeAsync(c.Id, id, ct);
        return NoContent();
    }

    [HttpGet("webhooks")]
    public async Task<IActionResult> Webhooks(string customer, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        return Ok(await hooks.ListAsync(c.Id, ct));
    }

    [HttpPost("webhooks")]
    public async Task<IActionResult> CreateWebhook(string customer, [FromQuery] string? mode, [FromBody] DiroWebhookEndpointInput input, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        return StatusCode(StatusCodes.Status201Created, await hooks.CreateAsync(c.Id, Mode(mode), input, ct));
    }

    [HttpDelete("webhooks/{id:guid}")]
    public async Task<IActionResult> DeleteWebhook(string customer, Guid id, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        await hooks.DeleteAsync(c.Id, id, ct);
        return NoContent();
    }

    [HttpPost("webhooks/{id:guid}/rotate-secret")]
    public async Task<IActionResult> RotateWebhookSecret(string customer, Guid id, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        return Ok(await hooks.RotateSecretAsync(c.Id, id, ct));
    }

    [HttpPost("webhooks/{id:guid}/test")]
    public async Task<IActionResult> TestWebhook(string customer, Guid id, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        await hooks.SendTestAsync(c.Id, id, ct);
        return Accepted();
    }

    [HttpGet("webhook-deliveries")]
    public async Task<IActionResult> Deliveries(string customer, [FromQuery] string? status, [FromServices] DiroWebhookService hooks,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        return Ok(await hooks.DeliveriesAsync(c.Id, status, page, pageSize, ct));
    }

    [HttpPost("webhook-deliveries/{id:guid}/retry")]
    public async Task<IActionResult> RetryDelivery(string customer, Guid id, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        var (c, _, _) = await MemberAsync(customer, Admins, ct);
        await hooks.RetryAsync(c.Id, id, ct);
        return Accepted();
    }
}

/// <summary>
/// DIRO operations for staff with the banking payments permission (CMS roles). Changes that move or switch something
/// need a second factor: a current TOTP code in <c>X-Diro-Mfa-Code</c>, each code usable once.
/// </summary>
[ApiController]
[Authorize]
[Route("api/v1/diro/admin")]
[EnableRateLimiting("admin")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class DiroAdminController : ControllerBase
{
    private readonly DiroAdminService _admin;

    public DiroAdminController(DiroAdminService admin) => _admin = admin;

    private string? Mfa => Request.Headers["X-Diro-Mfa-Code"].FirstOrDefault();

    [HttpGet("overview")]
    public async Task<IActionResult> Overview(CancellationToken ct) => Ok(await _admin.OverviewAsync(ct));

    [HttpGet("health")]
    public async Task<IActionResult> Health(CancellationToken ct) => Ok(await _admin.HealthAsync(ct));

    [HttpGet("mfa")]
    public async Task<IActionResult> MfaStatus(CancellationToken ct) => Ok(new { enabled = await _admin.MfaOnAsync(ct) });

    [HttpPost("mfa/setup")]
    public async Task<IActionResult> MfaSetup(CancellationToken ct) => Ok(await _admin.StartMfaAsync(ct));

    public sealed record CodeInput(string? Code);

    [HttpPost("mfa/confirm")]
    public async Task<IActionResult> MfaConfirm([FromBody] CodeInput input, CancellationToken ct)
    {
        await _admin.ConfirmMfaAsync(input.Code, ct);
        return NoContent();
    }

    [HttpGet("providers")]
    public async Task<IActionResult> Providers(CancellationToken ct) => Ok(await _admin.ProvidersAsync(ct));

    public sealed record SwitchInput(string Provider, string Mode, string? Method, bool Enabled);

    [HttpPost("providers/switch")]
    public async Task<IActionResult> Switch([FromBody] SwitchInput input, CancellationToken ct)
    {
        await _admin.SwitchAsync(input.Provider, input.Mode, input.Method, input.Enabled, Mfa, ct);
        return Ok(await _admin.ProvidersAsync(ct));
    }

    [HttpGet("payments")]
    public async Task<IActionResult> Payments([FromQuery] string? status, [FromQuery] string? provider, [FromQuery] string? mode, [FromQuery] string? search,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken ct = default) =>
        Ok(await _admin.PaymentsAsync(status, provider, mode, search, page, pageSize, ct));

    [HttpGet("payments/{id}")]
    public async Task<IActionResult> Payment(string id, CancellationToken ct) => Ok(await _admin.PaymentAsync(id, ct));

    [HttpPost("payments/{id}/reconcile")]
    public async Task<IActionResult> Reconcile(string id, CancellationToken ct) => Ok(await _admin.ReconcileAsync(id, ct));

    [HttpGet("disputes")]
    public async Task<IActionResult> Disputes(CancellationToken ct) => Ok(await _admin.DisputesAsync(ct));

    [HttpGet("provider-events")]
    public async Task<IActionResult> ProviderEvents([FromQuery] string? outcome, [FromQuery] int page = 1, CancellationToken ct = default) =>
        Ok(await _admin.ProviderEventsAsync(outcome, page, ct));

    [HttpGet("webhook-deliveries")]
    public async Task<IActionResult> Deliveries([FromQuery] string? status, [FromServices] DiroWebhookService hooks, [FromQuery] int page = 1, [FromQuery] int pageSize = 25,
        CancellationToken ct = default)
    {
        await _admin.RequireReadAsync(ct);
        return Ok(await hooks.DeliveriesAsync(null, status, page, pageSize, ct));
    }

    [HttpPost("webhook-deliveries/{id:guid}/retry")]
    public async Task<IActionResult> RetryDelivery(Guid id, [FromServices] DiroWebhookService hooks, CancellationToken ct)
    {
        await _admin.RequireStepUpAsync(Mfa, ct);
        await hooks.RetryAsync(null, id, ct);
        return Accepted();
    }

    [HttpGet("api-usage")]
    public async Task<IActionResult> ApiUsage(CancellationToken ct) => Ok(await _admin.ApiUsageAsync(ct));

    [HttpGet("audit")]
    public async Task<IActionResult> Audit(CancellationToken ct) => Ok(await _admin.AuditAsync(ct));

    [HttpGet("ledger")]
    public async Task<IActionResult> Ledger(CancellationToken ct) => Ok(await _admin.LedgerAsync(ct));

    [HttpPost("settlements/{merchant}")]
    public async Task<IActionResult> Settlement(string merchant, [FromBody] DiroSettlementInput input, CancellationToken ct) =>
        StatusCode(StatusCodes.Status201Created, await _admin.RecordSettlementAsync(merchant, input, Mfa, ct));
}

internal static class DiroDto
{
    public static DiroClientPaymentDto Client(DiroPayment p, string merchantName) =>
        new(p.PublicId, p.Status, p.AmountMinor, p.Currency, $"{DiroMoney.Major(p.AmountMinor)} {p.Currency}", p.Method, p.Provider, merchantName,
            p.Description, DiroPaymentStatuses.IsOpen(p.Status) ? p.CheckoutUrl : null, p.ReturnUrl, p.PaidAtUtc);
}
