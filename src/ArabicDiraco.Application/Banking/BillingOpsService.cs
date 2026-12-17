using System.Globalization;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Subscription &amp; Billing Management for staff. Resource <see cref="BankingResources.Billing"/>:
/// read = see invoices and reports; update = waive an invoice, fee exceptions for a customer;
/// publish = approve a plan that needs review and set its price; manage = plans, prices and the retry schedule.
/// Every change is in the billing audit trail; price changes also in the pricing history.
/// </summary>
public sealed class BillingOpsService
{
    private const string Aed = "AED";
    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly BankLedger _ledger;
    private readonly BankTransferEngine _engine;
    private readonly BillingService _billing;
    private readonly BankSecurityClock _clock;

    public BillingOpsService(IApplicationDbContext db, CmsAccessService access, BankLedger ledger, BankTransferEngine engine, BillingService billing, BankSecurityClock clock)
    {
        _db = db;
        _access = access;
        _ledger = ledger;
        _engine = engine;
        _billing = billing;
        _clock = clock;
    }

    private DateTime Now => _clock.GetUtcNow().UtcDateTime;
    private static string Fmt(long minor) => BankMoney.Format(minor, Aed);

    private static long? Fee(string? text, bool custom, CmsValidationErrors errors)
    {
        if (custom) return null;
        var v = BankMoney.Parse(text, Aed, out var error);
        if (v is null || v < 0) { errors.AddOnce("monthlyFee", error ?? "Enter the monthly fee in AED (0 for free)."); return null; }
        return v;
    }

    // ---------------------------------------------------------------- Plans

    public async Task<List<BillingPlanDto>> PlansAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Read, ct);
        await _billing.EnsureCatalogAsync(ct);
        return (await _db.BillingPlans.AsNoTracking().OrderBy(p => p.SortOrder).ToListAsync(ct)).Select(BillingService.PlanDto).ToList();
    }

    /// <summary>Creates a plan, or changes one. A new price or new terms make a new pricing version; customers keep the
    /// version they agreed to until they agree to the new one.</summary>
    public async Task<BillingPlanDto> SavePlanAsync(Guid? id, BillingPlanInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Manage, ct);
        await _billing.EnsureCatalogAsync(ct);
        return await _ledger.AtomicAsync(async () =>
        {
            var errors = new CmsValidationErrors();
            var plan = id is { } pid ? await _db.BillingPlans.FirstOrDefaultAsync(p => p.Id == pid, ct) ?? throw CmsException.NotFound("The plan") : new BillingPlan();
            var reason = (input.Reason ?? string.Empty).Trim();
            if (reason.Length is < 3 or > 300) errors.AddOnce("reason", "Say why (3 to 300 characters): it goes in the pricing history.");
            if (id is null)
            {
                var key = (input.Key ?? string.Empty).Trim().ToLowerInvariant();
                if (!System.Text.RegularExpressions.Regex.IsMatch(key, "^[a-z0-9][a-z0-9-]{1,38}$")) errors.AddOnce("key", "2 to 40 lowercase letters, digits and dashes.");
                else if (await _db.BillingPlans.AnyAsync(p => p.Key == key, ct)) errors.AddOnce("key", "A plan with this key exists.");
                plan.Key = key;
            }
            if (id is null || input.Name is not null)
            {
                var name = (input.Name ?? string.Empty).Trim();
                if (name.Length is < 2 or > 60) errors.AddOnce("name", "2 to 60 characters.");
                plan.Name = name;
            }
            if (id is null || input.Audience is not null)
            {
                var a = (input.Audience ?? string.Empty).Trim().ToLowerInvariant();
                if (!BillingAudiences.All.Contains(a)) errors.AddOnce("audience", "personal, business or institutional");
                plan.Audience = a;
            }
            if (id is null || input.AccountType is not null) plan.AccountType = CmsText.Truncate((input.AccountType ?? "private").Trim().ToLowerInvariant(), 30);
            var priceChanged = false;
            if (id is null || input.MonthlyFee is not null || input.CustomPrice is not null)
            {
                var fee = Fee(input.MonthlyFee, input.CustomPrice == true, errors);
                priceChanged = id is not null && fee != plan.MonthlyFeeMinor;
                plan.MonthlyFeeMinor = fee;
            }
            if (input.Features is { } features)
            {
                var unknown = features.Where(f => !BillingFeatures.Labels.ContainsKey(f)).ToList();
                if (unknown.Count > 0) errors.AddOnce("features", "Unknown: " + string.Join(", ", unknown));
                var json = JsonSerializer.Serialize(features.Distinct().ToList());
                priceChanged |= id is not null && json != plan.FeaturesJson;
                plan.FeaturesJson = json;
            }
            else if (id is null) plan.FeaturesJson = JsonSerializer.Serialize(new[] { BillingFeatures.Payments, BillingFeatures.Receive });
            if (input.Disclosures is { } d)
            {
                var json = JsonSerializer.Serialize(d.ToDictionary(x => x.Key, x => CmsText.Truncate(x.Value, 300)));
                priceChanged |= id is not null && json != plan.DisclosuresJson;
                plan.DisclosuresJson = json;
            }
            else if (id is null) plan.DisclosuresJson = BillingCatalog.Json(BillingCatalog.Disclosures);
            if (input.Conditions is not null) plan.Conditions = input.Conditions.Trim().Length == 0 ? null : CmsText.Truncate(input.Conditions.Trim(), 500);
            if (input.RequiresReview is { } review) plan.RequiresReview = review;
            if (plan.MonthlyFeeMinor is null) plan.RequiresReview = true;
            if (input.SortOrder is { } order) plan.SortOrder = order;
            if (input.Status is { } status)
            {
                if (status is not ("active" or "retired")) errors.AddOnce("status", "active or retired");
                else plan.Status = status;
            }
            if (errors.Count > 0) throw CmsException.Invalid("Check the plan.", errors);
            if (priceChanged) plan.PricingVersion++;
            plan.Version = Guid.NewGuid();
            if (id is null) _db.BillingPlans.Add(plan);
            if (id is null || priceChanged)
                _db.BillingPricingHistory.Add(new BillingPricingHistory
                {
                    PlanId = plan.Id, PricingVersion = plan.PricingVersion, MonthlyFeeMinor = plan.MonthlyFeeMinor, FeaturesJson = plan.FeaturesJson,
                    DisclosuresJson = plan.DisclosuresJson, ChangedByUserId = _access.Context.UserId, Reason = reason, AtUtc = Now
                });
            _billing.Event(null, id is null ? "plan.created" : priceChanged ? "plan.repriced" : "plan.updated", "billing-plan", plan.Id,
                new { plan.Key, fee = plan.MonthlyFeeMinor is { } f ? Fmt(f) : "custom", plan.PricingVersion, plan.Status, reason }, "staff");
            return BillingService.PlanDto(plan);
        }, ct);
    }

    public async Task<List<object>> PricingHistoryAsync(Guid planId, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Read, ct);
        return (await _db.BillingPricingHistory.AsNoTracking().Where(h => h.PlanId == planId).OrderByDescending(h => h.PricingVersion).ToListAsync(ct))
            .Select(h => (object)new { h.PricingVersion, monthlyFee = h.MonthlyFeeMinor is { } f ? Fmt(f) : null, features = JsonSerializer.Deserialize<List<string>>(h.FeaturesJson),
                h.Reason, h.ChangedByUserId, h.AtUtc }).ToList();
    }

    // ---------------------------------------------------------------- Policy

    public async Task<BillingPolicyDto> PolicyAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Read, ct);
        var p = await _db.BillingPolicies.AsNoTracking().FirstOrDefaultAsync(x => x.Key == "default", ct) ?? new BillingPolicy();
        return new BillingPolicyDto(BillingService.RetryDays(p), p.ReminderDaysBefore);
    }

    /// <summary>Retry schedule: at most 5 tries within 30 days of the billing date, then the invoice is overdue (no more automatic tries).</summary>
    public async Task<BillingPolicyDto> SavePolicyAsync(BillingPolicyInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Manage, ct);
        return await _ledger.AtomicAsync(async () =>
        {
            var p = await _db.BillingPolicies.FirstOrDefaultAsync(x => x.Key == "default", ct);
            if (p is null) { p = new BillingPolicy(); _db.BillingPolicies.Add(p); }
            if (input.RetryDays is { } days)
            {
                var sorted = days.Distinct().OrderBy(d => d).ToList();
                if (sorted.Count > 5 || sorted.Any(d => d is < 1 or > 30))
                    throw CmsException.Invalid("Check the retry days.", new { retryDays = "Up to 5 days, each 1 to 30 days after the billing date." });
                p.RetryDaysJson = JsonSerializer.Serialize(sorted);
            }
            if (input.ReminderDaysBefore is { } r)
            {
                if (r is < 1 or > 14) throw CmsException.Invalid("Check the reminder.", new { reminderDaysBefore = "1 to 14 days." });
                p.ReminderDaysBefore = r;
            }
            p.Version = Guid.NewGuid();
            _billing.Event(null, "policy.updated", "billing-policy", p.Id, new { retryDays = p.RetryDaysJson, p.ReminderDaysBefore }, "staff");
            return new BillingPolicyDto(BillingService.RetryDays(p), p.ReminderDaysBefore);
        }, ct);
    }

    // ---------------------------------------------------------------- Invoices and reports

    private async Task<Dictionary<Guid, string>> RefsAsync(IEnumerable<Guid> ids, CancellationToken ct)
    {
        var list = ids.Distinct().ToList();
        return await _db.BankCustomers.AsNoTracking().Where(c => list.Contains(c.Id)).ToDictionaryAsync(c => c.Id, c => c.Reference, ct);
    }

    private IQueryable<BillingInvoice> Invoices(string? status, string? customer, string? period)
    {
        var q = _db.BillingInvoices.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(status)) q = q.Where(i => i.Status == status);
        if (!string.IsNullOrWhiteSpace(period)) q = q.Where(i => i.Period == period);
        if (!string.IsNullOrWhiteSpace(customer)) q = q.Where(i => _db.BankCustomers.Any(c => c.Id == i.CustomerId && c.Reference == customer));
        return q;
    }

    public async Task<List<BillingInvoiceDto>> InvoicesAsync(string? status, string? customer, string? period, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Read, ct);
        var list = await Invoices(status, customer, period).OrderByDescending(i => i.BillingDate).ThenBy(i => i.Reference).Take(500).ToListAsync(ct);
        var refs = await RefsAsync(list.Select(i => i.CustomerId), ct);
        return list.Select(i => BillingService.InvoiceDto(i, refs)).ToList();
    }

    public async Task<string> ExportAsync(string? status, string? customer, string? period, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Read, ct);
        var list = await Invoices(status, customer, period).OrderBy(i => i.BillingDate).ThenBy(i => i.Reference).Take(50_000).ToListAsync(ct);
        var refs = await RefsAsync(list.Select(i => i.CustomerId), ct);
        static string C(string? s) => s is null ? string.Empty : s.IndexOfAny(new[] { ',', '"', '\n' }) >= 0 ? "\"" + s.Replace("\"", "\"\"") + "\"" : s;
        var sb = new StringBuilder("reference,customer,period,billing_date,plan,pricing_version,amount,currency,status,attempts,paid_at_utc,waiver_reason\n");
        foreach (var i in list)
            sb.Append(string.Join(',', C(i.Reference), C(refs.GetValueOrDefault(i.CustomerId)), i.Period, i.BillingDate.ToString("yyyy-MM-dd"), C(i.PlanKey),
                i.PricingVersion.ToString(CultureInfo.InvariantCulture), Fmt(i.AmountMinor), i.Currency, i.Status, i.Attempts.ToString(CultureInfo.InvariantCulture),
                i.PaidAtUtc?.ToString("O") ?? string.Empty, C(i.WaiverReason))).Append('\n');
        return sb.ToString();
    }

    public async Task<BillingSummaryDto> SummaryAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Read, ct);
        var subs = await _db.BillingSubscriptions.AsNoTracking().GroupBy(s => s.Status).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
        var inv = await _db.BillingInvoices.AsNoTracking().GroupBy(i => i.Status).Select(g => new { g.Key, Count = g.Count(), Sum = g.Sum(i => i.AmountMinor) }).ToListAsync(ct);
        int Count(string s) => inv.FirstOrDefault(x => x.Key == s)?.Count ?? 0;
        long Sum(params string[] s) => inv.Where(x => s.Contains(x.Key)).Sum(x => x.Sum);
        var attention = await _db.BillingInvoices.AsNoTracking().Where(i => i.Status == BillingInvoiceStates.Failed || i.Status == BillingInvoiceStates.Overdue)
            .OrderBy(i => i.BillingDate).Take(50).ToListAsync(ct);
        var refs = await RefsAsync(attention.Select(i => i.CustomerId), ct);
        return new BillingSummaryDto(subs.FirstOrDefault(s => s.Key == BillingSubscriptionStates.Active)?.Count ?? 0,
            subs.FirstOrDefault(s => s.Key == BillingSubscriptionStates.PendingReview)?.Count ?? 0,
            Count(BillingInvoiceStates.Paid), Fmt(Sum(BillingInvoiceStates.Paid)), Count(BillingInvoiceStates.Failed), Count(BillingInvoiceStates.Overdue),
            Fmt(Sum(BillingInvoiceStates.Pending, BillingInvoiceStates.Failed, BillingInvoiceStates.Overdue)), Count(BillingInvoiceStates.Waived),
            attention.Select(i => BillingService.InvoiceDto(i, refs)).ToList());
    }

    /// <summary>Waives an unpaid invoice (it won't be collected). A paid one is refunded through the complaint process instead.</summary>
    public async Task<BillingInvoiceDto> WaiveInvoiceAsync(Guid id, BillingReasonInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Update, ct);
        var reason = (input.Reason ?? string.Empty).Trim();
        if (reason.Length is < 3 or > 300) throw CmsException.Invalid("Say why.", new { reason = "3 to 300 characters." });
        var dto = await _ledger.AtomicAsync(async () =>
        {
            var i = await _db.BillingInvoices.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The invoice");
            if (!BillingInvoiceStates.Payable(i.Status)) throw CmsException.Conflict("INVOICE_STATE", $"This invoice is {i.Status}.");
            i.Status = BillingInvoiceStates.Waived;
            i.WaiverReason = reason;
            i.NextAttemptAtUtc = null;
            i.Version = Guid.NewGuid();
            _billing.Event(i.CustomerId, "invoice.waived", "billing-invoice", i.Id, new { i.Reference, amount = Fmt(i.AmountMinor), reason }, "staff");
            _engine.Notify(i.CustomerId, null, "billing.waived", "Monthly fee waived", $"We won't charge {Fmt(i.AmountMinor)} AED for {i.Period}.", "/account/plan");
            return i;
        }, ct);
        return BillingService.InvoiceDto(dto, await RefsAsync(new[] { dto.CustomerId }, ct));
    }

    // ---------------------------------------------------------------- Customer fee exceptions and reviews

    public async Task<List<BillingWaiverDto>> WaiversAsync(string? customer, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Read, ct);
        var q = _db.BillingWaivers.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(customer)) q = q.Where(w => _db.BankCustomers.Any(c => c.Id == w.CustomerId && c.Reference == customer));
        var list = await q.OrderByDescending(w => w.CreatedAtUtc).Take(500).ToListAsync(ct);
        var refs = await RefsAsync(list.Select(w => w.CustomerId), ct);
        return list.Select(w => new BillingWaiverDto(w.Id, refs.GetValueOrDefault(w.CustomerId) ?? string.Empty, w.Kind, w.DiscountPercent,
            w.FromDate.ToString("yyyy-MM-dd"), w.UntilDate?.ToString("yyyy-MM-dd"), w.Reason, w.Status)).ToList();
    }

    public async Task<BillingWaiverDto> AddWaiverAsync(string customerReference, BillingWaiverInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Update, ct);
        return await _ledger.AtomicAsync(async () =>
        {
            var customer = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Reference == customerReference, ct) ?? throw CmsException.NotFound("The customer");
            var errors = new CmsValidationErrors();
            var kind = (input.Kind ?? "waive").Trim().ToLowerInvariant();
            if (kind is not ("waive" or "discount")) errors.AddOnce("kind", "waive or discount");
            if (kind == "discount" && input.DiscountPercent is not (>= 1 and <= 100)) errors.AddOnce("discountPercent", "1 to 100.");
            var from = DateOnly.TryParseExact(input.From, "yyyy-MM-dd", out var f) ? f : BillingDates.Today(Now);
            DateOnly? until = null;
            if (!string.IsNullOrWhiteSpace(input.Until))
            {
                if (!DateOnly.TryParseExact(input.Until, "yyyy-MM-dd", out var u) || u < from) errors.AddOnce("until", "A date (yyyy-MM-dd) on or after the start.");
                else until = u;
            }
            var reason = (input.Reason ?? string.Empty).Trim();
            if (reason.Length is < 3 or > 300) errors.AddOnce("reason", "3 to 300 characters.");
            if (errors.Count > 0) throw CmsException.Invalid("Check the fee exception.", errors);
            var w = new BillingWaiver
            {
                CustomerId = customer.Id, Kind = kind, DiscountPercent = kind == "discount" ? input.DiscountPercent : null, FromDate = from, UntilDate = until,
                Reason = reason, CreatedByUserId = _access.RequireUserId()
            };
            _db.BillingWaivers.Add(w);
            _billing.Event(customer.Id, "waiver.added", "billing-waiver", w.Id, new { kind, w.DiscountPercent, from, until, reason }, "staff");
            return new BillingWaiverDto(w.Id, customer.Reference, w.Kind, w.DiscountPercent, from.ToString("yyyy-MM-dd"), until?.ToString("yyyy-MM-dd"), reason, w.Status);
        }, ct);
    }

    public async Task EndWaiverAsync(Guid id, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Update, ct);
        await _ledger.AtomicAsync(async () =>
        {
            var w = await _db.BillingWaivers.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The fee exception");
            w.Status = "ended";
            _billing.Event(w.CustomerId, "waiver.ended", "billing-waiver", w.Id, null, "staff");
            return true;
        }, ct);
    }

    /// <summary>Approves a plan that needs review (corporate, foundation, government), with the agreed price for a custom plan.</summary>
    public async Task<BillingSubscriptionDto> ApproveAsync(Guid subscriptionId, BillingApproveInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Publish, ct);
        await _ledger.AtomicAsync(async () =>
        {
            var sub = await _db.BillingSubscriptions.FirstOrDefaultAsync(s => s.Id == subscriptionId, ct) ?? throw CmsException.NotFound("The subscription");
            if (sub.Status != BillingSubscriptionStates.PendingReview) throw CmsException.Conflict("SUBSCRIPTION_STATE", $"This plan is {sub.Status}.");
            var plan = await _db.BillingPlans.AsNoTracking().FirstAsync(p => p.Id == sub.PlanId, ct);
            if (plan.MonthlyFeeMinor is null)
            {
                var errors = new CmsValidationErrors();
                var fee = Fee(input.MonthlyFee, false, errors);
                if (errors.Count > 0) throw CmsException.Invalid("Set the agreed monthly fee.", errors);
                sub.FeeMinor = fee!.Value;
            }
            sub.Status = BillingSubscriptionStates.PendingActivation;
            sub.Version = Guid.NewGuid();
            _billing.Event(sub.CustomerId, "plan.approved", "billing-subscription", sub.Id, new { plan = plan.Key, fee = Fmt(sub.FeeMinor), note = input.Note }, "staff");
            _engine.Notify(sub.CustomerId, null, "billing.approved", "Your account plan was approved",
                $"{plan.Name}: {Fmt(sub.FeeMinor)} AED a month. It starts when your account is ready.", "/account/plan");
            return true;
        }, ct);
        await _billing.RunAsync(ct);
        var s = await _db.BillingSubscriptions.AsNoTracking().FirstAsync(x => x.Id == subscriptionId, ct);
        var p = await _db.BillingPlans.AsNoTracking().FirstAsync(x => x.Id == s.PlanId, ct);
        return new BillingSubscriptionDto(s.Id, s.Status, BillingService.PlanDto(p), Fmt(s.FeeMinor), s.PricingVersion,
            s.Status == BillingSubscriptionStates.Active ? s.NextBillingDate.ToString("yyyy-MM-dd") : null, s.BillingDay,
            s.Status == BillingSubscriptionStates.Active ? s.ActivatedAtUtc : null, s.ConsentAtUtc, null, null, null, null);
    }

    public async Task<List<object>> ReviewsAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Read, ct);
        var list = await _db.BillingSubscriptions.AsNoTracking().Where(s => s.Status == BillingSubscriptionStates.PendingReview).OrderBy(s => s.CreatedAtUtc).ToListAsync(ct);
        var refs = await RefsAsync(list.Select(s => s.CustomerId), ct);
        return list.Select(s => (object)new { s.Id, customer = refs.GetValueOrDefault(s.CustomerId), plan = s.PlanKey, s.ConsentAtUtc }).ToList();
    }

    public async Task<BillingRunDto> RunAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Billing, CmsActions.Manage, ct);
        return await _billing.RunAsync(ct);
    }
}
