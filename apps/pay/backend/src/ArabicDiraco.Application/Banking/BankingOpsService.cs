using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Events;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// Operations, compliance and support: customers, verification and screening cases, monitoring alerts, payment-rail
/// results, sandbox funding, reversals and reconciliation. Every method checks the platform permissions
/// (<see cref="BankingResources"/>); decisions are made by people, are audited, and are never made by an AI actor.
/// </summary>
public sealed class BankingOpsService
{
    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly BankLedger _ledger;
    private readonly BankTransferEngine _engine;
    private readonly BankingOptions _options;
    private readonly IPaymentRailProvider _rail;
    private readonly IScreeningProvider _screening;

    public BankingOpsService(IApplicationDbContext db, CmsAccessService access, BankLedger ledger, BankTransferEngine engine,
        IOptions<BankingOptions> options, IPaymentRailProvider rail, IScreeningProvider screening)
    {
        _db = db;
        _access = access;
        _ledger = ledger;
        _engine = engine;
        _options = options.Value;
        _rail = rail;
        _screening = screening;
    }

    private void RequirePerson()
    {
        if (_access.Context.ActorType != CmsActorTypes.User)
            throw CmsException.Forbidden("Only a person can make this decision.");
    }

    private BankSandboxNoticeDto Sandbox() => new(_options.Mode, true,
        "Sandbox: Arabic Diraco is not a licensed bank. Customers, balances, cards and payments here are simulated; no real money moves.");

    // ---------------------------------------------------------------- Summary and customers

    public async Task<BankOpsSummaryDto> SummaryAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Customers, CmsActions.Read, ct);
        var funds = await CustomerFundsAsync(ct);
        return new BankOpsSummaryDto(
            await _db.BankCustomers.CountAsync(ct),
            await _db.BankCustomers.CountAsync(c => c.Status == BankCustomerStatuses.Active, ct),
            await _db.BankCustomers.CountAsync(c => c.VerificationStatus == BankVerificationStatuses.Pending || c.VerificationStatus == BankVerificationStatuses.Review, ct),
            await _db.BankComplianceCases.CountAsync(c => c.Status != BankCaseStatuses.Closed, ct),
            await _db.BankComplianceCases.CountAsync(c => c.Status != BankCaseStatuses.Closed && (c.Severity == "high" || c.Severity == "critical"), ct),
            await _db.BankTransfers.CountAsync(t => t.Status == BankTransferStates.ComplianceReview, ct),
            await _db.BankTransfers.CountAsync(t => t.Status == BankTransferStates.Processing, ct),
            funds, Sandbox());
    }

    private async Task<List<BankTotalDto>> CustomerFundsAsync(CancellationToken ct)
    {
        var accounts = await _db.BankAccounts.AsNoTracking().Where(a => a.Kind == BankAccountKinds.Customer).ToListAsync(ct);
        var balances = await _ledger.BalancesAsync(accounts, ct);
        return accounts.GroupBy(a => a.Currency).OrderBy(g => g.Key)
            .Select(g => { var sum = g.Sum(a => balances[a.Id].LedgerMinor); return new BankTotalDto(g.Key, BankMoney.Format(sum, g.Key), sum); }).ToList();
    }

    public async Task<BankPage<BankCustomerDto>> CustomersAsync(string? search, string? status, int page, int pageSize, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Customers, CmsActions.Read, ct);
        pageSize = Math.Clamp(pageSize, 1, 100);
        page = Math.Max(1, page);
        var query = _db.BankCustomers.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(c => c.Status == status || c.VerificationStatus == status);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(c => c.Reference.ToLower().Contains(s) || c.DisplayName.ToLower().Contains(s) || c.LegalName.ToLower().Contains(s) || c.Email.ToLower().Contains(s));
        }
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(c => c.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        CmsAudit.Add(_db, _access.Context, "banking.customer.search", "bank-customer", null, new { search, status, page }, outcome: "success");
        await _db.SaveChangesAsync(ct);
        return new BankPage<BankCustomerDto>(items.Select(c => BankingService.ToDto(c, "staff")).ToList(), total, page, pageSize);
    }

    public async Task<BankOpsCustomerDto> CustomerAsync(string reference, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Customers, CmsActions.Read, ct);
        var c = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(x => x.Reference == reference, ct) ?? throw CmsException.NotFound("The customer");
        var accounts = await _db.BankAccounts.AsNoTracking().Where(a => a.CustomerId == c.Id).OrderBy(a => a.CreatedAtUtc).ToListAsync(ct);
        var balances = await _ledger.BalancesAsync(accounts, ct);
        var members = await (from mm in _db.BankCustomerMembers.AsNoTracking()
                             join u in _db.Users.AsNoTracking() on mm.UserId equals u.Id
                             where mm.CustomerId == c.Id
                             orderby mm.CreatedAtUtc
                             select new BankMemberDto(mm.Id, u.Id, u.Email, u.DisplayName, mm.Role, mm.Status, mm.CreatedAtUtc)).ToListAsync(ct);
        var cases = await CaseDtosAsync(_db.BankComplianceCases.AsNoTracking().Where(x => x.CustomerId == c.Id).OrderByDescending(x => x.CreatedAtUtc).Take(50), ct);
        // Reading a customer file is personal data access: it is audited.
        CmsAudit.Add(_db, _access.Context, "banking.customer.view", "bank-customer", c.Id.ToString(), new { c.Reference }, outcome: "success");
        await _db.SaveChangesAsync(ct);
        return new BankOpsCustomerDto(BankingService.ToDto(c, "staff"), accounts.Select(a => BankingService.ToDto(a, balances[a.Id])).ToList(), members, cases,
            await RiskAsync(c, ct));
    }

    private async Task<BankRiskResult> RiskAsync(BankCustomer c, CancellationToken ct)
    {
        var openScreening = await _db.BankComplianceCases.CountAsync(x => x.CustomerId == c.Id && x.Type == BankCaseTypes.Screening && x.Status != BankCaseStatuses.Closed, ct);
        var confirmed = await _db.BankComplianceCases.CountAsync(x => x.CustomerId == c.Id && x.Type == BankCaseTypes.Monitoring && x.Outcome == BankCaseOutcomes.Confirmed, ct);
        return BankRiskScorer.Score(new BankRiskFactors(c.Type, c.CountryCode, c.VerificationStatus, openScreening, confirmed,
            _options.HighRiskCountries.Contains(c.CountryCode, StringComparer.OrdinalIgnoreCase)));
    }

    /// <summary>Restricts, reactivates or closes a customer, or raises the risk rating. Lowering a rating below the rules' result isn't possible.</summary>
    public async Task<BankCustomerDto> UpdateCustomerStatusAsync(string reference, BankCustomerStatusInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Customers, CmsActions.Manage, ct);
        RequirePerson();
        var c = await _db.BankCustomers.FirstOrDefaultAsync(x => x.Reference == reference, ct) ?? throw CmsException.NotFound("The customer");
        var reason = BankingService.Text(input.Reason, 3, 500, new CmsValidationErrors(), "reason", true)
            ?? throw CmsException.Invalid("Give a reason.", new { reason = "Required (3 to 500 characters)." });
        var before = new { c.Status, c.RiskRating };
        if (input.Status is { } status)
        {
            if (status is not (BankCustomerStatuses.Active or BankCustomerStatuses.Restricted or BankCustomerStatuses.Closed))
                throw CmsException.Invalid("Choose active, restricted or closed.", new { status = "Unknown status." });
            if (status == BankCustomerStatuses.Active && c.VerificationStatus != BankVerificationStatuses.Approved)
                throw CmsException.Conflict("NOT_VERIFIED", "A customer becomes active through a verification decision.");
            if (status == BankCustomerStatuses.Closed)
            {
                var accounts = await _db.BankAccounts.Where(a => a.CustomerId == c.Id && a.Status != BankAccountStatuses.Closed).ToListAsync(ct);
                foreach (var a in accounts)
                    if ((await _ledger.BalanceAsync(a, ct)).LedgerMinor != 0)
                        throw CmsException.Conflict("BALANCE_NOT_ZERO", $"Account {a.Number} still has a balance. Pay it out before closing.");
                foreach (var a in accounts) { a.Status = BankAccountStatuses.Closed; a.Version = Guid.NewGuid(); }
            }
            c.Status = status;
        }
        if (input.RiskRating is { } rating)
        {
            var order = new[] { BankRiskRatings.Low, BankRiskRatings.Medium, BankRiskRatings.High };
            var computed = (await RiskAsync(c, ct)).Rating;
            if (!order.Contains(rating)) throw CmsException.Invalid("Choose low, medium or high.", new { riskRating = "Unknown rating." });
            if (Array.IndexOf(order, rating) < Array.IndexOf(order, computed))
                throw CmsException.Conflict("RISK_BELOW_RULES", $"The rules rate this customer {computed}. Resolve what drives that first.");
            c.RiskRating = rating;
        }
        CmsAudit.Add(_db, _access.Context, "banking.customer.status", "bank-customer", c.Id.ToString(), new { c.Reference, reason },
            before: before, after: new { c.Status, c.RiskRating });
        await _db.SaveChangesAsync(ct);
        return BankingService.ToDto(c, "staff");
    }

    /// <summary>Freezes or unfreezes an account (a frozen account receives but can't send).</summary>
    public async Task<BankAccountDto> UpdateAccountStatusAsync(Guid accountId, BankAccountStatusInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Customers, CmsActions.Manage, ct);
        RequirePerson();
        var reason = BankingService.Text(input.Reason, 3, 500, new CmsValidationErrors(), "reason", true)
            ?? throw CmsException.Invalid("Give a reason.", new { reason = "Required (3 to 500 characters)." });
        return await _ledger.AtomicAsync(async () =>
        {
            await _ledger.LockAsync(ct, accountId);
            var a = await _db.BankAccounts.FirstOrDefaultAsync(x => x.Id == accountId && x.Kind == BankAccountKinds.Customer, ct) ?? throw CmsException.NotFound("The account");
            if (input.Status is not (BankAccountStatuses.Active or BankAccountStatuses.Frozen) || a.Status == BankAccountStatuses.Closed)
                throw CmsException.Invalid("Choose active or frozen for an open account.", new { status = "Not allowed." });
            var before = a.Status;
            a.Status = input.Status;
            a.Version = Guid.NewGuid();
            CmsAudit.Add(_db, _access.Context, "banking.account.status", "bank-account", a.Id.ToString(), new { a.Number, reason },
                before: new { status = before }, after: new { status = a.Status });
            if (a.CustomerId is { } cid)
                _engine.Notify(cid, null, "account.status", $"Account {a.Status}", a.Status == BankAccountStatuses.Frozen
                    ? $"Account {a.Number} is frozen: it can receive money but not send it. Contact support for details."
                    : $"Account {a.Number} is active again.", "/");
            return BankingService.ToDto(a, await _ledger.BalanceAsync(a, ct));
        }, ct);
    }

    // ---------------------------------------------------------------- Compliance cases

    public async Task<BankPage<BankCaseDto>> CasesAsync(string? status, string? type, int page, int pageSize, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Read, ct);
        pageSize = Math.Clamp(pageSize, 1, 100);
        page = Math.Max(1, page);
        var query = _db.BankComplianceCases.AsNoTracking();
        if (status == "active") query = query.Where(c => c.Status != BankCaseStatuses.Closed);
        else if (!string.IsNullOrWhiteSpace(status)) query = query.Where(c => c.Status == status);
        if (!string.IsNullOrWhiteSpace(type)) query = query.Where(c => c.Type == type);
        var total = await query.CountAsync(ct);
        var items = await CaseDtosAsync(query.OrderByDescending(c => c.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize), ct);
        return new BankPage<BankCaseDto>(items, total, page, pageSize);
    }

    public async Task<BankCaseDto> CaseAsync(Guid id, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Read, ct);
        var list = await CaseDtosAsync(_db.BankComplianceCases.AsNoTracking().Where(c => c.Id == id), ct);
        return list.FirstOrDefault() ?? throw CmsException.NotFound("The case");
    }

    public async Task<BankCaseDto> UpdateCaseAsync(Guid id, BankCaseUpdateInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Update, ct);
        RequirePerson();
        var c = await _db.BankComplianceCases.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The case");
        if (c.Status == BankCaseStatuses.Closed) throw CmsException.Conflict("CASE_CLOSED", "This case is closed.");
        var before = new { c.Status, c.AssignedToUserId };
        if (input.Status is { } s)
        {
            if (s is not (BankCaseStatuses.InReview or BankCaseStatuses.Escalated)) throw CmsException.Invalid("Choose in_review or escalated.", new { status = "Unknown." });
            c.Status = s;
            if (s == BankCaseStatuses.Escalated && c.Severity is "low" or "medium") c.Severity = "high";
        }
        if (input.AssignToMe == true) c.AssignedToUserId = _access.Context.UserId;
        c.Version = Guid.NewGuid();
        CmsAudit.Add(_db, _access.Context, "banking.case.update", "bank-case", c.Id.ToString(),
            new { c.Reference, note = CmsText.Truncate(input.Note ?? string.Empty, 500) }, before: before, after: new { c.Status, c.AssignedToUserId });
        await _db.SaveChangesAsync(ct);
        return await CaseAsync(id, ct);
    }

    /// <summary>
    /// Closes a case with a decision and carries out what it means: a verification decision activates or restricts the
    /// customer; a monitoring decision releases or declines the held payment; a confirmed alert opens a suspicious-activity
    /// review. The person who decides can't be a member of the customer.
    /// </summary>
    public async Task<BankCaseDto> DecideCaseAsync(Guid id, BankCaseDecisionInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Publish, ct);
        RequirePerson();
        var note = BankingService.Text(input.Note, 3, 2000, new CmsValidationErrors(), "note", true)
            ?? throw CmsException.Invalid("Write down the reason for the decision.", new { note = "Required (3 to 2000 characters)." });
        var userId = _access.RequireUserId();
        await _ledger.AtomicAsync(async () =>
        {
            var c = await _db.BankComplianceCases.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The case");
            if (c.Status == BankCaseStatuses.Closed) throw CmsException.Conflict("CASE_CLOSED", "This case is already decided.");
            var outcome = (input.Outcome ?? string.Empty).Trim().ToLowerInvariant();
            if (!BankCaseOutcomes.For(c.Type).Contains(outcome))
                throw CmsException.Invalid($"Choose {string.Join(" or ", BankCaseOutcomes.For(c.Type))}.", new { outcome = "Not allowed for this case." });
            if (await _db.BankCustomerMembers.AnyAsync(m => m.CustomerId == c.CustomerId && m.UserId == userId, ct))
                throw CmsException.Forbidden("You can't decide a case about a customer you belong to.");
            var customer = await _db.BankCustomers.FirstAsync(x => x.Id == c.CustomerId, ct);

            c.Status = BankCaseStatuses.Closed;
            c.Outcome = outcome;
            c.DecisionNote = note;
            c.DecidedByUserId = userId;
            c.DecidedAtUtc = DateTime.UtcNow;
            c.Version = Guid.NewGuid();

            switch (c.Type)
            {
                case BankCaseTypes.Kyc or BankCaseTypes.Kyb:
                    customer.VerificationStatus = outcome == BankCaseOutcomes.Verified ? BankVerificationStatuses.Approved : BankVerificationStatuses.Rejected;
                    if (outcome == BankCaseOutcomes.Verified && customer.Status == BankCustomerStatuses.Pending) customer.Status = BankCustomerStatuses.Active;
                    if (outcome == BankCaseOutcomes.Rejected) customer.Status = BankCustomerStatuses.Restricted;
                    _engine.Notify(customer.Id, null, "customer.verification", outcome == BankCaseOutcomes.Verified ? "You're verified" : "We couldn't verify your details",
                        outcome == BankCaseOutcomes.Verified ? "Your accounts are ready to use." : "Contact support to find out what we need.", "/");
                    PlatformEvents.Stage(_db, "banking.customer.verification_decided", 1, new
                    {
                        customerId = customer.Id, reference = customer.Reference, decision = customer.VerificationStatus, caseId = c.Id
                    }, _access.Context, idempotencyKey: $"verification:{c.Id}");
                    break;
                case BankCaseTypes.Screening:
                {
                    var beneficiaryId = BeneficiaryOf(c);
                    if (beneficiaryId is { } bid && await _db.BankBeneficiaries.FirstOrDefaultAsync(b => b.Id == bid, ct) is { } b)
                    {
                        b.ScreeningStatus = outcome == BankCaseOutcomes.Cleared ? "clear" : "confirmed_match";
                        if (outcome == BankCaseOutcomes.Confirmed) b.Status = "removed";
                    }
                    else if (outcome == BankCaseOutcomes.Confirmed) customer.Status = BankCustomerStatuses.Restricted;
                    if (outcome == BankCaseOutcomes.Confirmed)
                        _engine.OpenCase(customer.Id, BankCaseTypes.SarReview, "critical", $"Confirmed screening match ({c.Reference}): decide whether to report.",
                            new { fromCase = c.Reference });
                    break;
                }
                case BankCaseTypes.Monitoring when c.TransferId is { } tid:
                {
                    var transfer = await _db.BankTransfers.FirstAsync(t => t.Id == tid, ct);
                    await _ledger.LockAsync(ct, transfer.FromAccountId);
                    if (transfer.Status == BankTransferStates.ComplianceReview)
                    {
                        if (outcome == BankCaseOutcomes.Cleared)
                        {
                            if (customer.Status != BankCustomerStatuses.Active)
                                await _engine.EndWithoutMoneyAsync(transfer, BankTransferStates.Rejected, "The customer can't make payments right now.", "staff", ct);
                            else await _engine.AdvanceAsync(transfer, customer, "staff", ct);
                        }
                        else
                        {
                            await _engine.EndWithoutMoneyAsync(transfer, BankTransferStates.Rejected, "The payment couldn't be completed.", "staff", ct);
                            _engine.OpenCase(customer.Id, BankCaseTypes.SarReview, "high", $"Confirmed monitoring alert ({c.Reference}): decide whether to report.",
                                new { fromCase = c.Reference, transfer = transfer.Reference }, transfer.Id);
                        }
                    }
                    break;
                }
            }
            var risk = await RiskAsync(customer, ct);
            customer.RiskScore = risk.Score;
            if (Array.IndexOf(new[] { "low", "medium", "high" }, risk.Rating) > Array.IndexOf(new[] { "low", "medium", "high" }, customer.RiskRating))
                customer.RiskRating = risk.Rating;
            else if (c.Type is BankCaseTypes.Kyc or BankCaseTypes.Kyb) customer.RiskRating = risk.Rating;

            CmsAudit.Add(_db, _access.Context, "banking.case.decide", "bank-case", c.Id.ToString(), new { c.Reference, c.Type, outcome, customer = customer.Reference, note });
            PlatformEvents.Stage(_db, "banking.compliance.case_decided", 1, new
            {
                caseId = c.Id, reference = c.Reference, customerId = c.CustomerId, type = c.Type, outcome, transferId = c.TransferId
            }, _access.Context, idempotencyKey: $"case-decided:{c.Id}");
            return c.Id;
        }, ct);
        return await CaseAsync(id, ct);
    }

    private static Guid? BeneficiaryOf(BankComplianceCase c)
    {
        if (c.EvidenceJson is null) return null;
        try
        {
            using var doc = JsonDocument.Parse(c.EvidenceJson);
            return doc.RootElement.TryGetProperty("beneficiaryId", out var v) && v.TryGetGuid(out var id) ? id : null;
        }
        catch (JsonException) { return null; }
    }

    private async Task<List<BankCaseDto>> CaseDtosAsync(IQueryable<BankComplianceCase> query, CancellationToken ct)
    {
        var rows = await (from c in query
                          join cu in _db.BankCustomers.AsNoTracking() on c.CustomerId equals cu.Id
                          select new { c, cu.Reference, cu.DisplayName }).ToListAsync(ct);
        var transferIds = rows.Where(r => r.c.TransferId != null).Select(r => r.c.TransferId!.Value).Distinct().ToList();
        var transfers = await _db.BankTransfers.AsNoTracking().Where(t => transferIds.Contains(t.Id)).ToDictionaryAsync(t => t.Id, t => t.Reference, ct);
        return rows.Select(r => new BankCaseDto(r.c.Id, r.c.Reference, r.c.CustomerId, r.Reference, r.DisplayName, r.c.TransferId,
            r.c.TransferId is { } t ? transfers.GetValueOrDefault(t) : null, r.c.Type, r.c.Status, r.c.Severity, r.c.Reason, r.c.EvidenceJson,
            r.c.Provider, r.c.ProviderReference, r.c.AssignedToUserId, r.c.Outcome, r.c.DecisionNote, r.c.DecidedByUserId, r.c.DecidedAtUtc,
            r.c.Status == BankCaseStatuses.Closed ? Array.Empty<string>() : BankCaseOutcomes.For(r.c.Type), r.c.CreatedAtUtc)).ToList();
    }

    // ---------------------------------------------------------------- Transfers and the payment rail

    public async Task<BankPage<BankTransferDto>> TransfersAsync(string? status, int page, int pageSize, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Payments, CmsActions.Read, ct);
        pageSize = Math.Clamp(pageSize, 1, 100);
        page = Math.Max(1, page);
        var query = _db.BankTransfers.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(t => t.Status == status);
        var total = await query.CountAsync(ct);
        var items = await query.OrderByDescending(t => t.CreatedAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        var list = new List<BankTransferDto>();
        foreach (var t in items) list.Add(await BankingService.TransferDtoAsync(_db, t, false, false, false, ct));
        return new BankPage<BankTransferDto>(list, total, page, pageSize);
    }

    public async Task<BankTransferDto> TransferAsync(Guid id, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Payments, CmsActions.Read, ct);
        var t = await _db.BankTransfers.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The payment");
        return await BankingService.TransferDtoAsync(_db, t, true, false, false, ct);
    }

    /// <summary>
    /// Sandbox stand-in for the rail's callback: records the outcome of an external payment. In production this arrives
    /// from the partner, signed, through a webhook; it is the only thing that completes an external payment.
    /// </summary>
    public async Task<BankTransferDto> RecordRailOutcomeAsync(Guid id, BankRailOutcomeInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Payments, CmsActions.Update, ct);
        RequirePerson();
        var outcome = (input.Outcome ?? string.Empty).Trim().ToLowerInvariant();
        var reason = CmsText.Truncate(string.IsNullOrWhiteSpace(input.Reason) ? outcome switch
        {
            "failed" => "The receiving bank refused the payment.",
            "returned" => "The receiving bank returned the payment.",
            _ => "Settled."
        } : input.Reason.Trim(), 300);
        string? providerReference = null;
        await _ledger.AtomicAsync(async () =>
        {
            var t = await _db.BankTransfers.FirstOrDefaultAsync(x => x.Id == id && x.Type == BankTransferTypes.External, ct) ?? throw CmsException.NotFound("The external payment");
            providerReference = t.ProviderReference;
            await _ledger.LockAsync(ct, t.FromAccountId);
            switch (outcome)
            {
                case "completed" when t.Status == BankTransferStates.Processing: await _engine.CompleteExternalAsync(t, ct); break;
                case "failed" when t.Status == BankTransferStates.Processing: await _engine.EndWithoutMoneyAsync(t, BankTransferStates.Failed, reason, "provider", ct); break;
                case "returned" when t.Status == BankTransferStates.Completed: await _engine.ReturnExternalAsync(t, reason, ct); break;
                default: throw CmsException.Conflict("TRANSFER_STATE", $"A {t.Status} payment can't be marked {outcome}.");
            }
            CmsAudit.Add(_db, _access.Context, "banking.transfer.rail_outcome", "bank-transfer", t.Id.ToString(), new { transfer = t.Reference, outcome, reason, sandbox = true });
            return t.Id;
        }, ct);
        if (providerReference is not null) await _rail.RecordOutcomeAsync(providerReference, outcome, ct);
        return await TransferAsync(id, ct);
    }

    // ---------------------------------------------------------------- Cards (processor side, sandbox)

    /// <summary>Sandbox stand-in for card clearing: settles an authorised card payment, moving the money to card settlement.</summary>
    public async Task CaptureCardHoldAsync(Guid holdId, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Cards, CmsActions.Update, ct);
        await _ledger.AtomicAsync(async () =>
        {
            var accountId = await _db.BankHolds.AsNoTracking().Where(h => h.Id == holdId && h.CardId != null).Select(h => (Guid?)h.AccountId).FirstOrDefaultAsync(ct)
                ?? throw CmsException.NotFound("The card authorisation");
            await _ledger.LockAsync(ct, accountId);
            var hold = await _db.BankHolds.FirstAsync(h => h.Id == holdId, ct);
            if (hold.Status != BankHoldStatuses.Active) throw CmsException.Conflict("HOLD_CLOSED", "This authorisation is already settled or released.");
            var account = await _db.BankAccounts.FirstAsync(a => a.Id == hold.AccountId, ct);
            var settlement = await _ledger.SystemAccountAsync(BankSystemAccounts.Settlement, account.Currency, ct);
            var tx = await _ledger.Post(BankTransactionKinds.Card, "Card payment", $"card-hold:{hold.Id}",
                new[] { new BankPostingLine(account, -hold.AmountMinor, "Card payment"), new BankPostingLine(settlement, hold.AmountMinor) },
                _access.Context.UserId, ct, cardId: hold.CardId, capture: new[] { hold });
            _engine.StagePosted(tx);
            CmsAudit.Add(_db, _access.Context, "banking.card.capture", "bank-card", hold.CardId.ToString(), new { hold = hold.Id, transaction = tx.Reference, sandbox = true });
            return tx.Id;
        }, ct);
    }

    public async Task ReleaseCardHoldAsync(Guid holdId, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Cards, CmsActions.Update, ct);
        await _ledger.AtomicAsync(async () =>
        {
            var accountId = await _db.BankHolds.AsNoTracking().Where(h => h.Id == holdId && h.CardId != null).Select(h => (Guid?)h.AccountId).FirstOrDefaultAsync(ct)
                ?? throw CmsException.NotFound("The card authorisation");
            await _ledger.LockAsync(ct, accountId);
            var hold = await _db.BankHolds.FirstAsync(h => h.Id == holdId, ct);
            if (hold.Status != BankHoldStatuses.Active) throw CmsException.Conflict("HOLD_CLOSED", "This authorisation is already settled or released.");
            BankLedger.Release(hold, await _db.BankAccounts.FirstAsync(a => a.Id == hold.AccountId, ct));
            CmsAudit.Add(_db, _access.Context, "banking.card.release", "bank-card", hold.CardId.ToString(), new { hold = hold.Id });
            return hold.Id;
        }, ct);
    }

    // ---------------------------------------------------------------- Sandbox funding and reversals

    /// <summary>Sandbox only: adds simulated money to a customer account from the sandbox funding account, as a ledger transaction.</summary>
    public async Task<BankActivityDto> FundAsync(BankFundingInput input, CancellationToken ct)
    {
        if (_options.Mode != BankingOptions.SandboxMode) throw CmsException.Forbidden("Funding exists only in the sandbox.");
        await _access.RequireAsync(BankingResources.Ledger, CmsActions.Manage, ct);
        RequirePerson();
        var key = (input.IdempotencyKey ?? string.Empty).Trim();
        if (key.Length is < 8 or > 100) throw CmsException.Invalid("Send an idempotency key (8 to 100 characters).", new { idempotencyKey = "Required." });
        var postingId = await _ledger.AtomicAsync(async () =>
        {
            var existing = await _db.BankTransactions.AsNoTracking().FirstOrDefaultAsync(t => t.IdempotencyKey == "funding:" + key, ct);
            if (existing is not null)
                return await _db.BankPostings.AsNoTracking().Where(p => p.TransactionId == existing.Id && p.AmountMinor > 0).Select(p => p.Id).FirstAsync(ct);
            var number = (input.AccountNumber ?? string.Empty).Trim().ToUpperInvariant();
            var account = await _db.BankAccounts.FirstOrDefaultAsync(a => a.Number == number && a.Kind == BankAccountKinds.Customer && a.Status != BankAccountStatuses.Closed, ct)
                ?? throw CmsException.Invalid("No open customer account has this number.", new { accountNumber = "Not found." });
            var amount = BankMoney.Parse(input.Amount, account.Currency, out var error);
            if (amount is null || amount <= 0 || amount > BankMoney.ToMinor(_options.SandboxFundingLimit, account.Currency))
                throw CmsException.Invalid($"Enter an amount above zero and at most {_options.SandboxFundingLimit:N0}.", new { amount = error ?? "Out of range." });
            var source = await _ledger.SystemAccountAsync(BankSystemAccounts.SandboxFunding, account.Currency, ct);
            var description = CmsText.Truncate(string.IsNullOrWhiteSpace(input.Description) ? "Sandbox funding (simulated money)" : input.Description.Trim(), 140);
            var tx = await _ledger.Post(BankTransactionKinds.Funding, description, "funding:" + key,
                new[] { new BankPostingLine(source, -amount.Value), new BankPostingLine(account, amount.Value, description) }, _access.Context.UserId, ct);
            _engine.StagePosted(tx);
            CmsAudit.Add(_db, _access.Context, "banking.sandbox.fund", "bank-account", account.Id.ToString(),
                new { account.Number, amount = BankMoney.Format(amount.Value, account.Currency), account.Currency, transaction = tx.Reference, simulated = true });
            if (account.CustomerId is { } cid)
                _engine.Notify(cid, null, "account.funded", "Simulated money added", $"{BankMoney.Format(amount.Value, account.Currency)} {account.Currency} of sandbox money on {account.Number}.", "/activity");
            return tx.Postings.First(p => p.AccountId == account.Id).Id;
        }, ct);
        var row = await (from p in _db.BankPostings.AsNoTracking()
                         join a in _db.BankAccounts.AsNoTracking() on p.AccountId equals a.Id
                         join t in _db.BankTransactions.AsNoTracking() on p.TransactionId equals t.Id
                         where p.Id == postingId
                         select new { p, a, t }).FirstAsync(ct);
        return BankingService.ToDto(row.p, row.a, row.t);
    }

    public async Task<CmsApprovalPlan> PlanReverseAsync(Guid transactionId, CancellationToken ct)
    {
        if (!await _access.CanRequestAsync(BankingResources.Payments, CmsActions.Publish, ct)) throw CmsException.Forbidden();
        var tx = await ReversibleAsync(transactionId, ct);
        return new CmsApprovalPlan(BankingResources.Payments, CmsActions.Publish, $"Reverse banking transaction {tx.Reference}",
            $"{tx.Kind}: {tx.Description}. A compensating transaction moves every posting back.");
    }

    private async Task<BankTransaction> ReversibleAsync(Guid id, CancellationToken ct)
    {
        var tx = await _db.BankTransactions.AsNoTracking().Include(t => t.Postings).FirstOrDefaultAsync(t => t.Id == id, ct) ?? throw CmsException.NotFound("The transaction");
        if (tx.Kind == BankTransactionKinds.Reversal || tx.ReversalOfId is not null) throw CmsException.Conflict("IS_REVERSAL", "This transaction already corrects another one.");
        if (await _db.BankTransactions.AnyAsync(t => t.ReversalOfId == id, ct)) throw CmsException.Conflict("ALREADY_REVERSED", "This transaction has already been reversed.");
        if (tx.Kind is BankTransactionKinds.ExternalOut or BankTransactionKinds.Card)
            throw CmsException.Conflict("REVERSE_AT_PROVIDER", "Money that left through a rail or card scheme comes back through a return or refund from the provider.");
        return tx;
    }

    /// <summary>
    /// Reverses a transaction with a compensating transaction. Always needs an approved request (four eyes): it runs only
    /// from the <c>banking.reverse</c> approval operation, never directly.
    /// </summary>
    public async Task<BankReversalDto> ReverseAsync(Guid transactionId, string reason, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Payments, CmsActions.Publish, ct);
        if (!_access.ApprovalCovers(BankingResources.Payments, CmsActions.Publish) || _access.Context.Approval is null)
            throw CmsAccessService.ApprovalRequired(BankingResources.Payments, CmsActions.Publish);
        var id = await _ledger.AtomicAsync(async () =>
        {
            var original = await ReversibleAsync(transactionId, ct);
            await _ledger.LockAsync(ct, original.Postings.Select(p => (Guid?)p.AccountId).ToArray());
            var lines = new List<BankPostingLine>();
            foreach (var p in original.Postings.OrderBy(p => p.Sequence))
                lines.Add(new BankPostingLine(await _db.BankAccounts.FirstAsync(a => a.Id == p.AccountId, ct), -p.AmountMinor, $"Reversal of {original.Reference}"));
            var tx = await _ledger.Post(BankTransactionKinds.Reversal, $"Reversal of {original.Reference}: {CmsText.Truncate(reason, 200)}", $"reversal:{original.Id}",
                lines, _access.Context.UserId, ct, transferId: original.TransferId, reversalOfId: original.Id);
            _engine.StagePosted(tx);
            CmsAudit.Add(_db, _access.Context, "banking.transaction.reverse", "bank-transaction", original.Id.ToString(),
                new { original = original.Reference, reversal = tx.Reference, reason });
            return new BankReversalDto(original.Id, original.Reference, tx.Id, tx.Reference);
        }, ct);
        return id;
    }

    // ---------------------------------------------------------------- Ledger views

    public async Task<List<BankAccountDto>> SystemAccountsAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Ledger, CmsActions.Read, ct);
        var accounts = await _db.BankAccounts.AsNoTracking().Where(a => a.Kind == BankAccountKinds.System).OrderBy(a => a.Number).ToListAsync(ct);
        var balances = await _ledger.BalancesAsync(accounts, ct);
        return accounts.Select(a => BankingService.ToDto(a, balances[a.Id])).ToList();
    }

    public async Task<BankPage<BankActivityDto>> PostingsAsync(string? accountNumber, int page, int pageSize, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Ledger, CmsActions.Read, ct);
        pageSize = Math.Clamp(pageSize, 1, 200);
        page = Math.Max(1, page);
        var query = from p in _db.BankPostings.AsNoTracking()
                    join a in _db.BankAccounts.AsNoTracking() on p.AccountId equals a.Id
                    join t in _db.BankTransactions.AsNoTracking() on p.TransactionId equals t.Id
                    select new { p, a, t };
        if (!string.IsNullOrWhiteSpace(accountNumber)) query = query.Where(x => x.a.Number == accountNumber.Trim().ToUpper());
        var total = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(x => x.t.PostedAtUtc).ThenBy(x => x.p.Sequence).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new BankPage<BankActivityDto>(rows.Select(x => BankingService.ToDto(x.p, x.a, x.t)).ToList(), total, page, pageSize);
    }

    // ---------------------------------------------------------------- Reconciliation

    /// <summary>
    /// Checks the sub-ledger end to end: every account's postings run 1…n without gaps with a correct running balance; every
    /// transaction adds up to zero per currency; customer balances aren't negative and cover their holds; finished
    /// transfers hold nothing and completed ones have their transaction; and the payment rail's records match the transfers.
    /// </summary>
    public async Task<BankReconciliationDto> ReconcileAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Ledger, CmsActions.Read, ct);
        var issues = new List<BankReconciliationIssue>();
        var accounts = await _db.BankAccounts.AsNoTracking().ToListAsync(ct);
        var postings = await _db.BankPostings.AsNoTracking().ToListAsync(ct);
        var holds = await _db.BankHolds.AsNoTracking().Where(h => h.Status == BankHoldStatuses.Active).ToListAsync(ct);
        var byAccount = postings.GroupBy(p => p.AccountId).ToDictionary(g => g.Key, g => g.OrderBy(p => p.Sequence).ToList());
        foreach (var a in accounts)
        {
            var list = byAccount.GetValueOrDefault(a.Id) ?? new List<BankPosting>();
            long running = 0;
            for (var i = 0; i < list.Count; i++)
            {
                var p = list[i];
                if (p.Sequence != i + 1) { issues.Add(new("sequence", "critical", a.Number, $"Posting {i + 1} has sequence {p.Sequence}.")); break; }
                if (p.Currency != a.Currency) issues.Add(new("currency", "critical", a.Number, $"Posting {p.Sequence} is in {p.Currency}."));
                running += p.AmountMinor;
                if (p.BalanceAfterMinor != running) { issues.Add(new("running_balance", "critical", a.Number, $"Posting {p.Sequence} says {p.BalanceAfterMinor}, the sum is {running}.")); break; }
            }
            if (a.Sequence != list.Count) issues.Add(new("account_sequence", "critical", a.Number, $"Account sequence {a.Sequence}, postings {list.Count}."));
            if (!a.AllowNegative)
            {
                if (running < 0) issues.Add(new("negative_balance", "critical", a.Number, $"Balance {BankMoney.Format(running, a.Currency)}."));
                var held = holds.Where(h => h.AccountId == a.Id).Sum(h => h.AmountMinor);
                if (held > running) issues.Add(new("holds_exceed_balance", "high", a.Number, $"Holds {BankMoney.Format(held, a.Currency)} exceed the balance."));
            }
        }
        var transactions = postings.GroupBy(p => p.TransactionId).ToList();
        foreach (var tx in transactions)
        {
            if (tx.Count() < 2) issues.Add(new("transaction_postings", "critical", tx.Key.ToString(), "Fewer than two postings."));
            foreach (var cur in tx.GroupBy(p => p.Currency))
                if (cur.Sum(p => p.AmountMinor) != 0) issues.Add(new("zero_sum", "critical", tx.Key.ToString(), $"Postings in {cur.Key} add up to {cur.Sum(p => p.AmountMinor)}."));
        }
        // Over all accounts, each currency nets to zero: customer money equals the sum of the system accounts' other side.
        foreach (var cur in postings.GroupBy(p => p.Currency))
            if (cur.Sum(p => p.AmountMinor) != 0) issues.Add(new("currency_total", "critical", cur.Key, "All postings together don't net to zero."));

        var transfers = await _db.BankTransfers.AsNoTracking().ToListAsync(ct);
        var transferHolds = holds.Where(h => h.TransferId != null).GroupBy(h => h.TransferId!.Value).ToDictionary(g => g.Key, g => g.Count());
        foreach (var t in transfers)
        {
            var held = transferHolds.GetValueOrDefault(t.Id);
            if (BankTransferStates.HoldsFunds(t.Status) && held != 1) issues.Add(new("transfer_hold", "high", t.Reference, $"{t.Status} with {held} active holds."));
            if (!BankTransferStates.HoldsFunds(t.Status) && held > 0) issues.Add(new("stale_hold", "high", t.Reference, $"{t.Status} but money is still held."));
            if (t.Status is BankTransferStates.Completed or BankTransferStates.Returned && t.TransactionId is null)
                issues.Add(new("missing_transaction", "critical", t.Reference, "Completed without a ledger transaction."));
        }
        var rail = await _rail.RecordsAsync(ct);
        var external = transfers.Where(t => t.ProviderReference != null).ToDictionary(t => t.ProviderReference!);
        foreach (var r in rail)
        {
            if (!external.TryGetValue(r.ProviderReference, out var t)) { issues.Add(new("rail_unknown", "high", r.ProviderReference, "The rail has a payment the platform doesn't know.")); continue; }
            if (r.AmountMinor != t.AmountMinor || r.Currency != t.Currency) issues.Add(new("rail_amount", "critical", t.Reference, "Amount or currency differs from the rail."));
            var expected = t.Status switch
            {
                BankTransferStates.Processing => "accepted", BankTransferStates.Completed => "completed",
                BankTransferStates.Failed => "failed", BankTransferStates.Returned => "returned", _ => r.Status
            };
            if (r.Status != expected) issues.Add(new("rail_status", "high", t.Reference, $"Platform says {t.Status}, rail says {r.Status}."));
        }
        var funds = await CustomerFundsAsync(ct);
        var report = new BankReconciliationDto(DateTime.UtcNow, accounts.Count, transactions.Count, transfers.Count, rail.Count,
            issues.All(i => i.Severity != "critical"), issues, funds);
        CmsAudit.Add(_db, _access.Context, "banking.reconcile", "bank-ledger", null,
            new { report.AccountsChecked, report.TransactionsChecked, report.TransfersChecked, issues = issues.Count, report.Balanced });
        PlatformEvents.Stage(_db, "banking.reconciliation.completed", 1, new
        {
            accountsChecked = report.AccountsChecked, transactionsChecked = report.TransactionsChecked, issueCount = issues.Count, balanced = report.Balanced
        }, _access.Context);
        await _db.SaveChangesAsync(ct);
        return report;
    }

    /// <summary>The last 200 signed events from the payment switch; <paramref name="outcome"/> filters (matched, unmatched, ignored).</summary>
    public async Task<List<BankProviderEventDto>> ProviderEventsAsync(string? outcome, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Payments, CmsActions.Read, ct);
        var q = _db.BankProviderEvents.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(outcome)) q = q.Where(e => e.Outcome == outcome);
        return await q.OrderByDescending(e => e.CreatedAtUtc).Take(200)
            .Select(e => new BankProviderEventDto(e.Id, e.Provider, e.EventId, e.EventType, e.ObjectId, e.ObjectStatus, e.Outcome, e.CreatedAtUtc)).ToListAsync(ct);
    }

    /// <summary>Re-screens a customer's legal name (for example after a list update). A match opens a case.</summary>
    public async Task<BankCaseDto?> RescreenAsync(string reference, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Update, ct);
        var c = await _db.BankCustomers.AsNoTracking().FirstOrDefaultAsync(x => x.Reference == reference, ct) ?? throw CmsException.NotFound("The customer");
        var result = await _screening.ScreenAsync(new ScreeningSubject(c.LegalName, c.CountryCode, c.Type), ct);
        BankComplianceCase? opened = null;
        if (result.PotentialMatch)
            opened = _engine.OpenCase(c.Id, BankCaseTypes.Screening, "high", "Potential sanctions screening match on re-screening.", new { result.Matches },
                provider: result.Provider, providerReference: result.Reference);
        CmsAudit.Add(_db, _access.Context, "banking.customer.rescreen", "bank-customer", c.Id.ToString(), new { c.Reference, match = result.PotentialMatch });
        await _db.SaveChangesAsync(ct);
        return opened is null ? null : await CaseAsync(opened.Id, ct);
    }
}
