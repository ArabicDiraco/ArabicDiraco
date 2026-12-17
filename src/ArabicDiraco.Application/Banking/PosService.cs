using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Arabic Diraco POS for an approved business customer: locations, staff, devices, catalogue, stock, shoppers, shifts and
/// the cash drawer (this file); orders, payments, refunds, receipts, provider events, settlements and reports
/// (<c>PosService.Sales.cs</c>). The signed-in member works the device; staff sign in to a shift with their PIN.
/// Owners and admins set things up; initiators sell; every member can read the reports.
/// </summary>
public sealed partial class PosService
{
    private const int MaxPinFailures = 5;
    private const string Aed = "AED";

    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly BankLedger _ledger;
    private readonly BankTransferEngine _engine;
    private readonly IEnumerable<IPosPaymentProvider> _providers;
    private readonly PosOptions _options;
    private readonly BankSecurityClock _clock;

    public PosService(IApplicationDbContext db, CmsAccessService access, BankLedger ledger, BankTransferEngine engine, IEnumerable<IPosPaymentProvider> providers,
        IOptions<PosOptions> options, BankSecurityClock clock)
    {
        _db = db;
        _access = access;
        _ledger = ledger;
        _engine = engine;
        _providers = providers;
        _options = options.Value;
        _clock = clock;
    }

    private DateTime Now => _clock.GetUtcNow().UtcDateTime;
    private static string Fmt(long minor) => BankMoney.Format(minor, Aed);

    // ---------------------------------------------------------------- Who is asking

    private sealed record Merchant(BankCustomer Customer, BankCustomerMember Member);

    /// <summary>A member of an active business customer. <paramref name="setup"/>: owner or admin; <paramref name="sell"/>: may take payments.</summary>
    private async Task<Merchant> MerchantAsync(string reference, CancellationToken ct, bool setup = false, bool sell = false)
    {
        var userId = _access.RequireUserId();
        var customer = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Reference == reference, ct) ?? throw CmsException.NotFound("The customer");
        var member = await _db.BankCustomerMembers.AsNoTracking()
            .FirstOrDefaultAsync(m => m.CustomerId == customer.Id && m.UserId == userId && m.Status == "active", ct) ?? throw CmsException.NotFound("The customer");
        if (customer.Type != BankCustomerTypes.Business) throw CmsException.Conflict("BUSINESS_ONLY", "Diraco POS is for business accounts.");
        if (setup && !BankMemberRoles.CanManageMembers(member.Role)) throw CmsException.Forbidden($"Your role ({member.Role}) can't set up the POS.");
        if (sell)
        {
            if (!BankMemberRoles.CanInitiate(member.Role)) throw CmsException.Forbidden($"Your role ({member.Role}) can't take payments.");
            if (customer.Status != BankCustomerStatuses.Active) throw CmsException.Conflict("CUSTOMER_NOT_ACTIVE", "The business account isn't approved yet.");
        }
        if (setup || sell) await BillingGate.RequireAsync(_db, customer.Id, BillingFeatures.Pos, ct);
        return new Merchant(customer, member);
    }

    private void Event(Guid customerId, string type, string subjectType, Guid? subjectId, object? data, Guid? staffId = null)
    {
        _db.PosEvents.Add(new PosEvent
        {
            CustomerId = customerId, Type = type, SubjectType = subjectType, SubjectId = subjectId, StaffId = staffId, UserId = _access.Context.UserId,
            DataJson = JsonSerializer.Serialize(data ?? new { }), AtUtc = Now
        });
        CmsAudit.Add(_db, _access.Context, "pos." + type, subjectType, subjectId?.ToString() ?? string.Empty, data ?? new { });
    }

    private static long Money(string? text, string field, bool allowZero = false)
    {
        var v = BankMoney.Parse(text, Aed, out var error);
        if (v is null || v < 0 || (!allowZero && v == 0)) throw CmsException.Invalid("Check the amount.", new Dictionary<string, string> { [field] = error ?? "Enter an amount in AED." });
        return v.Value;
    }

    private static string Text(string? value, string field, int max, bool required = true)
    {
        var v = (value ?? string.Empty).Trim();
        if (required && v.Length == 0) throw CmsException.Invalid("Fill in the form.", new Dictionary<string, string> { [field] = "Required." });
        if (v.Length > max) throw CmsException.Invalid("Too long.", new Dictionary<string, string> { [field] = $"At most {max} characters." });
        return v;
    }

    // ---------------------------------------------------------------- Staff PINs

    /// <summary>A wrong PIN: counted in its own unit of work, since the failed request's changes are rolled back.</summary>
    private sealed class PinFailure : Exception
    {
        public PinFailure(Guid staffId, CmsException error) : base(error.Message) { StaffId = staffId; Error = error; }
        public Guid StaffId { get; }
        public CmsException Error { get; }
    }

    private async Task<T> WithPinAsync<T>(Func<Task<T>> attempt, CancellationToken ct)
    {
        try
        {
            return await _ledger.AtomicAsync(attempt, ct);
        }
        catch (PinFailure failure)
        {
            await _ledger.AtomicAsync(async () =>
            {
                var staff = await _db.PosStaff.FirstAsync(s => s.Id == failure.StaffId, ct);
                staff.FailedPins++;
                if (staff.FailedPins >= MaxPinFailures)
                {
                    staff.LockedUntilUtc = Now.AddMinutes(15);
                    staff.FailedPins = 0;
                }
                Event(staff.CustomerId, "staff.pin_failed", "pos-staff", staff.Id, new { locked = staff.LockedUntilUtc is not null }, staff.Id);
                return true;
            }, ct);
            throw failure.Error;
        }
    }

    /// <summary>Checks a staff member's PIN (call inside <see cref="WithPinAsync{T}"/>). Locked for 15 minutes after five wrong PINs.</summary>
    private async Task<PosStaff> StaffAsync(Guid customerId, Guid? staffId, string? pin, CancellationToken ct, bool authoriser = false, bool manager = false)
    {
        var staff = staffId is { } id ? await _db.PosStaff.FirstOrDefaultAsync(s => s.Id == id && s.CustomerId == customerId, ct) : null;
        if (staff is null || staff.Status != "active") throw new CmsException(403, "STAFF_INVALID", "Choose an active staff member.");
        if (staff.LockedUntilUtc > Now) throw new CmsException(423, "STAFF_LOCKED", $"Too many wrong PINs. Try again after {staff.LockedUntilUtc:HH:mm} UTC.");
        if (!PosPins.Verify(pin, staff.PinHash)) throw new PinFailure(staff.Id, new CmsException(403, "PIN_INVALID", "The PIN isn't right."));
        staff.FailedPins = 0;
        staff.LockedUntilUtc = null;
        if (manager && staff.Role != PosStaffRoles.Manager) throw CmsException.Forbidden("A manager must approve this.");
        if (authoriser && !PosStaffRoles.CanAuthorise(staff.Role)) throw CmsException.Forbidden("A supervisor or manager must approve this.");
        return staff;
    }

    // ---------------------------------------------------------------- Providers

    public List<PosProviderDto> Providers() =>
        _providers.Select(p => new PosProviderDto(p.Key, p.Name, p.Mode, p.Problem is null, p.Problem, p.DeviceKinds)).ToList();

    private IPosPaymentProvider Provider(string key) =>
        _providers.FirstOrDefault(p => p.Key == key) ?? throw CmsException.Conflict("PROVIDER_UNKNOWN", $"The payment provider '{key}' isn't connected.");

    // ---------------------------------------------------------------- Locations

    public async Task<List<PosLocationDto>> LocationsAsync(string reference, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        return (await _db.PosLocations.AsNoTracking().Where(l => l.CustomerId == m.Customer.Id).OrderBy(l => l.Name).ToListAsync(ct)).Select(Dto).ToList();
    }

    private static PosLocationDto Dto(PosLocation l) => new(l.Id, l.Name, l.Address, l.Emirate, l.Status);

    public async Task<PosLocationDto> SaveLocationAsync(string reference, Guid? id, PosLocationInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MerchantAsync(reference, ct, setup: true);
        var l = id is { } lid
            ? await _db.PosLocations.FirstOrDefaultAsync(x => x.Id == lid && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The location")
            : new PosLocation { CustomerId = m.Customer.Id };
        if (id is null || input.Name is not null) l.Name = Text(input.Name, "name", 80);
        if (id is null || input.Address is not null) l.Address = Text(input.Address, "address", 200, required: false);
        if (input.Emirate is not null || id is null)
        {
            var e = (input.Emirate ?? "dubai").Trim().ToLowerInvariant();
            if (!PosEmirates.All.Contains(e)) throw CmsException.Invalid("Choose an emirate.", new { emirate = string.Join(", ", PosEmirates.All) });
            l.Emirate = e;
        }
        if (input.Status is { } st)
        {
            if (st is not ("active" or "closed")) throw CmsException.Invalid("Unknown status.", new { status = "active or closed" });
            l.Status = st;
        }
        if (id is null) _db.PosLocations.Add(l);
        Event(m.Customer.Id, id is null ? "location.created" : "location.updated", "pos-location", l.Id, new { l.Name, l.Emirate, l.Status });
        return Dto(l);
    }, ct);

    // ---------------------------------------------------------------- Staff

    public async Task<List<PosStaffDto>> StaffListAsync(string reference, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        return (await _db.PosStaff.AsNoTracking().Where(s => s.CustomerId == m.Customer.Id).OrderBy(s => s.Name).ToListAsync(ct)).Select(Dto).ToList();
    }

    private PosStaffDto Dto(PosStaff s) => new(s.Id, s.Name, s.Role, s.Status, s.LockedUntilUtc > Now);

    public async Task<PosStaffDto> SaveStaffAsync(string reference, Guid? id, PosStaffInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MerchantAsync(reference, ct, setup: true);
        var s = id is { } sid
            ? await _db.PosStaff.FirstOrDefaultAsync(x => x.Id == sid && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The staff member")
            : new PosStaff { CustomerId = m.Customer.Id };
        if (id is null || input.Name is not null) s.Name = Text(input.Name, "name", 80);
        if (id is null || input.Role is not null)
        {
            var role = (input.Role ?? string.Empty).Trim().ToLowerInvariant();
            if (!PosStaffRoles.All.Contains(role)) throw CmsException.Invalid("Choose a role.", new { role = "cashier, supervisor or manager" });
            s.Role = role;
        }
        if (id is null || input.Pin is not null)
        {
            if (!PosPins.IsValid(input.Pin)) throw CmsException.Invalid("Choose a PIN.", new { pin = "4 to 8 digits." });
            s.PinHash = PosPins.Hash(input.Pin!);
            s.FailedPins = 0;
            s.LockedUntilUtc = null;
        }
        if (input.Status is { } st)
        {
            if (st is not ("active" or "disabled")) throw CmsException.Invalid("Unknown status.", new { status = "active or disabled" });
            s.Status = st;
        }
        if (id is null) _db.PosStaff.Add(s);
        Event(m.Customer.Id, id is null ? "staff.created" : "staff.updated", "pos-staff", s.Id, new { s.Name, s.Role, s.Status, pinChanged = input.Pin is not null });
        return Dto(s);
    }, ct);

    // ---------------------------------------------------------------- Devices

    public async Task<List<PosDeviceDto>> DevicesAsync(string reference, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        return (await _db.PosDevices.AsNoTracking().Where(d => d.CustomerId == m.Customer.Id).OrderBy(d => d.Name).ToListAsync(ct)).Select(Dto).ToList();
    }

    private static PosDeviceDto Dto(PosDevice d) =>
        new(d.Id, d.LocationId, d.Name, d.Kind, d.Provider, d.ProviderTerminalId, d.Integrity, d.Status, PosDeviceKinds.TakesCards(d.Kind));

    public async Task<PosDeviceDto> RegisterDeviceAsync(string reference, PosDeviceInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MerchantAsync(reference, ct, setup: true);
        var location = input.LocationId is { } lid ? await _db.PosLocations.AsNoTracking().FirstOrDefaultAsync(l => l.Id == lid && l.CustomerId == m.Customer.Id && l.Status == "active", ct) : null;
        if (location is null) throw CmsException.Invalid("Choose a location.", new { locationId = "An active location of this business." });
        var kind = (input.Kind ?? PosDeviceKinds.Counter).Trim().ToLowerInvariant();
        if (!PosDeviceKinds.All.Contains(kind)) throw CmsException.Invalid("Choose a device kind.", new { kind = string.Join(", ", PosDeviceKinds.All) });
        var providerKey = PosDeviceKinds.TakesCards(kind) ? (input.Provider ?? "sandbox").Trim().ToLowerInvariant() : "none";
        if (PosDeviceKinds.TakesCards(kind))
        {
            var provider = Provider(providerKey);
            if (!provider.DeviceKinds.Contains(kind)) throw CmsException.Invalid("This provider doesn't support that device.", new { kind });
        }
        var d = new PosDevice
        {
            CustomerId = m.Customer.Id, LocationId = location.Id, Name = Text(input.Name, "name", 80), Kind = kind, Provider = providerKey,
            ProviderTerminalId = string.IsNullOrWhiteSpace(input.ProviderTerminalId) ? null : Text(input.ProviderTerminalId, "providerTerminalId", 100)
        };
        _db.PosDevices.Add(d);
        Event(m.Customer.Id, "device.registered", "pos-device", d.Id, new { d.Name, d.Kind, d.Provider, location = location.Name });
        return Dto(d);
    }, ct);

    public async Task RevokeDeviceAsync(string reference, Guid id, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MerchantAsync(reference, ct, setup: true);
        var d = await _db.PosDevices.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The device");
        d.Status = "revoked";
        Event(m.Customer.Id, "device.revoked", "pos-device", d.Id, new { d.Name });
        return true;
    }, ct);

    // ---------------------------------------------------------------- Catalogue and stock

    public async Task<List<PosProductDto>> ProductsAsync(string reference, string? search, string? barcode, bool includeArchived, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        var q = _db.PosProducts.AsNoTracking().Where(p => p.CustomerId == m.Customer.Id);
        if (!includeArchived) q = q.Where(p => p.Status == "active");
        if (!string.IsNullOrWhiteSpace(barcode)) q = q.Where(p => p.Barcode == barcode.Trim());
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(p => p.Name.ToLower().Contains(s) || p.Sku.ToLower().Contains(s));
        }
        var products = await q.OrderBy(p => p.Name).Take(500).ToListAsync(ct);
        var ids = products.Select(p => p.Id).ToList();
        var stock = await _db.PosStock.AsNoTracking().Where(s => ids.Contains(s.ProductId)).ToListAsync(ct);
        return products.Select(p => Dto(p, p.TrackStock ? stock.Where(s => s.ProductId == p.Id).ToDictionary(s => s.LocationId, s => s.Quantity) : null)).ToList();
    }

    private static PosProductDto Dto(PosProduct p, Dictionary<Guid, long>? stock) =>
        new(p.Id, p.Sku, p.Barcode, p.Name, p.Category, Fmt(p.PriceMinor), p.VatRate, p.TrackStock, p.Status, stock);

    public async Task<PosProductDto> SaveProductAsync(string reference, Guid? id, PosProductInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MerchantAsync(reference, ct, setup: true);
        var p = id is { } pid
            ? await _db.PosProducts.FirstOrDefaultAsync(x => x.Id == pid && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The product")
            : new PosProduct { CustomerId = m.Customer.Id };
        if (id is null || input.Name is not null) p.Name = Text(input.Name, "name", 120);
        if (id is null || input.Sku is not null) p.Sku = Text(input.Sku, "sku", 40);
        if (input.Barcode is not null)
        {
            var b = input.Barcode.Trim();
            if (b.Length > 0 && (b.Length > 32 || !b.All(char.IsAsciiLetterOrDigit))) throw CmsException.Invalid("Check the barcode.", new { barcode = "Letters and digits, at most 32." });
            p.Barcode = b.Length == 0 ? null : b;
        }
        if (input.Category is not null) p.Category = Text(input.Category, "category", 60, required: false);
        if (id is null || input.Price is not null) p.PriceMinor = Money(input.Price, "price", allowZero: true);
        if (id is null || input.VatRate is not null)
        {
            var rate = (input.VatRate ?? PosVat.Standard).Trim().ToLowerInvariant();
            if (!PosVat.Rates.Contains(rate)) throw CmsException.Invalid("Choose the VAT rate.", new { vatRate = "standard, zero or exempt" });
            p.VatRate = rate;
        }
        if (input.TrackStock is { } track) p.TrackStock = track;
        if (input.Status is { } st)
        {
            if (st is not ("active" or "archived")) throw CmsException.Invalid("Unknown status.", new { status = "active or archived" });
            p.Status = st;
        }
        if (await _db.PosProducts.AnyAsync(x => x.CustomerId == m.Customer.Id && x.Id != p.Id && x.Sku == p.Sku, ct))
            throw CmsException.Conflict("SKU_EXISTS", "Another product has this SKU.");
        if (p.Barcode is not null && await _db.PosProducts.AnyAsync(x => x.CustomerId == m.Customer.Id && x.Id != p.Id && x.Barcode == p.Barcode && x.Status == "active", ct))
            throw CmsException.Conflict("BARCODE_EXISTS", "Another product has this barcode.");
        if (id is null) _db.PosProducts.Add(p);
        Event(m.Customer.Id, id is null ? "product.created" : "product.updated", "pos-product", p.Id, new { p.Sku, p.Name, price = Fmt(p.PriceMinor), p.VatRate, p.Status });
        return Dto(p, null);
    }, ct);

    private async Task<PosStock> StockRowAsync(Guid customerId, Guid productId, Guid locationId, CancellationToken ct)
    {
        var row = _db.PosStock.Local.FirstOrDefault(s => s.ProductId == productId && s.LocationId == locationId)
            ?? await _db.PosStock.FirstOrDefaultAsync(s => s.ProductId == productId && s.LocationId == locationId, ct);
        if (row is not null) return row;
        row = new PosStock { CustomerId = customerId, ProductId = productId, LocationId = locationId };
        _db.PosStock.Add(row);
        return row;
    }

    private async Task MoveStockAsync(Guid customerId, Guid productId, Guid locationId, long change, string reason, Guid? orderId, Guid? staffId, string? note, CancellationToken ct)
    {
        var row = await StockRowAsync(customerId, productId, locationId, ct);
        row.Quantity += change;
        row.Version = Guid.NewGuid();
        _db.PosStockMovements.Add(new PosStockMovement
        {
            CustomerId = customerId, ProductId = productId, LocationId = locationId, Change = change, QuantityAfter = row.Quantity, Reason = reason,
            OrderId = orderId, StaffId = staffId, Note = note, AtUtc = Now
        });
    }

    /// <summary>Receives goods, corrects (adjust) or sets the counted quantity (count). Stock may go below zero on sales; it is shown, not hidden.</summary>
    public async Task<PosProductDto> StockAsync(string reference, PosStockInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MerchantAsync(reference, ct, setup: true);
        var p = input.ProductId is { } pid ? await _db.PosProducts.AsNoTracking().FirstOrDefaultAsync(x => x.Id == pid && x.CustomerId == m.Customer.Id, ct) : null;
        var l = input.LocationId is { } lid ? await _db.PosLocations.AsNoTracking().FirstOrDefaultAsync(x => x.Id == lid && x.CustomerId == m.Customer.Id, ct) : null;
        if (p is null || l is null) throw CmsException.Invalid("Choose a product and a location.", new { productId = "Required.", locationId = "Required." });
        if (!p.TrackStock) throw CmsException.Conflict("STOCK_NOT_TRACKED", "Switch on stock tracking for this product first.");
        var reason = (input.Reason ?? string.Empty).Trim().ToLowerInvariant();
        var row = await StockRowAsync(m.Customer.Id, p.Id, l.Id, ct);
        var change = reason switch
        {
            "receive" when input.Quantity > 0 => input.Quantity,
            "adjust" when input.Quantity != 0 => input.Quantity,
            "count" when input.Quantity >= 0 => input.Quantity - row.Quantity,
            _ => throw CmsException.Invalid("Check the stock change.", new { reason = "receive (more than 0), adjust (not 0) or count (0 or more)" })
        };
        if (Math.Abs(input.Quantity) > 1_000_000) throw CmsException.Invalid("Too many.", new { quantity = "At most 1,000,000." });
        if (change != 0) await MoveStockAsync(m.Customer.Id, p.Id, l.Id, change, reason, null, null, input.Note is null ? null : Text(input.Note, "note", 200, false), ct);
        Event(m.Customer.Id, "stock." + reason, "pos-product", p.Id, new { location = l.Name, change, after = row.Quantity });
        return Dto(p, new Dictionary<Guid, long> { [l.Id] = row.Quantity });
    }, ct);

    // ---------------------------------------------------------------- Shoppers

    public async Task<List<PosCustomerDto>> CustomersAsync(string reference, string? search, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        var q = _db.PosCustomers.AsNoTracking().Where(c => c.CustomerId == m.Customer.Id);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            q = q.Where(c => c.Name.ToLower().Contains(s) || (c.Phone != null && c.Phone.Contains(s)) || (c.Email != null && c.Email.ToLower().Contains(s)));
        }
        return (await q.OrderBy(c => c.Name).Take(200).ToListAsync(ct)).Select(c => new PosCustomerDto(c.Id, c.Name, c.Phone, c.Email, c.Notes)).ToList();
    }

    public async Task<PosCustomerDto> SaveCustomerAsync(string reference, Guid? id, PosCustomerInput input, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var m = await MerchantAsync(reference, ct, sell: true);
        var c = id is { } cid
            ? await _db.PosCustomers.FirstOrDefaultAsync(x => x.Id == cid && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The shopper")
            : new PosCustomer { CustomerId = m.Customer.Id };
        if (id is null || input.Name is not null) c.Name = Text(input.Name, "name", 100);
        if (input.Phone is not null) c.Phone = Text(input.Phone, "phone", 30, false) is { Length: > 0 } ph ? ph : null;
        if (input.Email is not null)
        {
            var e = Text(input.Email, "email", 200, false);
            if (e.Length > 0 && !e.Contains('@')) throw CmsException.Invalid("Check the email.", new { email = "Not an email address." });
            c.Email = e.Length > 0 ? e : null;
        }
        if (input.Notes is not null) c.Notes = Text(input.Notes, "notes", 500, false);
        if (id is null) _db.PosCustomers.Add(c);
        Event(m.Customer.Id, id is null ? "shopper.created" : "shopper.updated", "pos-customer", c.Id, null);
        return new PosCustomerDto(c.Id, c.Name, c.Phone, c.Email, c.Notes);
    }, ct);

    // ---------------------------------------------------------------- Shifts and the cash drawer

    /// <summary>Saved cash movements of a shift (call it before adding new ones in the same unit of work).</summary>
    private async Task<long> ExpectedCashAsync(Guid shiftId, CancellationToken ct) =>
        await _db.PosCashMovements.Where(c => c.ShiftId == shiftId).SumAsync(c => (long?)c.AmountMinor, ct) ?? 0;

    private async Task<PosShiftDto> ShiftDtoAsync(PosShift s, CancellationToken ct)
    {
        var name = await _db.PosStaff.AsNoTracking().Where(x => x.Id == s.StaffId).Select(x => x.Name).FirstAsync(ct);
        var expected = s.ExpectedCashMinor ?? await ExpectedCashAsync(s.Id, ct);
        return new PosShiftDto(s.Id, s.LocationId, s.DeviceId, s.StaffId, name, s.Status, s.OpenedAtUtc, s.ClosedAtUtc, Fmt(s.OpeningFloatMinor), Fmt(expected),
            s.CountedCashMinor is { } c ? Fmt(c) : null, s.DifferenceMinor is { } d ? Fmt(d) : null);
    }

    public async Task<List<PosShiftDto>> ShiftsAsync(string reference, string? status, CancellationToken ct)
    {
        var m = await MerchantAsync(reference, ct);
        var q = _db.PosShifts.AsNoTracking().Where(s => s.CustomerId == m.Customer.Id);
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(s => s.Status == status);
        var list = new List<PosShiftDto>();
        foreach (var s in await q.OrderByDescending(s => s.OpenedAtUtc).Take(100).ToListAsync(ct)) list.Add(await ShiftDtoAsync(s, ct));
        return list;
    }

    public async Task<PosShiftDto> OpenShiftAsync(string reference, PosShiftOpenInput input, CancellationToken ct)
    {
        var id = await WithPinAsync(async () =>
        {
            var m = await MerchantAsync(reference, ct, sell: true);
            var device = input.DeviceId is { } did ? await _db.PosDevices.AsNoTracking().FirstOrDefaultAsync(d => d.Id == did && d.CustomerId == m.Customer.Id && d.Status == "active", ct) : null;
            if (device is null) throw CmsException.Invalid("Choose an active device.", new { deviceId = "Required." });
            var staff = await StaffAsync(m.Customer.Id, input.StaffId, input.Pin, ct);
            if (await _db.PosShifts.AnyAsync(s => s.DeviceId == device.Id && s.Status == "open", ct))
                throw CmsException.Conflict("SHIFT_OPEN", "This device already has an open shift. Close it first.");
            var opening = string.IsNullOrWhiteSpace(input.OpeningFloat) ? 0 : Money(input.OpeningFloat, "openingFloat", allowZero: true);
            var s = new PosShift
            {
                CustomerId = m.Customer.Id, LocationId = device.LocationId, DeviceId = device.Id, StaffId = staff.Id, OpenedAtUtc = Now, OpeningFloatMinor = opening
            };
            _db.PosShifts.Add(s);
            if (opening > 0)
                _db.PosCashMovements.Add(new PosCashMovement { CustomerId = m.Customer.Id, ShiftId = s.Id, Type = "float", AmountMinor = opening, StaffId = staff.Id, AtUtc = Now });
            Event(m.Customer.Id, "shift.opened", "pos-shift", s.Id, new { device = device.Name, float_ = Fmt(opening) }, staff.Id);
            return s.Id;
        }, ct);
        return await ShiftDtoAsync(await _db.PosShifts.AsNoTracking().FirstAsync(s => s.Id == id, ct), ct);
    }

    /// <summary>Counts the drawer and closes the shift: expected cash (float + cash sales − cash refunds ± pay in/out) against what was counted.</summary>
    public async Task<PosShiftDto> CloseShiftAsync(string reference, Guid id, PosShiftCloseInput input, CancellationToken ct)
    {
        await WithPinAsync(async () =>
        {
            var m = await MerchantAsync(reference, ct, sell: true);
            var s = await _db.PosShifts.FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The shift");
            if (s.Status != "open") throw CmsException.Conflict("SHIFT_CLOSED", "This shift is already closed.");
            var staff = await StaffAsync(m.Customer.Id, input.StaffId, input.Pin, ct);
            if (staff.Id != s.StaffId && !PosStaffRoles.CanAuthorise(staff.Role)) throw CmsException.Forbidden("Only the person on the shift, a supervisor or a manager can close it.");
            if (await _db.PosPayments.AnyAsync(p => p.Status == PosPaymentStates.Pending && _db.PosOrders.Any(o => o.Id == p.OrderId && o.ShiftId == s.Id), ct))
                throw CmsException.Conflict("PAYMENT_PENDING", "A card payment on this shift is still waiting. Finish or cancel it first.");
            var counted = Money(input.CountedCash, "countedCash", allowZero: true);
            var expected = await ExpectedCashAsync(s.Id, ct);
            s.Status = "closed";
            s.ClosedAtUtc = Now;
            s.ClosedByStaffId = staff.Id;
            s.CountedCashMinor = counted;
            s.ExpectedCashMinor = expected;
            s.DifferenceMinor = counted - expected;
            s.Version = Guid.NewGuid();
            Event(m.Customer.Id, "shift.closed", "pos-shift", s.Id, new { expected = Fmt(expected), counted = Fmt(counted), difference = Fmt(counted - expected) }, staff.Id);
            return true;
        }, ct);
        return await ShiftDtoAsync(await _db.PosShifts.AsNoTracking().FirstAsync(s => s.Id == id, ct), ct);
    }

    /// <summary>Cash put into or taken out of the drawer outside a sale (change float, a supplier paid in cash). Needs a supervisor or manager.</summary>
    public async Task<PosShiftDto> CashAsync(string reference, Guid shiftId, PosCashInput input, CancellationToken ct)
    {
        await WithPinAsync(async () =>
        {
            var m = await MerchantAsync(reference, ct, sell: true);
            var s = await _db.PosShifts.FirstOrDefaultAsync(x => x.Id == shiftId && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The shift");
            if (s.Status != "open") throw CmsException.Conflict("SHIFT_CLOSED", "This shift is closed.");
            var type = (input.Type ?? string.Empty).Trim().ToLowerInvariant();
            if (type is not ("pay_in" or "pay_out")) throw CmsException.Invalid("Choose pay_in or pay_out.", new { type = "pay_in or pay_out" });
            var amount = Money(input.Amount, "amount");
            var note = Text(input.Note, "note", 200);
            var approver = await StaffAsync(m.Customer.Id, input.Approval?.StaffId, input.Approval?.Pin, ct, authoriser: true);
            if (type == "pay_out" && await ExpectedCashAsync(s.Id, ct) < amount) throw CmsException.Conflict("NOT_ENOUGH_CASH", "The drawer doesn't hold that much cash.");
            _db.PosCashMovements.Add(new PosCashMovement
            {
                CustomerId = m.Customer.Id, ShiftId = s.Id, Type = type, AmountMinor = type == "pay_in" ? amount : -amount, StaffId = approver.Id, Note = note, AtUtc = Now
            });
            Event(m.Customer.Id, "cash." + type, "pos-shift", s.Id, new { amount = Fmt(amount), note }, approver.Id);
            return true;
        }, ct);
        return await ShiftDtoAsync(await _db.PosShifts.AsNoTracking().FirstAsync(s => s.Id == shiftId, ct), ct);
    }
}
