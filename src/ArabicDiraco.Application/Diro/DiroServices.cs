using System.Globalization;
using System.Text;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Banking;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Diro;

/// <summary>Who is calling the public DIRO API: the merchant, test or live, and whether it is a secret or publishable key.</summary>
public sealed record DiroCaller(BankCustomer Merchant, string Mode, string Kind, Guid KeyId);

/// <summary>Merchant API keys: made, listed, rotated and revoked from the dashboard; checked on every API call.</summary>
public sealed class DiroKeyService
{
    private readonly IApplicationDbContext _db;
    public DiroKeyService(IApplicationDbContext db) => _db = db;

    /// <summary>The caller of a key, or null. Revoked and expired keys don't work.</summary>
    public async Task<DiroCaller?> AuthenticateAsync(string? key, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(key) || !key.StartsWith("diro_", StringComparison.Ordinal) || key.Length > 120) return null;
        var hash = DiroIds.Hash(key);
        var k = await _db.DiroApiKeys.FirstOrDefaultAsync(x => x.SecretHash == hash, ct);
        var now = DateTime.UtcNow;
        if (k is null || k.RevokedAtUtc is not null || (k.ExpiresAtUtc is { } e && e <= now)) return null;
        var merchant = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Id == k.MerchantId, ct);
        if (merchant is null) return null;
        if (k.LastUsedAtUtc is null || k.LastUsedAtUtc < now.AddMinutes(-1))
        {
            k.LastUsedAtUtc = now;
            await _db.SaveChangesAsync(ct);
        }
        return new DiroCaller(merchant, k.Mode, k.Kind, k.Id);
    }

    public async Task<DiroCreatedApiKeyDto> CreateAsync(Guid merchantId, Guid userId, DiroApiKeyInput input, CancellationToken ct)
    {
        var mode = (input.Mode ?? DiroModes.Test).ToLowerInvariant();
        var kind = (input.Kind ?? "secret").ToLowerInvariant();
        var name = (input.Name ?? "").Trim();
        var errors = new CmsValidationErrors();
        if (!DiroModes.Valid(mode)) errors.AddOnce("mode", "Use test or live.");
        if (kind is not ("secret" or "publishable")) errors.AddOnce("kind", "Use secret or publishable.");
        if (name.Length is < 1 or > 60) errors.AddOnce("name", "Name the key (1 to 60 characters).");
        if (errors.Count > 0) throw CmsException.Invalid("Check the key.", errors);
        if (await _db.DiroApiKeys.CountAsync(k => k.MerchantId == merchantId && k.RevokedAtUtc == null, ct) >= 25)
            throw CmsException.Conflict("TOO_MANY_KEYS", "Revoke unused keys first (25 at most).");
        var secret = DiroIds.New($"diro_{(kind == "secret" ? "sk" : "pk")}_{mode}_", 40);
        var key = new DiroApiKey
        {
            MerchantId = merchantId, Mode = mode, Kind = kind, Name = name, Prefix = secret[..(secret.IndexOf('_', 8) + 6)], SecretHash = DiroIds.Hash(secret), CreatedById = userId
        };
        _db.DiroApiKeys.Add(key);
        await _db.SaveChangesAsync(ct);
        return new DiroCreatedApiKeyDto(Dto(key), secret);
    }

    /// <summary>A new key with the same name and kind; the old one keeps working for <paramref name="graceHours"/> hours.</summary>
    public async Task<DiroCreatedApiKeyDto> RotateAsync(Guid merchantId, Guid userId, Guid keyId, int graceHours, CancellationToken ct)
    {
        var old = await _db.DiroApiKeys.FirstOrDefaultAsync(k => k.Id == keyId && k.MerchantId == merchantId && k.RevokedAtUtc == null, ct)
            ?? throw CmsException.NotFound("The key");
        old.ExpiresAtUtc = DateTime.UtcNow.AddHours(Math.Clamp(graceHours, 0, 168));
        await _db.SaveChangesAsync(ct);
        return await CreateAsync(merchantId, userId, new DiroApiKeyInput { Name = old.Name, Mode = old.Mode, Kind = old.Kind }, ct);
    }

    public async Task RevokeAsync(Guid merchantId, Guid keyId, CancellationToken ct)
    {
        var k = await _db.DiroApiKeys.FirstOrDefaultAsync(x => x.Id == keyId && x.MerchantId == merchantId, ct) ?? throw CmsException.NotFound("The key");
        k.RevokedAtUtc ??= DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    public async Task<List<DiroApiKeyDto>> ListAsync(Guid merchantId, CancellationToken ct) =>
        (await _db.DiroApiKeys.AsNoTracking().Where(k => k.MerchantId == merchantId).OrderByDescending(k => k.CreatedAtUtc).ToListAsync(ct)).Select(Dto).ToList();

    private static DiroApiKeyDto Dto(DiroApiKey k) => new(k.Id, k.Name, k.Mode, k.Kind, k.Prefix + "…", k.CreatedAtUtc, k.LastUsedAtUtc, k.RevokedAtUtc, k.ExpiresAtUtc);
}

/// <summary>Merchant webhook endpoints and their deliveries.</summary>
public sealed class DiroWebhookService
{
    private readonly IApplicationDbContext _db;
    private readonly IDiroSecretBox _box;
    private readonly DiroEngine _engine;

    public DiroWebhookService(IApplicationDbContext db, IDiroSecretBox box, DiroEngine engine)
    {
        _db = db;
        _box = box;
        _engine = engine;
    }

    public async Task<DiroCreatedWebhookEndpointDto> CreateAsync(Guid merchantId, string mode, DiroWebhookEndpointInput input, CancellationToken ct)
    {
        var errors = new CmsValidationErrors();
        var url = (input.Url ?? "").Trim();
        if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || !(u.Scheme == "https" || (mode == DiroModes.Test && u.Scheme == "http")) || url.Length > 500)
            errors.AddOnce("url", mode == DiroModes.Live ? "Use an https address." : "Use an http(s) address.");
        var events = input.Events is { Count: > 0 } ev ? ev.Select(e => e.Trim()).Distinct().ToList() : new List<string> { "*" };
        if (events.Any(e => e != "*" && !DiroEvents.All.Contains(e))) errors.AddOnce("events", $"Unknown event. Use * or: {string.Join(", ", DiroEvents.All)}.");
        if (!DiroModes.Valid(mode)) errors.AddOnce("mode", "Use test or live.");
        if (errors.Count > 0) throw CmsException.Invalid("Check the endpoint.", errors);
        if (await _db.DiroWebhookEndpoints.CountAsync(e => e.MerchantId == merchantId && e.Status == "active", ct) >= 16)
            throw CmsException.Conflict("TOO_MANY_ENDPOINTS", "At most 16 active endpoints.");
        var secret = DiroIds.New("whsec_", 40);
        var endpoint = new DiroWebhookEndpoint
        {
            MerchantId = merchantId, Mode = mode, Url = url, Events = string.Join(',', events), SecretCipher = _box.Protect(secret), SecretPrefix = secret[..10],
            Description = DiroEngine.Cut(input.Description?.Trim(), 200)
        };
        _db.DiroWebhookEndpoints.Add(endpoint);
        await _db.SaveChangesAsync(ct);
        return new DiroCreatedWebhookEndpointDto(Dto(endpoint), secret);
    }

    public async Task<List<DiroWebhookEndpointDto>> ListAsync(Guid merchantId, CancellationToken ct) =>
        (await _db.DiroWebhookEndpoints.AsNoTracking().Where(e => e.MerchantId == merchantId && e.Status != "deleted").OrderByDescending(e => e.CreatedAtUtc).ToListAsync(ct))
        .Select(Dto).ToList();

    public async Task DeleteAsync(Guid merchantId, Guid id, CancellationToken ct)
    {
        var e = await _db.DiroWebhookEndpoints.FirstOrDefaultAsync(x => x.Id == id && x.MerchantId == merchantId, ct) ?? throw CmsException.NotFound("The endpoint");
        e.Status = "deleted";
        await _db.SaveChangesAsync(ct);
    }

    public async Task<DiroCreatedWebhookEndpointDto> RotateSecretAsync(Guid merchantId, Guid id, CancellationToken ct)
    {
        var e = await _db.DiroWebhookEndpoints.FirstOrDefaultAsync(x => x.Id == id && x.MerchantId == merchantId && x.Status != "deleted", ct) ?? throw CmsException.NotFound("The endpoint");
        var secret = DiroIds.New("whsec_", 40);
        e.SecretCipher = _box.Protect(secret);
        e.SecretPrefix = secret[..10];
        e.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        return new DiroCreatedWebhookEndpointDto(Dto(e), secret);
    }

    /// <summary>Sends a <c>ping</c>-style test event to one endpoint.</summary>
    public async Task SendTestAsync(Guid merchantId, Guid id, CancellationToken ct)
    {
        var e = await _db.DiroWebhookEndpoints.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.MerchantId == merchantId && x.Status == "active", ct) ?? throw CmsException.NotFound("The endpoint");
        var evt = new DiroWebhookEvent { PublicId = DiroIds.New("evt_"), MerchantId = merchantId, Mode = e.Mode, Type = "webhook.test" };
        evt.PayloadJson = System.Text.Json.JsonSerializer.Serialize(new { id = evt.PublicId, @object = "event", type = evt.Type, mode = e.Mode, created = evt.CreatedAtUtc, data = new { @object = new { message = "Test event from DIRO." } } });
        _db.DiroWebhookEvents.Add(evt);
        _db.DiroWebhookDeliveries.Add(new DiroWebhookDelivery { EventId = evt.Id, EndpointId = e.Id });
        await _db.SaveChangesAsync(ct);
    }

    public async Task<DiroPage<DiroWebhookDeliveryDto>> DeliveriesAsync(Guid? merchantId, string? status, int page, int pageSize, CancellationToken ct)
    {
        page = Math.Clamp(page, 1, 10_000);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var q = from d in _db.DiroWebhookDeliveries.AsNoTracking()
                join e in _db.DiroWebhookEvents.AsNoTracking() on d.EventId equals e.Id
                join ep in _db.DiroWebhookEndpoints.AsNoTracking() on d.EndpointId equals ep.Id
                where merchantId == null || e.MerchantId == merchantId
                where status == null || d.Status == status
                select new { d, e.PublicId, e.Type, ep.Url };
        var total = await q.CountAsync(ct);
        var items = await q.OrderByDescending(x => x.d.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new DiroPage<DiroWebhookDeliveryDto>(items.Select(x => new DiroWebhookDeliveryDto(x.d.Id, x.PublicId, x.Type, x.d.EndpointId, x.Url, x.d.Status,
            x.d.Attempts, x.d.ResponseStatus, x.d.DurationMs, x.d.LastError, x.d.NextAttemptAtUtc, x.d.DeliveredAtUtc, x.d.CreatedAtUtc)).ToList(), total, page, pageSize);
    }

    /// <summary>Sends a failed or dead delivery again now.</summary>
    public async Task RetryAsync(Guid? merchantId, Guid deliveryId, CancellationToken ct)
    {
        var d = await (from x in _db.DiroWebhookDeliveries
                       join e in _db.DiroWebhookEvents on x.EventId equals e.Id
                       where x.Id == deliveryId && (merchantId == null || e.MerchantId == merchantId)
                       select x).FirstOrDefaultAsync(ct) ?? throw CmsException.NotFound("The delivery");
        if (d.Status == "delivered") throw CmsException.Conflict("ALREADY_DELIVERED", "This delivery already succeeded.");
        d.Status = "pending";
        d.NextAttemptAtUtc = DateTime.UtcNow;
        d.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    public string Secret(DiroWebhookEndpoint e) => _box.Unprotect(e.SecretCipher);

    /// <summary>Back-off after a failed try: 1 min, 5 min, 30 min, 2 h, 6 h, 12 h, 24 h; after 8 tries the delivery is dead.</summary>
    public static TimeSpan? NextDelay(int attempts) => attempts switch
    {
        1 => TimeSpan.FromMinutes(1),
        2 => TimeSpan.FromMinutes(5),
        3 => TimeSpan.FromMinutes(30),
        4 => TimeSpan.FromHours(2),
        5 => TimeSpan.FromHours(6),
        6 => TimeSpan.FromHours(12),
        7 => TimeSpan.FromHours(24),
        _ => null
    };

    private static DiroWebhookEndpointDto Dto(DiroWebhookEndpoint e) =>
        new(e.Id, e.Mode, e.Url, e.Events.Split(',', StringSplitOptions.RemoveEmptyEntries), e.Status, e.SecretPrefix + "…", e.Description, e.CreatedAtUtc);
}

/// <summary>
/// Payment requests and payment links: someone asks to be paid, a payer pays through a provider on Diro, and the payment
/// shows in both people's histories. Paying a person (not a business) in live mode needs the peer-to-peer approval.
/// </summary>
public sealed class DiroRequestService
{
    private readonly IApplicationDbContext _db;
    private readonly DiroEngine _engine;

    public DiroRequestService(IApplicationDbContext db, DiroEngine engine)
    {
        _db = db;
        _engine = engine;
    }

    public async Task<DiroPaymentRequestDto> CreateAsync(BankCustomer requester, string mode, string kind, DiroPaymentRequestInput input, DiroPaymentLinkInput? link,
        string? idempotencyKey, CancellationToken ct)
    {
        _engine.RequireMode(mode);
        var key = (idempotencyKey ?? DiroIds.New("auto_", 16)).Trim();
        var existing = await _db.DiroPaymentRequests.AsNoTracking().FirstOrDefaultAsync(r => r.RequesterId == requester.Id && r.Mode == mode && r.IdempotencyKey == key, ct);
        if (existing is not null) return await DtoAsync(existing, ct);
        if (requester.Status != "active") throw CmsException.Conflict("ACCOUNT_NOT_ACTIVE", "Your account can receive payments once its verification is complete.");
        RequirePeerToPeer(requester, mode);
        var errors = new CmsValidationErrors();
        var currency = ((link?.Currency ?? input.Currency) ?? "").Trim().ToUpperInvariant();
        if (!DiroMoney.ValidCurrency(currency)) errors.AddOnce("currency", $"Use one of {string.Join(", ", DiroMoney.Currencies)}.");
        var amount = link?.Amount ?? input.Amount;
        var open = kind == "link" && (link?.Amount is null or 0);
        if (!open && (amount is null or <= 0 || amount > DiroMoney.MaxAmountMinor)) errors.AddOnce("amount", "Send an amount in minor units (cents), above zero.");
        var description = ((link?.Description ?? input.Description) ?? "").Trim();
        var title = link?.Title?.Trim();
        if (kind == "link" && title is not { Length: >= 2 and <= 80 }) errors.AddOnce("title", "Give the link a title (2 to 80 characters).");
        if (kind == "request" && description.Length is < 1 or > 255) errors.AddOnce("description", "Say what it is for (1 to 255 characters).");
        if (description.Length > 255) errors.AddOnce("description", "At most 255 characters.");
        Guid? payerId = null;
        string? payerEmail = null;
        if (kind == "request")
        {
            var payer = (input.Payer ?? "").Trim();
            if (payer.Length == 0) errors.AddOnce("payer", "Who should pay: a DIRO account reference or an email address.");
            else if (payer.Contains('@')) payerEmail = payer.ToLowerInvariant().Length <= 254 ? payer.ToLowerInvariant() : null;
            else
            {
                payerId = await _db.BankCustomers.AsNoTracking().Where(c => c.Reference == payer).Select(c => (Guid?)c.Id).FirstOrDefaultAsync(ct);
                if (payerId is null) errors.AddOnce("payer", "No DIRO account with this reference.");
                else if (payerId == requester.Id) errors.AddOnce("payer", "You can't ask yourself to pay.");
            }
        }
        var days = (kind == "link" ? link?.ExpiresInDays : input.ExpiresInDays) ?? (kind == "link" ? 365 : _engine.Options.RequestExpiryDays);
        if (days is < 1 or > 365) errors.AddOnce("expiresInDays", "Use 1 to 365 days.");
        if (errors.Count > 0) throw CmsException.Invalid(kind == "link" ? "Check the payment link." : "Check the request.", errors);

        var r = new DiroPaymentRequest
        {
            PublicId = DiroIds.New(kind == "link" ? "plink_" : "req_"), Kind = kind, Mode = mode, RequesterId = requester.Id, PayerId = payerId, PayerEmail = payerEmail,
            AmountMinor = open ? 0 : amount!.Value, OpenAmount = open, Currency = currency, Description = description, Title = title, Reusable = kind == "link" && link is { Reusable: true },
            ExpiresAtUtc = DateTime.UtcNow.AddDays(days), IdempotencyKey = key
        };
        _db.DiroPaymentRequests.Add(r);
        if (payerId is { } pid)
            _db.BankNotifications.Add(new BankNotification
            {
                CustomerId = pid, Type = "diro.request", Title = "Payment request",
                Body = DiroEngine.Cut($"{requester.DisplayName} asks you to pay {DiroMoney.Major(r.AmountMinor)} {currency}: {description}.", 500)!, Link = "/requests"
            });
        await _db.SaveChangesAsync(ct);
        var dto = await DtoAsync(r, ct);
        await _engine.EmitAsync(requester.Id, mode, DiroEvents.RequestCreated, r.PublicId, dto, ct);
        return dto;
    }

    private void RequirePeerToPeer(BankCustomer beneficiary, string mode)
    {
        if (beneficiary.Type == BankCustomerTypes.Personal && mode == DiroModes.Live && !_engine.Options.LivePeerToPeerApproved)
            throw new CmsException(403, "P2P_NOT_APPROVED", "Paying people in live mode needs DIRO's payment licence first. Use test mode.");
    }

    public async Task<DiroPaymentRequest> FindAsync(string publicId, CancellationToken ct) =>
        await _db.DiroPaymentRequests.AsNoTracking().FirstOrDefaultAsync(r => r.PublicId == publicId, ct) ?? throw CmsException.NotFound("The request");

    /// <summary>A payer pays a request or link: a DIRO payment to the requester, through a provider, starts.</summary>
    public async Task<DiroPaymentDto> PayAsync(string publicId, string? method, long? typedAmount, string? payerEmail, string? payerReference, string idempotencyKey,
        Guid? payerCustomerId, CancellationToken ct)
    {
        var r = await FindAsync(publicId, ct);
        var status = PublicStatus(r);
        if (status != "open") throw CmsException.Conflict("REQUEST_NOT_PAYABLE", status switch
        {
            "paid" => "This has already been paid.",
            "expired" => "This has expired. Ask for a new one.",
            _ => "This can't be paid any more."
        });
        var requester = await _db.BankCustomers.AsNoTracking().FirstAsync(c => c.Id == r.RequesterId, ct);
        RequirePeerToPeer(requester, r.Mode);
        var amount = r.OpenAmount ? typedAmount ?? 0 : r.AmountMinor;
        if (amount <= 0 || amount > DiroMoney.MaxAmountMinor) throw CmsException.Invalid("Check the payment.", new { amount = "Enter an amount above zero." });
        if (payerReference is { Length: > 0 })
            payerCustomerId ??= await _db.BankCustomers.AsNoTracking().Where(c => c.Reference == payerReference).Select(c => (Guid?)c.Id).FirstOrDefaultAsync(ct);
        payerCustomerId ??= r.PayerId;
        return await _engine.CreatePaymentAsync(requester, r.Mode, new DiroCreatePaymentInput
        {
            Amount = amount, Currency = r.Currency, Description = r.Title ?? r.Description, Reference = r.PublicId, Method = method, CustomerEmail = payerEmail
        }, idempotencyKey, r.Kind, ct, requestId: r.Id, payerCustomerId: payerCustomerId);
    }

    public async Task<DiroPaymentRequestDto> SetStatusAsync(Guid customerId, string publicId, string to, CancellationToken ct)
    {
        var r = await _db.DiroPaymentRequests.FirstOrDefaultAsync(x => x.PublicId == publicId && (x.RequesterId == customerId || x.PayerId == customerId), ct)
            ?? throw CmsException.NotFound("The request");
        if (r.Status != "open") throw CmsException.Conflict("REQUEST_CLOSED", $"This request is {r.Status}.");
        if (to == "cancelled" && r.RequesterId != customerId) throw CmsException.Forbidden("Only the requester can cancel it.");
        if (to == "declined" && r.PayerId != customerId) throw CmsException.Forbidden("Only the payer can decline it.");
        r.Status = to;
        r.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        return await DtoAsync(r, ct);
    }

    public async Task<List<DiroPaymentRequestDto>> ListAsync(Guid customerId, string? kind, CancellationToken ct)
    {
        var list = await _db.DiroPaymentRequests.AsNoTracking().Where(r => (r.RequesterId == customerId || r.PayerId == customerId) && (kind == null || r.Kind == kind))
            .OrderByDescending(r => r.CreatedAtUtc).Take(200).ToListAsync(ct);
        var dtos = new List<DiroPaymentRequestDto>();
        foreach (var r in list) dtos.Add(await DtoAsync(r, ct));
        return dtos;
    }

    public static string PublicStatus(DiroPaymentRequest r) => r.Status == "open" && r.ExpiresAtUtc <= DateTime.UtcNow ? "expired" : r.Status;

    public async Task<DiroPaymentRequestDto> DtoAsync(DiroPaymentRequest r, CancellationToken ct)
    {
        var requester = await _db.BankCustomers.AsNoTracking().Where(c => c.Id == r.RequesterId).Select(c => new { c.Reference, c.DisplayName }).FirstAsync(ct);
        var payer = r.PayerId is { } pid ? await _db.BankCustomers.AsNoTracking().Where(c => c.Id == pid).Select(c => c.Reference).FirstOrDefaultAsync(ct) : null;
        var payment = r.PaymentId is { } payId ? await _db.DiroPayments.AsNoTracking().Where(p => p.Id == payId).Select(p => p.PublicId).FirstOrDefaultAsync(ct) : null;
        return new DiroPaymentRequestDto(r.PublicId, r.Mode, PublicStatus(r), r.AmountMinor, r.Currency, r.OpenAmount ? "Open amount" : $"{DiroMoney.Major(r.AmountMinor)} {r.Currency}",
            r.Title ?? r.Description, requester.Reference, requester.DisplayName, payer, r.PayerEmail, r.ExpiresAtUtc, payment, r.CreatedAtUtc,
            r.Handle is { } h ? $"{_engine.Options.CheckoutBaseUrl.TrimEnd('/')}/t/{h}" : $"{_engine.Options.CheckoutBaseUrl.TrimEnd('/')}/r/{r.PublicId}",
            r.Kind, r.Title, r.OpenAmount, r.Reusable, r.PaymentCount, r.Kind == "request" ? null : r.Description, r.Handle);
    }

    // ---------------------------------------------------------------- Personal pay links (diro.../t/{token})

    private static readonly System.Text.RegularExpressions.Regex TokenShape = new("^[0-9a-z]{20}$", System.Text.RegularExpressions.RegexOptions.CultureInvariant);

    /// <summary>A pay-link token as it must look: 20 random lower-case letters and digits (about 103 bits), so nobody can guess one.</summary>
    public static string? NormalizePayToken(string? raw)
    {
        var t = (raw ?? "").Trim();
        return TokenShape.IsMatch(t) ? t : null;
    }

    /// <summary>The account's personal pay link in this mode, if it has one.</summary>
    public async Task<DiroPaymentRequestDto?> PayLinkAsync(Guid customerId, string mode, CancellationToken ct)
    {
        var r = await _db.DiroPaymentRequests.AsNoTracking()
            .FirstOrDefaultAsync(x => x.RequesterId == customerId && x.Mode == mode && x.Handle != null && x.Status == "open", ct);
        return r is null ? null : await DtoAsync(r, ct);
    }

    /// <summary>
    /// Makes the account's personal pay link: a reusable open-amount link "Pay {name}" at diro.../t/{token}, where the
    /// token is random and secret. Asked again, it gives the same link a new token: the old address stops working at
    /// once (for a link that was shared too widely), and the payments made so far stay on the link.
    /// </summary>
    public async Task<DiroPaymentRequestDto> NewPayLinkAsync(BankCustomer customer, string mode, CancellationToken ct)
    {
        _engine.RequireMode(mode);
        var r = await _db.DiroPaymentRequests.FirstOrDefaultAsync(x => x.RequesterId == customer.Id && x.Mode == mode && x.Handle != null && x.Status == "open", ct);
        if (r is null)
        {
            var created = await CreateAsync(customer, mode, "link", new DiroPaymentRequestInput(),
                new DiroPaymentLinkInput { Currency = "EUR", Title = DiroEngine.Cut($"Pay {customer.DisplayName}", 80), Reusable = true, ExpiresInDays = 365 },
                null, ct);
            r = await _db.DiroPaymentRequests.FirstAsync(x => x.PublicId == created.Id, ct);
        }
        for (var attempt = 0; ; attempt++)
        {
            r.Handle = DiroIds.New("", 20);
            r.ExpiresAtUtc = DateTime.UtcNow.AddYears(5);
            r.UpdatedAtUtc = DateTime.UtcNow;
            try
            {
                await _db.SaveChangesAsync(ct);
                break;
            }
            catch (DbUpdateException) when (attempt < 2)
            {
                // Two equal random tokens: practically never. Draw again.
            }
        }
        return await DtoAsync(r, ct);
    }

    /// <summary>The open link behind a pay-link token: live once live payments are approved, else test.</summary>
    public async Task<DiroPaymentRequest> FindByPayTokenAsync(string? raw, CancellationToken ct)
    {
        var token = NormalizePayToken(raw) ?? throw CmsException.NotFound("The pay link");
        var mode = _engine.Options.LiveApproved ? DiroModes.Live : DiroModes.Test;
        return await _db.DiroPaymentRequests.AsNoTracking().FirstOrDefaultAsync(x => x.Handle == token && x.Mode == mode && x.Status == "open", ct)
            ?? throw CmsException.NotFound("The pay link");
    }

    /// <summary>
    /// Sends money to another DIRO account holder: the sender pays the recipient through a provider (card, iDEAL, Wero...).
    /// The money goes from the sender's own bank or card to the provider and is owed to the recipient, settled by the provider.
    /// In live mode this needs <c>Diro:LivePeerToPeerApproved</c> (a payment licence), like any payment to a person.
    /// </summary>
    public async Task<DiroPaymentDto> SendAsync(BankCustomer sender, string mode, string recipientReference, long amount, string currency, string? description,
        string? method, string idempotencyKey, CancellationToken ct)
    {
        _engine.RequireMode(mode);
        var recipient = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Reference == recipientReference.Trim(), ct)
            ?? throw CmsException.Invalid("Check the transfer.", new { to = "No DIRO account with this reference." });
        if (recipient.Id == sender.Id) throw CmsException.Invalid("Check the transfer.", new { to = "You can't send money to yourself." });
        RequirePeerToPeer(recipient, mode);
        return await _engine.CreatePaymentAsync(recipient, mode, new DiroCreatePaymentInput
        {
            Amount = amount, Currency = currency, Description = string.IsNullOrWhiteSpace(description) ? $"From {sender.DisplayName}" : description.Trim(),
            Method = method, CustomerEmail = sender.Email
        }, idempotencyKey, "send", ct, payerCustomerId: sender.Id);
    }
}

/// <summary>What a DIRO account holder or merchant sees: transactions, overview figures and exports, from real records only.</summary>
public sealed class DiroReportService
{
    private readonly IApplicationDbContext _db;
    private readonly DiroEngine _engine;

    public DiroReportService(IApplicationDbContext db, DiroEngine engine)
    {
        _db = db;
        _engine = engine;
    }

    /// <summary>Money in (payments to this customer as merchant or requester) and out (payments they made), newest first.</summary>
    public async Task<DiroPage<DiroTransactionDto>> TransactionsAsync(Guid customerId, string mode, int page, int pageSize, CancellationToken ct)
    {
        page = Math.Clamp(page, 1, 10_000);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var q = _db.DiroPayments.AsNoTracking().Where(p => p.Mode == mode && (p.MerchantId == customerId || p.CustomerId == customerId));
        var total = await q.CountAsync(ct);
        var items = await q.OrderByDescending(p => p.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        var ids = items.SelectMany(p => new[] { p.MerchantId, p.CustomerId ?? Guid.Empty }).Distinct().ToList();
        var names = await _db.BankCustomers.AsNoTracking().Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, c => c.DisplayName, ct);
        return new DiroPage<DiroTransactionDto>(items.Select(p =>
        {
            var incoming = p.MerchantId == customerId;
            var other = incoming ? (p.CustomerId is { } c ? names.GetValueOrDefault(c, "Payer") : "Payer") : names.GetValueOrDefault(p.MerchantId, "Merchant");
            return new DiroTransactionDto(p.PublicId, p.Source, incoming ? "in" : "out", p.Status, p.AmountMinor, p.Currency,
                $"{(incoming ? "+" : "−")}{DiroMoney.Major(p.AmountMinor)} {p.Currency}", other, p.Description, p.Method, p.Provider, p.CreatedAtUtc, p.PaidAtUtc);
        }).ToList(), total, page, pageSize);
    }

    public async Task<DiroMerchantOverviewDto> OverviewAsync(Guid merchantId, string mode, CancellationToken ct)
    {
        var since = DateTime.UtcNow.Date.AddDays(-29);
        var payments = await _db.DiroPayments.AsNoTracking().Where(p => p.MerchantId == merchantId && p.Mode == mode && p.CreatedAtUtc >= since).ToListAsync(ct);
        var balances = await _db.DiroLedgerEntries.AsNoTracking().Where(e => e.Account.StartsWith($"merchant:{merchantId:N}:{mode}:"))
            .GroupBy(e => e.Currency).Select(g => new { g.Key, Sum = g.Sum(e => e.AmountMinor) }).ToDictionaryAsync(x => x.Key, x => x.Sum, ct);
        var settled = payments.Where(p => DiroPaymentStatuses.IsSettled(p.Status)).ToList();
        var totals = settled.GroupBy(p => p.Currency).OrderBy(g => g.Key).Select(g => new DiroCurrencyTotalDto(g.Key, g.Sum(p => p.AmountMinor), g.Sum(p => p.RefundedMinor),
            g.Sum(p => p.DisputedMinor), g.Sum(p => p.FeeMinor), g.Sum(p => p.AmountMinor - p.RefundedMinor - p.DisputedMinor - p.FeeMinor), g.Count(),
            -balances.GetValueOrDefault(g.Key))).ToList();
        var days = new List<DiroDayDto>();
        foreach (var c in settled.Select(p => p.Currency).Distinct().OrderBy(c => c))
            for (var i = 13; i >= 0; i--)
            {
                var d = DateTime.UtcNow.Date.AddDays(-i);
                var list = settled.Where(p => p.Currency == c && (p.PaidAtUtc ?? p.CreatedAtUtc) >= d && (p.PaidAtUtc ?? p.CreatedAtUtc) < d.AddDays(1)).ToList();
                days.Add(new DiroDayDto(DateOnly.FromDateTime(d), c, list.Sum(p => p.AmountMinor), list.Count));
            }
        var recent = new List<DiroPaymentDto>();
        foreach (var p in payments.OrderByDescending(p => p.CreatedAtUtc).Take(8)) recent.Add(await _engine.DtoAsync(p, ct, summary: true));
        return new DiroMerchantOverviewDto(mode, totals, days, payments.GroupBy(p => p.Status).ToDictionary(g => g.Key, g => g.Count()), recent,
            await _db.DiroPaymentRequests.CountAsync(r => r.RequesterId == merchantId && r.Mode == mode && r.Status == "open" && r.ExpiresAtUtc > DateTime.UtcNow, ct),
            await _db.DiroApiKeys.CountAsync(k => k.MerchantId == merchantId && k.Mode == mode && k.RevokedAtUtc == null, ct),
            await _db.DiroWebhookEndpoints.CountAsync(e => e.MerchantId == merchantId && e.Mode == mode && e.Status == "active", ct),
            await (from d in _db.DiroWebhookDeliveries join e in _db.DiroWebhookEvents on d.EventId equals e.Id
                   where e.MerchantId == merchantId && e.Mode == mode && (d.Status == "dead" || d.Status == "retrying") select d).CountAsync(ct),
            "Figures from the last 30 days of DIRO payments. Money is held and paid out by the payment provider; \"pending settlement\" is what it still owes you, not a DIRO balance.");
    }

    /// <summary>Payments as CSV (UTF-8, comma-separated, ISO dates), up to 10,000 rows.</summary>
    public async Task<string> CsvAsync(Guid merchantId, string mode, DateTime? from, DateTime? to, CancellationToken ct)
    {
        var q = _db.DiroPayments.AsNoTracking().Where(p => p.MerchantId == merchantId && p.Mode == mode);
        if (from is { } f) q = q.Where(p => p.CreatedAtUtc >= f);
        if (to is { } t) q = q.Where(p => p.CreatedAtUtc < t);
        var rows = await q.OrderByDescending(p => p.CreatedAtUtc).Take(10_000).ToListAsync(ct);
        var sb = new StringBuilder("id,created_at,status,amount,currency,refunded,disputed,fee,method,provider,provider_payment_id,reference,description,paid_at\n");
        foreach (var p in rows)
            sb.AppendJoin(',', p.PublicId, p.CreatedAtUtc.ToString("O", CultureInfo.InvariantCulture), p.Status, DiroMoney.Major(p.AmountMinor), p.Currency,
                DiroMoney.Major(p.RefundedMinor), DiroMoney.Major(p.DisputedMinor), DiroMoney.Major(p.FeeMinor), Csv(p.Method), p.Provider, Csv(p.ProviderPaymentId),
                Csv(p.Reference), Csv(p.Description), p.PaidAtUtc?.ToString("O", CultureInfo.InvariantCulture) ?? "").Append('\n');
        return sb.ToString();
    }

    /// <summary>CSV cell: quoted, quotes doubled, and a leading = + - @ neutralised so spreadsheets don't run it as a formula.</summary>
    public static string Csv(string? v)
    {
        if (string.IsNullOrEmpty(v)) return "";
        if (v[0] is '=' or '+' or '-' or '@' or '\t' or '\r') v = "'" + v;
        return "\"" + v.Replace("\"", "\"\"") + "\"";
    }

    public async Task<List<object>> CustomersAsync(Guid merchantId, string mode, CancellationToken ct)
    {
        var rows = await _db.DiroPayments.AsNoTracking().Where(p => p.MerchantId == merchantId && p.Mode == mode && p.CustomerId != null && p.PaidAtUtc != null)
            .GroupBy(p => new { p.CustomerId, p.Currency }).Select(g => new { g.Key.CustomerId, g.Key.Currency, Count = g.Count(), Total = g.Sum(p => p.AmountMinor), Last = g.Max(p => p.PaidAtUtc) })
            .ToListAsync(ct);
        var ids = rows.Select(r => r.CustomerId!.Value).Distinct().ToList();
        var people = await _db.BankCustomers.AsNoTracking().Where(c => ids.Contains(c.Id)).ToDictionaryAsync(c => c.Id, c => new { c.Reference, c.DisplayName }, ct);
        return rows.OrderByDescending(r => r.Last).Select(r => (object)new
        {
            customer = people.GetValueOrDefault(r.CustomerId!.Value)?.Reference, name = people.GetValueOrDefault(r.CustomerId!.Value)?.DisplayName,
            r.Currency, payments = r.Count, total = r.Total, lastPaidAt = r.Last
        }).ToList();
    }

    public async Task<List<object>> SettlementsAsync(Guid merchantId, CancellationToken ct) =>
        (await _db.DiroSettlements.AsNoTracking().Where(s => s.MerchantId == merchantId).OrderByDescending(s => s.SettledAtUtc).Take(200).ToListAsync(ct))
        .Select(s => (object)new { s.Id, s.Mode, s.Provider, s.ProviderSettlementId, amount = s.AmountMinor, s.Currency, settledAt = s.SettledAtUtc }).ToList();
}

/// <summary>
/// The DIRO admin side. Reading needs <c>banking.payments: read</c>; changing providers, recording settlements and
/// re-sending dead webhooks needs <c>banking.payments: manage</c> and a fresh TOTP code (second factor).
/// </summary>
public sealed class DiroAdminService
{
    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly DiroEngine _engine;
    private readonly IDiroSecretBox _box;

    public DiroAdminService(IApplicationDbContext db, CmsAccessService access, DiroEngine engine, IDiroSecretBox box)
    {
        _db = db;
        _access = access;
        _engine = engine;
        _box = box;
    }

    public Task RequireReadAsync(CancellationToken ct) => _access.RequireAsync(BankingResources.Payments, CmsActions.Read, ct);

    /// <summary>Manage permission plus a valid, unused TOTP code.</summary>
    public async Task RequireStepUpAsync(string? code, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Payments, CmsActions.Manage, ct);
        var userId = _access.RequireUserId();
        var mfa = await _db.DiroAdminMfas.FirstOrDefaultAsync(m => m.UserId == userId && m.ConfirmedAtUtc != null, ct)
            ?? throw new CmsException(403, "MFA_REQUIRED", "Set up two-step verification first (Admin → Security).");
        // Each code works once: its step must be later than the last one used (a replay or an older code fails).
        var step = DiroTotp.MatchStep(_box.Unprotect(mfa.SecretCipher), code, DateTimeOffset.UtcNow)
            ?? throw new CmsException(403, "MFA_INVALID", "The verification code isn't right.");
        if (mfa.LastStep >= step) throw new CmsException(403, "MFA_INVALID", "This code was already used. Wait for the next one.");
        mfa.LastStep = step;
        mfa.LastUsedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
    }

    public async Task<DiroMfaSetupDto> StartMfaAsync(CancellationToken ct)
    {
        await RequireReadAsync(ct);
        var userId = _access.RequireUserId();
        var existing = await _db.DiroAdminMfas.FirstOrDefaultAsync(m => m.UserId == userId, ct);
        if (existing?.ConfirmedAtUtc is not null) throw CmsException.Conflict("MFA_ACTIVE", "Two-step verification is already on.");
        var secret = DiroTotp.NewSecret();
        if (existing is null) _db.DiroAdminMfas.Add(new DiroAdminMfa { UserId = userId, SecretCipher = _box.Protect(secret) });
        else existing.SecretCipher = _box.Protect(secret);
        await _db.SaveChangesAsync(ct);
        var email = await _db.Users.AsNoTracking().Where(u => u.Id == userId).Select(u => u.Email).FirstOrDefaultAsync(ct) ?? userId.ToString();
        return new DiroMfaSetupDto(secret, DiroTotp.OtpAuthUri("DIRO Admin", email, secret));
    }

    public async Task ConfirmMfaAsync(string? code, CancellationToken ct)
    {
        await RequireReadAsync(ct);
        var userId = _access.RequireUserId();
        var mfa = await _db.DiroAdminMfas.FirstOrDefaultAsync(m => m.UserId == userId, ct) ?? throw CmsException.NotFound("The set-up");
        var step = DiroTotp.MatchStep(_box.Unprotect(mfa.SecretCipher), code, DateTimeOffset.UtcNow)
            ?? throw new CmsException(403, "MFA_INVALID", "The code isn't right.");
        mfa.ConfirmedAtUtc = DateTime.UtcNow;
        mfa.LastStep = step;
        mfa.LastStep = DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 30;
        await _db.SaveChangesAsync(ct);
    }

    public async Task<bool> MfaOnAsync(CancellationToken ct)
    {
        var userId = _access.RequireUserId();
        return await _db.DiroAdminMfas.AnyAsync(m => m.UserId == userId && m.ConfirmedAtUtc != null, ct);
    }

    public async Task<List<DiroProviderStatusDto>> ProvidersAsync(CancellationToken ct)
    {
        var settings = await _db.DiroProviderSettings.AsNoTracking().ToListAsync(ct);
        var list = new List<DiroProviderStatusDto>();
        foreach (var name in DiroProviders.All)
            foreach (var mode in new[] { DiroModes.Test, DiroModes.Live })
            {
                var p = _engine.Provider(name);
                var configured = p?.IsConfigured(mode) == true;
                var problem = p is null ? "Not installed."
                    : name == DiroProviders.Wero && !_engine.Options.Wero.DirectApproved ? $"Direct Wero access needs an EPI merchant agreement. Wero runs through {_engine.Options.Wero.Route}."
                    : !configured ? (mode == DiroModes.Live && !_engine.Options.LiveApproved ? "Live payments aren't approved yet." : "Credentials are missing (set them in the environment).")
                    : null;
                var mine = settings.Where(s => s.Provider == name && s.Mode == mode).ToList();
                list.Add(new DiroProviderStatusDto(name, mode, configured, mine.FirstOrDefault(s => s.Method == null)?.Enabled ?? true, _engine.Options.LiveApproved,
                    mine.Where(s => s.Method != null).Select(s => new DiroMethodSwitchDto(s.Method!, s.Enabled)).ToList(), problem));
            }
        return list;
    }

    /// <summary>Switches a provider, or one of its methods, on or off for a mode. Switching on needs working credentials.</summary>
    public async Task SwitchAsync(string provider, string mode, string? method, bool enabled, string? mfaCode, CancellationToken ct)
    {
        await RequireStepUpAsync(mfaCode, ct);
        if (!DiroProviders.All.Contains(provider) || !DiroModes.Valid(mode)) throw CmsException.Invalid("Unknown provider or mode.");
        if (enabled && _engine.Provider(provider)?.IsConfigured(mode) != true)
            throw CmsException.Conflict("NOT_CONFIGURED", $"{provider} has no working {mode} credentials, so it can't be switched on.");
        method = string.IsNullOrWhiteSpace(method) ? null : method.Trim().ToLowerInvariant();
        var s = await _db.DiroProviderSettings.FirstOrDefaultAsync(x => x.Provider == provider && x.Mode == mode && x.Method == method, ct);
        if (s is null) _db.DiroProviderSettings.Add(s = new DiroProviderSetting { Provider = provider, Mode = mode, Method = method });
        s.Enabled = enabled;
        s.ChangedById = _access.RequireUserId();
        s.UpdatedAtUtc = DateTime.UtcNow;
        CmsAudit.Add(_db, _access.Context, "diro.provider.switch", "diro-provider", provider, new { provider, mode, method, enabled });
        await _db.SaveChangesAsync(ct);
    }

    public async Task<DiroAdminOverviewDto> OverviewAsync(CancellationToken ct)
    {
        await RequireReadAsync(ct);
        var since = DateTime.UtcNow.AddDays(-30);
        var byStatus = await _db.DiroPayments.AsNoTracking().GroupBy(p => p.Status).Select(g => new { g.Key, C = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.C, ct);
        var volume = await _db.DiroPayments.AsNoTracking().Where(p => p.PaidAtUtc != null && p.CreatedAtUtc >= since)
            .GroupBy(p => p.Currency).Select(g => new DiroCurrencyTotalDto(g.Key, g.Sum(p => p.AmountMinor), g.Sum(p => p.RefundedMinor), g.Sum(p => p.DisputedMinor),
                g.Sum(p => p.FeeMinor), g.Sum(p => p.AmountMinor - p.RefundedMinor - p.DisputedMinor - p.FeeMinor), g.Count(), 0)).ToListAsync(ct);
        var ledger = await _engine.CheckLedgerAsync(ct);
        return new DiroAdminOverviewDto(
            await _db.DiroPayments.AsNoTracking().Select(p => p.MerchantId).Distinct().CountAsync(ct),
            await _db.BankCustomers.CountAsync(c => c.Type == BankCustomerTypes.Personal, ct), byStatus, volume,
            await _db.DiroWebhookDeliveries.CountAsync(d => d.Status == "pending" || d.Status == "retrying", ct),
            await _db.DiroWebhookDeliveries.CountAsync(d => d.Status == "dead", ct),
            await _db.DiroDisputes.CountAsync(d => d.Status != "won" && d.Status != "lost", ct),
            await _db.DiroPayments.CountAsync(p => p.Status == DiroPaymentStatuses.Failed && p.CreatedAtUtc >= DateTime.UtcNow.AddDays(-1), ct),
            ledger.Balanced, await ProvidersAsync(ct), _engine.Options.LiveApproved);
    }

    public async Task<DiroPage<DiroPaymentDto>> PaymentsAsync(string? status, string? provider, string? mode, string? search, int page, int pageSize, CancellationToken ct)
    {
        await RequireReadAsync(ct);
        page = Math.Clamp(page, 1, 10_000);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var q = _db.DiroPayments.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(p => p.Status == status);
        if (!string.IsNullOrWhiteSpace(provider)) q = q.Where(p => p.Provider == provider);
        if (!string.IsNullOrWhiteSpace(mode)) q = q.Where(p => p.Mode == mode);
        if (!string.IsNullOrWhiteSpace(search)) { var s = search.Trim(); q = q.Where(p => p.PublicId == s || p.ProviderPaymentId == s || p.Reference == s); }
        var total = await q.CountAsync(ct);
        var items = await q.OrderByDescending(p => p.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        var dtos = new List<DiroPaymentDto>();
        foreach (var p in items) dtos.Add(await _engine.DtoAsync(p, ct, summary: true));
        return new DiroPage<DiroPaymentDto>(dtos, total, page, pageSize);
    }

    public async Task<DiroPaymentDto> PaymentAsync(string publicId, CancellationToken ct)
    {
        await RequireReadAsync(ct);
        var p = await _db.DiroPayments.AsNoTracking().FirstOrDefaultAsync(x => x.PublicId == publicId, ct) ?? throw CmsException.NotFound("The payment");
        return await _engine.DtoAsync(p, ct);
    }

    /// <summary>Reads a payment back from its provider now (reconciliation of one payment).</summary>
    public async Task<DiroPaymentDto> ReconcileAsync(string publicId, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Payments, CmsActions.Update, ct);
        var p = await _db.DiroPayments.AsNoTracking().FirstOrDefaultAsync(x => x.PublicId == publicId, ct) ?? throw CmsException.NotFound("The payment");
        CmsAudit.Add(_db, _access.Context, "diro.payment.reconcile", "diro-payment", p.PublicId, new { p.Status });
        await _db.SaveChangesAsync(ct);
        return await _engine.DtoAsync(await _engine.SyncAsync(p.Id, "admin", ct), ct);
    }

    public async Task<List<DiroDisputeDto>> DisputesAsync(CancellationToken ct)
    {
        await RequireReadAsync(ct);
        var rows = await (from d in _db.DiroDisputes.AsNoTracking()
                          join p in _db.DiroPayments.AsNoTracking() on d.PaymentId equals p.Id
                          join c in _db.BankCustomers.AsNoTracking() on d.MerchantId equals c.Id
                          orderby d.CreatedAtUtc descending
                          select new DiroDisputeDto(d.Id, p.PublicId, c.DisplayName, d.Provider, d.ProviderDisputeId, d.AmountMinor, d.Currency, d.Status, d.Reason, d.CreatedAtUtc))
            .Take(200).ToListAsync(ct);
        return rows;
    }

    public async Task<DiroPage<DiroProviderEventDto>> ProviderEventsAsync(string? outcome, int page, CancellationToken ct)
    {
        await RequireReadAsync(ct);
        page = Math.Clamp(page, 1, 10_000);
        var q = _db.DiroProviderEvents.AsNoTracking().Where(e => outcome == null || e.Outcome == outcome);
        var total = await q.CountAsync(ct);
        var items = await q.OrderByDescending(e => e.CreatedAtUtc).Skip((page - 1) * 50).Take(50)
            .Select(e => new DiroProviderEventDto(e.Id, e.Provider, e.EventId, e.Type, e.ObjectId, e.Outcome, e.Detail, e.CreatedAtUtc)).ToListAsync(ct);
        return new DiroPage<DiroProviderEventDto>(items, total, page, 50);
    }

    public async Task<List<object>> ApiUsageAsync(CancellationToken ct)
    {
        await RequireReadAsync(ct);
        return (await (from k in _db.DiroApiKeys.AsNoTracking()
                       join c in _db.BankCustomers.AsNoTracking() on k.MerchantId equals c.Id
                       orderby k.LastUsedAtUtc descending
                       select new { k.Id, merchant = c.DisplayName, k.Name, k.Mode, k.Kind, k.Prefix, k.LastUsedAtUtc, k.RevokedAtUtc, k.CreatedAtUtc }).Take(500).ToListAsync(ct))
            .Cast<object>().ToList();
    }

    public async Task<List<object>> AuditAsync(CancellationToken ct)
    {
        await RequireReadAsync(ct);
        return (await _db.AuditLogs.AsNoTracking().Where(a => a.Action.StartsWith("diro.")).OrderByDescending(a => a.TimestampUtc).Take(200)
            .Select(a => new { a.Action, a.EntityName, a.EntityId, a.UserId, a.UserEmail, at = a.TimestampUtc, a.DetailsJson }).ToListAsync(ct)).Cast<object>().ToList();
    }

    public async Task<DiroLedgerCheckDto> LedgerAsync(CancellationToken ct)
    {
        await RequireReadAsync(ct);
        return await _engine.CheckLedgerAsync(ct);
    }

    /// <summary>Records a provider payout to a merchant from the provider's settlement report.</summary>
    public async Task<object> RecordSettlementAsync(string merchantReference, DiroSettlementInput input, string? mfaCode, CancellationToken ct)
    {
        await RequireStepUpAsync(mfaCode, ct);
        var merchant = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Reference == merchantReference, ct) ?? throw CmsException.NotFound("The merchant");
        var mode = input.Mode ?? DiroModes.Test;
        var currency = (input.Currency ?? "").ToUpperInvariant();
        if (!DiroProviders.All.Contains(input.Provider ?? "") || !DiroModes.Valid(mode) || !DiroMoney.ValidCurrency(currency) || input.Amount <= 0
            || string.IsNullOrWhiteSpace(input.ProviderSettlementId))
            throw CmsException.Invalid("Check the settlement: provider, settlement id, amount (minor units), currency and mode.");
        var s = new DiroSettlement
        {
            MerchantId = merchant.Id, Mode = mode, Provider = input.Provider!, ProviderSettlementId = DiroEngine.Cut(input.ProviderSettlementId.Trim(), 100)!,
            AmountMinor = input.Amount, Currency = currency, SettledAtUtc = input.SettledAt ?? DateTime.UtcNow
        };
        s.LedgerTransactionId = _engine.BookSettlement(s);
        _db.DiroSettlements.Add(s);
        CmsAudit.Add(_db, _access.Context, "diro.settlement.record", "diro-settlement", s.Id.ToString(), new { merchantReference, s.Provider, s.ProviderSettlementId, s.AmountMinor, s.Currency, s.Mode });
        try { await _db.SaveChangesAsync(ct); }
        catch (Exception e) when (_db.IsWriteConflict(e)) { _db.DiscardChanges(); throw CmsException.Conflict("ALREADY_RECORDED", "This settlement was already recorded."); }
        return new { s.Id, s.Provider, s.ProviderSettlementId, amount = s.AmountMinor, s.Currency, s.Mode };
    }

    public async Task<List<object>> HealthAsync(CancellationToken ct)
    {
        await RequireReadAsync(ct);
        var oldestPending = await _db.DiroWebhookDeliveries.AsNoTracking().Where(d => d.Status == "pending" || d.Status == "retrying")
            .OrderBy(d => d.NextAttemptAtUtc).Select(d => (DateTime?)d.NextAttemptAtUtc).FirstOrDefaultAsync(ct);
        var staleOpen = await _db.DiroPayments.CountAsync(p => (p.Status == DiroPaymentStatuses.Created || p.Status == DiroPaymentStatuses.Pending) && p.ExpiresAtUtc < DateTime.UtcNow.AddHours(-1), ct);
        var ledger = await _engine.CheckLedgerAsync(ct);
        bool dbOk;
        try { dbOk = await _db.DiroPayments.AsNoTracking().AnyAsync(ct) || true; } catch { dbOk = false; }
        return new List<object>
        {
            new { check = "database", ok = dbOk, detail = dbOk ? "Reachable." : "Not reachable." },
            new { check = "ledger", ok = ledger.Balanced, detail = ledger.Balanced ? $"{ledger.Transactions} transactions balance." : string.Join(" ", ledger.Problems.Take(3)) },
            new { check = "webhook worker", ok = oldestPending is null || oldestPending > DateTime.UtcNow.AddMinutes(-10), detail = oldestPending is null ? "Nothing waiting." : $"Oldest due {oldestPending:O}." },
            new { check = "expiry job", ok = staleOpen == 0, detail = staleOpen == 0 ? "No stale open payments." : $"{staleOpen} open payments are past their expiry." }
        };
    }
}
