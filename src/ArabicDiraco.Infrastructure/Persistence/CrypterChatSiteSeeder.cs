using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Infrastructure.Persistence;

/// <summary>
/// Creates the starting CMS entry for the CrypterChat website the first time the API
/// starts against a database without it. Editable afterwards in Admin > Websites > CrypterChat Website (/sites/crypterchat).
/// </summary>
public static class CrypterChatSiteSeeder
{
    public const string SiteKey = "crypterchat";

    public static async Task SeedAsync(ArabicDiracoDbContext db, CancellationToken ct = default)
    {
        if (await db.Sites.IgnoreQueryFilters().AnyAsync(s => s.Key == SiteKey, ct))
        {
            return;
        }

        var site = new Site
        {
            Key = SiteKey,
            Name = "CrypterChat",
            Tagline = "By Arabic Diraco",
            FooterText = string.Empty,
            LegalNotice = string.Empty,
            ContactEmail = string.Empty,
            ContactPhone = string.Empty,
            Address = string.Empty,
            NavigationJson = "[]",
            FooterLinksJson = "[]",
            SocialLinksJson = "[]",
            DefaultSeoTitle = "CrypterChat",
            DefaultSeoDescription = "CrypterChat"
        };

        db.Sites.Add(site);

        db.SitePages.Add(new SitePage
        {
            SiteId = site.Id,
            Slug = "home",
            Title = "CrypterChat",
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
}
