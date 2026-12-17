using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

public sealed partial class PosService
{
    /// <summary>The UAE has no daylight saving: a business day is UTC+4.</summary>
    private static readonly TimeSpan Gulf = TimeSpan.FromHours(4);

    // ---------------------------------------------------------------- Orders

    private async Task<PosOrderDto> OrderDtoAsync(Guid id, CancellationToken ct, Dictionary<Guid, Dictionary<string, string>>? clientData = null)
    {
        var o = await _db.PosOrders.AsNoTracking().Include(x => x.Lines).FirstAsync(x => x.Id == id, ct);
        var payments = await _db.PosPayments.AsNoTracking().Where(p => p.OrderId == id).OrderBy(p => p.CreatedAtUtc).ToListAsync(ct);
        var refunds = await _db.PosRefunds.AsNoTracking().Where(r => r.OrderId == id).OrderBy(r => r.CreatedAtUtc).ToListAsync(ct);
        return new PosOrderDto(o.Id, o.Reference, o.LocationId, o.ShiftId, o.Status, o.Currency, Fmt(o.SubtotalMinor), Fmt(o.DiscountMinor), Fmt(o.VatMinor),
            Fmt(o.TotalMinor), Fmt(o.PaidMinor), Fmt(Math.Max(0, o.TotalMinor - o.PaidMinor)), Fmt(o.RefundedMinor), payments.Any(p => p.Mode == "test"),
            o.Lines.OrderBy(l => l.Position).Select(LineDto).ToList(), payments.Select(p => PaymentDto(p, clientData?.GetValueOrDefault(p.Id))).ToList(),
            refunds.Select(r => new PosRefundDto(r.Id, r.Reference, r.PaymentId, Fmt(r.AmountMinor), r.Status, r.Reason, r.CreatedAtUtc)).ToList(), o.CreatedAtUtc, o.PaidAtUtc);
    }

    private static PosOrderLineDto LineDto(PosOrderLine l) =>
        new(l.Id, l.ProductId, l.Name, l.Sku, l.Quantity, Fmt(l.UnitPriceMinor), Fmt(l.DiscountMinor), l.VatRate, Fmt(l.VatMinor), Fmt(l.TotalMinor), l.RefundedQuantity);

    private static PosPaymentDto PaymentDto(PosPayment p, Dictionary<string, string>? clientData) =>
        new(p.Id, p.Reference, p.Method, p.Provider, p.Mode, p.Mode == "test", Fmt(p.AmountMinor), Fmt(p.RefundedMinor), p.Status, p.ProviderSessionId, clientData,
            p.CardBrand, p.CardLast4, p.Wallet, p.AuthCode, p.DeclineReason, p.CashTenderedMinor is { } t ? Fmt(t) : null, p.ChangeMinor is { } c ? Fmt(c) : null,
            p.Status == PosPaymentStates.Settled, p.CreatedAtUtc);

    public async Task<PosOrderDto> OrderAsync(string reference, Guid id, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        if (!await _db.PosOrders.AnyAsync(o => o.Id == id && o.CustomerId == m.Customer.Id, ct)) throw CmsException.NotFound("The order");
        return await OrderDtoAsync(id, ct);
    }

    public async Task<List<PosOrderDto>> OrdersAsync(string reference, Guid? shiftId, string? status, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        var q = _db.PosOrders.AsNoTracking().Where(o => o.CustomerId == m.Customer.Id);
        if (shiftId is { } sid) q = q.Where(o => o.ShiftId == sid);
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(o => o.Status == status);
        var list = new List<PosOrderDto>();
        foreach (var id in await q.OrderByDescending(o => o.CreatedAtUtc).Take(100).Select(o => o.Id).ToListAsync(ct)) list.Add(await OrderDtoAsync(id, ct));
        return list;
    }

    private static long Discount(long gross, decimal? percent, string? amount, string field)
    {
        if (percent is not null && amount is not null) throw CmsException.Invalid("Give a percentage or an amount, not both.", new Dictionary<string, string> { [field] = "One of the two." });
        if (percent is { } p)
        {
            if (p is < 0 or > 100) throw CmsException.Invalid("Check the discount.", new Dictionary<string, string> { [field] = "0 to 100 percent." });
            return (long)Math.Round(gross * p / 100m, MidpointRounding.AwayFromZero);
        }
        return string.IsNullOrWhiteSpace(amount) ? 0 : Money(amount, field, allowZero: true);
    }

    /// <summary>
    /// Rings up a sale on an open shift. Prices come from the catalogue (or are typed in for an item that isn't in it), with
    /// VAT included; the server works out discounts, VAT and the total. Discounts above the policy's share need a supervisor.
    /// </summary>
    public async Task<PosOrderDto> CreateOrderAsync(string reference, PosOrderInput input, CancellationToken ct)
    {
        var key = (input.IdempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an idempotency key (8 to 100 characters).", new { idempotencyKey = "Required." });
        var hash = BankIdentifiers.RequestHash(JsonSerializer.Serialize(new { input.ShiftId, input.PosCustomerId, input.Lines, input.DiscountPercent, input.DiscountAmount }));
        var id = await WithPinAsync(async () =>
        {
            var m = await MerchantAsync(reference, ct, sell: true);
            var existing = await _db.PosOrders.AsNoTracking().FirstOrDefaultAsync(o => o.CustomerId == m.Customer.Id && o.IdempotencyKey == key, ct);
            if (existing is not null)
                return existing.RequestHash == hash ? existing.Id : throw CmsException.Conflict("IDEMPOTENCY_KEY_REUSED", "This idempotency key was used for a different sale.");
            var shift = input.ShiftId is { } sid ? await _db.PosShifts.AsNoTracking().FirstOrDefaultAsync(s => s.Id == sid && s.CustomerId == m.Customer.Id, ct) : null;
            if (shift is null || shift.Status != "open") throw CmsException.Conflict("SHIFT_NOT_OPEN", "Open a shift first.");
            var cashier = await _db.PosStaff.AsNoTracking().FirstAsync(s => s.Id == shift.StaffId, ct);
            if (input.PosCustomerId is { } pc && !await _db.PosCustomers.AnyAsync(c => c.Id == pc && c.CustomerId == m.Customer.Id, ct))
                throw CmsException.Invalid("Unknown shopper.", new { posCustomerId = "Not one of this business's shoppers." });
            var inputs = input.Lines ?? new();
            if (inputs.Count is 0 or > 200) throw CmsException.Invalid("Add 1 to 200 items.", new { lines = "1 to 200." });
            var lines = new List<PosOrderLine>();
            var calc = new List<PosVat.Line>();
            for (var i = 0; i < inputs.Count; i++)
            {
                var li = inputs[i];
                var f = $"lines[{i}]";
                if (li.Quantity is < 1 or > 10_000) throw CmsException.Invalid("Check the quantity.", new Dictionary<string, string> { [f + ".quantity"] = "1 to 10,000." });
                PosOrderLine line;
                if (li.ProductId is { } pid)
                {
                    var p = await _db.PosProducts.AsNoTracking().FirstOrDefaultAsync(x => x.Id == pid && x.CustomerId == m.Customer.Id && x.Status == "active", ct)
                        ?? throw CmsException.Invalid("Unknown product.", new Dictionary<string, string> { [f + ".productId"] = "Not an active product of this business." });
                    line = new PosOrderLine { ProductId = p.Id, Name = p.Name, Sku = p.Sku, UnitPriceMinor = p.PriceMinor, VatRate = p.VatRate };
                }
                else
                {
                    var rate = (li.VatRate ?? PosVat.Standard).Trim().ToLowerInvariant();
                    if (!PosVat.Rates.Contains(rate)) throw CmsException.Invalid("Choose the VAT rate.", new Dictionary<string, string> { [f + ".vatRate"] = "standard, zero or exempt" });
                    line = new PosOrderLine { Name = Text(li.Name, f + ".name", 120), UnitPriceMinor = Money(li.Price, f + ".price"), VatRate = rate };
                }
                line.Position = i;
                line.Quantity = li.Quantity;
                var gross = checked(line.UnitPriceMinor * line.Quantity);
                var lineDiscount = Discount(gross, li.DiscountPercent, li.DiscountAmount, f + ".discount");
                if (lineDiscount > gross) throw CmsException.Invalid("Check the discount.", new Dictionary<string, string> { [f + ".discount"] = "Not more than the line." });
                lines.Add(line);
                calc.Add(new PosVat.Line(line.UnitPriceMinor, line.Quantity, lineDiscount, line.VatRate));
            }
            var afterLines = calc.Sum(c => c.UnitPriceMinor * c.Quantity - c.DiscountMinor);
            var orderDiscount = Discount(afterLines, input.DiscountPercent, input.DiscountAmount, "discount");
            if (orderDiscount > afterLines) throw CmsException.Invalid("Check the discount.", new { discount = "Not more than the order." });
            var totals = PosVat.Compute(calc, orderDiscount);
            Guid? approver = null;
            if (totals.SubtotalMinor > 0 && totals.DiscountMinor * 100 > totals.SubtotalMinor * _options.DiscountApprovalAbovePercent && !PosStaffRoles.CanAuthorise(cashier.Role))
                approver = (await StaffAsync(m.Customer.Id, input.Approval?.StaffId, input.Approval?.Pin, ct, authoriser: true)).Id;
            var order = new PosOrder
            {
                CustomerId = m.Customer.Id, Reference = BankIdentifiers.Reference("PO", 10), LocationId = shift.LocationId, ShiftId = shift.Id, StaffId = shift.StaffId,
                PosCustomerId = input.PosCustomerId, SubtotalMinor = totals.SubtotalMinor, DiscountMinor = totals.DiscountMinor, VatMinor = totals.VatMinor,
                TotalMinor = totals.TotalMinor, IdempotencyKey = key, RequestHash = hash
            };
            for (var i = 0; i < lines.Count; i++)
            {
                lines[i].OrderId = order.Id;
                lines[i].DiscountMinor = totals.Lines[i].DiscountMinor;
                lines[i].TotalMinor = totals.Lines[i].TotalMinor;
                lines[i].VatMinor = totals.Lines[i].VatMinor;
                order.Lines.Add(lines[i]);
            }
            _db.PosOrders.Add(order);
            Event(m.Customer.Id, "order.created", "pos-order", order.Id,
                new { order.Reference, total = Fmt(order.TotalMinor), discount = Fmt(order.DiscountMinor), vat = Fmt(order.VatMinor), lines = lines.Count, discountApprovedBy = approver }, shift.StaffId);
            if (order.TotalMinor == 0) MarkPaid(order);
            return order.Id;
        }, ct);
        var o = await _db.PosOrders.AsNoTracking().FirstAsync(x => x.Id == id, ct);
        if (o.Status == PosOrderStates.Paid && o.TotalMinor == 0) await FinishPaidAsync(id, ct);
        return await OrderDtoAsync(id, ct);
    }

    private void MarkPaid(PosOrder order)
    {
        order.Status = PosOrderStates.Paid;
        order.PaidAtUtc = Now;
        order.Version = Guid.NewGuid();
    }

    /// <summary>Takes sold units out of stock once an order is paid (only once per order).</summary>
    private async Task FinishPaidAsync(Guid orderId, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        if (await _db.PosStockMovements.AnyAsync(s => s.OrderId == orderId && s.Reason == "sale", ct)) return true;
        var order = await _db.PosOrders.AsNoTracking().Include(o => o.Lines).FirstAsync(o => o.Id == orderId, ct);
        foreach (var line in order.Lines.Where(l => l.ProductId is not null))
        {
            var tracked = await _db.PosProducts.AsNoTracking().AnyAsync(p => p.Id == line.ProductId && p.TrackStock, ct);
            if (tracked) await MoveStockAsync(order.CustomerId, line.ProductId!.Value, order.LocationId, -line.Quantity, "sale", order.Id, order.StaffId, null, ct);
        }
        return true;
    }, ct);

    /// <summary>Voids an open order that has no money on it; card payments still waiting are cancelled at the provider.</summary>
    public async Task<PosOrderDto> VoidOrderAsync(string reference, Guid id, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MerchantAsync(reference, ct, sell: true);
            var o = await _db.PosOrders.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The order");
            if (o.Status != PosOrderStates.Open) throw CmsException.Conflict("ORDER_STATE", $"This order is {o.Status.Replace('_', ' ')}.");
            var payments = await _db.PosPayments.Where(p => p.OrderId == o.Id).ToListAsync(ct);
            if (payments.Any(p => PosPaymentStates.Counts(p.Status))) throw CmsException.Conflict("ORDER_HAS_PAYMENTS", "Money was taken on this order: refund it instead.");
            foreach (var p in payments.Where(p => p.Status == PosPaymentStates.Pending))
            {
                await Provider(p.Provider).CancelAsync(p, ct);
                p.Status = PosPaymentStates.Cancelled;
                p.Version = Guid.NewGuid();
            }
            o.Status = PosOrderStates.Void;
            o.Version = Guid.NewGuid();
            Event(m.Customer.Id, "order.voided", "pos-order", o.Id, new { o.Reference });
            return true;
        }, ct);
        return await OrderDtoAsync(id, ct);
    }

    // ---------------------------------------------------------------- Payments

    /// <summary>
    /// Cash is taken at once (change worked out). A card payment starts a session with the device's provider and stays
    /// <c>pending</c> until the provider's signed result says captured or declined: Diraco never approves a card itself.
    /// </summary>
    public async Task<PosOrderDto> PayAsync(string reference, Guid orderId, PosPaymentInput input, CancellationToken ct)
    {
        var key = (input.IdempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an idempotency key (8 to 100 characters).", new { idempotencyKey = "Required." });
        var clientData = new Dictionary<Guid, Dictionary<string, string>>();
        var paid = await _ledger.AtomicAsync(async () =>
        {
            var m = await MerchantAsync(reference, ct, sell: true);
            var o = await _db.PosOrders.FirstOrDefaultAsync(x => x.Id == orderId && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The order");
            var existing = await _db.PosPayments.AsNoTracking().FirstOrDefaultAsync(p => p.CustomerId == m.Customer.Id && p.IdempotencyKey == key, ct);
            if (existing is not null)
                return existing.OrderId == o.Id ? false : throw CmsException.Conflict("IDEMPOTENCY_KEY_REUSED", "This idempotency key was used for another payment.");
            if (o.Status != PosOrderStates.Open) throw CmsException.Conflict("ORDER_STATE", $"This order is {o.Status.Replace('_', ' ')}.");
            var pending = await _db.PosPayments.AnyAsync(p => p.OrderId == o.Id && p.Status == PosPaymentStates.Pending, ct);
            if (pending) throw CmsException.Conflict("PAYMENT_PENDING", "A card payment on this order is still waiting. Finish or cancel it first.");
            var due = o.TotalMinor - o.PaidMinor;
            var amount = string.IsNullOrWhiteSpace(input.Amount) ? due : Money(input.Amount, "amount");
            if (amount <= 0 || amount > due) throw CmsException.Invalid("Check the amount.", new { amount = $"Up to {Fmt(due)} AED is due." });
            var method = (input.Method ?? string.Empty).Trim().ToLowerInvariant();
            var shift = await _db.PosShifts.AsNoTracking().FirstAsync(s => s.Id == o.ShiftId, ct);
            var payment = new PosPayment
            {
                CustomerId = m.Customer.Id, OrderId = o.Id, Reference = BankIdentifiers.Reference("PP", 10), Method = method, AmountMinor = amount,
                IdempotencyKey = key, StaffId = o.StaffId
            };
            switch (method)
            {
                case "cash":
                    if (shift.Status != "open") throw CmsException.Conflict("SHIFT_CLOSED", "The sale's shift is closed: cash can't go into its drawer.");
                    var tendered = string.IsNullOrWhiteSpace(input.CashTendered) ? amount : Money(input.CashTendered, "cashTendered");
                    if (tendered < amount) throw CmsException.Invalid("Not enough cash.", new { cashTendered = $"At least {Fmt(amount)} AED." });
                    payment.Provider = "cash";
                    payment.Mode = "cash";
                    payment.CashTenderedMinor = tendered;
                    payment.ChangeMinor = tendered - amount;
                    payment.Status = PosPaymentStates.Captured;
                    payment.CapturedAtUtc = Now;
                    _db.PosCashMovements.Add(new PosCashMovement { CustomerId = m.Customer.Id, ShiftId = shift.Id, Type = "sale", AmountMinor = amount, OrderId = o.Id, StaffId = o.StaffId, AtUtc = Now });
                    break;
                case "card":
                    var device = input.DeviceId is { } did ? await _db.PosDevices.AsNoTracking().FirstOrDefaultAsync(d => d.Id == did && d.CustomerId == m.Customer.Id, ct) : null;
                    if (device is null || device.Status != "active") throw CmsException.Invalid("Choose an active device.", new { deviceId = "Required for card payments." });
                    if (device.LocationId != o.LocationId) throw CmsException.Invalid("This device belongs to another location.", new { deviceId = "Wrong location." });
                    if (!PosDeviceKinds.TakesCards(device.Kind)) throw CmsException.Conflict("DEVICE_NO_CARDS", "This device takes cash and QR only.");
                    var provider = Provider(device.Provider);
                    if (provider.Problem is { } problem) throw CmsException.Conflict("PROVIDER_UNAVAILABLE", $"Card payments aren't available: {problem}");
                    // Live acceptance needs a contracted, certified provider and a device that passed its integrity check.
                    if (provider.Mode != "test" && device.Integrity != "verified")
                        throw CmsException.Conflict("DEVICE_NOT_VERIFIED", "This device hasn't passed its integrity check.");
                    payment.Provider = provider.Key;
                    payment.Mode = provider.Mode;
                    payment.DeviceId = device.Id;
                    payment.Status = PosPaymentStates.Pending;
                    var session = await provider.StartAsync(payment, device, ct);
                    payment.ProviderSessionId = session.SessionId;
                    clientData[payment.Id] = session.ClientData;
                    break;
                default:
                    throw CmsException.Invalid("Choose cash or card.", new { method = "cash or card (QR and links: use payment links)" });
            }
            _db.PosPayments.Add(payment);
            Event(m.Customer.Id, "payment." + (payment.Status == PosPaymentStates.Captured ? "captured" : "started"), "pos-payment", payment.Id,
                new { order = o.Reference, payment.Reference, payment.Method, payment.Provider, payment.Mode, amount = Fmt(amount) }, o.StaffId);
            return ApplyCaptured(o, payment);
        }, ct);
        if (paid) await FinishPaidAsync(orderId, ct);
        return await OrderDtoAsync(orderId, ct, clientData);
    }

    /// <summary>Adds a captured payment to its order; true when that makes the order paid.</summary>
    private bool ApplyCaptured(PosOrder o, PosPayment p)
    {
        if (!PosPaymentStates.Counts(p.Status)) return false;
        o.PaidMinor += p.AmountMinor;
        o.Version = Guid.NewGuid();
        if (o.Status == PosOrderStates.Open && o.PaidMinor >= o.TotalMinor)
        {
            MarkPaid(o);
            return true;
        }
        return false;
    }

    public async Task<PosOrderDto> CancelPaymentAsync(string reference, Guid orderId, Guid paymentId, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MerchantAsync(reference, ct, sell: true);
            var p = await _db.PosPayments.FirstOrDefaultAsync(x => x.Id == paymentId && x.OrderId == orderId && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The payment");
            if (p.Status != PosPaymentStates.Pending) throw CmsException.Conflict("PAYMENT_STATE", $"This payment is {p.Status}.");
            await Provider(p.Provider).CancelAsync(p, ct);
            p.Status = PosPaymentStates.Cancelled;
            p.Version = Guid.NewGuid();
            Event(m.Customer.Id, "payment.cancelled", "pos-payment", p.Id, new { p.Reference });
            return true;
        }, ct);
        return await OrderDtoAsync(orderId, ct);
    }

    // ---------------------------------------------------------------- Refunds

    /// <summary>
    /// Refunds (part of) a payment, always with a supervisor's or manager's PIN (a manager's from the policy's amount up).
    /// Cash comes out of an open shift's drawer at once; a card refund goes to the provider and is done when its signed
    /// result arrives. Returned items go back into stock. Never more than what was paid.
    /// </summary>
    public async Task<PosOrderDto> RefundAsync(string reference, Guid orderId, PosRefundInput input, CancellationToken ct)
    {
        var key = (input.IdempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an idempotency key (8 to 100 characters).", new { idempotencyKey = "Required." });
        await WithPinAsync(async () =>
        {
            var m = await MerchantAsync(reference, ct, sell: true);
            var o = await _db.PosOrders.Include(x => x.Lines).FirstOrDefaultAsync(x => x.Id == orderId && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The order");
            if (await _db.PosRefunds.AnyAsync(r => r.CustomerId == m.Customer.Id && r.IdempotencyKey == key, ct)) return true;
            if (o.Status is not (PosOrderStates.Paid or PosOrderStates.PartiallyRefunded)) throw CmsException.Conflict("ORDER_STATE", "Only a paid order can be refunded.");
            var p = input.PaymentId is { } pid ? await _db.PosPayments.FirstOrDefaultAsync(x => x.Id == pid && x.OrderId == o.Id, ct) : null;
            if (p is null || !PosPaymentStates.Counts(p.Status)) throw CmsException.Invalid("Choose a payment of this order.", new { paymentId = "A captured payment." });
            var returned = new List<(PosOrderLine Line, long Quantity)>();
            foreach (var li in input.Lines ?? new())
            {
                var line = o.Lines.FirstOrDefault(l => l.Id == li.LineId) ?? throw CmsException.Invalid("Unknown line.", new { lines = "A line of this order." });
                if (li.Quantity < 1 || li.Quantity > line.Quantity - line.RefundedQuantity) throw CmsException.Invalid("Check the quantity.", new { lines = $"At most {line.Quantity - line.RefundedQuantity} of {line.Name}." });
                returned.Add((line, li.Quantity));
            }
            var linesValue = returned.Sum(r => (long)Math.Round((decimal)r.Line.TotalMinor * r.Quantity / r.Line.Quantity, MidpointRounding.AwayFromZero));
            var amount = string.IsNullOrWhiteSpace(input.Amount) ? linesValue : Money(input.Amount, "amount");
            var refundable = p.AmountMinor - p.RefundedMinor;
            if (amount <= 0 || amount > refundable) throw CmsException.Invalid("Check the amount.", new { amount = $"Up to {Fmt(refundable)} AED of this payment can be refunded." });
            var reason = Text(input.Reason, "reason", 200);
            var approver = await StaffAsync(m.Customer.Id, input.Approval?.StaffId, input.Approval?.Pin, ct, authoriser: true, manager: amount >= _options.ManagerRefundFromMinor);
            var refund = new PosRefund
            {
                CustomerId = m.Customer.Id, OrderId = o.Id, PaymentId = p.Id, Reference = BankIdentifiers.Reference("PR", 10), AmountMinor = amount, Reason = reason,
                RequestedByStaffId = o.StaffId, ApprovedByStaffId = approver.Id, IdempotencyKey = key,
                LinesJson = JsonSerializer.Serialize(returned.Select(r => new { lineId = r.Line.Id, quantity = r.Quantity }))
            };
            if (p.Method == "cash")
            {
                var shift = input.ShiftId is { } sid ? await _db.PosShifts.FirstOrDefaultAsync(s => s.Id == sid && s.CustomerId == m.Customer.Id && s.Status == "open", ct) : null;
                if (shift is null) throw CmsException.Invalid("Choose the open shift whose drawer pays the cash back.", new { shiftId = "An open shift." });
                if (await ExpectedCashAsync(shift.Id, ct) < amount) throw CmsException.Conflict("NOT_ENOUGH_CASH", "The drawer doesn't hold that much cash.");
                _db.PosCashMovements.Add(new PosCashMovement { CustomerId = m.Customer.Id, ShiftId = shift.Id, Type = "refund", AmountMinor = -amount, OrderId = o.Id, StaffId = approver.Id, AtUtc = Now });
                refund.Status = "succeeded";
                refund.CompletedAtUtc = Now;
                o.RefundedMinor += amount;
            }
            else
            {
                var result = await Provider(p.Provider).RefundAsync(p, refund, ct);
                refund.ProviderReference = result.ProviderReference;
                refund.Status = "pending";
            }
            // Reserved on the payment at once, so two refunds can't together pass what was paid.
            p.RefundedMinor += amount;
            p.Version = Guid.NewGuid();
            foreach (var (line, qty) in returned)
            {
                line.RefundedQuantity += qty;
                if (line.ProductId is { } prod && await _db.PosProducts.AnyAsync(x => x.Id == prod && x.TrackStock, ct))
                    await MoveStockAsync(o.CustomerId, prod, o.LocationId, qty, "refund", o.Id, approver.Id, refund.Reference, ct);
            }
            SetRefundStatus(o);
            _db.PosRefunds.Add(refund);
            Event(m.Customer.Id, "refund." + refund.Status, "pos-refund", refund.Id, new { order = o.Reference, refund.Reference, amount = Fmt(amount), reason, p.Method }, approver.Id);
            return true;
        }, ct);
        return await OrderDtoAsync(orderId, ct);
    }

    private static void SetRefundStatus(PosOrder o)
    {
        if (o.RefundedMinor <= 0) return;
        o.Status = o.RefundedMinor >= o.PaidMinor ? PosOrderStates.Refunded : PosOrderStates.PartiallyRefunded;
        o.Version = Guid.NewGuid();
    }

    // ---------------------------------------------------------------- Receipts

    public async Task<PosReceiptDto> ReceiptAsync(string reference, Guid orderId, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        var o = await OrderAsync(reference, orderId, ct);
        if (o.Status is PosOrderStates.Open or PosOrderStates.Void) throw CmsException.Conflict("ORDER_STATE", "A receipt is given once the order is paid.");
        var location = await _db.PosLocations.AsNoTracking().FirstAsync(l => l.Id == o.LocationId, ct);
        var payments = o.Payments.Where(p => p.Status is PosPaymentStates.Captured or PosPaymentStates.Settled).ToList();
        var test = payments.Any(p => p.Test);
        return new PosReceiptDto(test ? "TEST RECEIPT — NOT A REAL PAYMENT" : "Receipt", m.Customer.DisplayName.Length > 0 ? m.Customer.DisplayName : m.Customer.LegalName,
            $"{location.Name}, {location.Address}".Trim(' ', ','), null, o.Reference, o.PaidAtUtc ?? o.CreatedAtUtc, o.Lines, o.Subtotal, o.Discount, o.Vat, o.Total, payments,
            "Prices include VAT. A tax invoice needs the business's TRN on file.");
    }

    // ---------------------------------------------------------------- Provider events (signed)

    /// <summary>
    /// A provider's signed result: payment captured, declined or failed; refund succeeded or failed; settlement paid.
    /// Each event id is used once. Anything that doesn't match Diraco's records is recorded as rejected and changes nothing.
    /// </summary>
    public async Task<string> ProviderEventAsync(string providerKey, string body, string? signature, CancellationToken ct)
    {
        var provider = _providers.FirstOrDefault(p => p.Key == providerKey) ?? throw CmsException.NotFound("The provider");
        var e = provider.ParseEvent(body, signature, _clock.GetUtcNow());
        if (e is null) throw new CmsException(401, "SIGNATURE_INVALID", "The signature isn't valid.");
        var eventId = (e.EventId ?? string.Empty).Trim();
        var type = (e.Type ?? string.Empty).Trim();
        if (eventId.Length is < 6 or > 100 || type.Length is 0 or > 40) throw CmsException.Invalid("Unknown event.", new { eventId = "Required." });
        var (outcome, detail, finishOrder) = await _ledger.AtomicAsync(async () =>
        {
            if (await _db.PosProviderEvents.AnyAsync(x => x.Provider == provider.Key && x.EventId == eventId, ct)) return ("duplicate", (string?)null, (Guid?)null);
            (string Outcome, string? Detail, Guid? Finish) result;
            try
            {
                result = type switch
                {
                    "payment.captured" or "payment.declined" or "payment.failed" => await PaymentEventAsync(provider, e, type, ct),
                    "refund.succeeded" or "refund.failed" => await RefundEventAsync(provider, e, type, ct),
                    "settlement.paid" => await SettlementEventAsync(provider, e, ct),
                    _ => ("ignored", "Unknown event type.", null)
                };
            }
            catch (CmsException ex) when (ex.Status != 401)
            {
                _db.DiscardChanges();
                result = ("rejected", ex.Message, null);
            }
            _db.PosProviderEvents.Add(new PosProviderEvent { Provider = provider.Key, EventId = eventId, Type = type, Outcome = result.Outcome, Detail = result.Detail, ReceivedAtUtc = Now });
            return result;
        }, ct);
        if (finishOrder is { } oid) await FinishPaidAsync(oid, ct);
        return outcome;
    }

    private async Task<(string, string?, Guid?)> PaymentEventAsync(IPosPaymentProvider provider, PosProviderEventData e, string type, CancellationToken ct)
    {
        var p = await _db.PosPayments.FirstOrDefaultAsync(x => x.Provider == provider.Key && x.ProviderSessionId == e.SessionId && e.SessionId != null, ct)
            ?? throw CmsException.NotFound("The payment session");
        if (p.Status is not (PosPaymentStates.Pending or PosPaymentStates.Cancelled)) throw CmsException.Conflict("PAYMENT_STATE", $"The payment is already {p.Status}.");
        var o = await _db.PosOrders.FirstAsync(x => x.Id == p.OrderId, ct);
        if (type != "payment.captured")
        {
            if (p.Status == PosPaymentStates.Cancelled) return ("ignored", "Already cancelled.", null);
            p.Status = type == "payment.declined" ? PosPaymentStates.Declined : PosPaymentStates.Failed;
            p.DeclineReason = CmsText.Truncate(e.DeclineReason ?? "Declined by the card issuer.", 200);
            p.Version = Guid.NewGuid();
            Event(p.CustomerId, "payment." + p.Status, "pos-payment", p.Id, new { p.Reference, p.DeclineReason, p.Mode });
            return ("processed", null, null);
        }
        if (e.AmountMinor is { } amount && amount != p.AmountMinor) throw CmsException.Conflict("AMOUNT_MISMATCH", "The captured amount isn't the amount asked.");
        var last4 = (e.Last4 ?? string.Empty).Trim();
        if (last4.Length != 4 || !last4.All(char.IsAsciiDigit)) throw CmsException.Invalid("The provider sent no valid last four digits.");
        var wasCancelled = p.Status == PosPaymentStates.Cancelled;
        p.Status = PosPaymentStates.Captured;
        p.CapturedAtUtc = Now;
        p.CardBrand = CmsText.Truncate((e.Brand ?? "card").Trim().ToLowerInvariant(), 20);
        p.CardLast4 = last4;
        p.Wallet = e.Wallet is { } w && w is "apple_pay" or "google_pay" or "samsung_pay" ? w : null;
        p.AuthCode = e.AuthCode is { } a ? CmsText.Truncate(a.Trim(), 12) : null;
        p.ProviderReference = e.ProviderReference is { } r ? CmsText.Truncate(r.Trim(), 100) : null;
        p.Version = Guid.NewGuid();
        var paidNow = o.Status == PosOrderStates.Open && ApplyCaptured(o, p);
        Event(p.CustomerId, wasCancelled ? "payment.captured_after_cancel" : "payment.captured", "pos-payment", p.Id,
            new { p.Reference, p.CardBrand, p.CardLast4, p.Wallet, p.Mode, amount = Fmt(p.AmountMinor) });
        if (wasCancelled || o.Status == PosOrderStates.Void)
            _engine.Notify(p.CustomerId, null, "pos.payment_needs_refund", "Card payment captured after it was cancelled",
                $"{p.Reference} ({Fmt(p.AmountMinor)} AED) was captured by the provider after it was cancelled. Refund it to the shopper.", "/pos/orders");
        return ("processed", null, paidNow ? o.Id : null);
    }

    private async Task<(string, string?, Guid?)> RefundEventAsync(IPosPaymentProvider provider, PosProviderEventData e, string type, CancellationToken ct)
    {
        var r = await _db.PosRefunds.FirstOrDefaultAsync(x => (e.RefundReference != null && x.Reference == e.RefundReference) ||
            (e.ProviderReference != null && x.ProviderReference == e.ProviderReference), ct) ?? throw CmsException.NotFound("The refund");
        var p = await _db.PosPayments.FirstAsync(x => x.Id == r.PaymentId, ct);
        if (p.Provider != provider.Key) throw CmsException.Conflict("PROVIDER_MISMATCH", "This refund belongs to another provider.");
        if (r.Status != "pending") throw CmsException.Conflict("REFUND_STATE", $"The refund is already {r.Status}.");
        var o = await _db.PosOrders.FirstAsync(x => x.Id == r.OrderId, ct);
        r.CompletedAtUtc = Now;
        if (type == "refund.succeeded")
        {
            r.Status = "succeeded";
            o.RefundedMinor += r.AmountMinor;
            SetRefundStatus(o);
        }
        else
        {
            r.Status = "failed";
            p.RefundedMinor -= r.AmountMinor;
            p.Version = Guid.NewGuid();
        }
        Event(r.CustomerId, "refund." + r.Status, "pos-refund", r.Id, new { r.Reference, amount = Fmt(r.AmountMinor) });
        return ("processed", null, null);
    }

    /// <summary>
    /// A payout: each captured payment it lists (gross and the provider's fee) and each succeeded refund it deducts. Only
    /// now does money reach the business's AED account: gross − fees − refunds, from the settlement account.
    /// </summary>
    private async Task<(string, string?, Guid?)> SettlementEventAsync(IPosPaymentProvider provider, PosProviderEventData e, CancellationToken ct)
    {
        var payoutId = (e.PayoutId ?? string.Empty).Trim();
        if (payoutId.Length is < 4 or > 100) throw CmsException.Invalid("The payout has no id.");
        if ((e.Currency ?? Aed) != Aed) throw CmsException.Invalid("Only AED payouts are supported.");
        if (await _db.PosSettlements.AnyAsync(s => s.Provider == provider.Key && s.ProviderPayoutId == payoutId, ct)) throw CmsException.Conflict("PAYOUT_EXISTS", "This payout was already booked.");
        var items = e.Payments ?? new();
        var refundItems = e.Refunds ?? new();
        if (items.Count == 0 && refundItems.Count == 0) throw CmsException.Invalid("The payout lists nothing.");
        var settlement = new PosSettlement { Provider = provider.Key, Mode = provider.Mode, ProviderPayoutId = payoutId, SettledAtUtc = Now };
        Guid? customerId = null;
        void SameCustomer(Guid id)
        {
            customerId ??= id;
            if (customerId != id) throw CmsException.Conflict("MIXED_PAYOUT", "A payout must belong to one business.");
        }
        foreach (var item in items)
        {
            var p = await _db.PosPayments.FirstOrDefaultAsync(x => x.Reference == item.PaymentReference && x.Provider == provider.Key, ct)
                ?? throw CmsException.NotFound($"Payment {item.PaymentReference}");
            SameCustomer(p.CustomerId);
            if (p.Status != PosPaymentStates.Captured) throw CmsException.Conflict("PAYMENT_STATE", $"Payment {p.Reference} is {p.Status}, not captured.");
            if (item.GrossMinor != p.AmountMinor) throw CmsException.Conflict("AMOUNT_MISMATCH", $"Payment {p.Reference}: the payout's amount differs.");
            if (item.FeeMinor < 0 || item.FeeMinor > item.GrossMinor) throw CmsException.Invalid($"Payment {p.Reference}: the fee isn't valid.");
            p.Status = PosPaymentStates.Settled;
            p.FeeMinor = item.FeeMinor;
            p.SettlementId = settlement.Id;
            p.Version = Guid.NewGuid();
            settlement.GrossMinor += item.GrossMinor;
            settlement.FeesMinor += item.FeeMinor;
            _db.PosSettlementLines.Add(new PosSettlementLine { SettlementId = settlement.Id, PaymentId = p.Id, GrossMinor = item.GrossMinor, FeeMinor = item.FeeMinor, NetMinor = item.GrossMinor - item.FeeMinor });
        }
        foreach (var item in refundItems)
        {
            var r = await _db.PosRefunds.FirstOrDefaultAsync(x => x.Reference == item.RefundReference, ct) ?? throw CmsException.NotFound($"Refund {item.RefundReference}");
            SameCustomer(r.CustomerId);
            if (r.Status != "succeeded" || r.SettlementId is not null) throw CmsException.Conflict("REFUND_STATE", $"Refund {r.Reference} can't be deducted.");
            if (item.AmountMinor != r.AmountMinor) throw CmsException.Conflict("AMOUNT_MISMATCH", $"Refund {r.Reference}: the payout's amount differs.");
            r.SettlementId = settlement.Id;
            settlement.RefundsMinor += item.AmountMinor;
            _db.PosSettlementLines.Add(new PosSettlementLine { SettlementId = settlement.Id, RefundId = r.Id, GrossMinor = -item.AmountMinor, NetMinor = -item.AmountMinor });
        }
        settlement.CustomerId = customerId!.Value;
        settlement.NetMinor = settlement.GrossMinor - settlement.FeesMinor - settlement.RefundsMinor;
        var account = await _db.BankAccounts.Where(a => a.CustomerId == settlement.CustomerId && a.Kind == BankAccountKinds.Customer && a.Currency == Aed &&
            a.Status == BankAccountStatuses.Active).OrderBy(a => a.CreatedAtUtc).FirstOrDefaultAsync(ct) ?? throw CmsException.Conflict("NO_ACCOUNT", "The business has no active AED account.");
        settlement.AccountId = account.Id;
        if (settlement.NetMinor != 0)
        {
            await _ledger.LockAsync(ct, account.Id);
            var system = await _ledger.SystemAccountAsync(BankSystemAccounts.Settlement, Aed, ct);
            var tx = await _ledger.Post(BankTransactionKinds.PosSettlement, $"Card payout {payoutId} ({provider.Name})", $"pos-payout:{provider.Key}:{payoutId}",
                new List<BankPostingLine> { new(system, -settlement.NetMinor), new(account, settlement.NetMinor, $"Card sales payout {payoutId}") }, null, ct);
            settlement.BankTransactionId = tx.Id;
            _engine.StagePosted(tx);
        }
        _db.PosSettlements.Add(settlement);
        Event(settlement.CustomerId, "settlement.booked", "pos-settlement", settlement.Id,
            new { payoutId, provider = provider.Key, gross = Fmt(settlement.GrossMinor), fees = Fmt(settlement.FeesMinor), refunds = Fmt(settlement.RefundsMinor), net = Fmt(settlement.NetMinor), settlement.Mode });
        _engine.Notify(settlement.CustomerId, null, "pos.settlement", "Card sales paid out",
            $"{Fmt(settlement.NetMinor)} AED from {items.Count} card payment(s) reached your account (fees {Fmt(settlement.FeesMinor)} AED).", "/pos/settlements");
        return ("processed", null, null);
    }

    // ---------------------------------------------------------------- Reports

    public async Task<List<PosSettlementDto>> SettlementsAsync(string reference, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        var list = await _db.PosSettlements.AsNoTracking().Where(s => s.CustomerId == m.Customer.Id).OrderByDescending(s => s.SettledAtUtc).Take(200).ToListAsync(ct);
        var counts = await _db.PosSettlementLines.AsNoTracking().Where(l => l.PaymentId != null && list.Select(s => s.Id).Contains(l.SettlementId))
            .GroupBy(l => l.SettlementId).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(g => g.Key, g => g.Count, ct);
        return list.Select(s => new PosSettlementDto(s.Id, s.Provider, s.Mode, s.ProviderPayoutId, Fmt(s.GrossMinor), Fmt(s.FeesMinor), Fmt(s.RefundsMinor), Fmt(s.NetMinor),
            s.BankTransactionId, counts.GetValueOrDefault(s.Id), s.SettledAtUtc)).ToList();
    }

    /// <summary>One business day (Gulf time), for one location or all: sales, VAT, how it was paid, refunds, and what was paid out.</summary>
    public async Task<PosDailyReportDto> DailyAsync(string reference, string? date, Guid? locationId, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        var day = string.IsNullOrWhiteSpace(date) ? DateOnly.FromDateTime(Now + Gulf)
            : DateOnly.TryParseExact(date, "yyyy-MM-dd", out var d) ? d : throw CmsException.Invalid("Check the date.", new { date = "yyyy-MM-dd" });
        var from = day.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc) - Gulf;
        var to = from.AddDays(1);
        var orders = _db.PosOrders.AsNoTracking().Where(o => o.CustomerId == m.Customer.Id && o.PaidAtUtc >= from && o.PaidAtUtc < to && o.Status != PosOrderStates.Void);
        if (locationId is { } lid) orders = orders.Where(o => o.LocationId == lid);
        var sold = await orders.Select(o => new { o.Id, o.SubtotalMinor, o.DiscountMinor, o.VatMinor, o.TotalMinor }).ToListAsync(ct);
        var payments = await _db.PosPayments.AsNoTracking().Where(p => p.CustomerId == m.Customer.Id && p.CapturedAtUtc >= from && p.CapturedAtUtc < to &&
                (p.Status == PosPaymentStates.Captured || p.Status == PosPaymentStates.Settled) &&
                (locationId == null || _db.PosOrders.Any(o => o.Id == p.OrderId && o.LocationId == locationId)))
            .Select(p => new { p.Method, p.AmountMinor, p.Mode }).ToListAsync(ct);
        var refunds = await _db.PosRefunds.AsNoTracking().Where(r => r.CustomerId == m.Customer.Id && r.Status == "succeeded" && r.CompletedAtUtc >= from && r.CompletedAtUtc < to &&
                (locationId == null || _db.PosOrders.Any(o => o.Id == r.OrderId && o.LocationId == locationId)))
            .Select(r => r.AmountMinor).ToListAsync(ct);
        var unsettled = await _db.PosPayments.AsNoTracking().Where(p => p.CustomerId == m.Customer.Id && p.Method == "card" && p.Status == PosPaymentStates.Captured)
            .SumAsync(p => (long?)p.AmountMinor, ct) ?? 0;
        var settlements = await _db.PosSettlements.AsNoTracking().Where(s => s.CustomerId == m.Customer.Id && s.SettledAtUtc >= from && s.SettledAtUtc < to)
            .Select(s => new { s.FeesMinor, s.NetMinor, s.Mode }).ToListAsync(ct);
        return new PosDailyReportDto(day.ToString("yyyy-MM-dd"), locationId, sold.Count, Fmt(sold.Sum(o => o.SubtotalMinor)), Fmt(sold.Sum(o => o.DiscountMinor)),
            Fmt(sold.Sum(o => o.VatMinor)), Fmt(sold.Sum(o => o.TotalMinor)),
            payments.GroupBy(p => p.Method).OrderBy(g => g.Key).Select(g => new PosMethodTotal(g.Key, g.Count(), Fmt(g.Sum(p => p.AmountMinor)))).ToList(),
            refunds.Count, Fmt(refunds.Sum()), Fmt(unsettled), Fmt(settlements.Sum(s => s.FeesMinor)), Fmt(settlements.Sum(s => s.NetMinor)),
            payments.Any(p => p.Mode == "test") || settlements.Any(s => s.Mode == "test"));
    }

    /// <summary>
    /// Checks POS records against each other and the ledger: every settlement's net was credited to the account (and
    /// nothing else), settled payments belong to a settlement, and what is still waiting to be paid out.
    /// </summary>
    public async Task<PosReconciliationDto> ReconcileAsync(string reference, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        var problems = new List<string>();
        var waiting = await _db.PosPayments.AsNoTracking().Where(p => p.CustomerId == m.Customer.Id && p.Method == "card" && p.Status == PosPaymentStates.Captured)
            .Select(p => new { p.AmountMinor, p.CapturedAtUtc }).ToListAsync(ct);
        var settlements = await _db.PosSettlements.AsNoTracking().Where(s => s.CustomerId == m.Customer.Id).ToListAsync(ct);
        long credited = 0;
        foreach (var s in settlements)
        {
            var lines = await _db.PosSettlementLines.AsNoTracking().Where(l => l.SettlementId == s.Id).ToListAsync(ct);
            if (lines.Sum(l => l.NetMinor) != s.NetMinor) problems.Add($"Payout {s.ProviderPayoutId}: its lines don't add up to its net.");
            if (s.NetMinor != 0 && s.BankTransactionId is null) problems.Add($"Payout {s.ProviderPayoutId}: not booked on the account.");
            if (s.BankTransactionId is { } tx)
            {
                var posted = await _db.BankPostings.AsNoTracking().Where(p => p.TransactionId == tx && p.AccountId == s.AccountId).SumAsync(p => (long?)p.AmountMinor, ct) ?? 0;
                credited += posted;
                if (posted != s.NetMinor) problems.Add($"Payout {s.ProviderPayoutId}: the account got {Fmt(posted)} AED, not {Fmt(s.NetMinor)} AED.");
            }
        }
        var orphan = await _db.PosPayments.AsNoTracking().CountAsync(p => p.CustomerId == m.Customer.Id && p.Status == PosPaymentStates.Settled && p.SettlementId == null, ct);
        if (orphan > 0) problems.Add($"{orphan} payment(s) are marked settled without a payout.");
        var pendingRefunds = await _db.PosRefunds.AsNoTracking().CountAsync(r => r.CustomerId == m.Customer.Id && r.Status == "pending", ct);
        var oldest = waiting.Count == 0 ? 0 : (int)(Now - waiting.Min(w => w.CapturedAtUtc ?? Now)).TotalHours;
        return new PosReconciliationDto(problems.Count == 0, waiting.Count, Fmt(waiting.Sum(w => w.AmountMinor)), oldest, pendingRefunds,
            Fmt(settlements.Sum(s => s.NetMinor)), Fmt(credited), problems);
    }
}
