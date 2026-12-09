using ArabicDiraco.Domain.Common;
using ArabicDiraco.Domain.Enums;

namespace ArabicDiraco.Domain.Entities;

public class Notification : BaseEntity
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public string Title { get; set; } = string.Empty;
    public string Message { get; set; } = string.Empty;
    public NotificationType Type { get; set; }
    public ContentType? TargetContentType { get; set; }
    public Guid? TargetContentId { get; set; }

    public bool IsRead { get; set; }
    public DateTime? ReadAtUtc { get; set; }
}

public class ContentReport : BaseEntity
{
    public Guid ReporterId { get; set; }
    public User Reporter { get; set; } = null!;

    public ContentType ContentType { get; set; }
    public Guid ContentId { get; set; }

    public ReportReason Reason { get; set; }
    public string Description { get; set; } = string.Empty;
    public ModerationStatus Status { get; set; } = ModerationStatus.Pending;

    public Guid? AssignedModeratorId { get; set; }
    public User? AssignedModerator { get; set; }
    public string? ModeratorNotes { get; set; }
    public DateTime? ResolvedAtUtc { get; set; }
}

public class AuditLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? UserId { get; set; }
    public string? UserEmail { get; set; }
    public string Action { get; set; } = string.Empty;
    public string EntityName { get; set; } = string.Empty;
    public string? EntityId { get; set; }
    public string? DetailsJson { get; set; }
    public string? IpAddress { get; set; }
    public string? UserAgent { get; set; }
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
}

public class AnalyticsEvent
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? UserId { get; set; }
    public AnalyticsEventType EventType { get; set; }
    public ContentType ContentType { get; set; }
    public Guid ContentId { get; set; }
    public int DurationSeconds { get; set; }
    public string? SessionId { get; set; }
    public string? MetadataJson { get; set; }
    public string? Referrer { get; set; }
    public string? IpHash { get; set; }
    public string? UserAgent { get; set; }
    public DateTime TimestampUtc { get; set; } = DateTime.UtcNow;
}

