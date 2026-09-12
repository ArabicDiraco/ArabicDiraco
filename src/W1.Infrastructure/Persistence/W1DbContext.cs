using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using W1.Application.Interfaces;
using W1.Domain.Common;
using W1.Domain.Entities;

namespace W1.Infrastructure.Persistence;

public class W1DbContext : DbContext, IApplicationDbContext
{
    public W1DbContext(DbContextOptions<W1DbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<CreatorProfile> CreatorProfiles => Set<CreatorProfile>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<Article> Articles => Set<Article>();
    public DbSet<ArticleCategory> ArticleCategories => Set<ArticleCategory>();
    public DbSet<ArticleTag> ArticleTags => Set<ArticleTag>();
    public DbSet<Podcast> Podcasts => Set<Podcast>();
    public DbSet<PodcastEpisode> PodcastEpisodes => Set<PodcastEpisode>();
    public DbSet<AudioTrack> AudioTracks => Set<AudioTrack>();
    public DbSet<RadioStation> RadioStations => Set<RadioStation>();
    public DbSet<RadioScheduleItem> RadioScheduleItems => Set<RadioScheduleItem>();
    public DbSet<Book> Books => Set<Book>();
    public DbSet<BookChapter> BookChapters => Set<BookChapter>();
    public DbSet<ReadingProgress> ReadingProgresses => Set<ReadingProgress>();
    public DbSet<BookBookmark> BookBookmarks => Set<BookBookmark>();
    public DbSet<Playlist> Playlists => Set<Playlist>();
    public DbSet<PlaylistItem> PlaylistItems => Set<PlaylistItem>();
    public DbSet<Collection> Collections => Set<Collection>();
    public DbSet<CollectionItem> CollectionItems => Set<CollectionItem>();
    public DbSet<MediaUpload> MediaUploads => Set<MediaUpload>();
    public DbSet<Media> Media => Set<Media>();
    public DbSet<MediaPlayEvent> MediaPlayEvents => Set<MediaPlayEvent>();
    public DbSet<Comment> Comments => Set<Comment>();
    public DbSet<Like> Likes => Set<Like>();
    public DbSet<Follow> Follows => Set<Follow>();
    public DbSet<Subscription> Subscriptions => Set<Subscription>();
    public DbSet<ListeningHistory> ListeningHistories => Set<ListeningHistory>();
    public DbSet<SavedItem> SavedItems => Set<SavedItem>();
    public DbSet<FeaturedContent> FeaturedContents => Set<FeaturedContent>();
    public DbSet<ReadingHistory> ReadingHistories => Set<ReadingHistory>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<ContentReport> ContentReports => Set<ContentReport>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<AnalyticsEvent> AnalyticsEvents => Set<AnalyticsEvent>();
    public DbSet<MediaProcessingJob> MediaProcessingJobs => Set<MediaProcessingJob>();
    public DbSet<MediaManifest> MediaManifests => Set<MediaManifest>();
    public DbSet<MediaVersion> MediaVersions => Set<MediaVersion>();
    public DbSet<ResumableUpload> ResumableUploads => Set<ResumableUpload>();
    public DbSet<ResumableUploadPart> ResumableUploadParts => Set<ResumableUploadPart>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Global soft-delete query filters
        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            if (typeof(ISoftDeletable).IsAssignableFrom(entityType.ClrType))
            {
                var parameter = Expression.Parameter(entityType.ClrType, "p");
                var property = Expression.Property(parameter, nameof(ISoftDeletable.IsDeleted));
                var falseConstant = Expression.Constant(false);
                var filter = Expression.Lambda(Expression.Equal(property, falseConstant), parameter);
                modelBuilder.Entity(entityType.ClrType).HasQueryFilter(filter);
            }
        }

        // User & Auth
        modelBuilder.Entity<User>(b =>
        {
            b.HasIndex(u => u.Email).IsUnique();
            b.HasIndex(u => u.Username).IsUnique();
            b.Property(u => u.Email).HasMaxLength(256).IsRequired();
            b.Property(u => u.Username).HasMaxLength(50).IsRequired();
            b.Property(u => u.DisplayName).HasMaxLength(100).IsRequired();
            b.HasOne(u => u.CreatorProfile).WithOne(cp => cp.User).HasForeignKey<CreatorProfile>(cp => cp.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RefreshToken>(b =>
        {
            b.HasIndex(r => r.Token).IsUnique();
            b.Property(r => r.Token).HasMaxLength(256).IsRequired();
            b.HasOne(r => r.User).WithMany(u => u.RefreshTokens).HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CreatorProfile>(b =>
        {
            b.HasIndex(cp => cp.Handle).IsUnique();
            b.Property(cp => cp.Handle).HasMaxLength(50).IsRequired();
            b.Property(cp => cp.DisplayName).HasMaxLength(100);
            b.HasOne(cp => cp.AvatarMedia).WithMany().HasForeignKey(cp => cp.AvatarMediaId).OnDelete(DeleteBehavior.SetNull);
            b.HasOne(cp => cp.BannerMedia).WithMany().HasForeignKey(cp => cp.BannerMediaId).OnDelete(DeleteBehavior.SetNull);
        });

        // Categories & Tags
        modelBuilder.Entity<Category>(b =>
        {
            b.HasIndex(c => c.Slug).IsUnique();
            b.Property(c => c.Name).HasMaxLength(100).IsRequired();
            b.Property(c => c.Slug).HasMaxLength(100).IsRequired();
            b.HasOne(c => c.ParentCategory).WithMany(c => c.SubCategories).HasForeignKey(c => c.ParentCategoryId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Tag>(b =>
        {
            b.HasIndex(t => t.Slug).IsUnique();
            b.Property(t => t.Name).HasMaxLength(100).IsRequired();
            b.Property(t => t.Slug).HasMaxLength(100).IsRequired();
        });

        // Articles
        modelBuilder.Entity<Article>(b =>
        {
            b.HasIndex(a => a.Slug).IsUnique();
            b.Property(a => a.Title).HasMaxLength(300).IsRequired();
            b.Property(a => a.Slug).HasMaxLength(350).IsRequired();
            b.HasOne(a => a.Author).WithMany(u => u.AuthoredArticles).HasForeignKey(a => a.AuthorId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne(a => a.Reviewer).WithMany().HasForeignKey(a => a.ReviewerId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ArticleCategory>(b =>
        {
            b.HasKey(ac => new { ac.ArticleId, ac.CategoryId });
            b.HasOne(ac => ac.Article).WithMany(a => a.ArticleCategories).HasForeignKey(ac => ac.ArticleId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(ac => ac.Category).WithMany(c => c.ArticleCategories).HasForeignKey(ac => ac.CategoryId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ArticleTag>(b =>
        {
            b.HasKey(at => new { at.ArticleId, at.TagId });
            b.HasOne(at => at.Article).WithMany(a => a.ArticleTags).HasForeignKey(at => at.ArticleId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(at => at.Tag).WithMany(t => t.ArticleTags).HasForeignKey(at => at.TagId).OnDelete(DeleteBehavior.Cascade);
        });

        // Podcasts
        modelBuilder.Entity<Podcast>(b =>
        {
            b.HasIndex(p => p.Slug).IsUnique();
            b.Property(p => p.Title).HasMaxLength(200).IsRequired();
            b.Property(p => p.Slug).HasMaxLength(250).IsRequired();
            b.HasOne(p => p.Creator).WithMany(u => u.Podcasts).HasForeignKey(p => p.CreatorId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PodcastEpisode>(b =>
        {
            b.HasIndex(e => e.Slug);
            b.Property(e => e.Title).HasMaxLength(200).IsRequired();
            b.HasOne(e => e.Podcast).WithMany(p => p.Episodes).HasForeignKey(e => e.PodcastId).OnDelete(DeleteBehavior.Cascade);
        });

        // Audio Tracks
        modelBuilder.Entity<AudioTrack>(b =>
        {
            b.HasIndex(t => t.Slug);
            b.Property(t => t.Title).HasMaxLength(200).IsRequired();
            b.HasOne(t => t.Creator).WithMany(u => u.AudioTracks).HasForeignKey(t => t.CreatorId).OnDelete(DeleteBehavior.Restrict);
        });

        // Radio
        modelBuilder.Entity<RadioStation>(b =>
        {
            b.HasIndex(s => s.Slug).IsUnique();
            b.Property(s => s.Name).HasMaxLength(150).IsRequired();
            b.Property(s => s.StreamUrl).HasMaxLength(1000).IsRequired();
        });

        modelBuilder.Entity<RadioScheduleItem>(b =>
        {
            b.HasOne(s => s.Station).WithMany(st => st.ScheduleItems).HasForeignKey(s => s.StationId).OnDelete(DeleteBehavior.Cascade);
        });

        // Books
        modelBuilder.Entity<Book>(b =>
        {
            b.HasIndex(b => b.Slug).IsUnique();
            b.Property(b => b.Title).HasMaxLength(300).IsRequired();
            b.Property(b => b.AuthorNames).HasMaxLength(200).IsRequired();
        });

        modelBuilder.Entity<BookChapter>(b =>
        {
            b.HasOne(c => c.Book).WithMany(b => b.Chapters).HasForeignKey(c => c.BookId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ReadingProgress>(b =>
        {
            b.HasIndex(rp => new { rp.UserId, rp.BookId }).IsUnique();
            b.HasOne(rp => rp.User).WithMany(u => u.ReadingProgresses).HasForeignKey(rp => rp.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(rp => rp.Book).WithMany(b => b.ReadingProgresses).HasForeignKey(rp => rp.BookId).OnDelete(DeleteBehavior.Cascade);
            b.Property(rp => rp.Percentage).HasPrecision(5, 2);
        });

        modelBuilder.Entity<BookBookmark>(b =>
        {
            b.HasOne(bm => bm.User).WithMany(u => u.BookBookmarks).HasForeignKey(bm => bm.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(bm => bm.Book).WithMany().HasForeignKey(bm => bm.BookId).OnDelete(DeleteBehavior.Cascade);
        });

        // Playlists
        modelBuilder.Entity<Playlist>(b =>
        {
            b.Property(p => p.Title).HasMaxLength(150).IsRequired();
            b.HasOne(p => p.User).WithMany(u => u.Playlists).HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PlaylistItem>(b =>
        {
            b.HasOne(pi => pi.Playlist).WithMany(p => p.Items).HasForeignKey(pi => pi.PlaylistId).OnDelete(DeleteBehavior.Cascade);
        });

        // Collections
        modelBuilder.Entity<Collection>(b =>
        {
            b.Property(c => c.Title).HasMaxLength(150).IsRequired();
            b.HasOne(c => c.User).WithMany(u => u.Collections).HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CollectionItem>(b =>
        {
            b.HasOne(ci => ci.Collection).WithMany(c => c.Items).HasForeignKey(ci => ci.CollectionId).OnDelete(DeleteBehavior.Cascade);
        });

        // Social
        modelBuilder.Entity<Comment>(b =>
        {
            b.Property(c => c.Content).HasMaxLength(2000).IsRequired();
            b.HasOne(c => c.User).WithMany(u => u.Comments).HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(c => c.ParentComment).WithMany(c => c.Replies).HasForeignKey(c => c.ParentCommentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Like>(b =>
        {
            b.HasIndex(l => new { l.UserId, l.ContentType, l.ContentId }).IsUnique();
            b.HasOne(l => l.User).WithMany(u => u.Likes).HasForeignKey(l => l.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Follow>(b =>
        {
            b.HasIndex(f => new { f.FollowerId, f.FolloweeId }).IsUnique();
            b.HasOne(f => f.Follower).WithMany(u => u.Following).HasForeignKey(f => f.FollowerId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(f => f.Followee).WithMany(u => u.Followers).HasForeignKey(f => f.FolloweeId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Subscription>(b =>
        {
            b.HasIndex(s => new { s.UserId, s.TargetType, s.TargetId }).IsUnique();
            b.HasOne(s => s.User).WithMany(u => u.Subscriptions).HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ListeningHistory>(b =>
        {
            b.HasIndex(lh => new { lh.UserId, lh.ContentType, lh.ContentId });
            b.HasOne(lh => lh.User).WithMany(u => u.ListeningHistories).HasForeignKey(lh => lh.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SavedItem>(b =>
        {
            b.HasIndex(s => new { s.UserId, s.ContentType, s.ContentId }).IsUnique();
            b.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<FeaturedContent>(b =>
        {
            b.HasIndex(f => new { f.ContentType, f.ContentId });
            b.HasIndex(f => new { f.StartAtUtc, f.EndAtUtc });
            b.HasOne(f => f.CreatedBy).WithMany().HasForeignKey(f => f.CreatedById).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ReadingHistory>(b =>
        {
            b.HasIndex(rh => new { rh.UserId, rh.BookId }).IsUnique();
            b.HasOne(rh => rh.User).WithMany().HasForeignKey(rh => rh.UserId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(rh => rh.Book).WithMany().HasForeignKey(rh => rh.BookId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(rh => rh.Chapter).WithMany().HasForeignKey(rh => rh.ChapterId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<Notification>(b =>
        {
            b.HasIndex(n => new { n.UserId, n.IsRead });
            b.Property(n => n.Title).HasMaxLength(200).IsRequired();
            b.Property(n => n.Message).HasMaxLength(1000).IsRequired();
            b.HasOne(n => n.User).WithMany(u => u.Notifications).HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ContentReport>(b =>
        {
            b.Property(cr => cr.Description).HasMaxLength(1500).IsRequired();
            b.HasOne(cr => cr.Reporter).WithMany().HasForeignKey(cr => cr.ReporterId).OnDelete(DeleteBehavior.Restrict);
            b.HasOne(cr => cr.AssignedModerator).WithMany().HasForeignKey(cr => cr.AssignedModeratorId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<AuditLog>(b =>
        {
            b.HasIndex(al => al.TimestampUtc);
            b.Property(al => al.Action).HasMaxLength(100).IsRequired();
            b.Property(al => al.EntityName).HasMaxLength(100).IsRequired();
        });

        modelBuilder.Entity<AnalyticsEvent>(b =>
        {
            b.HasIndex(ae => new { ae.ContentType, ae.ContentId, ae.TimestampUtc });
        });

        // Media & Play Events
        modelBuilder.Entity<Media>(b =>
        {
            b.HasIndex(m => m.OwnerId);
            b.HasIndex(m => m.MediaType);
            b.HasIndex(m => m.Status);
            b.HasIndex(m => m.CreatedAtUtc);
            b.Property(m => m.FileName).HasMaxLength(256).IsRequired();
            b.Property(m => m.OriginalFileName).HasMaxLength(256).IsRequired();
            b.Property(m => m.StorageKey).HasMaxLength(500).IsRequired();
            b.Property(m => m.ContentType).HasMaxLength(100).IsRequired();
            b.HasOne(m => m.Owner).WithMany().HasForeignKey(m => m.OwnerId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<MediaPlayEvent>(b =>
        {
            b.HasIndex(e => new { e.MediaId, e.StartedAtUtc });
            b.HasOne(e => e.Media).WithMany().HasForeignKey(e => e.MediaId).OnDelete(DeleteBehavior.Cascade);
            b.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.SetNull);
        });

        // Step 5: Media Processing, Streaming & Resumable Uploads
        modelBuilder.Entity<MediaProcessingJob>(b =>
        {
            b.HasIndex(j => j.MediaId);
            b.HasIndex(j => j.Status);
            b.HasIndex(j => j.JobType);
            b.HasIndex(j => j.CreatedAtUtc);
            b.Property(j => j.ErrorCode).HasMaxLength(100);
            b.Property(j => j.ErrorMessage).HasMaxLength(2000);
            b.Property(j => j.LockedBy).HasMaxLength(100);
            b.HasOne(j => j.Media).WithMany(m => m.ProcessingJobs).HasForeignKey(j => j.MediaId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MediaManifest>(b =>
        {
            b.HasIndex(m => m.MediaId).IsUnique();
            b.Property(m => m.ManifestUrl).HasMaxLength(500).IsRequired();
            b.HasOne(m => m.Media).WithOne(m => m.Manifest).HasForeignKey<MediaManifest>(m => m.MediaId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MediaVersion>(b =>
        {
            b.HasIndex(v => new { v.MediaId, v.VersionNumber }).IsUnique();
            b.Property(v => v.StorageKey).HasMaxLength(500).IsRequired();
            b.HasOne(v => v.Media).WithMany(m => m.Versions).HasForeignKey(v => v.MediaId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ResumableUpload>(b =>
        {
            b.HasIndex(r => r.UserId);
            b.HasIndex(r => r.Status);
            b.Property(r => r.FileName).HasMaxLength(256).IsRequired();
            b.Property(r => r.ContentType).HasMaxLength(100).IsRequired();
            b.Property(r => r.StorageKey).HasMaxLength(500).IsRequired();
            b.Property(r => r.Status).HasMaxLength(50).IsRequired();
            b.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ResumableUploadPart>(b =>
        {
            b.HasIndex(p => new { p.UploadId, p.PartNumber }).IsUnique();
            b.Property(p => p.StorageKey).HasMaxLength(500).IsRequired();
            b.Property(p => p.ETag).HasMaxLength(100);
            b.HasOne(p => p.Upload).WithMany(r => r.Parts).HasForeignKey(p => p.UploadId).OnDelete(DeleteBehavior.Cascade);
        });
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        var entries = ChangeTracker.Entries<IAuditableEntity>();
        foreach (var entry in entries)
        {
            if (entry.State == EntityState.Added)
            {
                entry.Entity.CreatedAtUtc = DateTime.UtcNow;
            }
            else if (entry.State == EntityState.Modified)
            {
                entry.Entity.UpdatedAtUtc = DateTime.UtcNow;
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }
}
