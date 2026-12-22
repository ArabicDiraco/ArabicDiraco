using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Infrastructure.Persistence;

/// <summary>
/// Creates the starting CMS content for the HomeNet real estate website (homenet.ae)
/// the first time the API starts against a database without it. Everything here is editable
/// afterwards in Admin > Websites > HomeNet Website (/sites/homenet).
/// </summary>
public static class HomeNetSiteSeeder
{
    public const string SiteKey = "homenet";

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
            Name = "HomeNet",
            Tagline = "Real Estate by Arabic Diraco",
            FooterText = "HomeNet (homenet.ae) is the Dubai real estate platform of Arabic Diraco for verified residential and commercial properties in AED.",
            LegalNotice = "All listings on HomeNet are reviewed with verified advisors. Property prices, availability and financing options are subject to confirmation.",
            ContactEmail = "desk@homenet.ae",
            ContactPhone = "+971 4 500 8800",
            Address = "DIFC Gate Avenue, Dubai, United Arab Emirates",
            NavigationJson = Serialize(new[]
            {
                new { label = "Buy", href = "/?purpose=buy" },
                new { label = "Rent", href = "/?purpose=rent" },
                new { label = "Advisors", href = "/agents" },
                new { label = "About", href = "/about" },
                new { label = "Contact", href = "/contact" },
            }),
            FooterLinksJson = Serialize(new[]
            {
                new { label = "About HomeNet", href = "/about" },
                new { label = "Verified Advisors", href = "/agents" },
                new { label = "List a Property", href = "/submit" },
                new { label = "Contact", href = "/contact" },
            }),
            SocialLinksJson = "[]",
            DefaultSeoTitle = "HomeNet (homenet.ae) | Dubai Real Estate",
            DefaultSeoDescription = "Browse verified Dubai luxury villas, apartments, houses, and DIFC commercial offices in AED on HomeNet.",
        };

        db.Sites.Add(site);

        var order = 0;

        db.SitePages.Add(new SitePage
        {
            SiteId = site.Id,
            Slug = "home",
            Title = "Find your next residence across the Gulf & beyond.",
            Kicker = "HomeNet · homenet.ae · Real Estate by Arabic Diraco",
            Summary = "Verified luxury villas, apartments, townhouses, and commercial spaces curated with Arabic Diraco advisors.",
            SeoTitle = site.DefaultSeoTitle,
            SeoDescription = site.DefaultSeoDescription,
            IsPublished = true,
            SortOrder = order++,
            SectionsJson = Serialize(new object[]
            {
                new
                {
                    type = "hero",
                    buttonLabel = "List a property",
                    buttonHref = "/submit",
                    linkLabel = "Meet advisors",
                    linkHref = "/agents"
                },
                new
                {
                    type = "cards",
                    heading = "Why HomeNet",
                    intro = "Direct access to verified residential and commercial listings managed inside Arabic Diraco.",
                    items = new[]
                    {
                        new { title = "Verified listings", text = "Every Dubai property is reviewed by our editorial and real estate desk before publishing.", icon = "shield" },
                        new { title = "Private advisory", text = "Connect directly with RERA-licensed advisors across Palm Jumeirah, Downtown Dubai, DIFC, and Dubai Hills.", icon = "users" },
                        new { title = "Seamless handoff", text = "Schedule Dubai viewings, calculate AED mortgages, save favorites, and publish listings from one platform.", icon = "building" }
                    }
                },
                new
                {
                    type = "cta",
                    heading = "Have a property to sell or lease?",
                    body = "Publish directly to HomeNet (homenet.ae) and Arabic Diraco to reach qualified buyers and tenants.",
                    buttonLabel = "+ List a property",
                    buttonHref = "/submit",
                    linkLabel = "Contact HomeNet desk",
                    linkHref = "/contact"
                }
            })
        });

        db.SitePages.Add(new SitePage
        {
            SiteId = site.Id,
            Slug = "about",
            Title = "About HomeNet",
            Kicker = "Real Estate by Arabic Diraco",
            Summary = "HomeNet connects buyers, investors, and tenants with verified residential and commercial real estate across key regional and global cities.",
            IsPublished = true,
            SortOrder = order++,
            SectionsJson = Serialize(new object[]
            {
                new
                {
                    type = "text",
                    heading = "Our platform",
                    body = "HomeNet (homenet.ae) is part of the Arabic Diraco ecosystem. Every page, advisory profile, and property listing is managed through the Arabic Diraco Admin CMS.\n\nWhether you are searching for a waterfront villa in Dubai, a corporate floor in DIFC, or a family residence in Riyadh or London, HomeNet brings verified inventory and trusted advisors together in one place."
                },
                new
                {
                    type = "cards",
                    heading = "Core services",
                    items = new[]
                    {
                        new { title = "Residential sales", text = "Villas, penthouses, townhouses, and apartments across prime communities.", icon = "home" },
                        new { title = "Long-term leasing", text = "Turnkey executive residences and commercial spaces with transparent terms.", icon = "key" },
                        new { title = "Owner listing desk", text = "Fast onboarding for property owners and agencies managed in Arabic Diraco Admin.", icon = "layers" }
                    }
                },
                new
                {
                    type = "cta",
                    heading = "Explore active listings",
                    body = "Browse all verified properties currently available on HomeNet.",
                    buttonLabel = "Browse properties",
                    buttonHref = "/",
                    linkLabel = "Contact us",
                    linkHref = "/contact"
                }
            })
        });

        db.SitePages.Add(new SitePage
        {
            SiteId = site.Id,
            Slug = "contact",
            Title = "Contact HomeNet",
            Kicker = "Private Real Estate Desk",
            Summary = "Speak with a HomeNet advisor for private viewings, corporate leasing, or listing your property on homenet.ae.",
            IsPublished = true,
            SortOrder = order++,
            SectionsJson = Serialize(new object[]
            {
                new
                {
                    type = "contacts",
                    heading = "How can we help?",
                    items = new[]
                    {
                        new { title = "Acquisitions & viewings", text = "Arrange private tours and receive floor plans for any active listing.", email = "desk@homenet.ae", phone = "+971 4 500 8800", icon = "mail" },
                        new { title = "List your property", text = "Partner with HomeNet advisors to market your residence or commercial asset.", email = "listings@homenet.ae", phone = "+971 4 500 8800", icon = "building" }
                    }
                },
                new
                {
                    type = "contactDetails",
                    heading = "Office details"
                }
            })
        });

        await db.SaveChangesAsync(ct);
    }

    private static string Serialize(object value) => JsonSerializer.Serialize(value, Json);
}
