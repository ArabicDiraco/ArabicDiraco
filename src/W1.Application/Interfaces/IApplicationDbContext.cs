using Microsoft.EntityFrameworkCore;
using W1.Domain.Entities;

namespace W1.Application.Interfaces;

public interface IApplicationDbContext
{
    DbSet<User> Users { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<CreatorProfile> CreatorProfiles { get; }
    DbSet<Category> Categories { get; }
    DbSet<Tag> Tags { get; }
    DbSet<Article> Articles { get; }
    DbSet<ArticleCategory> ArticleCategories { get; }
    DbSet<ArticleTag> ArticleTags { get; }
    DbSet<Podcast> Podcasts { get; }
    DbSet<PodcastEpisode> PodcastEpisodes { get; }
    DbSet<AudioTrack> AudioTracks { get; }
    DbSet<RadioStation> RadioStations { get; }
    DbSet<RadioScheduleItem> RadioScheduleItems { get; }
    DbSet<Book> Books { get; }
    DbSet<BookChapter> BookChapters { get; }
    DbSet<ReadingProgress> ReadingProgresses { get; }
    DbSet<BookBookmark> BookBookmarks { get; }
    DbSet<Playlist> Playlists { get; }
    DbSet<PlaylistItem> PlaylistItems { get; }
    DbSet<Collection> Collections { get; }
    DbSet<CollectionItem> CollectionItems { get; }
    DbSet<MediaUpload> MediaUploads { get; }
    DbSet<Media> Media { get; }
    DbSet<MediaPlayEvent> MediaPlayEvents { get; }
    DbSet<Comment> Comments { get; }
    DbSet<Like> Likes { get; }
    DbSet<Follow> Follows { get; }
    DbSet<Subscription> Subscriptions { get; }
    DbSet<ListeningHistory> ListeningHistories { get; }
    DbSet<SavedItem> SavedItems { get; }
    DbSet<FeaturedContent> FeaturedContents { get; }
    DbSet<ReadingHistory> ReadingHistories { get; }
    DbSet<Notification> Notifications { get; }
    DbSet<ContentReport> ContentReports { get; }
    DbSet<AuditLog> AuditLogs { get; }
    DbSet<AnalyticsEvent> AnalyticsEvents { get; }
    DbSet<MediaProcessingJob> MediaProcessingJobs { get; }
    DbSet<MediaManifest> MediaManifests { get; }
    DbSet<MediaVersion> MediaVersions { get; }
    DbSet<ResumableUpload> ResumableUploads { get; }
    DbSet<ResumableUploadPart> ResumableUploadParts { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
