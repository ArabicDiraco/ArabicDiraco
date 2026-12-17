using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Cms;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.Banking;

/// <summary>Where a person stands with Wireless Gateway: <c>ok</c>, <c>locked</c> (1 hour after a failed pairing) or <c>blocked</c> (a security hold).</summary>
public sealed record WaveSecurityDto(
    string State,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? Failures = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTime? Until = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? CaseRef = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTime? Since = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTime? NotBefore = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] DateTime? EndsAt = null);

public sealed record WaveFailureInput(string? CentralUserId, string? Email, string? Kind, string? PairingId, string? Browser, string? Ip);
public sealed record WaveFailureResultDto(WaveSecurityDto Security, bool NewlyBlocked);
public sealed record WaveAuditInput(List<JsonElement>? Events);
public sealed record WaveAuditResultDto(int Accepted);

public sealed record WirelessSecurityHoldEventDto(string Type, string? Note, Guid? ActorUserId, DateTime AtUtc);
public sealed record WirelessSecurityHoldDto(
    Guid Id, string CaseReference, string CentralUserId, Guid? UserId, string? Email, string Reason,
    string Status, // active, released or ended
    DateTime StartsAtUtc, DateTime NotBeforeUtc, DateTime EndsAtUtc,
    DateTime? ContactedAtUtc, string? ContactChannel, DateTime? ReleasedAtUtc, string? ReleaseNote,
    bool CanRelease, // contacted, and at or after the earliest end
    List<string> Failures, List<WirelessSecurityHoldEventDto> Events, List<string> CaseReferences);
public sealed record WirelessSecurityHoldContactInput(string? Channel, string? Note);
public sealed record WirelessSecurityHoldReleaseInput(string? Note);

/// <summary>
/// Wireless Gateway security for the Diraco Pay website and the Diro app. The Diraco Pay site's server reports each failed
/// pairing; the bank keeps the record and applies the rules:
/// <list type="bullet">
/// <item>a failed pairing locks Wireless for 1 hour;</item>
/// <item>a second failed pairing within 30 days blocks Wireless and puts a security hold on the person: no money leaves
/// their accounts, also not in the Diro app. A high-severity compliance case goes to the fraud desk for every customer the
/// person belongs to, and the customer gets a notice in the app;</item>
/// <item>staff lift the hold only after calling or emailing the customer, and not before 3 hours; it ends on its own
/// after 30 days. Failures from before a hold no longer count once it is over.</item>
/// </list>
/// Times are the bank's own; nothing the caller says about time or permissions is trusted.
/// </summary>
public sealed class WirelessSecurityService
{
    public static readonly TimeSpan LockTime = TimeSpan.FromHours(1);
    public static readonly TimeSpan FailureWindow = TimeSpan.FromDays(30);
    public static readonly TimeSpan HoldMinimum = TimeSpan.FromHours(3);
    public static readonly TimeSpan HoldMaximum = TimeSpan.FromDays(30);
    public const int FailuresToBlock = 2;
    public const int MaxAuditEvents = 100;
    public const int MaxAuditJson = 4096;
    public static readonly string[] Kinds = { "rejected_in_authentic", "key_mismatch", "not_me" };

    private const string CaseAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static readonly Regex AuditType = new("^[a-z][a-z0-9_]{2,47}$", RegexOptions.CultureInvariant);

    private readonly IApplicationDbContext _db;
    private readonly CmsAccessService _access;
    private readonly BankLedger _ledger;
    private readonly BankTransferEngine _engine;

    public WirelessSecurityService(IApplicationDbContext db, CmsAccessService access, BankLedger ledger, BankTransferEngine engine)
    {
        _db = db;
        _access = access;
        _ledger = ledger;
        _engine = engine;
    }

    // ---------------------------------------------------------------- Diraco Pay site (service key)

    public async Task<WaveSecurityDto> StateAsync(string? centralUserId, CancellationToken ct) =>
        await StateAtAsync(Central(centralUserId), DateTime.UtcNow, ct);

    private async Task<WaveSecurityDto> StateAtAsync(string central, DateTime now, CancellationToken ct)
    {
        var hold = await _db.WirelessSecurityHolds.AsNoTracking()
            .Where(h => h.CentralUserId == central && h.ReleasedAtUtc == null && h.EndsAtUtc > now)
            .OrderByDescending(h => h.StartsAtUtc).FirstOrDefaultAsync(ct);
        if (hold is not null) return Blocked(hold);

        // Failures count for 30 days, and only those after the last hold ended or was lifted.
        var since = now - FailureWindow;
        var lastHoldOver = await _db.WirelessSecurityHolds.AsNoTracking().Where(h => h.CentralUserId == central)
            .Select(h => (DateTime?)(h.ReleasedAtUtc ?? h.EndsAtUtc)).MaxAsync(ct);
        if (lastHoldOver is { } over && over > since) since = over;
        var times = await _db.WaveFailures.AsNoTracking().Where(f => f.CentralUserId == central && f.AtUtc > since)
            .OrderBy(f => f.AtUtc).Select(f => f.AtUtc).ToListAsync(ct);
        if (times.Count > 0 && now < times[^1] + LockTime)
            return new WaveSecurityDto("locked", Failures: times.Count, Until: times[^1] + LockTime);
        return new WaveSecurityDto("ok", Failures: times.Count);
    }

    /// <summary>Records a failed pairing and applies the rules; one person's failures are handled one at a time.</summary>
    public async Task<WaveFailureResultDto> FailureAsync(WaveFailureInput input, CancellationToken ct)
    {
        var central = Central(input.CentralUserId);
        var kind = (input.Kind ?? string.Empty).Trim();
        if (!Kinds.Contains(kind))
            throw CmsException.Invalid("Check the failure.", new { kind = "Use rejected_in_authentic, key_mismatch or not_me." });
        var email = NormalizeEmail(input.Email);

        return await _ledger.AtomicAsync(async () =>
        {
            await _db.LockKeyAsync("wave-security:" + central, ct);
            var now = DateTime.UtcNow;
            var before = await StateAtAsync(central, now, ct);
            if (before.State == "blocked") return new WaveFailureResultDto(before, false);

            var userId = await _db.DiracoPayIdentities.AsNoTracking().Where(i => i.CentralUserId == central)
                .Select(i => (Guid?)i.UserId).FirstOrDefaultAsync(ct);
            _db.WaveFailures.Add(new WaveFailure
            {
                CentralUserId = central, UserId = userId, Kind = kind, AtUtc = now,
                PairingId = Clip(input.PairingId, 64), Browser = Clip(input.Browser, 120), IpAddress = Clip(input.Ip, 64)
            });
            var failures = (before.Failures ?? 0) + 1;
            if (failures < FailuresToBlock)
            {
                CmsAudit.Add(_db, _access.Context, "banking.wireless.locked", "wave-person", central, new { kind, failures });
                return new WaveFailureResultDto(new WaveSecurityDto("locked", Failures: failures, Until: now + LockTime), false);
            }

            var hold = new WirelessSecurityHold
            {
                CaseReference = NewCaseReference(now), CentralUserId = central, UserId = userId, Email = email,
                StartsAtUtc = now, NotBeforeUtc = now + HoldMinimum, EndsAtUtc = now + HoldMaximum
            };
            _db.WirelessSecurityHolds.Add(hold);
            _db.WirelessSecurityHoldEvents.Add(new WirelessSecurityHoldEvent
            {
                HoldId = hold.Id, Type = "opened", AtUtc = now, Note = $"Second failed Wireless pairing within 30 days ({kind})."
            });
            var cases = await OpenFraudCasesAsync(hold, kind, ct);
            CmsAudit.Add(_db, _access.Context, "banking.security_hold.open", "bank-security-hold", hold.Id.ToString(),
                new { hold.CaseReference, kind, failures, cases });
            return new WaveFailureResultDto(Blocked(hold), true);
        }, ct);
    }

    /// <summary>
    /// Opens a high-severity case for the fraud desk on every customer the person belongs to, and tells the customer in the
    /// app. Returns the case references.
    /// </summary>
    private async Task<List<string>> OpenFraudCasesAsync(WirelessSecurityHold hold, string kind, CancellationToken ct)
    {
        var users = await PersonUserIdsAsync(hold.UserId, hold.Email, ct);
        if (users.Count == 0) return new List<string>();
        var memberships = await _db.BankCustomerMembers.AsNoTracking()
            .Where(m => users.Contains(m.UserId) && m.Status == "active")
            .Select(m => new { m.CustomerId, m.UserId }).ToListAsync(ct);
        var references = new List<string>();
        foreach (var customer in memberships.GroupBy(m => m.CustomerId))
        {
            var c = _engine.OpenCase(customer.Key, BankCaseTypes.Monitoring, "high",
                $"Wireless Gateway blocked after a second failed pairing ({kind}); fraud case {hold.CaseReference}. Money out is held. " +
                $"Call or email the customer, then lift the hold under Security holds (not before {hold.NotBeforeUtc:yyyy-MM-dd HH:mm} UTC).",
                new { holdId = hold.Id, hold.CaseReference, kind, notBeforeUtc = hold.NotBeforeUtc, endsAtUtc = hold.EndsAtUtc },
                provider: "wireless-gateway", providerReference: hold.CaseReference);
            references.Add(c.Reference);
            foreach (var userId in customer.Select(m => m.UserId).Distinct())
                _engine.Notify(customer.Key, userId, "security", "Wireless blocked for your safety",
                    $"A second pairing attempt failed. Our fraud team will call or email you; until then money can't be sent, also not in the Diro app. Reference {hold.CaseReference}.",
                    null);
        }
        return references;
    }

    private async Task<List<Guid>> PersonUserIdsAsync(Guid? userId, string? email, CancellationToken ct)
    {
        var users = new List<Guid>();
        if (userId is { } u) users.Add(u);
        if (email is not null)
            users.AddRange(await _db.Users.AsNoTracking().Where(x => x.Email.ToLower() == email).Select(x => x.Id).ToListAsync(ct));
        return users.Distinct().ToList();
    }

    /// <summary>
    /// Stores the gateway's audit events (at most 100 per call). Fields whose name suggests a secret, a key, a connection
    /// description or a code are dropped; an event larger than 4 KB is kept as its type only.
    /// </summary>
    public async Task<WaveAuditResultDto> AuditAsync(WaveAuditInput input, CancellationToken ct)
    {
        var events = input.Events ?? new List<JsonElement>();
        if (events.Count > MaxAuditEvents)
            throw CmsException.Invalid($"Send at most {MaxAuditEvents} events at a time.", new { events = $"At most {MaxAuditEvents}." });
        var now = DateTime.UtcNow;
        var accepted = 0;
        foreach (var element in events)
        {
            if (element.ValueKind != JsonValueKind.Object) continue;
            if (JsonNode.Parse(element.GetRawText()) is not JsonObject node) continue;
            var type = StringOf(node, "type");
            if (type is null || !AuditType.IsMatch(type)) continue;
            Scrub(node);
            DateTime? reported = DateTime.TryParse(StringOf(node, "at"), CultureInfo.InvariantCulture,
                DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var at) ? at : null;
            var json = node.ToJsonString();
            if (json.Length > MaxAuditJson) json = new JsonObject { ["type"] = type, ["truncated"] = true }.ToJsonString();
            _db.WaveAuditEvents.Add(new WaveAuditEvent
            {
                Type = type, CentralUserId = Clip(StringOf(node, "userId"), 128), PairingId = Clip(StringOf(node, "pairingId"), 64),
                ReportedAtUtc = reported, ReceivedAtUtc = now, DataJson = json
            });
            accepted++;
        }
        if (accepted > 0) await _db.SaveChangesAsync(ct);
        return new WaveAuditResultDto(accepted);
    }

    // ---------------------------------------------------------------- Staff (fraud desk)

    public async Task<BankPage<WirelessSecurityHoldDto>> HoldsAsync(string? status, int page, int pageSize, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Read, ct);
        pageSize = Math.Clamp(pageSize, 1, 100);
        page = Math.Max(1, page);
        var now = DateTime.UtcNow;
        var query = _db.WirelessSecurityHolds.AsNoTracking();
        query = (status ?? "active") switch
        {
            "active" => query.Where(h => h.ReleasedAtUtc == null && h.EndsAtUtc > now),
            "released" => query.Where(h => h.ReleasedAtUtc != null),
            "ended" => query.Where(h => h.ReleasedAtUtc == null && h.EndsAtUtc <= now),
            "all" => query,
            _ => throw CmsException.Invalid("Use status active, released, ended or all.", new { status = "active, released, ended or all" })
        };
        var total = await query.CountAsync(ct);
        var holds = await query.OrderByDescending(h => h.StartsAtUtc).Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        var items = new List<WirelessSecurityHoldDto>();
        foreach (var h in holds) items.Add(await ToDtoAsync(h, now, ct));
        return new BankPage<WirelessSecurityHoldDto>(items, total, page, pageSize);
    }

    public async Task<WirelessSecurityHoldDto> HoldAsync(Guid id, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Read, ct);
        var hold = await _db.WirelessSecurityHolds.AsNoTracking().FirstOrDefaultAsync(h => h.Id == id, ct) ?? throw CmsException.NotFound("The security hold");
        return await ToDtoAsync(hold, DateTime.UtcNow, ct);
    }

    /// <summary>Records that the fraud desk called or emailed the customer. Needed before the hold can be lifted.</summary>
    public async Task<WirelessSecurityHoldDto> ContactAsync(Guid id, WirelessSecurityHoldContactInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Update, ct);
        RequirePerson();
        var errors = new CmsValidationErrors();
        var channel = (input.Channel ?? string.Empty).Trim().ToLowerInvariant();
        if (channel is not ("phone" or "email")) errors.AddOnce("channel", "Choose phone or email.");
        var note = BankingService.Text(input.Note, 3, 2000, errors, "note", true);
        if (errors.Count > 0) throw CmsException.Invalid("Check the contact note.", errors);
        await _ledger.AtomicAsync(async () =>
        {
            var hold = await ActiveHoldAsync(id, ct);
            var now = DateTime.UtcNow;
            hold.ContactedAtUtc = now;
            hold.ContactChannel = channel;
            hold.ContactedByUserId = _access.Context.UserId;
            hold.Version = Guid.NewGuid();
            _db.WirelessSecurityHoldEvents.Add(new WirelessSecurityHoldEvent { HoldId = hold.Id, Type = "contacted", Note = $"{channel}: {note}", ActorUserId = _access.Context.UserId, AtUtc = now });
            CmsAudit.Add(_db, _access.Context, "banking.security_hold.contact", "bank-security-hold", hold.Id.ToString(), new { hold.CaseReference, channel });
            return true;
        }, ct);
        return await HoldAsync(id, ct);
    }

    /// <summary>Lifts the hold: only after the customer was contacted, and not before its earliest end (3 hours).</summary>
    public async Task<WirelessSecurityHoldDto> ReleaseAsync(Guid id, WirelessSecurityHoldReleaseInput input, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Publish, ct);
        RequirePerson();
        var errors = new CmsValidationErrors();
        var note = BankingService.Text(input.Note, 3, 2000, errors, "note", true);
        if (errors.Count > 0) throw CmsException.Invalid("Write down why the hold can be lifted.", errors);
        await _ledger.AtomicAsync(async () =>
        {
            var hold = await ActiveHoldAsync(id, ct);
            var now = DateTime.UtcNow;
            if (hold.ContactedAtUtc is null)
                throw CmsException.Conflict("HOLD_NOT_CONTACTED", "Call or email the customer first, and record it, before lifting the hold.");
            if (now < hold.NotBeforeUtc)
                throw CmsException.Conflict("HOLD_TOO_EARLY", $"This hold can be lifted from {hold.NotBeforeUtc:yyyy-MM-dd HH:mm} UTC (3 hours after it started).");
            hold.ReleasedAtUtc = now;
            hold.ReleasedByUserId = _access.Context.UserId;
            hold.ReleaseNote = note;
            hold.Version = Guid.NewGuid();
            _db.WirelessSecurityHoldEvents.Add(new WirelessSecurityHoldEvent { HoldId = hold.Id, Type = "released", Note = note, ActorUserId = _access.Context.UserId, AtUtc = now });
            CmsAudit.Add(_db, _access.Context, "banking.security_hold.release", "bank-security-hold", hold.Id.ToString(), new { hold.CaseReference });
            return true;
        }, ct);
        return await HoldAsync(id, ct);
    }

    /// <summary>
    /// The full record of a hold as one JSON document: the hold and its history, the failed pairings, the gateway's audit
    /// events for the person from 30 days before the hold, and the compliance cases. For the fraud desk, and to share with
    /// the authorities when the law asks for it (sharing itself happens outside the platform). Every export is recorded.
    /// </summary>
    public async Task<(string FileName, byte[] Content)> ReportAsync(Guid id, CancellationToken ct)
    {
        await _access.RequireAsync(BankingResources.Compliance, CmsActions.Read, ct);
        RequirePerson();
        var hold = await _db.WirelessSecurityHolds.FirstOrDefaultAsync(h => h.Id == id, ct) ?? throw CmsException.NotFound("The security hold");
        var now = DateTime.UtcNow;
        var from = hold.StartsAtUtc - FailureWindow;
        var until = hold.ReleasedAtUtc ?? (hold.EndsAtUtc < now ? hold.EndsAtUtc : now);
        var failures = await _db.WaveFailures.AsNoTracking()
            .Where(f => f.CentralUserId == hold.CentralUserId && f.AtUtc >= from && f.AtUtc <= until)
            .OrderBy(f => f.AtUtc).Select(f => new { f.AtUtc, f.Kind, f.PairingId, f.Browser, f.IpAddress }).ToListAsync(ct);
        var audit = await _db.WaveAuditEvents.AsNoTracking()
            .Where(e => e.CentralUserId == hold.CentralUserId && e.ReceivedAtUtc >= from && e.ReceivedAtUtc <= until)
            .OrderBy(e => e.ReceivedAtUtc).Take(5000).Select(e => new { e.ReceivedAtUtc, e.ReportedAtUtc, e.Type, e.PairingId, e.DataJson }).ToListAsync(ct);
        var cases = await _db.BankComplianceCases.AsNoTracking().Where(c => c.ProviderReference == hold.CaseReference)
            .Select(c => new { c.Reference, c.Status, c.Severity, c.Outcome, c.CreatedAtUtc, c.DecidedAtUtc }).ToListAsync(ct);
        var history = await _db.WirelessSecurityHoldEvents.AsNoTracking().Where(e => e.HoldId == hold.Id).OrderBy(e => e.AtUtc)
            .Select(e => new { e.AtUtc, e.Type, e.Note, e.ActorUserId }).ToListAsync(ct);
        var report = new
        {
            kind = "diraco-wireless-security-report",
            version = 1,
            generatedAtUtc = now,
            generatedByUserId = _access.Context.UserId,
            notice = "Contains personal data. Share only with the authorities when the law requires it, through the legal team, and record where it was sent.",
            hold = new
            {
                hold.CaseReference, hold.CentralUserId, hold.UserId, hold.Email, hold.Reason, hold.StartsAtUtc, hold.NotBeforeUtc, hold.EndsAtUtc,
                hold.ContactedAtUtc, hold.ContactChannel, hold.ReleasedAtUtc, hold.ReleaseNote
            },
            history,
            failures,
            gatewayEvents = audit.Select(e => new { e.ReceivedAtUtc, e.ReportedAtUtc, e.Type, e.PairingId, data = JsonNode.Parse(e.DataJson) }),
            complianceCases = cases
        };
        _db.WirelessSecurityHoldEvents.Add(new WirelessSecurityHoldEvent { HoldId = hold.Id, Type = "report_exported", ActorUserId = _access.Context.UserId, AtUtc = now });
        CmsAudit.Add(_db, _access.Context, "banking.security_hold.report", "bank-security-hold", hold.Id.ToString(), new { hold.CaseReference });
        await _db.SaveChangesAsync(ct);
        var bytes = JsonSerializer.SerializeToUtf8Bytes(report, new JsonSerializerOptions(CmsJson.Options) { WriteIndented = true });
        return ($"{hold.CaseReference}.json", bytes);
    }

    // ---------------------------------------------------------------- Helpers

    private async Task<WirelessSecurityHold> ActiveHoldAsync(Guid id, CancellationToken ct)
    {
        var hold = await _db.WirelessSecurityHolds.FirstOrDefaultAsync(h => h.Id == id, ct) ?? throw CmsException.NotFound("The security hold");
        if (hold.ReleasedAtUtc is not null) throw CmsException.Conflict("HOLD_RELEASED", "This hold was already lifted.");
        if (hold.EndsAtUtc <= DateTime.UtcNow) throw CmsException.Conflict("HOLD_ENDED", "This hold has ended (30 days).");
        return hold;
    }

    private async Task<WirelessSecurityHoldDto> ToDtoAsync(WirelessSecurityHold h, DateTime now, CancellationToken ct)
    {
        var events = await _db.WirelessSecurityHoldEvents.AsNoTracking().Where(e => e.HoldId == h.Id).OrderBy(e => e.AtUtc)
            .Select(e => new WirelessSecurityHoldEventDto(e.Type, e.Note, e.ActorUserId, e.AtUtc)).ToListAsync(ct);
        // The failures that led to the hold: from 30 days before it until it was lifted or ended.
        var from = h.StartsAtUtc - FailureWindow;
        var until = h.ReleasedAtUtc ?? (h.EndsAtUtc < now ? h.EndsAtUtc : now);
        var failures = await _db.WaveFailures.AsNoTracking()
            .Where(f => f.CentralUserId == h.CentralUserId && f.AtUtc >= from && f.AtUtc <= until)
            .OrderBy(f => f.AtUtc).Select(f => f.Kind).ToListAsync(ct);
        var cases = await _db.BankComplianceCases.AsNoTracking().Where(c => c.ProviderReference == h.CaseReference)
            .Select(c => c.Reference).ToListAsync(ct);
        var status = h.ReleasedAtUtc is not null ? "released" : h.EndsAtUtc <= now ? "ended" : "active";
        var canRelease = status == "active" && h.ContactedAtUtc is not null && now >= h.NotBeforeUtc;
        return new WirelessSecurityHoldDto(h.Id, h.CaseReference, h.CentralUserId, h.UserId, h.Email, h.Reason, status,
            h.StartsAtUtc, h.NotBeforeUtc, h.EndsAtUtc, h.ContactedAtUtc, h.ContactChannel, h.ReleasedAtUtc, h.ReleaseNote,
            canRelease, failures, events, cases);
    }

    private void RequirePerson()
    {
        if (_access.Context.ActorType != CmsActorTypes.User)
            throw CmsException.Forbidden("Only a person can make this decision.");
    }

    private static WaveSecurityDto Blocked(WirelessSecurityHold h) =>
        new("blocked", CaseRef: h.CaseReference, Since: h.StartsAtUtc, NotBefore: h.NotBeforeUtc, EndsAt: h.EndsAtUtc);

    private static string Central(string? value)
    {
        var v = value?.Trim();
        if (string.IsNullOrEmpty(v) || v.Length > 128 || v.Any(char.IsControl))
            throw CmsException.Invalid("Send the person's central account id.", new { centralUserId = "Required (at most 128 characters)." });
        return v;
    }

    private static string? NormalizeEmail(string? email)
    {
        var v = email?.Trim().ToLowerInvariant();
        return string.IsNullOrEmpty(v) || v.Length > 254 || !v.Contains('@') ? null : v;
    }

    private static string? Clip(string? value, int max)
    {
        var v = value?.Trim();
        if (string.IsNullOrEmpty(v)) return null;
        v = new string(v.Where(c => !char.IsControl(c)).ToArray());
        return v.Length <= max ? v : v[..max];
    }

    private static string? StringOf(JsonObject node, string name) =>
        node[name] is JsonValue value && value.TryGetValue<string>(out var s) ? s : null;

    /// <summary>Drops fields that could hold a secret: tokens, keys, passwords, cookies, signatures, codes, connection descriptions.</summary>
    private static void Scrub(JsonNode? node)
    {
        switch (node)
        {
            case JsonObject obj:
                foreach (var name in obj.Select(p => p.Key).ToList())
                {
                    if (IsSecretName(name)) obj.Remove(name);
                    else Scrub(obj[name]);
                }
                break;
            case JsonArray array:
                foreach (var item in array) Scrub(item);
                break;
        }
    }

    internal static bool IsSecretName(string name)
    {
        var n = name.ToLowerInvariant();
        return n.Contains("token") || n.Contains("secret") || n.Contains("password") || n.Contains("cookie") || n.Contains("privatekey")
            || n.Contains("authorization") || n.Contains("signature") || n.Contains("sdp")
            || n is "key" or "keys" or "code" or "otp" or "pin" or "sas" or "offer" or "answer" or "candidate" or "candidates";
    }

    /// <summary>FC-YYYYMMDD-XXXXX with letters and digits that can't be confused (no I, O, 0 or 1).</summary>
    internal static string NewCaseReference(DateTime now)
    {
        Span<byte> bytes = stackalloc byte[5];
        RandomNumberGenerator.Fill(bytes);
        var suffix = new char[5];
        for (var i = 0; i < 5; i++) suffix[i] = CaseAlphabet[bytes[i] % CaseAlphabet.Length];
        return $"FC-{now:yyyyMMdd}-{new string(suffix)}";
    }
}

/// <summary>Refuses money out while a security hold is on the person (Wireless blocked after repeated failed pairings).</summary>
public static class WirelessSecurityHolds
{
    public static async Task RequireNoneAsync(IApplicationDbContext db, Guid userId, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var email = await db.Users.AsNoTracking().Where(u => u.Id == userId).Select(u => u.Email).FirstOrDefaultAsync(ct);
        var lower = string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant();
        var central = db.DiracoPayIdentities.Where(i => i.UserId == userId).Select(i => i.CentralUserId);
        var reference = await db.WirelessSecurityHolds.AsNoTracking()
            .Where(h => h.ReleasedAtUtc == null && h.EndsAtUtc > now
                && (h.UserId == userId || central.Contains(h.CentralUserId) || (lower != null && h.Email == lower)))
            .OrderByDescending(h => h.StartsAtUtc).Select(h => h.CaseReference).FirstOrDefaultAsync(ct);
        if (reference is not null)
            throw CmsException.Conflict("SECURITY_HOLD",
                $"For your safety, money can't be sent while our fraud team reviews your account (reference {reference}). They will call or email you.",
                new { caseReference = reference });
    }
}
