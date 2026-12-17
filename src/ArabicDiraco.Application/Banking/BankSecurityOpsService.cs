using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>
/// The fraud team's side of the crypto security rules. Resource <see cref="BankingResources.Security"/>:
/// read = security analyst, update = fraud investigator (alerts, investigations, suspend an address),
/// publish = compliance officer (reject, block), manage = security administrator (the policy).
/// Releasing a withdrawal from risk review always needs a second person (the <c>banking.security.release</c> approval).
/// Nobody here can see or use a customer's keys: the server only knows addresses and amounts.
/// </summary>
public sealed class BankSecurityOpsService
{
    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly BankLedger _ledger;
    private readonly BankSecurityService _security;
    private readonly BankTransferEngine _engine;
    private readonly BankSecurityClock _clock;

    public BankSecurityOpsService(IApplicationDbContext db, CmsAccessService access, BankLedger ledger, BankSecurityService security,
        BankTransferEngine engine, BankSecurityClock clock)
    {
        _db = db;
        _access = access;
        _ledger = ledger;
        _security = security;
        _engine = engine;
        _clock = clock;
    }

    private DateTime Now => _clock.GetUtcNow().UtcDateTime;

    private void Event(Guid? customerId, string type, string subjectType, Guid? subjectId, object? data)
    {
        _db.BankSecurityEvents.Add(new BankSecurityEvent
        {
            CustomerId = customerId, Type = type, ActorType = "staff", ActorUserId = _access.Context.UserId, SubjectType = subjectType,
            SubjectId = subjectId, DataJson = JsonSerializer.Serialize(data ?? new { }), AtUtc = Now
        });
        CmsAudit.Add(_db, _access.Context, $"banking.security.ops.{type}", subjectType, subjectId?.ToString() ?? string.Empty, data ?? new { });
    }

    public async Task<BankSecurityQueueDto> QueueAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Security, CmsActions.Read, ct);
        await _security.SweepAllAsync(ct);
        var refs = await _db.BankCustomers.AsNoTracking().Select(c => new { c.Id, c.Reference }).ToDictionaryAsync(c => c.Id, c => c.Reference, ct);
        var review = await _db.BankCryptoWithdrawals.AsNoTracking().Where(w => w.Status == BankWithdrawalStates.RiskReview).OrderBy(w => w.CreatedAtUtc).Take(200).ToListAsync(ct);
        var held = await _db.BankCryptoWithdrawals.AsNoTracking().Where(w => w.Status == BankWithdrawalStates.SecurityHold).OrderBy(w => w.CreatedAtUtc).Take(200).ToListAsync(ct);
        var alerts = await _db.BankFraudAlerts.AsNoTracking().Where(a => a.Status != "closed").OrderByDescending(a => a.CreatedAtUtc).Take(200).ToListAsync(ct);
        var since = Now.AddHours(-24);
        var addresses = await _db.BankWithdrawalAddresses.AsNoTracking().Where(a => a.RegisteredAtUtc >= since).OrderByDescending(a => a.RegisteredAtUtc).Take(200).ToListAsync(ct);
        var failed = await _db.BankAuthenticationChallenges.AsNoTracking().CountAsync(c => c.Status == "failed" && c.IssuedAtUtc >= since, ct);
        return new BankSecurityQueueDto(review.Select(Dto).ToList(), held.Select(Dto).ToList(),
            alerts.Select(a => Dto(a, refs.GetValueOrDefault(a.CustomerId, "?"))).ToList(), addresses.Select(Dto).ToList(), failed);
    }

    private BankWithdrawalDto Dto(BankCryptoWithdrawal w) =>
        new(w.Id, w.Reference, w.AccountId, w.AddressId, w.Network, w.Address, BankMoney.Format(w.AmountMinor, w.Currency), w.Currency, w.Status, w.StatusReason,
            w.RiskScore, w.RiskLevel, new List<BankRiskFactor>(), false, null, null, w.HoldUntilUtc, w.TransferId, false, w.CreatedAtUtc, Now);

    private static BankFraudAlertDto Dto(BankFraudAlert a, string reference) =>
        new(a.Id, reference, a.WithdrawalId, a.AddressId, a.Severity, a.Type, a.Summary, a.Status, a.CreatedAtUtc);

    private static BankWithdrawalAddressDto Dto(BankWithdrawalAddress a) =>
        new(a.Id, a.Network, a.Address, a.Label, a.Status, a.StatusReason, a.RegisteredAtUtc, a.ActivatesAtUtc, a.ActivatedAtUtc, a.FirstUseConfirmedAtUtc is not null, null);

    /// <summary>A withdrawal with its full risk history and the customer's recent security events, for an investigation.</summary>
    public async Task<object> WithdrawalAsync(Guid id, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Security, CmsActions.Read, ct);
        var w = await _db.BankCryptoWithdrawals.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The withdrawal");
        var assessments = await _db.BankTransactionRiskAssessments.AsNoTracking().Where(a => a.WithdrawalId == id).OrderBy(a => a.AtUtc)
            .Select(a => new { a.Score, a.Level, a.Stage, a.AtUtc, a.PolicyVersion, a.FactorsJson }).ToListAsync(ct);
        var questionnaire = w.QuestionnaireId is { } q
            ? await _db.BankRecipientQuestionnaires.AsNoTracking().Where(x => x.Id == q).Select(x => new { x.Flags, x.WarningShown, x.AnswersJson, x.AnsweredAtUtc }).FirstOrDefaultAsync(ct)
            : null;
        var events = await _db.BankSecurityEvents.AsNoTracking().Where(e => e.CustomerId == w.CustomerId).OrderByDescending(e => e.AtUtc).Take(50)
            .Select(e => new { e.Type, e.ActorType, e.SubjectType, e.SubjectId, e.AtUtc, e.DataJson }).ToListAsync(ct);
        return new
        {
            withdrawal = Dto(w),
            assessments = assessments.Select(a => new { a.Score, a.Level, a.Stage, a.AtUtc, a.PolicyVersion, factors = JsonSerializer.Deserialize<List<BankRiskFactor>>(a.FactorsJson) }),
            questionnaire, events
        };
    }

    /// <summary>Rejects a withdrawal under review or on hold. Making things safer needs only one person.</summary>
    public async Task<BankWithdrawalDto> RejectAsync(Guid id, BankSecurityDecisionInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Security, CmsActions.Publish, ct);
        var reason = Reason(input.Reason);
        return await _ledger.AtomicAsync(async () =>
        {
            var w = await _db.BankCryptoWithdrawals.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The withdrawal");
            if (w.Status is not (BankWithdrawalStates.RiskReview or BankWithdrawalStates.SecurityHold))
                throw CmsException.Conflict("WITHDRAWAL_STATE", $"This withdrawal is {w.Status.Replace('_', ' ')}.");
            Event(w.CustomerId, "withdrawal.rejected", "bank-withdrawal", w.Id, new { w.Reference, from = w.Status, reason });
            w.Status = BankWithdrawalStates.Rejected;
            w.StatusReason = "Stopped by our security team for your safety.";
            w.Version = Guid.NewGuid();
            await CloseAsync(w.Id, "Withdrawal rejected: " + reason, ct);
            _engine.Notify(w.CustomerId, null, "security.withdrawal_blocked", "Withdrawal stopped",
                $"Our security team stopped {w.Reference}. Nothing left your account.", "/security/withdrawals");
            return Dto(w);
        }, ct);
    }

    private async Task CloseAsync(Guid withdrawalId, string resolution, CancellationToken ct)
    {
        foreach (var h in await _db.BankSecurityHolds.Where(h => h.WithdrawalId == withdrawalId && h.Status == "active").ToListAsync(ct))
        {
            h.Status = "released";
            h.ReleasedByUserId = _access.Context.UserId;
            h.ReleaseNote = CmsText.Truncate(resolution, 500);
        }
        foreach (var a in await _db.BankFraudAlerts.Where(a => a.WithdrawalId == withdrawalId && a.Status != "closed").ToListAsync(ct))
        {
            a.Status = "closed";
            a.Resolution = CmsText.Truncate(resolution, 1000);
            a.ClosedAtUtc = Now;
        }
    }

    private static string Reason(string? reason)
    {
        var r = (reason ?? string.Empty).Trim();
        if (r.Length is < 5 or > 300) throw CmsException.Invalid("Give a reason.", new { reason = "5 to 300 characters." });
        return r;
    }

    public async Task<CmsApprovalPlan> PlanReleaseAsync(Guid id, CancellationToken ct)
    {
        if (!await _access.CanRequestAsync(BankingResources.Security, CmsActions.Publish, ct)) throw CmsException.Forbidden();
        var w = await _db.BankCryptoWithdrawals.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The withdrawal");
        if (w.Status != BankWithdrawalStates.RiskReview) throw CmsException.Conflict("WITHDRAWAL_STATE", "Only a withdrawal under risk review can be released.");
        return new CmsApprovalPlan(BankingResources.Security, CmsActions.Publish, $"Release crypto withdrawal {w.Reference}",
            $"{BankMoney.Format(w.AmountMinor, w.Currency)} {w.Currency} to {w.Address} on {BankCrypto.NetworkName(w.Network)}; risk {w.RiskScore} ({w.RiskLevel}).");
    }

    /// <summary>
    /// Releases a withdrawal from risk review: only from the approved <c>banking.security.release</c> request (two people).
    /// The customer's own lock still wins, and the withdrawal is booked like any approved one.
    /// </summary>
    public async Task<object> ReleaseAsync(Guid id, string reason, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Security, CmsActions.Publish, ct);
        if (!_access.ApprovalCovers(BankingResources.Security, CmsActions.Publish) || _access.Context.Approval is null)
            throw CmsAccessService.ApprovalRequired(BankingResources.Security, CmsActions.Publish);
        return await _ledger.AtomicAsync(async () =>
        {
            var w = await _db.BankCryptoWithdrawals.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The withdrawal");
            if (w.Status != BankWithdrawalStates.RiskReview) throw CmsException.Conflict("WITHDRAWAL_STATE", "Only a withdrawal under risk review can be released.");
            var profile = await _db.BankSecurityProfiles.AsNoTracking().FirstOrDefaultAsync(p => p.CustomerId == w.CustomerId, ct);
            if (profile?.LockedAtUtc is not null) throw new CmsException(423, "SECURITY_LOCK", "The customer locked their account; it can't be released.");
            Event(w.CustomerId, "withdrawal.released", "bank-withdrawal", w.Id, new { w.Reference, reason, approval = _access.Context.Approval?.RequestId });
            await CloseAsync(w.Id, "Released after review: " + reason, ct);
            await _security.ReleaseReviewedAsync(w, ct);
            return new { w.Id, w.Reference, w.Status, w.TransferId };
        }, ct);
    }

    /// <summary>Suspend (investigator), block (compliance officer) or reinstate (compliance officer) a whitelisted address.</summary>
    public async Task<BankWithdrawalAddressDto> SetAddressAsync(Guid id, string action, BankSecurityDecisionInput input, CancellationToken ct)
    {
        var (to, permission) = action switch
        {
            "suspend" => (BankAddressStatuses.Suspended, CmsActions.Update),
            "block" => (BankAddressStatuses.Blocked, CmsActions.Publish),
            "reinstate" => (BankAddressStatuses.Active, CmsActions.Publish),
            _ => throw CmsException.NotFound("The action")
        };
        await _access.RequireAsync(BankingResources.Security, permission, ct);
        var reason = Reason(input.Reason);
        return await _ledger.AtomicAsync(async () =>
        {
            var a = await _db.BankWithdrawalAddresses.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The address");
            if (a.Status == BankAddressStatuses.Removed) throw CmsException.Conflict("ADDRESS_STATE", "The customer removed this address.");
            if (action == "reinstate" && a.Status != BankAddressStatuses.Suspended)
                throw CmsException.Conflict("ADDRESS_STATE", "Only a suspended address can be reinstated; a blocked one stays blocked.");
            if (a.Status == to) return Dto(a);
            _db.BankWithdrawalAddressApprovals.Add(new BankWithdrawalAddressApproval
            {
                AddressId = a.Id, Action = action, FromStatus = a.Status, ToStatus = to, ActorType = "staff", ActorUserId = _access.Context.UserId, Reason = reason, AtUtc = Now
            });
            Event(a.CustomerId, "address." + action, "bank-withdrawal-address", a.Id, new { a.Network, a.Address, from = a.Status, to, reason });
            a.Status = to;
            a.StatusReason = action == "reinstate" ? null : "Stopped by our security team.";
            if (action == "block") a.Screening = "blocked";
            a.Version = Guid.NewGuid();
            if (to != BankAddressStatuses.Active)
                foreach (var w in await _db.BankCryptoWithdrawals.Where(w => w.AddressId == a.Id && w.TransferId == null).ToListAsync(ct))
                    if (BankWithdrawalStates.CanCancel(w.Status))
                    {
                        w.Status = BankWithdrawalStates.Cancelled;
                        w.StatusReason = "The address can't be used any more.";
                        w.Version = Guid.NewGuid();
                    }
            _engine.Notify(a.CustomerId, null, "security.address_" + action, action == "reinstate" ? "Address usable again" : "Address stopped",
                action == "reinstate" ? $"{a.Address} can receive withdrawals again." : $"Withdrawals to {a.Address} are stopped by our security team.", "/security/addresses");
            return Dto(a);
        }, ct);
    }

    public async Task<BankFraudAlertDto> UpdateAlertAsync(Guid id, string status, BankSecurityDecisionInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Security, CmsActions.Update, ct);
        if (status is not ("investigating" or "closed")) throw CmsException.Invalid("Unknown status.", new { status = "investigating or closed" });
        return await _ledger.AtomicAsync(async () =>
        {
            var a = await _db.BankFraudAlerts.FirstOrDefaultAsync(x => x.Id == id, ct) ?? throw CmsException.NotFound("The alert");
            if (a.Status == "closed") throw CmsException.Conflict("ALERT_CLOSED", "This alert is closed.");
            if (status == "closed")
            {
                // An alert on a withdrawal still under review closes with the withdrawal's decision, not on its own.
                if (a.WithdrawalId is { } wid && await _db.BankCryptoWithdrawals.AnyAsync(w => w.Id == wid && w.Status == BankWithdrawalStates.RiskReview, ct))
                    throw CmsException.Conflict("WITHDRAWAL_UNDER_REVIEW", "Reject or release the withdrawal first.");
                a.Resolution = Reason(input.Reason);
                a.ClosedAtUtc = Now;
            }
            else a.AssignedToUserId = _access.Context.UserId;
            a.Status = status;
            Event(a.CustomerId, "alert." + status, "bank-fraud-alert", a.Id, new { a.Type, input.Reason });
            var reference = await _db.BankCustomers.AsNoTracking().Where(c => c.Id == a.CustomerId).Select(c => c.Reference).FirstAsync(ct);
            return Dto(a, reference);
        }, ct);
    }

    public async Task<object> OpenInvestigationAsync(Guid alertId, BankSecurityDecisionInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Security, CmsActions.Update, ct);
        return await _ledger.AtomicAsync(async () =>
        {
            var a = await _db.BankFraudAlerts.FirstOrDefaultAsync(x => x.Id == alertId, ct) ?? throw CmsException.NotFound("The alert");
            var i = new BankAdminInvestigation
            {
                CustomerId = a.CustomerId, AlertId = a.Id, OpenedByUserId = _access.RequireUserId(), Notes = CmsText.Truncate((input.Reason ?? string.Empty).Trim(), 8000)
            };
            _db.BankAdminInvestigations.Add(i);
            if (a.Status == "open") { a.Status = "investigating"; a.AssignedToUserId = _access.Context.UserId; }
            Event(a.CustomerId, "investigation.opened", "bank-investigation", i.Id, new { alert = a.Id });
            return new { i.Id, i.Status, alert = a.Id };
        }, ct);
    }

    public async Task<BankSecurityPolicy> PolicyAsync(CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Security, CmsActions.Read, ct);
        var p = await _security.PolicyAsync(ct);
        await _db.SaveChangesAsync(ct);
        return p;
    }

    /// <summary>Changes the rules (security administrator). The 60-minute address wait can't go below 60 minutes.</summary>
    public async Task<BankSecurityPolicy> UpdatePolicyAsync(BankSecurityPolicyInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Security, CmsActions.Manage, ct);
        var reason = Reason(input.Reason);
        return await _ledger.AtomicAsync(async () =>
        {
            var p = await _security.PolicyAsync(ct);
            var before = Snapshot(p);
            var errors = new CmsValidationErrors();
            void Range(string name, int? value, int min, int max, Action<int> set)
            {
                if (value is null) return;
                if (value < min || value > max) errors.AddOnce(name, $"{min} to {max}.");
                else set(value.Value);
            }
            Range("addressHoldMinutes", input.AddressHoldMinutes, 60, 7 * 24 * 60, v => p.AddressHoldMinutes = v);
            Range("contactChangeHoldHours", input.ContactChangeHoldHours, 0, 168, v => p.ContactChangeHoldHours = v);
            Range("credentialChangeHoldHours", input.CredentialChangeHoldHours, 0, 168, v => p.CredentialChangeHoldHours = v);
            Range("newDeviceHours", input.NewDeviceHours, 1, 720, v => p.NewDeviceHours = v);
            Range("newDeviceHoldHours", input.NewDeviceHoldHours, 0, 168, v => p.NewDeviceHoldHours = v);
            Range("unlockDelayHours", input.UnlockDelayHours, 1, 168, v => p.UnlockDelayHours = v);
            Range("mediumRiskFrom", input.MediumRiskFrom, 1, 99, v => p.MediumRiskFrom = v);
            Range("highRiskFrom", input.HighRiskFrom, 1, 99, v => p.HighRiskFrom = v);
            Range("criticalRiskFrom", input.CriticalRiskFrom, 1, 100, v => p.CriticalRiskFrom = v);
            if (!(p.MediumRiskFrom < p.HighRiskFrom && p.HighRiskFrom < p.CriticalRiskFrom)) errors.AddOnce("riskLevels", "Medium < high < critical.");
            if (input.Weights is { } weights)
            {
                var known = BankRiskEngine.DefaultWeights.Keys.ToHashSet();
                foreach (var (k, v) in weights)
                    if (!known.Contains(k)) errors.AddOnce("weights", $"Unknown factor '{k}'.");
                    else if (v is < 0 or > 100) errors.AddOnce("weights", "Each weight is 0 to 100.");
                p.WeightsJson = JsonSerializer.Serialize(weights);
            }
            if (input.BlockedAddresses is { } blocked)
            {
                var lines = blocked.Select(b => b.Trim()).Where(b => b.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
                foreach (var line in lines)
                {
                    var parts = line.Split(':', 2);
                    if (parts.Length != 2 || !BankCrypto.IsValidAddress(parts[0].ToLowerInvariant(), parts[1])) errors.AddOnce("blockedAddresses", $"'{line}' isn't network:address.");
                }
                p.BlockedAddresses = string.Join('\n', lines.Select(l => { var x = l.Split(':', 2); return $"{x[0].ToLowerInvariant()}:{x[1]}"; }));
            }
            if (errors.Count > 0) throw CmsException.Invalid("Check the policy.", errors);
            p.Version++;
            p.UpdatedByUserId = _access.Context.UserId;
            Event(null, "policy.updated", "bank-security-policy", p.Id, new { before, after = Snapshot(p), reason });
            return p;
        }, ct);
    }

    private static object Snapshot(BankSecurityPolicy p) => new
    {
        p.Version, p.AddressHoldMinutes, p.ContactChangeHoldHours, p.CredentialChangeHoldHours, p.NewDeviceHours, p.NewDeviceHoldHours,
        p.UnlockDelayHours, p.MediumRiskFrom, p.HighRiskFrom, p.CriticalRiskFrom, p.WeightsJson, blocked = p.BlockedAddresses.Split('\n', StringSplitOptions.RemoveEmptyEntries).Length
    };
}

/// <summary>Releases a crypto withdrawal from risk review once a second person approves.</summary>
public sealed class BankingSecurityReleaseApprovalOperation : ICmsApprovalOperation
{
    public string Key => "banking.security.release";
    public string Label => "Release a crypto withdrawal from risk review";
    public string Impact => CmsImpact.High;

    public Task<CmsApprovalPlan> PrepareAsync(IServiceProvider services, JsonObject input, CancellationToken ct) =>
        services.GetRequiredService<BankSecurityOpsService>().PlanReleaseAsync(CmsApprovalOperations.RequiredGuid(input, "withdrawal"), ct);

    public async Task<object?> ExecuteAsync(IServiceProvider services, CmsApprovalRequest request, JsonObject input, CancellationToken ct) =>
        await services.GetRequiredService<BankSecurityOpsService>().ReleaseAsync(CmsApprovalOperations.RequiredGuid(input, "withdrawal"),
            CmsApprovalOperations.RequiredString(input, "reason", 300), ct);
}
