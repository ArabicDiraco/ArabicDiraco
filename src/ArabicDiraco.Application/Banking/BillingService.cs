using System.Globalization;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Account plans and the monthly fee. The customer sees the price and every other charge, accepts them and automatic
/// collection, and the server bills on the same day each month (Gulf time): one invoice per month (idempotency key
/// <c>billing:{subscription}:{period}</c>), taken from the AED account only when the balance covers it (never negative,
/// no late fees), retried on the policy's schedule, then overdue. A plan change starts at the next billing date.
/// Free plans make no invoices. Every invoice keeps the plan, pricing version and amount that applied.
///
/// In the sandbox the fee moves inside Diraco's ledger (customer account → fees account). With a partner bank the
/// debit is an instruction to the bank and the invoice is paid only on the bank's signed confirmation.
/// </summary>
public sealed class BillingService
{
    private const string Aed = "AED";
    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly BankLedger _ledger;
    private readonly BankTransferEngine _engine;
    private readonly BankSecurityClock _clock;

    public BillingService(IApplicationDbContext db, CmsAccessService access, BankLedger ledger, BankTransferEngine engine, BankSecurityClock clock)
    {
        _db = db;
        _access = access;
        _ledger = ledger;
        _engine = engine;
        _clock = clock;
    }

    private DateTime Now => _clock.GetUtcNow().UtcDateTime;
    private DateOnly Today => BillingDates.Today(Now);
    private static string Fmt(long minor) => BankMoney.Format(minor, Aed);

    internal void Event(Guid? customerId, string type, string subjectType, Guid? subjectId, object? data, string actor = "customer")
    {
        _db.BillingEvents.Add(new BillingEvent
        {
            CustomerId = customerId, Type = type, SubjectType = subjectType, SubjectId = subjectId, ActorType = actor,
            ActorUserId = actor == "system" ? null : _access.Context.UserId, DataJson = JsonSerializer.Serialize(data ?? new { }), AtUtc = Now
        });
        if (actor != "system") CmsAudit.Add(_db, _access.Context, "banking.billing." + type, subjectType, subjectId?.ToString() ?? string.Empty, data ?? new { });
    }

    // ---------------------------------------------------------------- Catalogue

    /// <summary>Puts the starting plans in an empty catalogue (prices are then changed in the admin app).</summary>
    internal async Task EnsureCatalogAsync(CancellationToken ct)
    {
        if (await _db.BillingPlans.AnyAsync(ct) || _db.BillingPlans.Local.Count > 0) return;
        await _ledger.AtomicAsync(async () =>
        {
            if (await _db.BillingPlans.AnyAsync(ct)) return true;
            var order = 0;
            foreach (var s in BillingCatalog.Plans)
            {
                var plan = new BillingPlan
                {
                    Key = s.Key, Name = s.Name, Audience = s.Audience, AccountType = s.Type, MonthlyFeeMinor = s.FeeMinor, Conditions = s.Conditions,
                    RequiresReview = s.Review, SortOrder = order += 10, FeaturesJson = BillingCatalog.Json(s.Features),
                    DisclosuresJson = BillingCatalog.Json(BillingCatalog.Disclosures)
                };
                _db.BillingPlans.Add(plan);
                _db.BillingPricingHistory.Add(new BillingPricingHistory
                {
                    PlanId = plan.Id, PricingVersion = 1, MonthlyFeeMinor = plan.MonthlyFeeMinor, FeaturesJson = plan.FeaturesJson,
                    DisclosuresJson = plan.DisclosuresJson, Reason = "Starting catalogue", AtUtc = Now
                });
            }
            return true;
        }, ct);
    }

    internal static List<string> Features(BillingPlan p) => JsonSerializer.Deserialize<List<string>>(p.FeaturesJson) ?? new();

    internal static BillingPlanDto PlanDto(BillingPlan p) => new(p.Id, p.Key, p.Name, p.Audience, p.AccountType,
        p.MonthlyFeeMinor is { } f ? Fmt(f) : null, p.MonthlyFeeMinor is null, p.Currency, p.PricingVersion,
        Features(p).Select(f => new BillingFeatureDto(f, BillingFeatures.Labels.GetValueOrDefault(f, f))).ToList(),
        JsonSerializer.Deserialize<Dictionary<string, string>>(p.DisclosuresJson) ?? new(), p.Conditions, p.RequiresReview, p.Status, p.SortOrder);

    // ---------------------------------------------------------------- Who is asking

    private sealed record Member(BankCustomer Customer, BankCustomerMember Membership);

    private async Task<Member> MemberAsync(string reference, CancellationToken ct, bool manage = false, bool pay = false)
    {
        var userId = _access.RequireUserId();
        var customer = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(c => c.Reference == reference, ct) ?? throw CmsException.NotFound("The customer");
        var member = await _db.BankCustomerMembers.AsNoTracking()
            .FirstOrDefaultAsync(m => m.CustomerId == customer.Id && m.UserId == userId && m.Status == "active", ct) ?? throw CmsException.NotFound("The customer");
        if (manage && !BankMemberRoles.CanManageMembers(member.Role)) throw CmsException.Forbidden($"Your role ({member.Role}) can't change the account plan.");
        if (pay && !BankMemberRoles.CanInitiate(member.Role)) throw CmsException.Forbidden($"Your role ({member.Role}) can't make payments.");
        return new Member(customer, member);
    }

    public Task<bool> AllowsAsync(Guid customerId, string feature, CancellationToken ct) => BillingGate.AllowsAsync(_db, customerId, feature, ct);

    // ---------------------------------------------------------------- Customer side

    public async Task<List<BillingPlanDto>> PlansAsync(string reference, CancellationToken ct)
    {
        await EnsureCatalogAsync(ct);
        var m = await MemberAsync(reference, ct);
        var plans = await _db.BillingPlans.AsNoTracking().Where(p => p.Status == "active").OrderBy(p => p.SortOrder).ToListAsync(ct);
        return plans.Where(p => BillingAudiences.Fits(p.Audience, m.Customer.Type)).Select(PlanDto).ToList();
    }

    private async Task<BillingSubscription?> CurrentAsync(Guid customerId, CancellationToken ct, bool track = false)
    {
        var q = track ? _db.BillingSubscriptions : _db.BillingSubscriptions.AsNoTracking();
        return await q.Where(s => s.CustomerId == customerId && s.Status != BillingSubscriptionStates.Cancelled).OrderByDescending(s => s.CreatedAtUtc).FirstOrDefaultAsync(ct);
    }

    private async Task<BillingWaiver?> WaiverAsync(Guid customerId, DateOnly on, CancellationToken ct) =>
        await _db.BillingWaivers.AsNoTracking()
            .Where(w => w.CustomerId == customerId && w.Status == "active" && w.FromDate <= on && (w.UntilDate == null || w.UntilDate >= on))
            .OrderByDescending(w => w.CreatedAtUtc).FirstOrDefaultAsync(ct);

    private async Task<BillingPlan> PlanAsync(string? key, Member m, CancellationToken ct)
    {
        await EnsureCatalogAsync(ct);
        var k = (key ?? string.Empty).Trim().ToLowerInvariant();
        var plan = await _db.BillingPlans.AsNoTracking().FirstOrDefaultAsync(p => p.Key == k && p.Status == "active", ct)
            ?? throw CmsException.Invalid("Choose a plan.", new { planKey = "One of the plans offered." });
        if (!BillingAudiences.Fits(plan.Audience, m.Customer.Type))
            throw CmsException.Invalid("This plan isn't available for this kind of account.", new { planKey = $"{plan.Name} is for {plan.Audience} customers." });
        return plan;
    }

    /// <summary>Everything the customer must see before agreeing: price, frequency, first billing date, what's included, other charges.</summary>
    public async Task<BillingQuoteDto> QuoteAsync(string reference, string? planKey, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var plan = await PlanAsync(planKey, m, ct);
        var current = await CurrentAsync(m.Customer.Id, ct);
        var currentPlan = current is null ? null : await _db.BillingPlans.AsNoTracking().FirstAsync(p => p.Id == current.PlanId, ct);
        var notes = new List<string>();
        string effective, first;
        if (current is { Status: BillingSubscriptionStates.Active })
        {
            effective = current.NextBillingDate.ToString("yyyy-MM-dd");
            first = effective;
            notes.Add($"Your {currentPlan!.Name} plan stays until {effective}; {plan.Name} starts then. You never pay twice in one month.");
        }
        else
        {
            var start = Today;
            effective = start.ToString("yyyy-MM-dd");
            first = BillingDates.Next(start, start.Day).ToString("yyyy-MM-dd");
            if (m.Customer.Status != BankCustomerStatuses.Active) notes.Add("Billing starts once your account is approved; the dates move to that day.");
        }
        if (plan.MonthlyFeeMinor is null) notes.Add("This plan is priced for you after a review. Nothing is charged before you know the price.");
        else if (plan.MonthlyFeeMinor == 0) notes.Add("No monthly fee." + (plan.Conditions is null ? string.Empty : " " + plan.Conditions));
        if (plan.RequiresReview) notes.Add("Our team reviews this plan before it starts.");
        return new BillingQuoteDto(PlanDto(plan), plan.MonthlyFeeMinor is { } f ? Fmt(f) : null, "monthly",
            plan.MonthlyFeeMinor is > 0 ? first : null, effective, current is { Status: BillingSubscriptionStates.Active }, currentPlan?.Name,
            current is null ? null : Fmt(current.FeeMinor), notes);
    }

    private static void Agreed(BillingChooseInput input, BillingPlan plan)
    {
        if (!input.AcceptTerms || !input.AcceptAutomaticCollection)
            throw CmsException.Invalid("Accept the price and automatic monthly collection first.", new { acceptTerms = "Required.", acceptAutomaticCollection = "Required." });
        if (input.PricingVersion != plan.PricingVersion)
            throw CmsException.Conflict("PRICE_CHANGED", "The price of this plan changed. Look at the new price and agree again.");
    }

    private string Terms(BillingPlan plan, long? fee, string firstBilling) => JsonSerializer.Serialize(new
    {
        plan = plan.Key, plan.Name, plan.PricingVersion, monthlyFee = fee is { } f ? Fmt(f) : "custom", currency = Aed, frequency = "monthly", firstBilling,
        features = Features(plan), disclosures = JsonSerializer.Deserialize<Dictionary<string, string>>(plan.DisclosuresJson), plan.Conditions, shownAtUtc = Now
    });

    /// <summary>Chooses the first plan, with the customer's consent to the price and to automatic collection.</summary>
    public async Task<BillingOverviewDto> SubscribeAsync(string reference, BillingChooseInput input, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct, manage: true);
            var plan = await PlanAsync(input.PlanKey, m, ct);
            Agreed(input, plan);
            if (await CurrentAsync(m.Customer.Id, ct) is not null) throw CmsException.Conflict("PLAN_EXISTS", "This account already has a plan. Change it instead.");
            var sub = new BillingSubscription
            {
                CustomerId = m.Customer.Id, PlanId = plan.Id, PlanKey = plan.Key, PricingVersion = plan.PricingVersion, FeeMinor = plan.MonthlyFeeMinor ?? 0,
                Status = plan.RequiresReview || plan.MonthlyFeeMinor is null ? BillingSubscriptionStates.PendingReview : BillingSubscriptionStates.PendingActivation,
                ConsentAtUtc = Now, ConsentUserId = m.Membership.UserId, BillingDay = Math.Min(Today.Day, 28), NextBillingDate = Today,
                ConsentTermsJson = Terms(plan, plan.MonthlyFeeMinor, "one month after the plan starts")
            };
            _db.BillingSubscriptions.Add(sub);
            Event(m.Customer.Id, "plan.chosen", "billing-subscription", sub.Id, new { plan = plan.Key, plan.PricingVersion, fee = plan.MonthlyFeeMinor is { } f ? Fmt(f) : "custom", sub.Status });
            if (sub.Status == BillingSubscriptionStates.PendingActivation) await TryActivateAsync(sub, m.Customer, ct);
            return true;
        }, ct);
        return await OverviewAsync(reference, ct);
    }

    /// <summary>Starts a chosen plan once the customer is approved and has an active AED account.</summary>
    private async Task<bool> TryActivateAsync(BillingSubscription sub, BankCustomer customer, CancellationToken ct)
    {
        if (customer.Status != BankCustomerStatuses.Active) return false;
        var account = await _db.BankAccounts.AsNoTracking().Where(a => a.CustomerId == customer.Id && a.Kind == BankAccountKinds.Customer && a.Currency == Aed &&
            a.Status == BankAccountStatuses.Active).OrderBy(a => a.CreatedAtUtc).FirstOrDefaultAsync(ct);
        if (account is null) return false;
        var today = Today;
        sub.AccountId = account.Id;
        sub.Status = BillingSubscriptionStates.Active;
        sub.ActivatedAtUtc = Now;
        sub.BillingDay = Math.Min(today.Day, 28);
        sub.NextBillingDate = BillingDates.Next(today, sub.BillingDay);
        sub.Version = Guid.NewGuid();
        Event(customer.Id, "plan.activated", "billing-subscription", sub.Id,
            new { plan = sub.PlanKey, fee = Fmt(sub.FeeMinor), firstBilling = sub.NextBillingDate.ToString("yyyy-MM-dd") }, "system");
        _engine.Notify(customer.Id, null, "billing.activated", "Your account plan started",
            sub.FeeMinor > 0 ? $"{Fmt(sub.FeeMinor)} AED a month, first on {sub.NextBillingDate:d MMM yyyy}." : "No monthly fee.", "/account/plan");
        return true;
    }

    /// <summary>Upgrade or downgrade: starts at the next billing date, with fresh consent to the new price.</summary>
    public async Task<BillingOverviewDto> ChangeAsync(string reference, BillingChooseInput input, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct, manage: true);
            var plan = await PlanAsync(input.PlanKey, m, ct);
            Agreed(input, plan);
            var sub = await CurrentAsync(m.Customer.Id, ct, track: true) ?? throw CmsException.Conflict("NO_PLAN", "Choose a plan first.");
            if (sub.PlanId == plan.Id && sub.PendingPlanId is null) throw CmsException.Conflict("SAME_PLAN", "This is already your plan.");
            if (plan.RequiresReview || plan.MonthlyFeeMinor is null)
                throw CmsException.Conflict("PLAN_NEEDS_REVIEW", "This plan is priced after a review. Contact us to move to it.");
            if (sub.Status != BillingSubscriptionStates.Active)
            {
                // Not started yet: simply replace the choice.
                sub.PlanId = plan.Id; sub.PlanKey = plan.Key; sub.PricingVersion = plan.PricingVersion; sub.FeeMinor = plan.MonthlyFeeMinor!.Value;
                sub.ConsentAtUtc = Now; sub.ConsentUserId = m.Membership.UserId; sub.ConsentTermsJson = Terms(plan, plan.MonthlyFeeMinor, "one month after the plan starts");
                sub.Status = BillingSubscriptionStates.PendingActivation;
            }
            else if (sub.PlanId == plan.Id)
            {
                sub.PendingPlanId = null; sub.PendingPricingVersion = null; sub.PendingFeeMinor = null; sub.PendingFrom = null;
            }
            else
            {
                sub.PendingPlanId = plan.Id; sub.PendingPricingVersion = plan.PricingVersion; sub.PendingFeeMinor = plan.MonthlyFeeMinor;
                sub.PendingFrom = sub.NextBillingDate;
                sub.ConsentAtUtc = Now; sub.ConsentUserId = m.Membership.UserId;
                sub.ConsentTermsJson = Terms(plan, plan.MonthlyFeeMinor, sub.NextBillingDate.ToString("yyyy-MM-dd"));
            }
            sub.Version = Guid.NewGuid();
            Event(m.Customer.Id, "plan.change_requested", "billing-subscription", sub.Id,
                new { to = plan.Key, plan.PricingVersion, fee = Fmt(plan.MonthlyFeeMinor!.Value), from = sub.PendingFrom?.ToString("yyyy-MM-dd") ?? "now" });
            if (sub.Status == BillingSubscriptionStates.PendingActivation) await TryActivateAsync(sub, m.Customer, ct);
            return true;
        }, ct);
        return await OverviewAsync(reference, ct);
    }

    public async Task<BillingOverviewDto> CancelChangeAsync(string reference, CancellationToken ct)
    {
        await _ledger.AtomicAsync(async () =>
        {
            var m = await MemberAsync(reference, ct, manage: true);
            var sub = await CurrentAsync(m.Customer.Id, ct, track: true) ?? throw CmsException.Conflict("NO_PLAN", "Choose a plan first.");
            if (sub.PendingPlanId is null) throw CmsException.Conflict("NO_CHANGE", "No plan change is waiting.");
            sub.PendingPlanId = null; sub.PendingPricingVersion = null; sub.PendingFeeMinor = null; sub.PendingFrom = null;
            sub.Version = Guid.NewGuid();
            Event(m.Customer.Id, "plan.change_cancelled", "billing-subscription", sub.Id, null);
            return true;
        }, ct);
        return await OverviewAsync(reference, ct);
    }

    /// <summary>Account Plan &amp; Fees: plan, monthly fee, next payment date, invoices and their status.</summary>
    public async Task<BillingOverviewDto> OverviewAsync(string reference, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        await ActivatePendingAsync(m.Customer.Id, ct);
        var sub = await CurrentAsync(m.Customer.Id, ct);
        var invoices = await _db.BillingInvoices.AsNoTracking().Where(i => i.CustomerId == m.Customer.Id).OrderByDescending(i => i.BillingDate).Take(36).ToListAsync(ct);
        var notes = new List<string>();
        if (sub is null) return new BillingOverviewDto(null, new(), null, new() { "Choose an account plan to see its price and what it includes." });
        var plan = await _db.BillingPlans.AsNoTracking().FirstAsync(p => p.Id == sub.PlanId, ct);
        var pending = sub.PendingPlanId is { } pid ? await _db.BillingPlans.AsNoTracking().FirstAsync(p => p.Id == pid, ct) : null;
        var waiver = await WaiverAsync(m.Customer.Id, sub.NextBillingDate, ct);
        if (sub.Status == BillingSubscriptionStates.PendingActivation) notes.Add("Your plan starts once your account is approved and has an AED account.");
        if (sub.Status == BillingSubscriptionStates.PendingReview) notes.Add("Our team is reviewing your plan; nothing is charged before you know the price.");
        var due = invoices.Where(i => BillingInvoiceStates.Payable(i.Status)).Sum(i => i.AmountMinor);
        if (due > 0) notes.Add("A monthly fee couldn't be taken. Add money to your AED account or pay it now; there are no late fees.");
        var dto = new BillingSubscriptionDto(sub.Id, sub.Status, PlanDto(plan), Fmt(sub.FeeMinor), sub.PricingVersion,
            sub.Status == BillingSubscriptionStates.Active ? sub.NextBillingDate.ToString("yyyy-MM-dd") : null, sub.BillingDay,
            sub.Status == BillingSubscriptionStates.Active ? sub.ActivatedAtUtc : null, sub.ConsentAtUtc, pending?.Name,
            sub.PendingFeeMinor is { } pf ? Fmt(pf) : null, sub.PendingFrom?.ToString("yyyy-MM-dd"),
            waiver is null ? null : waiver.Kind == "waive" ? "No fee" : $"{waiver.DiscountPercent}% off");
        var refs = new Dictionary<Guid, string> { [m.Customer.Id] = m.Customer.Reference };
        return new BillingOverviewDto(dto, invoices.Select(i => InvoiceDto(i, refs)).ToList(), due > 0 ? Fmt(due) : null, notes);
    }

    private async Task ActivatePendingAsync(Guid customerId, CancellationToken ct)
    {
        var waiting = await _db.BillingSubscriptions.AsNoTracking().AnyAsync(s => s.CustomerId == customerId && s.Status == BillingSubscriptionStates.PendingActivation, ct);
        if (!waiting) return;
        await _ledger.AtomicAsync(async () =>
        {
            var sub = await _db.BillingSubscriptions.FirstOrDefaultAsync(s => s.CustomerId == customerId && s.Status == BillingSubscriptionStates.PendingActivation, ct);
            if (sub is null) return false;
            var customer = await _db.BankCustomers.AsNoTracking().FirstAsync(c => c.Id == customerId, ct);
            return await TryActivateAsync(sub, customer, ct);
        }, ct);
    }

    internal static BillingInvoiceDto InvoiceDto(BillingInvoice i, IReadOnlyDictionary<Guid, string> refs) =>
        new(i.Id, i.Reference, i.Period, i.BillingDate.ToString("yyyy-MM-dd"), i.PlanName, i.PlanKey, i.PricingVersion, Fmt(i.AmountMinor), i.Currency, i.Status,
            i.Attempts, i.NextAttemptAtUtc, i.PaidAtUtc, i.BankTransactionId, i.WaiverReason, refs.GetValueOrDefault(i.CustomerId));

    public async Task<BillingInvoiceDto> PayInvoiceAsync(string reference, Guid id, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct, pay: true);
        if (!await _db.BillingInvoices.AnyAsync(i => i.Id == id && i.CustomerId == m.Customer.Id, ct)) throw CmsException.NotFound("The invoice");
        var outcome = await CollectAsync(id, "manual", ct);
        var invoice = await _db.BillingInvoices.AsNoTracking().FirstAsync(i => i.Id == id, ct);
        if (outcome == "failed") throw CmsException.Conflict("INSUFFICIENT_FUNDS", $"Your AED account doesn't cover {Fmt(invoice.AmountMinor)} AED yet.");
        return InvoiceDto(invoice, new Dictionary<Guid, string> { [m.Customer.Id] = m.Customer.Reference });
    }

    /// <summary>A printable invoice (HTML). Shows the plan, pricing version and amount that applied that month.</summary>
    public async Task<string> InvoiceDocumentAsync(string reference, Guid id, CancellationToken ct)
    {
        var m = await MemberAsync(reference, ct);
        var i = await _db.BillingInvoices.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.CustomerId == m.Customer.Id, ct) ?? throw CmsException.NotFound("The invoice");
        static string E(string? s) => System.Net.WebUtility.HtmlEncode(s ?? string.Empty);
        var name = m.Customer.DisplayName.Length > 0 ? m.Customer.DisplayName : m.Customer.LegalName;
        var status = i.Status switch { "paid" => $"Paid on {i.PaidAtUtc:d MMM yyyy}", "waived" => "Waived: " + i.WaiverReason, _ => i.Status };
        return $$"""
            <!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Invoice {{E(i.Reference)}}</title>
            <style>body{font-family:-apple-system,Segoe UI,sans-serif;color:#0E2A3F;max-width:640px;margin:40px auto;padding:0 20px}
            table{width:100%;border-collapse:collapse}td{padding:10px 0;border-bottom:1px solid #e5e7eb}td:last-child{text-align:right}.muted{color:#5b6b78;font-size:14px}</style></head>
            <body><h1>Invoice {{E(i.Reference)}}</h1><p class="muted">Arabic Diraco · {{E(name)}} ({{E(m.Customer.Reference)}})</p>
            <table><tr><td>Account plan</td><td>{{E(i.PlanName)}} (pricing version {{i.PricingVersion}})</td></tr>
            <tr><td>Month</td><td>{{E(i.Period)}}</td></tr><tr><td>Billing date</td><td>{{i.BillingDate:d MMM yyyy}}</td></tr>
            <tr><td>Monthly fee (incl. 5% VAT)</td><td>{{Fmt(i.AmountMinor)}} {{E(i.Currency)}}</td></tr><tr><td>Status</td><td>{{E(status)}}</td></tr></table>
            <p class="muted">Sandbox: no real money moves. Questions or a complaint about a fee: Profile → Help and support.</p></body></html>
            """;
    }

    // ---------------------------------------------------------------- The scheduler

    private async Task<BillingPolicy> PolicyAsync(CancellationToken ct)
    {
        var p = _db.BillingPolicies.Local.FirstOrDefault(x => x.Key == "default") ?? await _db.BillingPolicies.FirstOrDefaultAsync(x => x.Key == "default", ct);
        if (p is not null) return p;
        p = new BillingPolicy();
        _db.BillingPolicies.Add(p);
        return p;
    }

    internal static List<int> RetryDays(BillingPolicy p) => JsonSerializer.Deserialize<List<int>>(p.RetryDaysJson) ?? new();

    private bool Notify(Guid customerId, Guid? invoiceId, string key, string kind, string title, string body)
    {
        if (_db.BillingNotifications.Local.Any(n => n.Key == key) || _db.BillingNotifications.Any(n => n.Key == key)) return false;
        _db.BillingNotifications.Add(new BillingNotification { Key = key, CustomerId = customerId, InvoiceId = invoiceId, Kind = kind, SentAtUtc = Now });
        _engine.Notify(customerId, null, "billing." + kind, title, body, "/account/plan");
        return true;
    }

    /// <summary>
    /// One pass of the billing scheduler: starts plans that can start, sends reminders, makes this month's invoices and
    /// collects them, and retries failed ones on the policy's schedule. Safe to run again: nothing is billed twice.
    /// </summary>
    public async Task<BillingRunDto> RunAsync(CancellationToken ct)
    {
        await EnsureCatalogAsync(ct);
        int activated = 0, invoiced = 0, collected = 0, failed = 0, reminders = 0;
        var today = Today;

        foreach (var cid in await _db.BillingSubscriptions.AsNoTracking().Where(s => s.Status == BillingSubscriptionStates.PendingActivation).Select(s => s.CustomerId).ToListAsync(ct))
        {
            var before = await _db.BillingSubscriptions.AsNoTracking().CountAsync(s => s.CustomerId == cid && s.Status == BillingSubscriptionStates.Active, ct);
            await ActivatePendingAsync(cid, ct);
            if (await _db.BillingSubscriptions.AsNoTracking().CountAsync(s => s.CustomerId == cid && s.Status == BillingSubscriptionStates.Active, ct) > before) activated++;
        }

        var reminderDays = (await _db.BillingPolicies.AsNoTracking().FirstOrDefaultAsync(p => p.Key == "default", ct))?.ReminderDaysBefore ?? 3;
        var horizon = today.AddDays(reminderDays);
        foreach (var s in await _db.BillingSubscriptions.AsNoTracking()
                     .Where(s => s.Status == BillingSubscriptionStates.Active && s.NextBillingDate > today && s.NextBillingDate <= horizon).ToListAsync(ct))
        {
            var fee = s.PendingFrom is { } from && from <= s.NextBillingDate ? s.PendingFeeMinor ?? s.FeeMinor : s.FeeMinor;
            if (fee == 0 || await WaiverAsync(s.CustomerId, s.NextBillingDate, ct) is { Kind: "waive" }) continue;
            var sent = await _ledger.AtomicAsync(async () => Notify(s.CustomerId, null, $"reminder:{s.Id}:{BillingDates.Period(s.NextBillingDate)}", "reminder",
                "Monthly fee coming up", $"{Fmt(fee)} AED will be taken from your AED account on {s.NextBillingDate:d MMM}."), ct);
            if (sent) reminders++;
        }

        foreach (var id in await _db.BillingSubscriptions.AsNoTracking()
                     .Where(s => s.Status == BillingSubscriptionStates.Active && s.NextBillingDate <= today).Select(s => s.Id).ToListAsync(ct))
        {
            // Catch up month by month if the scheduler was off (each month once, by its idempotency key).
            for (var guard = 0; guard < 12; guard++)
            {
                var invoiceId = await InvoiceDueAsync(id, today, ct);
                if (invoiceId is null) break;
                if (invoiceId == Guid.Empty) continue;
                invoiced++;
                var outcome = await CollectAsync(invoiceId.Value, "automatic", ct);
                if (outcome == "succeeded") collected++; else if (outcome == "failed") failed++;
            }
        }

        var now = Now;
        foreach (var id in await _db.BillingInvoices.AsNoTracking()
                     .Where(i => i.Status == BillingInvoiceStates.Failed && i.NextAttemptAtUtc != null && i.NextAttemptAtUtc <= now).Select(i => i.Id).ToListAsync(ct))
        {
            var outcome = await CollectAsync(id, "automatic", ct);
            if (outcome == "succeeded") collected++; else if (outcome == "failed") failed++;
        }
        return new BillingRunDto(activated, invoiced, collected, failed, reminders);
    }

    /// <summary>
    /// Makes the invoice of the subscription's current billing date and moves the date a month on. Null when nothing is
    /// due; <see cref="Guid.Empty"/> when a month was passed without an invoice (free plan or waived in full).
    /// </summary>
    private async Task<Guid?> InvoiceDueAsync(Guid subscriptionId, DateOnly today, CancellationToken ct) => await _ledger.AtomicAsync<Guid?>(async () =>
    {
        var sub = await _db.BillingSubscriptions.FirstAsync(s => s.Id == subscriptionId, ct);
        if (sub.Status != BillingSubscriptionStates.Active || sub.NextBillingDate > today) return null;
        var date = sub.NextBillingDate;
        if (sub.PendingPlanId is { } pid && sub.PendingFrom <= date)
        {
            var next = await _db.BillingPlans.AsNoTracking().FirstAsync(p => p.Id == pid, ct);
            Event(sub.CustomerId, "plan.changed", "billing-subscription", sub.Id, new { from = sub.PlanKey, to = next.Key, fee = Fmt(sub.PendingFeeMinor ?? 0) }, "system");
            sub.PlanId = next.Id; sub.PlanKey = next.Key; sub.PricingVersion = sub.PendingPricingVersion ?? next.PricingVersion; sub.FeeMinor = sub.PendingFeeMinor ?? 0;
            sub.PendingPlanId = null; sub.PendingPricingVersion = null; sub.PendingFeeMinor = null; sub.PendingFrom = null;
        }
        sub.NextBillingDate = BillingDates.Next(date, sub.BillingDay);
        sub.Version = Guid.NewGuid();
        var plan = await _db.BillingPlans.AsNoTracking().FirstAsync(p => p.Id == sub.PlanId, ct);
        var amount = sub.FeeMinor;
        var waiver = await WaiverAsync(sub.CustomerId, date, ct);
        if (waiver is { Kind: "discount", DiscountPercent: { } pct }) amount -= (long)Math.Round(amount * pct / 100m, MidpointRounding.AwayFromZero);
        if (amount <= 0 && waiver is null) return Guid.Empty;  // a free plan is never invoiced
        var key = $"billing:{sub.Id}:{BillingDates.Period(date)}";
        if (await _db.BillingInvoices.AnyAsync(i => i.IdempotencyKey == key, ct)) return Guid.Empty;
        var invoice = new BillingInvoice
        {
            CustomerId = sub.CustomerId, SubscriptionId = sub.Id, Reference = BankIdentifiers.Reference("INV", 10), Period = BillingDates.Period(date),
            BillingDate = date, PlanKey = plan.Key, PlanName = plan.Name, PricingVersion = sub.PricingVersion, AmountMinor = Math.Max(amount, 0), IdempotencyKey = key,
            Status = BillingInvoiceStates.Pending
        };
        if (waiver is { Kind: "waive" } || invoice.AmountMinor == 0)
        {
            invoice.Status = BillingInvoiceStates.Waived;
            invoice.WaiverReason = waiver?.Reason ?? "Discount";
        }
        _db.BillingInvoices.Add(invoice);
        Event(sub.CustomerId, "invoice.created", "billing-invoice", invoice.Id,
            new { invoice.Reference, invoice.Period, amount = Fmt(invoice.AmountMinor), invoice.PlanKey, invoice.PricingVersion, invoice.Status }, "system");
        if (invoice.Status == BillingInvoiceStates.Waived) return Guid.Empty;
        Notify(sub.CustomerId, invoice.Id, $"billing_day:{invoice.Id}", "billing_day", "Monthly fee due today",
            $"Your {plan.Name} fee of {Fmt(invoice.AmountMinor)} AED is taken from your AED account today.");
        return invoice.Id;
    }, ct);

    /// <summary>Tries to take an invoice from the AED account. Never makes the balance negative. Returns succeeded, failed or skipped.</summary>
    internal async Task<string> CollectAsync(Guid invoiceId, string trigger, CancellationToken ct) => await _ledger.AtomicAsync(async () =>
    {
        var invoice = await _db.BillingInvoices.FirstAsync(i => i.Id == invoiceId, ct);
        if (!BillingInvoiceStates.Payable(invoice.Status)) return "skipped";
        var sub = await _db.BillingSubscriptions.AsNoTracking().FirstAsync(s => s.Id == invoice.SubscriptionId, ct);
        var account = await _db.BankAccounts.FirstAsync(a => a.Id == sub.AccountId, ct);
        await _ledger.LockAsync(ct, account.Id);
        var available = account.Status == BankAccountStatuses.Active ? (await _ledger.BalanceAsync(account, ct)).AvailableMinor : 0;
        invoice.Attempts++;
        invoice.Version = Guid.NewGuid();
        var attempt = new BillingPaymentAttempt { InvoiceId = invoice.Id, Number = invoice.Attempts, Trigger = trigger, AvailableMinor = available, AtUtc = Now };
        _db.BillingPaymentAttempts.Add(attempt);
        if (available >= invoice.AmountMinor)
        {
            var fees = await _ledger.SystemAccountAsync(BankSystemAccounts.Fees, Aed, ct);
            var tx = await _ledger.Post(BankTransactionKinds.AccountFee, $"Monthly fee {invoice.PlanName} {invoice.Period}", invoice.IdempotencyKey,
                new List<BankPostingLine> { new(account, -invoice.AmountMinor, $"Monthly fee {invoice.PlanName} ({invoice.Period})"), new(fees, invoice.AmountMinor) }, null, ct);
            _engine.StagePosted(tx);
            invoice.Status = BillingInvoiceStates.Paid;
            invoice.PaidAtUtc = Now;
            invoice.NextAttemptAtUtc = null;
            invoice.BankTransactionId = tx.Id;
            attempt.Outcome = "succeeded";
            attempt.BankTransactionId = tx.Id;
            Event(invoice.CustomerId, "invoice.paid", "billing-invoice", invoice.Id, new { invoice.Reference, amount = Fmt(invoice.AmountMinor), trigger }, trigger == "manual" ? "customer" : "system");
            Notify(invoice.CustomerId, invoice.Id, $"paid:{invoice.Id}", "paid", "Monthly fee paid",
                $"{Fmt(invoice.AmountMinor)} AED for {invoice.PlanName} ({invoice.Period}). Your invoice {invoice.Reference} is in Account Plan & Fees.");
            return "succeeded";
        }
        attempt.Outcome = "failed";
        attempt.Reason = account.Status == BankAccountStatuses.Active ? "insufficient_funds" : "account_not_active";
        var retries = RetryDays(await PolicyAsync(ct));
        // Retries only from the automatic schedule; a manual try doesn't use one up.
        var automatic = await _db.BillingPaymentAttempts.CountAsync(a => a.InvoiceId == invoice.Id && a.Trigger == "automatic", ct) + (trigger == "automatic" ? 1 : 0);
        if (automatic <= retries.Count)
        {
            invoice.Status = BillingInvoiceStates.Failed;
            invoice.NextAttemptAtUtc = BillingDates.StartUtc(invoice.BillingDate.AddDays(retries[Math.Max(automatic - 1, 0)])).AddHours(6);
        }
        else
        {
            invoice.Status = BillingInvoiceStates.Overdue;
            invoice.NextAttemptAtUtc = null;
        }
        Event(invoice.CustomerId, "invoice.collection_failed", "billing-invoice", invoice.Id,
            new { invoice.Reference, amount = Fmt(invoice.AmountMinor), available = Fmt(available), invoice.Status, next = invoice.NextAttemptAtUtc }, trigger == "manual" ? "customer" : "system");
        if (trigger == "automatic")
            Notify(invoice.CustomerId, invoice.Id, $"failed:{invoice.Id}:{invoice.Attempts}", "failed", "Monthly fee not paid",
                invoice.Status == BillingInvoiceStates.Overdue
                    ? $"We couldn't take {Fmt(invoice.AmountMinor)} AED and won't try again automatically. Pay it in Account Plan & Fees when you can; there are no late fees."
                    : $"Your AED account didn't cover {Fmt(invoice.AmountMinor)} AED. We'll try again on {invoice.NextAttemptAtUtc!.Value + BillingDates.Gulf:d MMM}, or pay it now. No late fees.");
        return "failed";
    }, ct);
}

/// <summary>What a customer's account plan lets them use (checked where the feature is used).</summary>
public static class BillingGate
{
    /// <summary>
    /// Whether the customer's plan includes a feature. A customer with no plan (or one not active yet) keeps what they had
    /// before plans existed, so nothing that worked stops working.
    /// </summary>
    public static async Task<bool> AllowsAsync(IApplicationDbContext db, Guid customerId, string feature, CancellationToken ct)
    {
        var planId = await db.BillingSubscriptions.AsNoTracking()
            .Where(s => s.CustomerId == customerId && s.Status == BillingSubscriptionStates.Active).Select(s => (Guid?)s.PlanId).FirstOrDefaultAsync(ct);
        if (planId is null) return true;
        var features = await db.BillingPlans.AsNoTracking().Where(p => p.Id == planId).Select(p => p.FeaturesJson).FirstAsync(ct);
        return (JsonSerializer.Deserialize<List<string>>(features) ?? new()).Contains(feature);
    }

    /// <summary>Throws PLAN_FEATURE (409) when the plan doesn't include the feature.</summary>
    public static async Task RequireAsync(IApplicationDbContext db, Guid customerId, string feature, CancellationToken ct)
    {
        if (await AllowsAsync(db, customerId, feature, ct)) return;
        var label = BillingFeatures.Labels.GetValueOrDefault(feature, feature);
        throw new CmsException(409, "PLAN_FEATURE", $"Your account plan doesn't include: {label}. Change your plan under Account Plan & Fees.");
    }
}
