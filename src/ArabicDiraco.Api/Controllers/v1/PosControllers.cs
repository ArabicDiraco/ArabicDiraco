using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Arabic Diraco POS for a business customer: setup (locations, staff, devices, catalogue, stock, shoppers), shifts and
/// the cash drawer, sales (orders, cash and card payments, refunds, receipts) and reports (daily sales, payouts,
/// reconciliation). Card results come only from the provider's signed events; a payout reaches the account only when the
/// provider reports it paid.
/// </summary>
[ApiController]
[Route("api/v1/banking/customers/{customer}/pos")]
[Authorize]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
[Produces("application/json")]
public sealed class PosController : ControllerBase
{
    private readonly PosService _pos;

    public PosController(PosService pos) => _pos = pos;

    [HttpGet("providers")]
    public ActionResult<List<PosProviderDto>> Providers(string customer) => _pos.Providers();

    // Setup

    [HttpGet("locations")]
    public async Task<ActionResult<List<PosLocationDto>>> Locations(string customer, CancellationToken ct) => await _pos.LocationsAsync(customer, ct);

    [HttpPost("locations")]
    public async Task<ActionResult<PosLocationDto>> AddLocation(string customer, [FromBody] PosLocationInput input, CancellationToken ct) =>
        await _pos.SaveLocationAsync(customer, null, input, ct);

    [HttpPut("locations/{id:guid}")]
    public async Task<ActionResult<PosLocationDto>> SaveLocation(string customer, Guid id, [FromBody] PosLocationInput input, CancellationToken ct) =>
        await _pos.SaveLocationAsync(customer, id, input, ct);

    [HttpGet("staff")]
    public async Task<ActionResult<List<PosStaffDto>>> Staff(string customer, CancellationToken ct) => await _pos.StaffListAsync(customer, ct);

    [HttpPost("staff")]
    public async Task<ActionResult<PosStaffDto>> AddStaff(string customer, [FromBody] PosStaffInput input, CancellationToken ct) =>
        await _pos.SaveStaffAsync(customer, null, input, ct);

    [HttpPut("staff/{id:guid}")]
    public async Task<ActionResult<PosStaffDto>> SaveStaff(string customer, Guid id, [FromBody] PosStaffInput input, CancellationToken ct) =>
        await _pos.SaveStaffAsync(customer, id, input, ct);

    [HttpGet("devices")]
    public async Task<ActionResult<List<PosDeviceDto>>> Devices(string customer, CancellationToken ct) => await _pos.DevicesAsync(customer, ct);

    [HttpPost("devices")]
    public async Task<ActionResult<PosDeviceDto>> RegisterDevice(string customer, [FromBody] PosDeviceInput input, CancellationToken ct) =>
        await _pos.RegisterDeviceAsync(customer, input, ct);

    [HttpDelete("devices/{id:guid}")]
    public async Task<IActionResult> RevokeDevice(string customer, Guid id, CancellationToken ct)
    {
        await _pos.RevokeDeviceAsync(customer, id, ct);
        return NoContent();
    }

    [HttpGet("products")]
    public async Task<ActionResult<List<PosProductDto>>> Products(string customer, [FromQuery] string? search, [FromQuery] string? barcode,
        [FromQuery] bool archived, CancellationToken ct) => await _pos.ProductsAsync(customer, search, barcode, archived, ct);

    [HttpPost("products")]
    public async Task<ActionResult<PosProductDto>> AddProduct(string customer, [FromBody] PosProductInput input, CancellationToken ct) =>
        await _pos.SaveProductAsync(customer, null, input, ct);

    [HttpPut("products/{id:guid}")]
    public async Task<ActionResult<PosProductDto>> SaveProduct(string customer, Guid id, [FromBody] PosProductInput input, CancellationToken ct) =>
        await _pos.SaveProductAsync(customer, id, input, ct);

    [HttpPost("stock")]
    public async Task<ActionResult<PosProductDto>> Stock(string customer, [FromBody] PosStockInput input, CancellationToken ct) =>
        await _pos.StockAsync(customer, input, ct);

    [HttpGet("shoppers")]
    public async Task<ActionResult<List<PosCustomerDto>>> Shoppers(string customer, [FromQuery] string? search, CancellationToken ct) =>
        await _pos.CustomersAsync(customer, search, ct);

    [HttpPost("shoppers")]
    public async Task<ActionResult<PosCustomerDto>> AddShopper(string customer, [FromBody] PosCustomerInput input, CancellationToken ct) =>
        await _pos.SaveCustomerAsync(customer, null, input, ct);

    [HttpPut("shoppers/{id:guid}")]
    public async Task<ActionResult<PosCustomerDto>> SaveShopper(string customer, Guid id, [FromBody] PosCustomerInput input, CancellationToken ct) =>
        await _pos.SaveCustomerAsync(customer, id, input, ct);

    // Shifts and the cash drawer

    [HttpGet("shifts")]
    public async Task<ActionResult<List<PosShiftDto>>> Shifts(string customer, [FromQuery] string? status, CancellationToken ct) =>
        await _pos.ShiftsAsync(customer, status, ct);

    [HttpPost("shifts")]
    public async Task<ActionResult<PosShiftDto>> OpenShift(string customer, [FromBody] PosShiftOpenInput input, CancellationToken ct) =>
        await _pos.OpenShiftAsync(customer, input, ct);

    [HttpPost("shifts/{id:guid}/close")]
    public async Task<ActionResult<PosShiftDto>> CloseShift(string customer, Guid id, [FromBody] PosShiftCloseInput input, CancellationToken ct) =>
        await _pos.CloseShiftAsync(customer, id, input, ct);

    [HttpPost("shifts/{id:guid}/cash")]
    public async Task<ActionResult<PosShiftDto>> Cash(string customer, Guid id, [FromBody] PosCashInput input, CancellationToken ct) =>
        await _pos.CashAsync(customer, id, input, ct);

    // Sales

    [HttpGet("orders")]
    public async Task<ActionResult<List<PosOrderDto>>> Orders(string customer, [FromQuery] Guid? shift, [FromQuery] string? status, CancellationToken ct) =>
        await _pos.OrdersAsync(customer, shift, status, ct);

    [HttpPost("orders")]
    public async Task<ActionResult<PosOrderDto>> CreateOrder(string customer, [FromBody] PosOrderInput input, CancellationToken ct) =>
        await _pos.CreateOrderAsync(customer, input, ct);

    [HttpGet("orders/{id:guid}")]
    public async Task<ActionResult<PosOrderDto>> Order(string customer, Guid id, CancellationToken ct) => await _pos.OrderAsync(customer, id, ct);

    [HttpPost("orders/{id:guid}/void")]
    public async Task<ActionResult<PosOrderDto>> Void(string customer, Guid id, CancellationToken ct) => await _pos.VoidOrderAsync(customer, id, ct);

    [HttpPost("orders/{id:guid}/payments")]
    public async Task<ActionResult<PosOrderDto>> Pay(string customer, Guid id, [FromBody] PosPaymentInput input, CancellationToken ct) =>
        await _pos.PayAsync(customer, id, input, ct);

    [HttpPost("orders/{id:guid}/payments/{payment:guid}/cancel")]
    public async Task<ActionResult<PosOrderDto>> CancelPayment(string customer, Guid id, Guid payment, CancellationToken ct) =>
        await _pos.CancelPaymentAsync(customer, id, payment, ct);

    [HttpPost("orders/{id:guid}/refunds")]
    public async Task<ActionResult<PosOrderDto>> Refund(string customer, Guid id, [FromBody] PosRefundInput input, CancellationToken ct) =>
        await _pos.RefundAsync(customer, id, input, ct);

    [HttpGet("orders/{id:guid}/receipt")]
    public async Task<ActionResult<PosReceiptDto>> Receipt(string customer, Guid id, CancellationToken ct) => await _pos.ReceiptAsync(customer, id, ct);

    // Reports

    [HttpGet("reports/daily")]
    public async Task<ActionResult<PosDailyReportDto>> Daily(string customer, [FromQuery] string? date, [FromQuery] Guid? location, CancellationToken ct) =>
        await _pos.DailyAsync(customer, date, location, ct);

    [HttpGet("settlements")]
    public async Task<ActionResult<List<PosSettlementDto>>> Settlements(string customer, CancellationToken ct) => await _pos.SettlementsAsync(customer, ct);

    [HttpGet("reconciliation")]
    public async Task<ActionResult<PosReconciliationDto>> Reconciliation(string customer, CancellationToken ct) => await _pos.ReconcileAsync(customer, ct);
}

/// <summary>
/// Results from a payment provider (captured, declined, refunds, payouts). No sign-in: the body must carry a recent
/// <c>Diro-Signature</c> made with that provider's secret. A valid event that doesn't match Diraco's records is kept as
/// rejected and changes nothing.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/v1/pos/providers/{provider}/events")]
[EnableRateLimiting("cms")]
[TypeFilter(typeof(CmsExceptionFilter))]
public sealed class PosProviderEventsController : ControllerBase
{
    [HttpPost]
    [RequestSizeLimit(256 * 1024)]
    public async Task<IActionResult> Receive(string provider, [FromServices] PosService pos, CancellationToken ct)
    {
        using var reader = new StreamReader(Request.Body, Encoding.UTF8);
        var body = await reader.ReadToEndAsync(ct);
        var outcome = await pos.ProviderEventAsync(provider, body, Request.Headers["Diro-Signature"].FirstOrDefault(), ct);
        return Ok(new { received = true, outcome });
    }
}
