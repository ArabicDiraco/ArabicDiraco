using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Infrastructure.Persistence;

/// <summary>
/// Creates the starting CMS entry for the Telebey website the first time the API
/// starts against a database without it. Everything here is editable afterwards
/// in Admin > Websites > Telebey Website (/sites/telebey).
/// </summary>
public static class TelebeySiteSeeder
{
    public const string SiteKey = "telebey";

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull,
    };

    public static async Task SeedAsync(ArabicDiracoDbContext db, CancellationToken ct = default)
    {
        if (await db.Sites.IgnoreQueryFilters().AnyAsync(s => s.Key == SiteKey, ct))
        {
            return;
        }

        var site = new Site
        {
            Key = SiteKey,
            Name = "Telebey",
            Tagline = "By Arabic Diraco",
            FooterText = string.Empty,
            LegalNotice = string.Empty,
            ContactEmail = string.Empty,
            ContactPhone = string.Empty,
            Address = string.Empty,
            NavigationJson = Serialize(new[]
            {
                new { label = "Plans", href = "/plans" },
                new { label = "Shop", href = "/shop" },
                new { label = "Business", href = "/business" },
                new { label = "eSIM", href = "/activate" },
                new { label = "Support", href = "/find-store" },
                new { label = "Community", href = "/community" }
            }),
            FooterLinksJson = Serialize(new[]
            {
                new { label = "Mobile Plans", href = "/plans" },
                new { label = "Telebey Store", href = "/shop" },
                new { label = "Telebey Business", href = "/business" },
                new { label = "Activate eSIM", href = "/activate" },
                new { label = "Find a Store", href = "/find-store" },
                new { label = "Community", href = "/community" },
                new { label = "Legal", href = "/legal" },
                new { label = "Privacy", href = "/privacy" },
                new { label = "Terms", href = "/terms" }
            }),
            SocialLinksJson = "[]",
            DefaultSeoTitle = "Telebey",
            DefaultSeoDescription = "Telebey",
        };

        db.Sites.Add(site);

        db.SitePages.Add(new SitePage
        {
            SiteId = site.Id,
            Slug = "home",
            Title = "Telebey",
            Kicker = string.Empty,
            Summary = string.Empty,
            SeoTitle = site.DefaultSeoTitle,
            SeoDescription = site.DefaultSeoDescription,
            IsPublished = true,
            SortOrder = 0,
            SectionsJson = "[]"
        });

        await db.SaveChangesAsync(ct);
    }

    private static string Serialize(object value) => JsonSerializer.Serialize(value, Json);
}
