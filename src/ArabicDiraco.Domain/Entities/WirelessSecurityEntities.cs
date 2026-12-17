namespace ArabicDiraco.Domain.Entities;

/// <summary>
/// One failed Wireless Gateway pairing between the Diraco Pay website and the Diro app: declined in AUTHENTIC, keys that
/// didn't match, or "This wasn't me" on the phone. Append-only. The person is the central account id the Diraco Pay site
/// knows them by (their AUTHENTIC subject); <see cref="UserId"/> is the linked platform user when there is one.
/// </summary>
public class WaveFailure
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string CentralUserId { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    /// <summary>rejected_in_authentic, key_mismatch or not_me.</summary>
    public string Kind { get; set; } = string.Empty;
    public string? PairingId { get; set; }
    /// <summary>The browser that tried to pair, as the site describes it (for example "Chrome on macOS").</summary>
    public string? Browser { get; set; }
    public string? IpAddress { get; set; }
    /// <summary>Server time when the bank recorded it; never a time the caller sent.</summary>
    public DateTime AtUtc { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// A security hold after a second failed pairing within 30 days. Wireless is blocked, and no money leaves the person's
/// accounts, also not in the Diro app, until the fraud desk has called or emailed them and lifts it: at the earliest
/// <see cref="NotBeforeUtc"/> (3 hours after the start). It ends on its own at <see cref="EndsAtUtc"/> (at most 30 days).
/// Never deleted; every change is in <see cref="WirelessSecurityHoldEvent"/> and the audit log.
/// </summary>
public class WirelessSecurityHold
{
    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>The fraud case number the customer sees, for example <c>FC-20261216-K7Q4M</c>. Unique.</summary>
    public string CaseReference { get; set; } = string.Empty;
    public string CentralUserId { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    /// <summary>The email the person signed in with (lower case), so a second sign-in route of the same person is held too.</summary>
    public string? Email { get; set; }
    public string Reason { get; set; } = WirelessSecurityHoldReasons.WirelessBlocked;
    public DateTime StartsAtUtc { get; set; }
    public DateTime NotBeforeUtc { get; set; }
    public DateTime EndsAtUtc { get; set; }
    public DateTime? ContactedAtUtc { get; set; }
    /// <summary>phone or email.</summary>
    public string? ContactChannel { get; set; }
    public Guid? ContactedByUserId { get; set; }
    public DateTime? ReleasedAtUtc { get; set; }
    public Guid? ReleasedByUserId { get; set; }
    public string? ReleaseNote { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
}

public static class WirelessSecurityHoldReasons
{
    public const string WirelessBlocked = "wireless_blocked";
}

/// <summary>What happened to a hold, in order: opened, contacted, extended, released, report_exported. Append-only.</summary>
public class WirelessSecurityHoldEvent
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid HoldId { get; set; }
    public string Type { get; set; } = string.Empty;
    public string? Note { get; set; }
    public Guid? ActorUserId { get; set; }
    public DateTime AtUtc { get; set; } = DateTime.UtcNow;
}

/// <summary>
/// A Wireless Gateway audit event the Diraco Pay site forwards (pairing started, approved, file sent...). Append-only.
/// Never tokens, keys, connection descriptions (SDP) or file contents: the site leaves them out and the bank drops any
/// field whose name suggests one.
/// </summary>
public class WaveAuditEvent
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Type { get; set; } = string.Empty;
    public string? CentralUserId { get; set; }
    public string? PairingId { get; set; }
    /// <summary>When the site says it happened; for information only (ordering uses <see cref="ReceivedAtUtc"/>).</summary>
    public DateTime? ReportedAtUtc { get; set; }
    public DateTime ReceivedAtUtc { get; set; } = DateTime.UtcNow;
    public string DataJson { get; set; } = "{}";
}
