using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using W1.Application.DTOs;
using W1.Application.Interfaces;
using W1.Domain.Enums;

namespace W1.Api.Controllers.v1;

[ApiController]
[Route("api/v1/discovery")]
[Produces("application/json")]
public class DiscoveryController : ControllerBase
{
    private readonly IRecommendationService _recommendationService;
    private readonly ITrendingService _trendingService;
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public DiscoveryController(
        IRecommendationService recommendationService,
        ITrendingService trendingService,
        IApplicationDbContext db,
        ICurrentUserService currentUser)
    {
        _recommendationService = recommendationService;
        _trendingService = trendingService;
        _db = db;
        _currentUser = currentUser;
    }

    /// <summary>
    /// Get personalized discovery feed (featured, trending, for you, recent)
    /// </summary>
    [HttpGet("feed")]
    public async Task<IActionResult> GetFeed([FromQuery] int limit = 20, CancellationToken ct = default)
    {
        var feed = await _recommendationService.GetDiscoveryFeedAsync(_currentUser.UserId, limit, ct);
        return Ok(feed);
    }

    /// <summary>
    /// Get trending content with multi-factor scoring and recency decay
    /// </summary>
    [HttpGet("trending")]
    public async Task<IActionResult> GetTrending(
        [FromQuery] string? type,
        [FromQuery] string? window = "week",
        [FromQuery] int limit = 20,
        CancellationToken ct = default)
    {
        var trending = await _trendingService.GetTrendingAsync(type, window, limit, ct);
        return Ok(trending);
    }

    /// <summary>
    /// Get active editorially curated featured items
    /// </summary>
    [HttpGet("featured")]
    public async Task<IActionResult> GetFeatured(CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var featured = await _db.FeaturedContents
            .Where(f => (f.StartAtUtc == null || f.StartAtUtc <= now) && (f.EndAtUtc == null || f.EndAtUtc >= now))
            .OrderBy(f => f.Position)
            .Take(20)
            .ToListAsync(ct);

        var dtoList = new List<FeaturedContentDto>();
        foreach (var f in featured)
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

            dtoList.Add(new FeaturedContentDto(
                f.Id, f.ContentType, f.ContentId, f.Position, title, description, imageUrl, f.StartAtUtc, f.EndAtUtc, f.CreatedById, f.CreatedAtUtc
            ));
        }

        return Ok(dtoList);
    }

    /// <summary>
    /// Get personalized recommendations with explainability reasons
    /// </summary>
    [HttpGet("recommendations")]
    public async Task<IActionResult> GetRecommendations([FromQuery] int limit = 20, CancellationToken ct = default)
    {
        var recommendations = await _recommendationService.GetRecommendationsAsync(_currentUser.UserId, limit, ct);
        return Ok(recommendations);
    }
}
