using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Diro;

/// <summary>
/// The DIRO payment engine: one way to take a payment through any provider. It creates payments at the provider, reads
/// their state back (webhooks only say "look again"; the state always comes from the provider), moves the payment along
/// the allowed transitions, records the money in the memo ledger once, and tells the merchant (webhooks) and the people
/// involved (notifications). Refunds, partial refunds, disputes and cancellations go through the same provider.
/// </summary>
public sealed class DiroEngine
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private readonly IApplicationDbContext _db;
    private readonly IReadOnlyList<IDiroPaymentProvider> _providers;
    private readonly DiroOptions _options;
    private readonly ILogger<DiroEngine> _log;

    public DiroEngine(IApplicationDbContext db, IEnumerable<IDiroPaymentProvider> providers, IOptions<DiroOptions> options, ILogger<DiroEngine> log)
    {
        _db = db;
        _providers = providers.ToList();
        _options = options.Value;
        _log = log;
    }

    public DiroOptions Options => _options;

    // ---------------------------------------------------------------- Providers and methods

    public IDiroPaymentProvider? Provider(string name) => _providers.FirstOrDefault(p => p.Name == name);

    /// <summary>Is this provider (or one of its methods) switched on by an administrator for this mode? On unless switched off.</summary>
    public async Task<bool> SwitchedOnAsync(string provider, string mode, string? method, CancellationToken ct)
    {
        var settings = await _db.DiroProviderSettings.AsNoTracking().Where(s => s.Provider == provider && s.Mode == mode).ToListAsync(ct);
        if (settings.FirstOrDefault(s => s.Method == null) is { Enabled: false }) return false;
        return method is null || settings.FirstOrDefault(s => s.Method == method) is not { Enabled: false };
    }

    public void RequireMode(string mode)
    {
        if (!DiroModes.Valid(mode)) throw CmsException.Invalid("Mode must be test or live.");
        if (mode == DiroModes.Live && !_options.LiveApproved)
            throw new CmsException(403, "LIVE_NOT_APPROVED", "Live payments aren't switched on for DIRO yet. Use test mode.");
    }

    /// <summary>The providers usable now for this mode: configured and switched on.</summary>
    public async Task<List<IDiroPaymentProvider>> UsableProvidersAsync(string mode, CancellationToken ct)
    {
        var list = new List<IDiroPaymentProvider>();
        foreach (var p in _providers)
            if (p.IsConfigured(mode) && await SwitchedOnAsync(p.Name, mode, null, ct)) list.Add(p);
        return list;
    }

    /// <summary>The methods the payer can use, read from each provider (never a fixed list), without the ones an admin switched off.</summary>
    public async Task<List<DiroMethodDto>> MethodsAsync(string mode, long? amount, string currency, CancellationToken ct)
    {
        var result = new List<DiroMethodDto>();
        foreach (var p in await UsableProvidersAsync(mode, ct))
        {
            IReadOnlyList<ProviderMethod> methods;
            try { methods = await p.GetAvailableMethodsAsync(mode, amount, currency, ct); }
            catch (Exception e) when (e is ProviderException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
            {
                _log.LogWarning(e, "Couldn't read {Provider} methods", p.Name);
                continue;
            }
            foreach (var m in methods)
                if (await SwitchedOnAsync(p.Name, mode, m.Id, ct) && !result.Any(r => r.Id == m.Id && r.Provider == p.Name))
                    result.Add(new DiroMethodDto(m.Id, m.Name, m.Provider, m.MinimumMinor, m.MaximumMinor, m.ImageUrl));
        }
        return result;
    }

    /// <summary>Which provider takes this payment: the one asked for, else Wero's route for wero, else the first that offers the method.</summary>
    private async Task<IDiroPaymentProvider> ChooseProviderAsync(string mode, string? asked, string? method, long amount, string currency, CancellationToken ct)
    {
        var usable = await UsableProvidersAsync(mode, ct);
        if (asked is not null)
        {
            var p = usable.FirstOrDefault(x => x.Name == asked)
                ?? throw CmsException.Invalid("Check the payment.", new { provider = $"{asked} isn't available in {mode} mode." });
            return p;
        }
        // Wero is a euro wallet. Its acquirer is set in Diro:Wero:Route (Stripe doesn't list Wero among its method settings).
        if (method == "wero" && currency != "EUR") throw CmsException.Invalid("Check the payment.", new { method = "Wero takes euros only." });
        if (method == "wero" && usable.FirstOrDefault(x => x.Name == _options.Wero.Route) is { } route && await SwitchedOnAsync(route.Name, mode, "wero", ct)) return route;
        if (method is null)
            return usable.FirstOrDefault() ?? throw new CmsException(503, "NO_PROVIDER", $"No payment provider is set up for {mode} mode yet.");
        foreach (var p in usable)
        {
            try
            {
                var methods = await p.GetAvailableMethodsAsync(mode, amount, currency, ct);
                if (methods.Any(m => m.Id == method) && await SwitchedOnAsync(p.Name, mode, method, ct)) return p;
            }
            catch (Exception e) when (e is ProviderException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested) { }
        }
        throw CmsException.Invalid("Check the payment.", new { method = $"{method} isn't available for {DiroMoney.Major(amount)} {currency} in {mode} mode." });
    }

    // ---------------------------------------------------------------- Create

    /// <summary>
    /// Creates a payment for a merchant. The idempotency key makes a retry return the same payment; the same key with a
    /// different request is refused. The client secret is returned once, here only.
    /// </summary>
    public async Task<DiroPaymentDto> CreatePaymentAsync(BankCustomer merchant, string mode, DiroCreatePaymentInput input, string? idempotencyKey,
        string source, CancellationToken ct, Guid? requestId = null, Guid? linkId = null, Guid? payerCustomerId = null)
    {
        RequireMode(mode);
        var key = (idempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an Idempotency-Key header (8 to 100 characters).", new { idempotencyKey = "Required." });
        var requestHash = DiroIds.Hash(JsonSerializer.Serialize(input, Json));
        var existing = await _db.DiroPayments.AsNoTracking().FirstOrDefaultAsync(p => p.MerchantId == merchant.Id && p.Mode == mode && p.IdempotencyKey == key, ct);
        if (existing is not null)
        {
            if (existing.RequestHash != requestHash) throw CmsException.Conflict("IDEMPOTENCY_KEY_REUSED", "This idempotency key was used for a different payment.");
            return await DtoAsync(existing, ct);
        }

        var errors = new CmsValidationErrors();
        var currency = (input.Currency ?? string.Empty).Trim().ToUpperInvariant();
        if (!DiroMoney.ValidCurrency(currency)) errors.AddOnce("currency", $"Use one of {string.Join(", ", DiroMoney.Currencies)}.");
        if (input.Amount <= 0 || input.Amount > DiroMoney.MaxAmountMinor) errors.AddOnce("amount", "Send an amount in minor units (cents), above zero.");
        var description = (input.Description ?? string.Empty).Trim();
        if (description.Length is < 1 or > 255) errors.AddOnce("description", "Describe the payment (1 to 255 characters).");
        var reference = string.IsNullOrWhiteSpace(input.Reference) ? null : input.Reference.Trim();
        if (reference is { Length: > 100 }) errors.AddOnce("reference", "At most 100 characters.");
        var method = string.IsNullOrWhiteSpace(input.Method) ? null : input.Method.Trim().ToLowerInvariant();
        if (method is not null && (method.Length > 30 || !method.All(c => char.IsAsciiLetterLower(c) || char.IsAsciiDigit(c) || c == '_'))) errors.AddOnce("method", "Unknown method.");
        var provider = string.IsNullOrWhiteSpace(input.Provider) ? null : input.Provider.Trim().ToLowerInvariant();
        if (provider is not null && !DiroProviders.All.Contains(provider)) errors.AddOnce("provider", "Use mollie or stripe, or leave it out.");
        var flow = (input.Flow ?? "hosted").Trim().ToLowerInvariant();
        if (flow is not ("hosted" or "elements")) errors.AddOnce("flow", "Use hosted or elements.");
        if (flow == "elements" && provider is not (null or DiroProviders.Stripe)) errors.AddOnce("flow", "The Payment Element flow is Stripe's.");
        if (input.ReturnUrl is { } ru && !ValidReturnUrl(ru, mode)) errors.AddOnce("returnUrl", "Use an https address or your app's deep link (myapp://...).");
        var email = string.IsNullOrWhiteSpace(input.CustomerEmail) ? null : input.CustomerEmail.Trim().ToLowerInvariant();
        if (email is not null && (email.Length > 254 || !email.Contains('@'))) errors.AddOnce("customerEmail", "Check the email address.");
        var metadata = input.Metadata ?? new Dictionary<string, string>();
        if (metadata.Count > 20 || metadata.Any(kv => kv.Key.Length is 0 or > 40 || (kv.Value ?? "").Length > 500))
            errors.AddOnce("metadata", "Up to 20 keys of 40 characters, values up to 500.");
        Guid? customerId = payerCustomerId;
        if (input.Customer is { Length: > 0 } cref)
        {
            customerId = await _db.BankCustomers.AsNoTracking().Where(c => c.Reference == cref.Trim()).Select(c => (Guid?)c.Id).FirstOrDefaultAsync(ct);
            if (customerId is null) errors.AddOnce("customer", "No DIRO account with this reference.");
        }
        if (errors.Count > 0) throw CmsException.Invalid("Check the payment.", errors);
        if (merchant.Status != "active") throw CmsException.Conflict("MERCHANT_NOT_ACTIVE", "This merchant can't take payments until its verification is complete.");

        var chosen = flow == "elements" ? (await UsableProvidersAsync(mode, ct)).FirstOrDefault(p => p.Name == DiroProviders.Stripe)
            ?? throw new CmsException(503, "NO_PROVIDER", "Stripe isn't set up for this mode.")
            : await ChooseProviderAsync(mode, provider, method, input.Amount, currency, ct);

        var clientSecret = DiroIds.New("pcs_", 32);
        var payment = new DiroPayment
        {
            PublicId = DiroIds.New("pay_"), Mode = mode, MerchantId = merchant.Id, CustomerId = customerId, Provider = chosen.Name, Method = method,
            AmountMinor = input.Amount, Currency = currency, FeeMinor = DiroMoney.Fee(input.Amount, _options.FeeBasisPoints), Status = DiroPaymentStatuses.Created,
            Reference = reference, Description = description, MetadataJson = metadata.Count > 0 ? JsonSerializer.Serialize(metadata, Json) : null,
            IdempotencyKey = key, RequestHash = requestHash, ReturnUrl = input.ReturnUrl, ClientSecretHash = DiroIds.Hash(clientSecret), Source = source,
            PaymentRequestId = requestId, PaymentLinkId = linkId, ExpiresAtUtc = DateTime.UtcNow.AddMinutes(Math.Clamp(_options.PaymentExpiryMinutes, 15, 1440))
        };
        _db.DiroPayments.Add(payment);
        Transition(payment, DiroPaymentStatuses.Created, DiroPaymentStatuses.Created, "api", null, "created");
        try { await _db.SaveChangesAsync(ct); }
        catch (Exception e) when (_db.IsWriteConflict(e))
        {
            _db.DiscardChanges();
            var again = await _db.DiroPayments.AsNoTracking().FirstAsync(p => p.MerchantId == merchant.Id && p.Mode == mode && p.IdempotencyKey == key, ct);
            return await DtoAsync(again, ct);
        }
        await EmitAsync(payment.MerchantId, mode, DiroEvents.PaymentCreated, payment.PublicId, await DtoAsync(payment, ct), ct);

        var returnUrl = $"{_options.CheckoutBaseUrl.TrimEnd('/')}/p/{payment.PublicId}";
        var webhookUrl = chosen.Name == DiroProviders.Mollie && _options.PublicApiBaseUrl is { } api
            ? $"{api.TrimEnd('/')}/api/v1/diro/providers/mollie/webhook" : null;
        var md = new Dictionary<string, string>(metadata) { ["diro_payment"] = payment.PublicId, ["diro_merchant"] = merchant.Reference };
        ProviderPayment created;
        try
        {
            created = await chosen.CreatePaymentAsync(new ProviderCreateRequest(mode, payment.PublicId, $"diro-{payment.Id}", payment.AmountMinor, currency,
                method, $"{description} · {merchant.DisplayName}", returnUrl, webhookUrl, email, md, flow, payment.ExpiresAtUtc!.Value), ct);
        }
        catch (Exception e) when (e is ProviderException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            var refused = e as ProviderException;
            await ApplyAsync(payment.Id, null, "api", ct, failure: (refused?.Code ?? "provider_unavailable", refused?.Message ?? "The provider can't be reached."));
            if (refused?.Refused == true) throw CmsException.Conflict("PROVIDER_REFUSED", $"{chosen.Name} refused the payment: {refused.Message}");
            throw new CmsException(503, "PROVIDER_UNAVAILABLE", $"{chosen.Name} can't be reached right now. Nothing was charged; try again with a new idempotency key.");
        }
        var tracked = await _db.DiroPayments.FirstAsync(p => p.Id == payment.Id, ct);
        tracked.ProviderPaymentId = created.Id;
        tracked.ProviderCheckoutId = created.CheckoutId;
        tracked.CheckoutUrl = created.CheckoutUrl;
        tracked.ProviderClientSecret = created.ClientSecret;
        tracked.Method ??= created.Method;
        tracked.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        await ApplyAsync(payment.Id, created, "api", ct);
        var dto = await DtoAsync(await _db.DiroPayments.AsNoTracking().FirstAsync(p => p.Id == payment.Id, ct), ct);
        return dto with
        {
            ClientSecret = clientSecret,
            ProviderClientSecret = flow == "elements" ? created.ClientSecret : null,
            ProviderPublishableKey = flow == "elements" ? _options.Stripe.Publishable(mode) : null
        };
    }

    public static bool ValidReturnUrl(string url, string mode)
    {
        if (url.Length > 1000 || !Uri.TryCreate(url, UriKind.Absolute, out var u)) return false;
        if (u.Scheme == "https") return true;
        if (u.Scheme == "http") return mode == DiroModes.Test && (u.IsLoopback || u.Host == "localhost");
        // App deep links: a custom scheme, never one a browser runs code with.
        return u.Scheme.Length >= 3 && u.Scheme.All(c => char.IsAsciiLetterLower(c) || char.IsAsciiDigit(c) || c is '.' or '-' or '+')
            && u.Scheme is not ("javascript" or "data" or "file" or "vbscript" or "blob" or "ftp");
    }

    // ---------------------------------------------------------------- Read

    public async Task<DiroPayment> PaymentAsync(Guid merchantId, string mode, string publicId, CancellationToken ct) =>
        await _db.DiroPayments.AsNoTracking().FirstOrDefaultAsync(p => p.PublicId == publicId && p.MerchantId == merchantId && p.Mode == mode, ct)
        ?? throw CmsException.NotFound("The payment");

    public async Task<DiroPage<DiroPaymentDto>> ListAsync(Guid merchantId, string mode, string? status, string? search, DateTime? from, DateTime? to,
        int page, int pageSize, CancellationToken ct)
    {
        page = Math.Clamp(page, 1, 10_000);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var q = _db.DiroPayments.AsNoTracking().Where(p => p.MerchantId == merchantId && p.Mode == mode);
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(p => p.Status == status);
        if (from is { } f) q = q.Where(p => p.CreatedAtUtc >= f);
        if (to is { } t) q = q.Where(p => p.CreatedAtUtc < t);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim();
            q = q.Where(p => p.PublicId == s || p.Reference == s || p.ProviderPaymentId == s || EF.Functions.Like(p.Description, $"%{s}%"));
        }
        var total = await q.CountAsync(ct);
        var items = await q.OrderByDescending(p => p.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        var dtos = new List<DiroPaymentDto>();
        foreach (var p in items) dtos.Add(await DtoAsync(p, ct, summary: true));
        return new DiroPage<DiroPaymentDto>(dtos, total, page, pageSize);
    }

    // ---------------------------------------------------------------- Reconcile

    /// <summary>Reads the payment back from its provider and applies what changed. Safe to call any number of times.</summary>
    public async Task<DiroPayment> SyncAsync(Guid paymentId, string source, CancellationToken ct)
    {
        var p = await _db.DiroPayments.AsNoTracking().FirstAsync(x => x.Id == paymentId, ct);
        if (p.ProviderPaymentId is null && p.ProviderCheckoutId is null) return p;
        if (DiroPaymentStatuses.IsFinalUnpaid(p.Status)) return p;
        var provider = Provider(p.Provider);
        if (provider is null || !provider.IsConfigured(p.Mode)) return p;
        ProviderPayment remote;
        try { remote = await provider.GetPaymentAsync(p.Mode, p.ProviderPaymentId ?? p.ProviderCheckoutId!, p.ProviderCheckoutId, ct); }
        catch (Exception e) when (e is ProviderException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            _log.LogWarning(e, "Couldn't read {Payment} from {Provider}", p.PublicId, p.Provider);
            return p;
        }
        await ApplyAsync(paymentId, remote, source, ct);
        await SyncRefundsAsync(paymentId, ct);
        return await _db.DiroPayments.AsNoTracking().FirstAsync(x => x.Id == paymentId, ct);
    }

    /// <summary>
    /// Applies the provider's view of a payment: status, method, refunds and disputes made outside DIRO. Every change is a
    /// checked transition; money is recorded once. Concurrent webhooks for one payment are serialised by the version check.
    /// </summary>
    private async Task ApplyAsync(Guid paymentId, ProviderPayment? remote, string source, CancellationToken ct, (string Code, string Message)? failure = null)
    {
        for (var attempt = 0; attempt < 4; attempt++)
        {
            var events = new List<(string Type, DiroPayment Payment)>();
            var p = await _db.DiroPayments.FirstAsync(x => x.Id == paymentId, ct);
            var before = p.Status;
            if (failure is { } f)
            {
                if (DiroPaymentStatuses.CanMove(p.Status, DiroPaymentStatuses.Failed))
                {
                    p.FailureCode = Cut(f.Code, 60);
                    p.FailureMessage = Cut(f.Message, 500);
                    Transition(p, p.Status, DiroPaymentStatuses.Failed, source, null, f.Message);
                }
            }
            else if (remote is not null)
            {
                if (remote.Method is { Length: > 0 } m) p.Method = Cut(m, 30);
                if (remote.CheckoutUrl is { Length: > 0 } url && DiroPaymentStatuses.IsOpen(p.Status)) p.CheckoutUrl = url;
                if (remote.Id.Length > 0 && p.ProviderPaymentId != remote.Id && !remote.Id.StartsWith("cs_", StringComparison.Ordinal)) p.ProviderPaymentId = remote.Id;
                var target = remote.Status;
                var amountOk = remote.AmountMinor == p.AmountMinor && string.Equals(remote.Currency, p.Currency, StringComparison.OrdinalIgnoreCase);
                if (target == DiroPaymentStatuses.Paid && !amountOk)
                {
                    // Never record an amount DIRO didn't ask for; it stays where it is for an administrator to look at.
                    p.FailureCode = "amount_mismatch";
                    p.FailureMessage = $"The provider reported {DiroMoney.Major(remote.AmountMinor)} {remote.Currency}, expected {DiroMoney.Major(p.AmountMinor)} {p.Currency}.";
                    _log.LogError("Amount mismatch on {Payment}", p.PublicId);
                }
                else if (target != p.Status && DiroPaymentStatuses.IsOpen(p.Status) && DiroPaymentStatuses.CanMove(p.Status, target))
                {
                    if (remote.FailureMessage is { } fm && DiroPaymentStatuses.IsFinalUnpaid(target)) p.FailureMessage = Cut(fm, 500);
                    Transition(p, p.Status, target, source, remote.ProviderStatus, null);
                    if (target == DiroPaymentStatuses.Paid)
                    {
                        p.PaidAtUtc = DateTime.UtcNow;
                        p.CheckoutUrl = null;
                        p.LedgerTransactionId = BookPayment(p);
                        await NotifyPaidAsync(p, ct);
                    }
                    if (DiroPaymentStatuses.IsFinalUnpaid(target)) p.CheckoutUrl = null;
                }
                if (DiroPaymentStatuses.IsSettled(p.Status))
                {
                    // Refunds made in the provider's own dashboard: record the difference so DIRO matches the provider.
                    var known = await _db.DiroRefunds.Where(r => r.PaymentId == p.Id && r.Status != "failed").SumAsync(r => r.AmountMinor, ct);
                    if (remote.RefundedMinor > known)
                    {
                        var refund = new DiroRefund
                        {
                            PublicId = DiroIds.New("re_"), PaymentId = p.Id, MerchantId = p.MerchantId, Mode = p.Mode, AmountMinor = remote.RefundedMinor - known,
                            Currency = p.Currency, Status = "succeeded", Reason = "Refunded at the provider", IdempotencyKey = $"external:{p.Id}:{remote.RefundedMinor}"
                        };
                        refund.LedgerTransactionId = BookRefund(p, refund);
                        _db.DiroRefunds.Add(refund);
                        p.RefundedMinor = known + refund.AmountMinor;
                    }
                    foreach (var d in remote.Disputes ?? Array.Empty<ProviderDispute>()) await ApplyDisputeAsync(p, d, source, ct);
                    // Load this payment's disputes into the context so the ones just changed or added count as they are now.
                    await _db.DiroDisputes.Where(x => x.PaymentId == p.Id).LoadAsync(ct);
                    var disputes = _db.DiroDisputes.Local.Where(x => x.PaymentId == p.Id).ToList();
                    var settledTarget = SettledStatus(p, disputes.Any(x => x.Status is not ("won" or "lost")), disputes.Any(x => x.Status == "lost"));
                    if (settledTarget != p.Status && DiroPaymentStatuses.CanMove(p.Status, settledTarget))
                        Transition(p, p.Status, settledTarget, source, remote.ProviderStatus, null);
                }
            }
            if (p.Status != before) events.Add((DiroEvents.ForStatus(p.Status), p));
            p.Version++;
            p.UpdatedAtUtc = DateTime.UtcNow;
            try
            {
                await _db.SaveChangesAsync(ct);
            }
            catch (Exception e) when (e is DbUpdateConcurrencyException || _db.IsWriteConflict(e))
            {
                // Another webhook or sync got there first: start again from what is saved now.
                _db.DiscardChanges();
                continue;
            }
            foreach (var (type, pay) in events)
            {
                await EmitAsync(pay.MerchantId, pay.Mode, type, pay.PublicId, await DtoAsync(pay, ct), ct);
                if (type == DiroEvents.PaymentPaid && pay.PaymentRequestId is { } rid) await MarkRequestPaidAsync(rid, pay, ct);
            }
            return;
        }
        throw new CmsException(409, "PAYMENT_BUSY", "The payment changed at the same time; try again.");
    }

    private static string SettledStatus(DiroPayment p, bool openDispute, bool lostDispute) =>
        openDispute || lostDispute ? DiroPaymentStatuses.Disputed
        : p.RefundedMinor >= p.AmountMinor ? DiroPaymentStatuses.Refunded
        : p.RefundedMinor > 0 ? DiroPaymentStatuses.PartiallyRefunded
        : DiroPaymentStatuses.Paid;

    private async Task ApplyDisputeAsync(DiroPayment p, ProviderDispute d, string source, CancellationToken ct)
    {
        var dispute = await _db.DiroDisputes.FirstOrDefaultAsync(x => x.Provider == p.Provider && x.ProviderDisputeId == d.Id, ct)
            ?? _db.DiroDisputes.Local.FirstOrDefault(x => x.Provider == p.Provider && x.ProviderDisputeId == d.Id);
        if (dispute is null)
        {
            dispute = new DiroDispute
            {
                PaymentId = p.Id, MerchantId = p.MerchantId, Provider = p.Provider, ProviderDisputeId = Cut(d.Id, 100)!, AmountMinor = d.AmountMinor,
                Currency = p.Currency, Status = d.Closed ? (d.Won ? "won" : "lost") : Cut(d.Status, 40)!, Reason = Cut(d.Reason, 200)
            };
            dispute.LedgerTransactionId = Book(p.Mode, "dispute", $"dispute:{p.Provider}:{d.Id}", p.Id, $"Dispute {d.Id} on {p.PublicId}", p.Currency,
                (MerchantAccount(p), d.AmountMinor), (ProviderAccount(p), -d.AmountMinor));
            _db.DiroDisputes.Add(dispute);
            p.DisputedMinor += d.AmountMinor;
            _db.BankNotifications.Add(new BankNotification
            {
                CustomerId = p.MerchantId, Type = "diro.dispute", Title = "A payment is disputed",
                Body = Cut($"The payer disputed {DiroMoney.Major(d.AmountMinor)} {p.Currency} of {p.PublicId}. Respond in your {p.Provider} dashboard.", 500)!, Link = "/business/payments"
            });
        }
        else if (!dispute.Status.Equals(d.Closed ? (d.Won ? "won" : "lost") : d.Status, StringComparison.Ordinal))
        {
            dispute.Status = d.Closed ? (d.Won ? "won" : "lost") : Cut(d.Status, 40)!;
            dispute.UpdatedAtUtc = DateTime.UtcNow;
        }
        if (dispute.Status == "won" && dispute.ReleaseLedgerTransactionId is null)
        {
            // Won: the provider gives the money back; release what was held.
            dispute.ReleaseLedgerTransactionId = Book(p.Mode, "dispute_release", $"dispute-release:{p.Provider}:{d.Id}", p.Id, $"Dispute {d.Id} won",
                p.Currency, (ProviderAccount(p), dispute.AmountMinor), (MerchantAccount(p), -dispute.AmountMinor));
            p.DisputedMinor -= dispute.AmountMinor;
        }
    }

    private async Task SyncRefundsAsync(Guid paymentId, CancellationToken ct)
    {
        var pending = await _db.DiroRefunds.Where(r => r.PaymentId == paymentId && r.Status == "pending" && r.ProviderRefundId != null).ToListAsync(ct);
        if (pending.Count == 0) return;
        var p = await _db.DiroPayments.AsNoTracking().FirstAsync(x => x.Id == paymentId, ct);
        var provider = Provider(p.Provider);
        if (provider is null) return;
        foreach (var r in pending)
        {
            try
            {
                var remote = await provider.GetRefundAsync(p.Mode, p.ProviderPaymentId!, r.ProviderRefundId!, ct);
                if (remote.Status == r.Status) continue;
                r.Status = remote.Status;
                r.FailureMessage = Cut(remote.FailureMessage, 500);
                r.UpdatedAtUtc = DateTime.UtcNow;
                if (remote.Status == "failed") await ReverseRefundAsync(r, ct);
            }
            catch (Exception e) when (e is ProviderException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested) { }
        }
        await _db.SaveChangesAsync(ct);
    }

    private async Task ReverseRefundAsync(DiroRefund r, CancellationToken ct)
    {
        var p = await _db.DiroPayments.FirstAsync(x => x.Id == r.PaymentId, ct);
        Book(p.Mode, "refund_reversal", $"refund-failed:{r.Id}", p.Id, $"Refund {r.PublicId} failed at the provider", p.Currency,
            (ProviderAccount(p), r.AmountMinor), (MerchantAccount(p), -r.AmountMinor));
        p.RefundedMinor -= r.AmountMinor;
        var target = SettledStatus(p, await _db.DiroDisputes.AnyAsync(x => x.PaymentId == p.Id && x.Status != "won" && x.Status != "lost", ct),
            await _db.DiroDisputes.AnyAsync(x => x.PaymentId == p.Id && x.Status == "lost", ct));
        if (target != p.Status && DiroPaymentStatuses.CanMove(p.Status, target)) Transition(p, p.Status, target, "provider_sync", null, "refund failed");
        p.Version++;
    }

    // ---------------------------------------------------------------- Refund and cancel

    /// <summary>Refunds all or part of a paid payment through its provider. The same idempotency key returns the same refund.</summary>
    public async Task<DiroRefundDto> RefundAsync(Guid merchantId, string mode, string publicId, DiroRefundInput input, string? idempotencyKey, CancellationToken ct)
    {
        var key = (idempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an Idempotency-Key header (8 to 100 characters).");
        var p = await PaymentAsync(merchantId, mode, publicId, ct);
        var previous = await _db.DiroRefunds.AsNoTracking().FirstOrDefaultAsync(r => r.PaymentId == p.Id && r.IdempotencyKey == key, ct);
        if (previous is not null) return RefundDto(previous, p.PublicId);
        if (p.Status is not (DiroPaymentStatuses.Paid or DiroPaymentStatuses.PartiallyRefunded))
            throw CmsException.Conflict("NOT_REFUNDABLE", p.Status == DiroPaymentStatuses.Refunded ? "This payment is already fully refunded." : $"A {p.Status} payment can't be refunded.");
        var remaining = p.AmountMinor - p.RefundedMinor - p.DisputedMinor;
        var amount = input.Amount ?? remaining;
        if (amount <= 0 || amount > remaining)
            throw CmsException.Invalid("Check the refund.", new { amount = $"Refund between 0.01 and {DiroMoney.Major(remaining)} {p.Currency}." });
        var reason = string.IsNullOrWhiteSpace(input.Reason) ? null : Cut(input.Reason.Trim(), 200);
        var provider = Provider(p.Provider) ?? throw new CmsException(503, "NO_PROVIDER", "The provider isn't connected.");

        // Keep the refund first (pending), so a crash after the provider call can be matched up by its idempotency key.
        var refund = new DiroRefund
        {
            PublicId = DiroIds.New("re_"), PaymentId = p.Id, MerchantId = merchantId, Mode = mode, AmountMinor = amount, Currency = p.Currency,
            Status = "pending", Reason = reason, IdempotencyKey = key
        };
        _db.DiroRefunds.Add(refund);
        try { await _db.SaveChangesAsync(ct); }
        catch (Exception e) when (_db.IsWriteConflict(e))
        {
            _db.DiscardChanges();
            return RefundDto(await _db.DiroRefunds.AsNoTracking().FirstAsync(r => r.PaymentId == p.Id && r.IdempotencyKey == key, ct), p.PublicId);
        }

        ProviderRefund remote;
        try
        {
            remote = await provider.RefundPaymentAsync(mode, p.ProviderPaymentId!, amount, p.Currency, $"diro-refund-{refund.Id}", reason, ct);
        }
        catch (Exception e) when (e is ProviderException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            var tracked = await _db.DiroRefunds.FirstAsync(r => r.Id == refund.Id, ct);
            tracked.Status = "failed";
            tracked.FailureMessage = Cut(e.Message, 500);
            await _db.SaveChangesAsync(ct);
            if (e is ProviderException { Refused: true } pe) throw CmsException.Conflict("REFUND_REFUSED", $"{p.Provider} refused the refund: {pe.Message}");
            throw new CmsException(503, "PROVIDER_UNAVAILABLE", "The provider can't be reached. Nothing was refunded; try again.");
        }

        for (var attempt = 0; attempt < 4; attempt++)
        {
            var payment = await _db.DiroPayments.FirstAsync(x => x.Id == p.Id, ct);
            var r = await _db.DiroRefunds.FirstAsync(x => x.Id == refund.Id, ct);
            r.ProviderRefundId = Cut(remote.Id, 100);
            r.Status = remote.Status;
            r.FailureMessage = Cut(remote.FailureMessage, 500);
            r.UpdatedAtUtc = DateTime.UtcNow;
            if (remote.Status != "failed")
            {
                r.LedgerTransactionId = BookRefund(payment, r);
                payment.RefundedMinor += amount;
                var target = SettledStatus(payment, false, false);
                if (target != payment.Status && DiroPaymentStatuses.CanMove(payment.Status, target)) Transition(payment, payment.Status, target, "api", null, $"refund {r.PublicId}");
                payment.Version++;
                payment.UpdatedAtUtc = DateTime.UtcNow;
            }
            try { await _db.SaveChangesAsync(ct); }
            catch (Exception e) when (e is DbUpdateConcurrencyException || _db.IsWriteConflict(e)) { _db.DiscardChanges(); continue; }
            if (remote.Status == "failed") throw CmsException.Conflict("REFUND_FAILED", $"The refund didn't go through{(remote.FailureMessage is { } fm ? ": " + fm : ".")}");
            await EmitAsync(payment.MerchantId, mode, DiroEvents.ForStatus(payment.Status), payment.PublicId, await DtoAsync(payment, ct), ct);
            if (payment.CustomerId is { } cid)
            {
                _db.BankNotifications.Add(new BankNotification
                {
                    CustomerId = cid, Type = "diro.refund", Title = "Refund on its way",
                    Body = $"{DiroMoney.Major(amount)} {payment.Currency} of {payment.Description} is being refunded.", Link = "/payments"
                });
                await _db.SaveChangesAsync(ct);
            }
            return RefundDto(r, payment.PublicId);
        }
        throw new CmsException(409, "PAYMENT_BUSY", "The payment changed at the same time; the refund was made at the provider and will show shortly.");
    }

    /// <summary>Cancels a payment that hasn't been paid, at the provider where it can be (Mollie: when isCancelable; Stripe: open sessions and intents).</summary>
    public async Task<DiroPaymentDto> CancelAsync(Guid merchantId, string mode, string publicId, CancellationToken ct)
    {
        var p = await PaymentAsync(merchantId, mode, publicId, ct);
        if (!DiroPaymentStatuses.IsOpen(p.Status)) throw CmsException.Conflict("NOT_CANCELLABLE", $"A {p.Status} payment can't be cancelled.");
        var provider = Provider(p.Provider) ?? throw new CmsException(503, "NO_PROVIDER", "The provider isn't connected.");
        ProviderPayment remote;
        try { remote = await provider.CancelPaymentAsync(mode, p.ProviderPaymentId ?? p.ProviderCheckoutId!, p.ProviderCheckoutId, ct); }
        catch (ProviderException e) when (e.Refused) { throw CmsException.Conflict("NOT_CANCELLABLE", $"{p.Provider} can't cancel this payment: {e.Message}"); }
        await ApplyAsync(p.Id, remote, "api", ct);
        return await DtoAsync(await _db.DiroPayments.AsNoTracking().FirstAsync(x => x.Id == p.Id, ct), ct);
    }

    /// <summary>Open payments past their expiry: read back once more (a late payment still counts), then expire the rest.</summary>
    public async Task<int> ExpireStaleAsync(CancellationToken ct)
    {
        var cutoff = DateTime.UtcNow.AddMinutes(-5);
        var stale = await _db.DiroPayments.AsNoTracking()
            .Where(p => (p.Status == DiroPaymentStatuses.Created || p.Status == DiroPaymentStatuses.Pending) && p.ExpiresAtUtc < cutoff)
            .OrderBy(p => p.ExpiresAtUtc).Select(p => p.Id).Take(100).ToListAsync(ct);
        var n = 0;
        foreach (var id in stale)
        {
            var synced = await SyncAsync(id, "system", ct);
            if (!DiroPaymentStatuses.IsOpen(synced.Status) || synced.Status != DiroPaymentStatuses.Created && synced.Status != DiroPaymentStatuses.Pending) continue;
            await ApplyAsync(id, new ProviderPayment(synced.ProviderPaymentId ?? "", synced.ProviderCheckoutId, DiroPaymentStatuses.Expired, "expired_by_diro",
                null, synced.AmountMinor, synced.Currency, synced.Method), "system", ct);
            n++;
        }
        return n;
    }

    // ---------------------------------------------------------------- Provider webhooks

    /// <summary>
    /// A provider webhook. Its authenticity is checked by the adapter (signature, or for Mollie: only the id is taken and
    /// the state is read back with DIRO's key). It is kept once; the payment is then reconciled from the provider.
    /// </summary>
    public async Task<string> HandleProviderWebhookAsync(string providerName, IReadOnlyDictionary<string, string> headers, byte[] body, CancellationToken ct)
    {
        var provider = Provider(providerName) ?? throw CmsException.NotFound("The webhook");
        var hook = provider.VerifyWebhook(headers, body);
        if (hook is null)
        {
            _db.DiroProviderEvents.Add(new DiroProviderEvent { Provider = providerName, EventId = DiroIds.New("rej_", 16), Type = "unknown", Outcome = "rejected", Detail = "Signature or body not valid." });
            await _db.SaveChangesAsync(ct);
            throw new CmsException(401, "BAD_SIGNATURE", "The webhook couldn't be verified.");
        }
        if (await _db.DiroProviderEvents.AnyAsync(e => e.Provider == providerName && e.EventId == hook.EventId, ct)) return "duplicate";
        var payment = hook.PaymentId is null && hook.CheckoutId is null ? null : await _db.DiroPayments.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Provider == providerName && ((hook.PaymentId != null && p.ProviderPaymentId == hook.PaymentId) || (hook.CheckoutId != null && p.ProviderCheckoutId == hook.CheckoutId)), ct);
        var outcome = payment is null ? (hook.PaymentId is null && hook.CheckoutId is null ? "ignored" : "unmatched") : "applied";
        _db.DiroProviderEvents.Add(new DiroProviderEvent
        {
            Provider = providerName, EventId = Cut(hook.EventId, 100)!, Type = Cut(hook.Type, 80)!, ObjectId = Cut(hook.PaymentId ?? hook.CheckoutId, 100), Outcome = outcome
        });
        try { await _db.SaveChangesAsync(ct); }
        catch (Exception e) when (_db.IsWriteConflict(e)) { _db.DiscardChanges(); return "duplicate"; }
        if (payment is not null) await SyncAsync(payment.Id, "provider_webhook", ct);
        return outcome;
    }

    // ---------------------------------------------------------------- Ledger

    private static string ProviderAccount(DiroPayment p) => $"provider:{p.Provider}:{p.Mode}";
    private static string MerchantAccount(DiroPayment p) => $"merchant:{p.MerchantId:N}:{p.Mode}";

    private Guid BookPayment(DiroPayment p)
    {
        var lines = new List<(string, long)> { (ProviderAccount(p), p.AmountMinor), (MerchantAccount(p), -(p.AmountMinor - p.FeeMinor)) };
        if (p.FeeMinor > 0) lines.Add(($"fees:{p.Mode}", -p.FeeMinor));
        return Book(p.Mode, "payment", $"payment:{p.Id}", p.Id, $"{p.PublicId} {p.Description}", p.Currency, lines.ToArray());
    }

    private Guid BookRefund(DiroPayment p, DiroRefund r) =>
        Book(p.Mode, "refund", $"refund:{r.IdempotencyKey}:{p.Id}", p.Id, $"Refund {r.PublicId} of {p.PublicId}", p.Currency,
            (MerchantAccount(p), r.AmountMinor), (ProviderAccount(p), -r.AmountMinor));

    /// <summary>Adds one balanced transaction to the memo ledger. Its idempotency key is unique in the database: a second booking fails.</summary>
    private Guid Book(string mode, string kind, string idempotencyKey, Guid? paymentId, string description, string currency, params (string Account, long Amount)[] lines)
    {
        if (lines.Sum(l => l.Amount) != 0) throw new InvalidOperationException("Ledger lines must balance.");
        var tx = Guid.NewGuid();
        var i = 0;
        foreach (var (account, amount) in lines)
            _db.DiroLedgerEntries.Add(new DiroLedgerEntry
            {
                TransactionId = tx, Account = $"{account}:{currency}", Currency = currency, AmountMinor = amount, Kind = kind, PaymentId = paymentId, Mode = mode,
                Description = Cut(description, 300)!, IdempotencyKey = $"{idempotencyKey}#{i}", Line = i++
            });
        return tx;
    }

    public Guid BookSettlement(DiroSettlement s) =>
        Book(s.Mode, "settlement", $"settlement:{s.Provider}:{s.ProviderSettlementId}:{s.MerchantId:N}", null, $"{s.Provider} payout {s.ProviderSettlementId}", s.Currency,
            ($"merchant:{s.MerchantId:N}:{s.Mode}", s.AmountMinor), ($"provider:{s.Provider}:{s.Mode}", -s.AmountMinor));

    /// <summary>Checks every transaction balances per currency, and gives the balance of each account.</summary>
    public async Task<DiroLedgerCheckDto> CheckLedgerAsync(CancellationToken ct)
    {
        var unbalanced = await _db.DiroLedgerEntries.AsNoTracking().GroupBy(e => new { e.TransactionId, e.Currency })
            .Where(g => g.Sum(e => e.AmountMinor) != 0).Select(g => g.Key.TransactionId).Take(50).ToListAsync(ct);
        var count = await _db.DiroLedgerEntries.AsNoTracking().Select(e => e.TransactionId).Distinct().CountAsync(ct);
        var balances = await _db.DiroLedgerEntries.AsNoTracking().GroupBy(e => new { e.Account, e.Currency })
            .Select(g => new DiroLedgerBalanceDto(g.Key.Account, g.Key.Currency, g.Sum(e => e.AmountMinor))).ToListAsync(ct);
        var problems = unbalanced.Select(t => $"Transaction {t} doesn't balance.").ToList();
        // Every paid payment has exactly one payment booking.
        var paidWithout = await _db.DiroPayments.AsNoTracking().Where(p => p.PaidAtUtc != null && !_db.DiroLedgerEntries.Any(e => e.PaymentId == p.Id && e.Kind == "payment"))
            .Select(p => p.PublicId).Take(50).ToListAsync(ct);
        problems.AddRange(paidWithout.Select(p => $"Payment {p} is paid but not in the ledger."));
        return new DiroLedgerCheckDto(problems.Count == 0, count, problems, balances.OrderBy(b => b.Account).ToList());
    }

    // ---------------------------------------------------------------- Merchant events and notifications

    /// <summary>Records an event and queues it for each of the merchant's endpoints in that mode that wants it.</summary>
    public async Task EmitAsync(Guid merchantId, string mode, string type, string objectId, object data, CancellationToken ct)
    {
        var evt = new DiroWebhookEvent { PublicId = DiroIds.New("evt_"), MerchantId = merchantId, Mode = mode, Type = type, ObjectId = objectId };
        evt.PayloadJson = JsonSerializer.Serialize(new { id = evt.PublicId, @object = "event", type, mode, created = evt.CreatedAtUtc, data = new { @object = data } }, Json);
        _db.DiroWebhookEvents.Add(evt);
        var endpoints = await _db.DiroWebhookEndpoints.AsNoTracking().Where(e => e.MerchantId == merchantId && e.Mode == mode && e.Status == "active").ToListAsync(ct);
        foreach (var e in endpoints.Where(e => e.Events == "*" || e.Events.Split(',').Contains(type)))
            _db.DiroWebhookDeliveries.Add(new DiroWebhookDelivery { EventId = evt.Id, EndpointId = e.Id, Status = "pending", NextAttemptAtUtc = DateTime.UtcNow });
        await _db.SaveChangesAsync(ct);
    }

    private async Task NotifyPaidAsync(DiroPayment p, CancellationToken ct)
    {
        var merchant = await _db.BankCustomers.AsNoTracking().Where(c => c.Id == p.MerchantId).Select(c => c.DisplayName).FirstAsync(ct);
        _db.BankNotifications.Add(new BankNotification
        {
            CustomerId = p.MerchantId, Type = "diro.payment.paid", Title = "Payment received",
            Body = Cut($"{DiroMoney.Major(p.AmountMinor)} {p.Currency} paid{(p.Method is { } m ? $" by {m}" : "")}: {p.Description}. {p.Provider} settles it to you.", 500)!,
            Link = "/business/payments"
        });
        if (p.CustomerId is { } cid)
            _db.BankNotifications.Add(new BankNotification
            {
                CustomerId = cid, Type = "diro.payment.sent", Title = "Payment confirmed",
                Body = Cut($"You paid {DiroMoney.Major(p.AmountMinor)} {p.Currency} to {merchant}: {p.Description}.", 500)!, Link = "/payments"
            });
    }

    private async Task MarkRequestPaidAsync(Guid requestId, DiroPayment payment, CancellationToken ct)
    {
        var r = await _db.DiroPaymentRequests.FirstOrDefaultAsync(x => x.Id == requestId, ct);
        if (r is null || r.Status == "paid") return;
        r.PaymentCount++;
        // A reusable link stays open for the next payer; a request or one-off link is done.
        if (!(r.Kind == "link" && r.Reusable)) { r.Status = "paid"; r.PaymentId = payment.Id; }
        r.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        await EmitAsync(r.RequesterId, r.Mode, DiroEvents.RequestPaid, r.PublicId, new { id = r.PublicId, status = r.Status, payment = payment.PublicId }, ct);
    }

    // ---------------------------------------------------------------- Helpers

    private void Transition(DiroPayment p, string from, string to, string source, string? providerStatus, string? note)
    {
        if (from != to && !DiroPaymentStatuses.CanMove(from, to)) throw new InvalidOperationException($"{from} → {to} isn't allowed.");
        p.Status = to;
        _db.DiroPaymentTransitions.Add(new DiroPaymentTransition
        {
            PaymentId = p.Id, FromStatus = from, ToStatus = to, Source = source, ProviderStatus = Cut(providerStatus, 40), Note = Cut(note, 300)
        });
    }

    public async Task<DiroPaymentDto> DtoAsync(DiroPayment p, CancellationToken ct, bool summary = false)
    {
        var merchant = await _db.BankCustomers.AsNoTracking().Where(c => c.Id == p.MerchantId).Select(c => new { c.Reference, c.DisplayName }).FirstAsync(ct);
        var customer = p.CustomerId is { } cid ? await _db.BankCustomers.AsNoTracking().Where(c => c.Id == cid).Select(c => c.Reference).FirstOrDefaultAsync(ct) : null;
        var request = p.PaymentRequestId is { } rid ? await _db.DiroPaymentRequests.AsNoTracking().Where(r => r.Id == rid).Select(r => r.PublicId).FirstOrDefaultAsync(ct) : null;
        List<DiroRefundDto>? refunds = null;
        List<DiroTransitionDto>? history = null;
        if (!summary)
        {
            refunds = (await _db.DiroRefunds.AsNoTracking().Where(r => r.PaymentId == p.Id).OrderBy(r => r.CreatedAtUtc).ToListAsync(ct)).Select(r => RefundDto(r, p.PublicId)).ToList();
            history = await _db.DiroPaymentTransitions.AsNoTracking().Where(t => t.PaymentId == p.Id).OrderBy(t => t.CreatedAtUtc)
                .Select(t => new DiroTransitionDto(t.FromStatus, t.ToStatus, t.Source, t.ProviderStatus, t.Note, t.CreatedAtUtc)).ToListAsync(ct);
        }
        var metadata = p.MetadataJson is null ? new Dictionary<string, string>() : JsonSerializer.Deserialize<Dictionary<string, string>>(p.MetadataJson, Json) ?? new();
        return new DiroPaymentDto(p.PublicId, "payment", p.Mode, p.Status, p.AmountMinor, p.Currency, $"{DiroMoney.Major(p.AmountMinor)} {p.Currency}", p.Method,
            p.Provider, p.Description, p.Reference, metadata, DiroPaymentStatuses.IsOpen(p.Status) ? p.CheckoutUrl : null, p.RefundedMinor, p.DisputedMinor,
            merchant.Reference, merchant.DisplayName, customer, p.Source, request, p.ProviderPaymentId, p.FailureCode, p.FailureMessage, p.CreatedAtUtc,
            p.UpdatedAtUtc ?? p.CreatedAtUtc, p.PaidAtUtc, p.ExpiresAtUtc, refunds, history);
    }

    public static DiroRefundDto RefundDto(DiroRefund r, string paymentId) =>
        new(r.PublicId, paymentId, r.AmountMinor, r.Currency, r.Status, r.Reason, r.CreatedAtUtc);

    public static string? Cut(string? s, int max) => s is null ? null : s.Length > max ? s[..max] : s;
}
