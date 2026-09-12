using W1.Domain.Common;
using W1.Domain.Enums;

namespace W1.Domain.Entities;

public class Playlist : BaseEntity
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? CoverImageUrl { get; set; }

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public bool IsPublic { get; set; } = true;
    public bool IsCollaborative { get; set; }

    public ICollection<PlaylistItem> Items { get; set; } = new List<PlaylistItem>();
}

public class PlaylistItem : BaseEntity
{
    public Guid PlaylistId { get; set; }
    public Playlist Playlist { get; set; } = null!;

    public ContentType ContentType { get; set; } // PodcastEpisode, AudioTrack, RadioStation
    public Guid ContentId { get; set; }
    public int SortOrder { get; set; }
}
