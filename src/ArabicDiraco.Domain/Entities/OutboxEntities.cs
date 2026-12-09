using ArabicDiraco.Domain.Common;
using ArabicDiraco.Domain.Enums;

namespace ArabicDiraco.Domain.Entities;

public class OutboxMessage : BaseEntity
{
    public string Type { get; set; } = string.Empty;
    public string Payload { get; set; } = string.Empty;
    public DateTime? ProcessedAtUtc { get; set; }
    public int Attempts { get; set; } = 0;
    public int MaxAttempts { get; set; } = 5;
    public string? Error { get; set; }
    public JobPriority Priority { get; set; } = JobPriority.NORMAL;
    public DateTime? NextRetryAtUtc { get; set; }
}

public class AbuseEvent : BaseEntity
{
    public Guid? UserId { get; set; }
    public AbuseEventType EventType { get; set; }
    public string Severity { get; set; } = "Medium";
    public string? DetailsJson { get; set; }
    public string? IpAddress { get; set; }
    public bool IsReviewed { get; set; } = false;
    public string? ReviewNotes { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
}
