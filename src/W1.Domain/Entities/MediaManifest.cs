using W1.Domain.Common;
using W1.Domain.Enums;

namespace W1.Domain.Entities;

public class MediaManifest : BaseEntity
{
    public Guid MediaId { get; set; }
    public Media Media { get; set; } = null!;

    public StreamingProtocol StreamingProtocol { get; set; } = StreamingProtocol.HLS;
    public string ManifestUrl { get; set; } = string.Empty;
    public double DurationSeconds { get; set; }
    public string AvailableQualitiesJson { get; set; } = "[]"; // e.g. "[64, 128, 256]"
}
