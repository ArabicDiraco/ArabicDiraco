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
            FooterText = "HomeNet (homenet.ae) is the real estate site of Arabic Diraco for Dubai.",
            LegalNotice = "Prices and availability can change. Always check the details of a home, the title deed and the costs before you sign or pay.",
            ContactEmail = "desk@homenet.ae",
            // The phone number and the street are filled in under Admin > Websites once they exist.
            Address = "Dubai, United Arab Emirates",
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
                new { label = "Advisors", href = "/agents" },
                new { label = "List a Property", href = "/submit" },
                new { label = "Contact", href = "/contact" },
            }),
            SocialLinksJson = "[]",
            DefaultSeoTitle = "HomeNet (homenet.ae) | Dubai Real Estate",
            DefaultSeoDescription = "Villas, apartments, houses and offices for sale and for rent in Dubai, with prices in AED. HomeNet checks every home.",
        };

        db.Sites.Add(site);

        var order = 0;

        db.SitePages.Add(new SitePage
        {
            SiteId = site.Id,
            Slug = "home",
            Title = "Find your home in Dubai",
            Kicker = "HomeNet · homenet.ae · Real Estate by Arabic Diraco",
            Summary = "Villas, apartments, houses and offices for sale and for rent in Dubai, from owners and advisors.",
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
                    intro = "Homes and offices in Dubai, checked before they go online.",
                    items = new[]
                    {
                        new { title = "Checked homes", text = "HomeNet checks every home and its permit number before it goes online.", icon = "shield" },
                        new { title = "Direct contact", text = "Chat with the owner or the advisor of a home, or ask for a viewing.", icon = "users" },
                        new { title = "Everything in one place", text = "Save homes, calculate a mortgage in AED, see what homes really sold for, and place your own home.", icon = "building" }
                    }
                },
                new
                {
                    type = "cta",
                    heading = "Do you want to sell or rent out your home?",
                    body = "Place it on HomeNet as an owner or as an agent. It goes online after our check.",
                    buttonLabel = "List a property",
                    buttonHref = "/submit",
                    linkLabel = "Contact HomeNet",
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
            Summary = "HomeNet is the real estate site of Arabic Diraco for Dubai: homes and offices for sale and for rent, from owners and advisors.",
            IsPublished = true,
            SortOrder = order++,
            SectionsJson = Serialize(new object[]
            {
                new
                {
                    type = "text",
                    heading = "Our platform",
                    body = "HomeNet (homenet.ae) is part of Arabic Diraco. It brings together people who offer a home in Dubai and people who look for one.\n\nHomeNet is not a party to the sale or the rent. You agree on the price and the contract with the owner or the advisor, and payments do not go through HomeNet."
                },
                new
                {
                    type = "cards",
                    heading = "What you can do here",
                    items = new[]
                    {
                        new { title = "Find a home", text = "Look for homes and offices to buy or to rent, save the ones you like, and chat with the owner or the advisor.", icon = "home" },
                        new { title = "Know the market", text = "See what homes in Dubai really sold and rented for, per area, from the open records of the Dubai Land Department.", icon = "key" },
                        new { title = "Place your home", text = "Sell or rent out your own home, or list homes as an agent. HomeNet checks every home before it goes online.", icon = "layers" }
                    }
                },
                new
                {
                    type = "cta",
                    heading = "See the homes",
                    body = "Look at everything that is for sale and for rent now.",
                    buttonLabel = "Search homes",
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
            Kicker = "HomeNet desk",
            Summary = "Ask us about a home, a viewing, or placing your own home.",
            IsPublished = true,
            SortOrder = order++,
            // The site itself puts a form and the address of the desk on this page.
            SectionsJson = "[]"
        });

        await db.SaveChangesAsync(ct);
    }

    private static string Serialize(object value) => JsonSerializer.Serialize(value, Json);
}
