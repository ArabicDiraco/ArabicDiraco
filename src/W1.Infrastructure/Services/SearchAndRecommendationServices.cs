using Microsoft.EntityFrameworkCore;
using W1.Application.DTOs;
using W1.Application.Interfaces;
using W1.Domain.Common;
using W1.Domain.Entities;
using W1.Domain.Enums;

namespace W1.Infrastructure.Services;

public class SearchService : ISearchService
{
    private readonly IApplicationDbContext _db;

    public SearchService(IApplicationDbContext db)
    {
        _db = db;
    }

    public async Task<PagedList<SearchResultItemDto>> SearchAsync(string query, string? typeFilter, int page, int pageSize, CancellationToken ct = default)
    {
        return await SearchAdvancedAsync(query, typeFilter, null, null, null, null, null, page, pageSize, ct);
    }

    public async Task<PagedList<SearchResultItemDto>> SearchAdvancedAsync(
        string query,
        string? typeFilter = null,
        string? category = null,
        string? tag = null,
        string? creator = null,
        string? dateRange = null,
        string? sort = null,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        var q = query?.Trim().ToLowerInvariant() ?? string.Empty;
        var results = new List<SearchResultItemDto>();

        bool searchAll = string.IsNullOrWhiteSpace(typeFilter) || typeFilter.Equals("all", StringComparison.OrdinalIgnoreCase);

        DateTime? cutoffUtc = dateRange?.ToLowerInvariant() switch
        {
            "today" or "day" => DateTime.UtcNow.AddDays(-1),
            "week" => DateTime.UtcNow.AddDays(-7),
            "month" => DateTime.UtcNow.AddDays(-30),
            "year" => DateTime.UtcNow.AddDays(-365),
            _ => null
        };

        // 1. News Articles
        if (searchAll || typeFilter.Equals("news", StringComparison.OrdinalIgnoreCase) || typeFilter.Equals("articles", StringComparison.OrdinalIgnoreCase))
        {
            var articleQuery = _db.Articles
                .Include(a => a.Author)
                .Include(a => a.ArticleCategories).ThenInclude(ac => ac.Category)
                .Include(a => a.ArticleTags).ThenInclude(at => at.Tag)
                .Where(a => a.Status == ContentPublishStatus.Published);

            if (!string.IsNullOrEmpty(q))
                articleQuery = articleQuery.Where(a => a.Title.ToLower().Contains(q) || a.Summary.ToLower().Contains(q) || a.Content.ToLower().Contains(q));

            if (!string.IsNullOrEmpty(category))
                articleQuery = articleQuery.Where(a => a.ArticleCategories.Any(ac => ac.Category.Name.ToLower() == category.ToLower() || ac.Category.Slug.ToLower() == category.ToLower()));

            if (!string.IsNullOrEmpty(tag))
                articleQuery = articleQuery.Where(a => a.ArticleTags.Any(at => at.Tag.Name.ToLower() == tag.ToLower() || at.Tag.Slug.ToLower() == tag.ToLower()));

            if (!string.IsNullOrEmpty(creator))
                articleQuery = articleQuery.Where(a => (a.Author != null && (a.Author.Username.ToLower().Contains(creator.ToLower()) || a.Author.DisplayName.ToLower().Contains(creator.ToLower()))) || a.Publisher.ToLower().Contains(creator.ToLower()));

            if (cutoffUtc.HasValue)
                articleQuery = articleQuery.Where(a => a.PublishedAtUtc >= cutoffUtc.Value);

            var articles = await articleQuery
                .Take(50)
                .Select(a => new SearchResultItemDto(
                    "Article",
                    a.Id,
                    a.Title,
                    a.Summary,
                    a.CoverImageUrl,
                    a.Author != null ? a.Author.DisplayName : a.Publisher,
                    a.PublishedAtUtc,
                    string.IsNullOrEmpty(q) || a.Title.ToLower().Contains(q) ? 1.0 : 0.6
                ))
                .ToListAsync(ct);

            results.AddRange(articles);
        }

        // 2. Podcasts
        if (searchAll || typeFilter.Equals("podcasts", StringComparison.OrdinalIgnoreCase))
        {
            var podcastQuery = _db.Podcasts
                .Include(p => p.Creator)
                .AsQueryable();

            if (!string.IsNullOrEmpty(q))
                podcastQuery = podcastQuery.Where(p => p.Title.ToLower().Contains(q) || p.Description.ToLower().Contains(q));

            if (!string.IsNullOrEmpty(category))
                podcastQuery = podcastQuery.Where(p => p.Category != null && p.Category.ToLower() == category.ToLower());

            if (!string.IsNullOrEmpty(creator))
                podcastQuery = podcastQuery.Where(p => (p.Creator != null && (p.Creator.Username.ToLower().Contains(creator.ToLower()) || p.Creator.DisplayName.ToLower().Contains(creator.ToLower()))) || p.AuthorName.ToLower().Contains(creator.ToLower()));

            if (cutoffUtc.HasValue)
                podcastQuery = podcastQuery.Where(p => p.CreatedAtUtc >= cutoffUtc.Value);

            var podcasts = await podcastQuery
                .Take(50)
                .Select(p => new SearchResultItemDto(
                    "Podcast",
                    p.Id,
                    p.Title,
                    p.Description,
                    p.CoverImageUrl,
                    p.Creator != null ? p.Creator.DisplayName : p.AuthorName,
                    p.CreatedAtUtc,
                    string.IsNullOrEmpty(q) || p.Title.ToLower().Contains(q) ? 1.0 : 0.5
                ))
                .ToListAsync(ct);

            results.AddRange(podcasts);
        }

        // 3. Audio Tracks
        if (searchAll || typeFilter.Equals("audio", StringComparison.OrdinalIgnoreCase) || typeFilter.Equals("music", StringComparison.OrdinalIgnoreCase))
        {
            var audioQuery = _db.AudioTracks
                .Include(t => t.Creator)
                .Where(t => t.Visibility == Visibility.Public && t.Status == ContentPublishStatus.Published);

            if (!string.IsNullOrEmpty(q))
                audioQuery = audioQuery.Where(t => t.Title.ToLower().Contains(q) || (t.Description != null && t.Description.ToLower().Contains(q)));

            if (!string.IsNullOrEmpty(category))
                audioQuery = audioQuery.Where(t => t.Genre != null && t.Genre.ToLower() == category.ToLower());

            if (!string.IsNullOrEmpty(creator))
                audioQuery = audioQuery.Where(t => t.Creator != null && (t.Creator.Username.ToLower().Contains(creator.ToLower()) || t.Creator.DisplayName.ToLower().Contains(creator.ToLower())));

            if (cutoffUtc.HasValue)
                audioQuery = audioQuery.Where(t => t.CreatedAtUtc >= cutoffUtc.Value);

            var tracks = await audioQuery
                .Take(50)
                .Select(t => new SearchResultItemDto(
                    "AudioTrack",
                    t.Id,
                    t.Title,
                    t.Description,
                    t.ArtworkUrl,
                    t.Creator != null ? t.Creator.DisplayName : "Creator",
                    t.CreatedAtUtc,
                    string.IsNullOrEmpty(q) || t.Title.ToLower().Contains(q) ? 1.0 : 0.5
                ))
                .ToListAsync(ct);

            results.AddRange(tracks);
        }

        // 4. Books
        if (searchAll || typeFilter.Equals("books", StringComparison.OrdinalIgnoreCase))
        {
            var bookQuery = _db.Books.AsQueryable();

            if (!string.IsNullOrEmpty(q))
                bookQuery = bookQuery.Where(b => b.Title.ToLower().Contains(q) || b.AuthorNames.ToLower().Contains(q) || b.Description.ToLower().Contains(q));

            if (!string.IsNullOrEmpty(creator))
                bookQuery = bookQuery.Where(b => b.AuthorNames.ToLower().Contains(creator.ToLower()));

            if (cutoffUtc.HasValue)
                bookQuery = bookQuery.Where(b => b.CreatedAtUtc >= cutoffUtc.Value);

            var books = await bookQuery
                .Take(50)
                .Select(b => new SearchResultItemDto(
                    "Book",
                    b.Id,
                    b.Title,
                    b.Description,
                    b.CoverImageUrl,
                    b.AuthorNames,
                    b.PublicationDate,
                    string.IsNullOrEmpty(q) || b.Title.ToLower().Contains(q) ? 1.0 : 0.5
                ))
                .ToListAsync(ct);

            results.AddRange(books);
        }

        // 5. Radio Stations
        if (searchAll || typeFilter.Equals("radio", StringComparison.OrdinalIgnoreCase))
        {
            var stationQuery = _db.RadioStations.Where(s => s.IsActive);

            if (!string.IsNullOrEmpty(q))
                stationQuery = stationQuery.Where(s => s.Name.ToLower().Contains(q) || (s.Description != null && s.Description.ToLower().Contains(q)));

            if (!string.IsNullOrEmpty(category))
                stationQuery = stationQuery.Where(s => s.Genre.ToLower() == category.ToLower());

            var stations = await stationQuery
                .Take(50)
                .Select(s => new SearchResultItemDto(
                    "RadioStation",
                    s.Id,
                    s.Name,
                    s.Description,
                    s.ArtworkUrl,
                    s.Genre,
                    s.CreatedAtUtc,
                    1.0
                ))
                .ToListAsync(ct);

            results.AddRange(stations);
        }

        // 6. Creators
        if (searchAll || typeFilter.Equals("creators", StringComparison.OrdinalIgnoreCase))
        {
            var creatorQuery = _db.CreatorProfiles
                .Include(cp => cp.User)
                .AsQueryable();

            if (!string.IsNullOrEmpty(q))
                creatorQuery = creatorQuery.Where(cp => cp.Handle.ToLower().Contains(q) || cp.User.DisplayName.ToLower().Contains(q) || cp.Bio.ToLower().Contains(q));

            var creators = await creatorQuery
                .Take(50)
                .Select(cp => new SearchResultItemDto(
                    "Creator",
                    cp.UserId,
                    cp.User.DisplayName,
                    cp.Bio,
                    cp.User.AvatarUrl,
                    cp.Handle,
                    cp.CreatedAtUtc,
                    0.9
                ))
                .ToListAsync(ct);

            results.AddRange(creators);
        }

        // Apply sorting
        IEnumerable<SearchResultItemDto> sorted = sort?.ToLowerInvariant() switch
        {
            "latest" or "recent" => results.OrderByDescending(r => r.PublishedAtUtc),
            "oldest" => results.OrderBy(r => r.PublishedAtUtc),
            _ => results.OrderByDescending(r => r.RelevanceScore).ThenByDescending(r => r.PublishedAtUtc)
        };

        var total = results.Count;
        var pagedItems = sorted
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return new PagedList<SearchResultItemDto>(pagedItems, total, page, pageSize);
    }
}

public class RecommendationService : IRecommendationService
{
    private readonly IApplicationDbContext _db;
    private readonly ITrendingService _trendingService;

    public RecommendationService(IApplicationDbContext db, ITrendingService trendingService)
    {
        _db = db;
        _trendingService = trendingService;
    }

    public async Task<DiscoveryFeedDto> GetDiscoveryFeedAsync(Guid? userId, int limit = 20, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;

        // 1. Featured content
        var featuredEntities = await _db.FeaturedContents
            .Where(f => (f.StartAtUtc == null || f.StartAtUtc <= now) && (f.EndAtUtc == null || f.EndAtUtc >= now))
            .OrderBy(f => f.Position)
            .Take(10)
            .ToListAsync(ct);

        var featuredDtos = new List<FeaturedContentDto>();
        foreach (var f in featuredEntities)
        {
            string? title = null;
            string? description = null;
            string? imageUrl = null;

            if (f.ContentType == ContentType.NewsArticle)
            {
                var a = await _db.Articles.FindAsync([f.ContentId], ct);
                if (a != null) { title = a.Title; description = a.Summary; imageUrl = a.CoverImageUrl; }
            }
            else if (f.ContentType == ContentType.Podcast)
            {
                var p = await _db.Podcasts.FindAsync([f.ContentId], ct);
                if (p != null) { title = p.Title; description = p.Description; imageUrl = p.CoverImageUrl; }
            }
            else if (f.ContentType == ContentType.PodcastEpisode)
            {
                var ep = await _db.PodcastEpisodes.Include(e => e.Podcast).FirstOrDefaultAsync(e => e.Id == f.ContentId, ct);
                if (ep != null) { title = ep.Title; description = ep.Description; imageUrl = ep.Podcast?.CoverImageUrl; }
            }
            else if (f.ContentType == ContentType.AudioTrack)
            {
                var t = await _db.AudioTracks.FindAsync([f.ContentId], ct);
                if (t != null) { title = t.Title; description = t.Description; imageUrl = t.ArtworkUrl; }
            }
            else if (f.ContentType == ContentType.Book)
            {
                var b = await _db.Books.FindAsync([f.ContentId], ct);
                if (b != null) { title = b.Title; description = b.Description; imageUrl = b.CoverImageUrl; }
            }

            featuredDtos.Add(new FeaturedContentDto(
                f.Id,
                f.ContentType,
                f.ContentId,
                f.Position,
                title,
                description,
                imageUrl,
                f.StartAtUtc,
                f.EndAtUtc,
                f.CreatedById,
                f.CreatedAtUtc
            ));
        }

        // 2. Trending
        var trending = await _trendingService.GetTrendingAsync(null, "week", 10, ct);

        // 3. For You (Recommendations)
        var recommendations = await GetRecommendationsAsync(userId, limit, ct);
        var forYou = recommendations.Select(r => r.Content).ToList();

        // 4. Recent
        var recentArticles = await _db.Articles
            .Include(a => a.Author)
            .Where(a => a.Status == ContentPublishStatus.Published)
            .OrderByDescending(a => a.PublishedAtUtc)
            .Take(5)
            .Select(a => new UnifiedContentItemDto(
                "Article",
                a.Id,
                a.Title,
                a.Summary,
                a.CoverImageUrl,
                new UnifiedCreatorSummaryDto(a.AuthorUserId, a.Author != null ? a.Author.Handle : null, a.Author != null ? a.Author.DisplayName : a.Publisher, null),
                a.PublishedAtUtc,
                null,
                "Recently Published"
            ))
            .ToListAsync(ct);

        var recentAudio = await _db.AudioTracks
            .Include(t => t.Creator)
            .Where(t => t.Visibility == Visibility.Public && t.Status == ContentPublishStatus.Published)
            .OrderByDescending(t => t.CreatedAtUtc)
            .Take(5)
            .Select(t => new UnifiedContentItemDto(
                "AudioTrack",
                t.Id,
                t.Title,
                t.Description,
                t.ArtworkUrl,
                new UnifiedCreatorSummaryDto(t.CreatorUserId, t.Creator != null ? t.Creator.Handle : null, t.Creator != null ? t.Creator.DisplayName : "Creator", null),
                t.CreatedAtUtc,
                null,
                "Recently Uploaded"
            ))
            .ToListAsync(ct);

        var recent = recentArticles.Concat(recentAudio)
            .OrderByDescending(x => x.PublishedAtUtc)
            .Take(10)
            .ToList();

        return new DiscoveryFeedDto(featuredDtos, trending, forYou, recent);
    }

    public async Task<List<RecommendationItemDto>> GetRecommendationsAsync(Guid? userId, int limit = 20, CancellationToken ct = default)
    {
        var items = new List<RecommendationItemDto>();

        // If user is authenticated, check their followed creators
        if (userId.HasValue)
        {
            var followedCreatorUserIds = await _db.Follows
                .Where(f => f.FollowerId == userId.Value)
                .Select(f => f.FolloweeId)
                .ToListAsync(ct);

            if (followedCreatorUserIds.Count > 0)
            {
                var creatorArticles = await _db.Articles
                    .Include(a => a.Author)
                    .Where(a => a.AuthorUserId.HasValue && followedCreatorUserIds.Contains(a.AuthorUserId.Value) && a.Status == ContentPublishStatus.Published)
                    .OrderByDescending(a => a.PublishedAtUtc)
                    .Take(limit / 2)
                    .ToListAsync(ct);

                foreach (var a in creatorArticles)
                {
                    items.Add(new RecommendationItemDto(
                        new UnifiedContentItemDto(
                            "Article",
                            a.Id,
                            a.Title,
                            a.Summary,
                            a.CoverImageUrl,
                            new UnifiedCreatorSummaryDto(a.AuthorUserId, a.Author?.Handle, a.Author?.DisplayName ?? a.Publisher, null),
                            a.PublishedAtUtc,
                            1.0,
                            $"Because you follow {a.Author?.DisplayName ?? "this creator"}"
                        ),
                        $"Because you follow {a.Author?.DisplayName ?? "this creator"}",
                        0.95
                    ));
                }

                var creatorAudio = await _db.AudioTracks
                    .Include(t => t.Creator)
                    .Where(t => followedCreatorUserIds.Contains(t.CreatorUserId) && t.Visibility == Visibility.Public && t.Status == ContentPublishStatus.Published)
                    .OrderByDescending(t => t.CreatedAtUtc)
                    .Take(limit / 2)
                    .ToListAsync(ct);

                foreach (var t in creatorAudio)
                {
                    items.Add(new RecommendationItemDto(
                        new UnifiedContentItemDto(
                            "AudioTrack",
                            t.Id,
                            t.Title,
                            t.Description,
                            t.ArtworkUrl,
                            new UnifiedCreatorSummaryDto(t.CreatorUserId, t.Creator?.Handle, t.Creator?.DisplayName ?? "Creator", null),
                            t.CreatedAtUtc,
                            0.9,
                            $"Because you follow {t.Creator?.DisplayName ?? "this creator"}"
                        ),
                        $"Because you follow {t.Creator?.DisplayName ?? "this creator"}",
                        0.92
                    ));
                }
            }
        }

        // Fill remaining with trending and featured content
        if (items.Count < limit)
        {
            var popularNews = await GetRecommendedNewsAsync(userId, limit - items.Count, ct);
            foreach (var a in popularNews)
            {
                if (items.Any(i => i.Content.Id == a.Id)) continue;

                var reason = a.IsBreakingNews ? "Breaking News" : a.IsFeatured ? "Editor's Pick" : "Popular on W1";
                items.Add(new RecommendationItemDto(
                    new UnifiedContentItemDto(
                        "Article",
                        a.Id,
                        a.Title,
                        a.Summary,
                        a.CoverImageUrl,
                        new UnifiedCreatorSummaryDto(a.AuthorUserId, a.Author?.Handle, a.Author?.DisplayName ?? a.Publisher, null),
                        a.PublishedAtUtc,
                        0.85,
                        reason
                    ),
                    reason,
                    0.85
                ));
            }
        }

        if (items.Count < limit)
        {
            var popularAudio = await GetRecommendedAudioTracksAsync(userId, limit - items.Count, ct);
            foreach (var t in popularAudio)
            {
                if (items.Any(i => i.Content.Id == t.Id)) continue;

                items.Add(new RecommendationItemDto(
                    new UnifiedContentItemDto(
                        "AudioTrack",
                        t.Id,
                        t.Title,
                        t.Description,
                        t.ArtworkUrl,
                        new UnifiedCreatorSummaryDto(t.CreatorUserId, t.Creator?.Handle, t.Creator?.DisplayName ?? "Creator", null),
                        t.CreatedAtUtc,
                        0.8,
                        "Popular in Audio"
                    ),
                    "Popular in Audio",
                    0.8
                ));
            }
        }

        return items.Take(limit).ToList();
    }

    public async Task<List<Article>> GetRecommendedNewsAsync(Guid? userId, int limit = 10, CancellationToken ct = default)
    {
        return await _db.Articles
            .Include(a => a.Author)
            .Include(a => a.ArticleCategories).ThenInclude(ac => ac.Category)
            .Where(a => a.Status == ContentPublishStatus.Published)
            .OrderByDescending(a => a.IsBreakingNews)
            .ThenByDescending(a => a.IsFeatured)
            .ThenByDescending(a => a.ViewCount + a.LikeCount * 5)
            .Take(limit)
            .AsNoTracking()
            .ToListAsync(ct);
    }

    public async Task<List<Podcast>> GetRecommendedPodcastsAsync(Guid? userId, int limit = 10, CancellationToken ct = default)
    {
        return await _db.Podcasts
            .Include(p => p.Creator)
            .OrderByDescending(p => p.SubscriberCount)
            .Take(limit)
            .AsNoTracking()
            .ToListAsync(ct);
    }

    public async Task<List<AudioTrack>> GetRecommendedAudioTracksAsync(Guid? userId, int limit = 10, CancellationToken ct = default)
    {
        return await _db.AudioTracks
            .Include(t => t.Creator)
            .Where(t => t.Visibility == Visibility.Public && t.Status == ContentPublishStatus.Published)
            .OrderByDescending(t => t.PlayCount + t.LikeCount * 3)
            .Take(limit)
            .AsNoTracking()
            .ToListAsync(ct);
    }

    public async Task<List<Book>> GetRecommendedBooksAsync(Guid? userId, int limit = 10, CancellationToken ct = default)
    {
        return await _db.Books
            .OrderByDescending(b => b.ReadCount + b.LikeCount * 2)
            .Take(limit)
            .AsNoTracking()
            .ToListAsync(ct);
    }
}
