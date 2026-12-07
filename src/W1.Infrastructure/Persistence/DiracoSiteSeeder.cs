using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using W1.Domain.Entities;

namespace W1.Infrastructure.Persistence;

/// <summary>
/// Creates the starting content of the DIRACO corporate website the first time the API starts
/// against a database without it. Everything here is editable in the CMS afterwards.
/// The starting content only describes what DIRACO is (a holding group with holding, investment
/// and insurance interests). It deliberately contains no portfolio companies, subsidiaries,
/// people, licences, locations or financial figures: those are added by editors in the CMS.
/// </summary>
public static class DiracoSiteSeeder
{
    public const string SiteKey = "diraco";

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull,
    };

    public static async Task SeedAsync(W1DbContext db, CancellationToken ct = default)
    {
        if (await db.Sites.IgnoreQueryFilters().AnyAsync(s => s.Key == SiteKey, ct))
        {
            await AddArabicAsync(db, ct);
            return;
        }

        var site = new Site
        {
            Key = SiteKey,
            Name = "DIRACO",
            Tagline = "International holding and investment group",
            FooterText = "DIRACO is an international holding and investment group with interests in corporate ownership, investments and insurance.",
            LegalNotice = "Insurance products and services are provided only by group companies that hold the required authorisation in the jurisdictions where they operate. DIRACO as the holding company does not itself provide insurance products.",
            NavigationJson = Serialize(Navigation()),
            FooterLinksJson = Serialize(FooterLinks()),
            SocialLinksJson = "[]",
            DefaultSeoTitle = "DIRACO | International holding and investment group",
            DefaultSeoDescription = "DIRACO is an international holding and investment group with interests in corporate ownership, investments and insurance.",
        };
        var arabic = Arabic();
        site.TranslationsJson = Translation(arabic["site"]);
        db.Sites.Add(site);

        foreach (var page in Pages())
        {
            page.SiteId = site.Id;
            page.TranslationsJson = Translation(arabic["pages"]?[page.Slug]);
            db.SitePages.Add(page);
        }

        foreach (var entry in Divisions())
        {
            entry.SiteId = site.Id;
            entry.TranslationsJson = Translation(arabic["entries"]?[$"{entry.Collection}/{entry.Slug}"]);
            db.SiteEntries.Add(entry);
        }

        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// Adds the Arabic translation to a DIRACO site created before translations existed. Only content that has no
    /// translation yet and still matches the starting content (same title and, for pages, the same blocks) gets it:
    /// anything an editor changed is left for the editor to translate in the CMS.
    /// </summary>
    public static async Task AddArabicAsync(W1DbContext db, CancellationToken ct = default)
    {
        var site = await db.Sites.FirstOrDefaultAsync(s => s.Key == SiteKey, ct);
        if (site is null) return;

        var arabic = Arabic();
        var changed = false;

        if (IsEmpty(site.TranslationsJson) && site.Name == "DIRACO"
            && Labels(site.NavigationJson) == Labels(Serialize(Navigation()))
            && Labels(site.FooterLinksJson) == Labels(Serialize(FooterLinks())))
        {
            site.TranslationsJson = Translation(arabic["site"]);
            changed = true;
        }

        var seededPages = Pages().ToDictionary(p => p.Slug);
        foreach (var page in await db.SitePages.Where(p => p.SiteId == site.Id).ToListAsync(ct))
        {
            if (!IsEmpty(page.TranslationsJson) || !seededPages.TryGetValue(page.Slug, out var seeded)) continue;
            if (page.Title != seeded.Title || BlockTypes(page.SectionsJson) != BlockTypes(seeded.SectionsJson)) continue;
            page.TranslationsJson = Translation(arabic["pages"]?[page.Slug]);
            changed = true;
        }

        var seededEntries = Divisions().ToDictionary(e => $"{e.Collection}/{e.Slug}");
        foreach (var entry in await db.SiteEntries.Where(e => e.SiteId == site.Id).ToListAsync(ct))
        {
            if (!IsEmpty(entry.TranslationsJson) || !seededEntries.TryGetValue($"{entry.Collection}/{entry.Slug}", out var seeded)) continue;
            if (entry.Title != seeded.Title) continue;
            entry.TranslationsJson = Translation(arabic["entries"]?[$"{entry.Collection}/{entry.Slug}"]);
            changed = true;
        }

        if (changed) await db.SaveChangesAsync(ct);
    }

    private static JsonObject Arabic() => (JsonNode.Parse(DiracoSiteArabic.Json) as JsonObject)!;

    private static string Translation(JsonNode? arabic) =>
        arabic is null ? "{}" : new JsonObject { ["ar"] = arabic.DeepClone() }.ToJsonString(Readable);

    /// <summary>Stores Arabic as readable text instead of \u escapes.</summary>
    private static readonly JsonSerializerOptions Readable = new() { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    private static bool IsEmpty(string? json) => string.IsNullOrWhiteSpace(json) || json.Trim() == "{}";

    private static string BlockTypes(string sectionsJson)
    {
        try
        {
            return string.Join(",", (JsonNode.Parse(sectionsJson) as JsonArray ?? new JsonArray()).Select(b => b?["type"]?.GetValue<string>()));
        }
        catch (JsonException)
        {
            return "";
        }
    }

    /// <summary>The link texts in order, to see whether a menu is still the starting one (labels follow by position).</summary>
    private static string Labels(string linksJson)
    {
        try
        {
            return string.Join("|", (JsonNode.Parse(linksJson) as JsonArray ?? new JsonArray()).Select(l => l?["label"]?.GetValue<string>()));
        }
        catch (JsonException)
        {
            return "";
        }
    }

    private static object[] Navigation() => new[]
    {
        Link("About", "/about"),
        Link("Our Businesses", "/businesses"),
        Link("Investments", "/investments"),
        Link("Insurance", "/insurance"),
        Link("Corporate", "/corporate"),
        Link("News", "/news"),
        Link("Contact", "/contact"),
    };

    private static object[] FooterLinks() => new[]
    {
        Link("Governance", "/corporate/governance"),
        Link("Group structure", "/corporate/group-structure"),
        Link("Legal information", "/corporate/legal"),
        Link("Corporate responsibility", "/corporate/responsibility"),
        Link("Contact", "/contact"),
    };

    // ------------------------------------------------------------------ Pages

    private static IEnumerable<SitePage> Pages()
    {
        var order = 0;

        yield return Page("home", "Your World. Your Protection.", order++,
            kicker: "International holding and investment group",
            summary: "DIRACO brings corporate ownership, investments and insurance together in one group, governed with care and managed for the long term.",
            seoTitle: "DIRACO | International holding and investment group",
            sections: new object[]
            {
                Block("hero", imageUrl: "/images/home-hero.jpg"),
                Block("collection", heading: "Our businesses", collection: "divisions", layout: "showcase",
                    intro: "Three areas of activity, each with its own role in the group.",
                    linkLabel: "All businesses", linkHref: "/businesses"),
                Block("text", heading: "DIRACO at a glance",
                    body: "DIRACO is the parent company of an international group. It owns and manages interests in several sectors, sets the group's strategy and oversees how its companies are governed.\n\nThe group is organised around three areas of activity: holding and corporate management, investments, and insurance. Each is managed with its own focus, under one shared standard of governance."),
                Block("split", heading: "Investment philosophy",
                    body: "DIRACO invests with patience. We look for businesses and partnerships that can grow over many years, and we judge every opportunity on its fundamentals, its management and its fit with the group.\n\nCapital is allocated with discipline, risks are weighed carefully, and we prefer lasting ownership over short-term returns.",
                    linkLabel: "Our approach to investing", linkHref: "/investments"),
                Block("text", heading: "Corporate vision",
                    body: "Our vision is a diversified group that creates value across generations: built on sound governance, trusted partnerships and businesses that serve their customers well."),
                Block("collection", heading: "Featured portfolio companies", collection: "portfolio", layout: "cards", featuredOnly: true, limit: 6,
                    linkLabel: "Portfolio overview", linkHref: "/investments"),
                Block("collection", heading: "Global presence", collection: "offices", layout: "list",
                    intro: "DIRACO is set up as an international group, working with companies and partners across borders."),
                Block("collection", heading: "Strategic partnerships", collection: "partners", layout: "cards",
                    intro: "We work with partners who share our long-term view, from co-investors to operating companies.",
                    linkLabel: "Partner with DIRACO", linkHref: "/contact"),
                Block("collection", heading: "Latest corporate updates", collection: "news", layout: "news", limit: 3,
                    linkLabel: "All news", linkHref: "/news"),
                Block("cta", heading: "Get in touch with DIRACO",
                    body: "For corporate, investment or partnership enquiries, contact the DIRACO corporate office.",
                    buttonLabel: "Contact us", buttonHref: "/contact"),
            });

        yield return Page("about", "About DIRACO", order++,
            kicker: "Who we are",
            summary: "An international holding and investment group with a long-term view and professional governance.",
            sections: new object[]
            {
                Block("text", heading: "Corporate profile",
                    body: "DIRACO is an international holding and investment group. As the parent company, it holds interests in businesses across several sectors, sets the group's strategic direction and provides oversight, capital and governance to the companies it owns.\n\nThe group's activities are organised in three areas: holding and corporate management, investments, and insurance."),
                Block("text", heading: "History and background",
                    body: "DIRACO was created to bring ownership, investment and insurance activities together under one parent company, so that each can benefit from shared governance, capital and long-term planning."),
                Block("cards", heading: "Mission and vision", items: new[]
                {
                    Item("Our mission", "To own, build and support businesses responsibly, allocating capital with discipline and governing every company to a high standard.", icon: "compass"),
                    Item("Our vision", "A diversified international group that creates lasting value for its companies, partners and the communities they serve.", icon: "globe"),
                }),
                Block("collection", heading: "Leadership and governance", collection: "leadership", layout: "people",
                    intro: "DIRACO is led by a management team overseen by its board. Governance arrangements are described on the governance page.",
                    emptyText: "Leadership profiles will be published here.",
                    linkLabel: "Governance", linkHref: "/corporate/governance"),
                Block("cards", heading: "Corporate values", items: new[]
                {
                    Item("Long-term thinking", "We make decisions for the years ahead, not the next quarter.", icon: "clock"),
                    Item("Integrity", "We act honestly and transparently with partners, regulators and each other.", icon: "shield"),
                    Item("Prudence", "We weigh risk carefully and protect the capital entrusted to us.", icon: "scale"),
                    Item("Partnership", "We build relationships that last and create value for both sides.", icon: "handshake"),
                    Item("Accountability", "We take responsibility for our decisions and their consequences.", icon: "check"),
                }),
                Block("collection", heading: "Group structure", collection: "divisions", layout: "cards",
                    intro: "DIRACO is the parent company. Its interests are organised in three businesses.",
                    linkLabel: "View the group structure", linkHref: "/corporate/group-structure"),
            });

        yield return Page("businesses", "Our Businesses", order++,
            kicker: "The group",
            summary: "DIRACO's activities are organised in three businesses, each with its own focus and management.",
            sections: new object[]
            {
                Block("collection", heading: "Three businesses, one group", collection: "divisions", layout: "rows",
                    intro: "Holding and corporate management, investments and insurance are managed separately, under the governance of the parent company."),
                Block("notice", heading: "Regulated activities",
                    body: "Insurance activities are carried out only by group companies that hold the required authorisation. They are kept separate from the holding company's own activities."),
            });

        yield return Page("investments", "Investments", order++,
            kicker: "DIRACO Investments",
            summary: "Patient, disciplined investment in businesses and partnerships with long-term potential.",
            sections: new object[]
            {
                Block("text", heading: "Investment philosophy",
                    body: "We invest for the long term. Every opportunity is judged on its fundamentals, the quality of its management, its risks and its fit with the group.\n\nWe prefer clear, well-governed businesses, and we support the companies we invest in with capital, governance and access to the group's network."),
                Block("collection", heading: "Portfolio overview", collection: "portfolio", layout: "cards",
                    emptyText: "Portfolio companies will be presented here once they are announced."),
                Block("text", heading: "Strategic investments",
                    body: "Strategic investments are made where a business strengthens the group as a whole: by adding capabilities, opening markets or complementing existing activities."),
                Block("text", heading: "Acquisitions",
                    body: "DIRACO considers acquisitions of businesses that fit its long-term strategy. Each acquisition is assessed carefully and integrated into the group's governance framework."),
                Block("cta", heading: "Partnership opportunities",
                    body: "We welcome contact from companies, founders and co-investors who are looking for a long-term partner.",
                    buttonLabel: "Make an investment enquiry", buttonHref: "/contact"),
            });

        yield return Page("insurance", "Insurance", order++,
            kicker: "DIRACO Insurance",
            summary: "Insurance, risk management and protection solutions, provided by authorised group companies.",
            sections: new object[]
            {
                Block("notice", heading: "Licensed operations and holding activities",
                    body: "DIRACO is the holding company of the group. Insurance products and services are provided only by group companies that hold the required authorisation in the jurisdictions where they operate."),
                Block("text", heading: "Insurance business overview",
                    body: "Through its insurance business, DIRACO holds interests in insurance-related activities: insurance companies, risk management and protection solutions. The holding company sets strategy and oversight; the authorised companies serve their customers."),
                Block("collection", heading: "Insurance subsidiaries", collection: "subsidiaries", filter: "Insurance", layout: "rows",
                    emptyText: "Authorised insurance companies of the group will be listed here, with their licence details."),
                Block("text", heading: "Risk and protection solutions",
                    body: "The group's insurance activities focus on helping individuals and businesses understand, manage and protect themselves against risk."),
                Block("text", heading: "Corporate insurance activities",
                    body: "For businesses, insurance-related activities can include cover for corporate risks and support with risk management, provided by the authorised group companies."),
            });

        yield return Page("corporate", "Corporate", order++,
            kicker: "Corporate information",
            summary: "Governance, group structure, legal information, corporate responsibility and announcements.",
            sections: new object[]
            {
                Block("cards", items: new[]
                {
                    Item("Governance", "How DIRACO is directed and controlled.", href: "/corporate/governance", icon: "scale"),
                    Item("Group structure", "The parent company and its businesses.", href: "/corporate/group-structure", icon: "building"),
                    Item("Legal information", "Legal notice and regulatory information.", href: "/corporate/legal", icon: "document"),
                    Item("Corporate responsibility", "Our commitments as a responsible group.", href: "/corporate/responsibility", icon: "leaf"),
                    Item("News and announcements", "Corporate updates from DIRACO.", href: "/news", icon: "news"),
                }),
            });

        yield return Page("corporate/governance", "Governance", order++,
            kicker: "Corporate", backHref: "/corporate", backLabel: "Back to Corporate",
            summary: "How DIRACO is directed, controlled and held accountable.",
            sections: new object[]
            {
                Block("text", heading: "Governance principles",
                    body: "DIRACO is governed by clear principles: a clear division of responsibilities, independent oversight, careful risk management and transparent reporting.\n\nThe parent company sets the governance framework for the group. Each business applies it in a way that suits its activities and, where applicable, the requirements of its regulators."),
                Block("collection", heading: "Leadership", collection: "leadership", layout: "people",
                    emptyText: "Leadership profiles will be published here."),
                Block("text", heading: "Risk management and control",
                    body: "Risks are identified, assessed and monitored across the group. Regulated companies maintain the controls required by their supervisory authorities."),
            });

        yield return Page("corporate/group-structure", "Group structure", order++,
            kicker: "Corporate", backHref: "/corporate", backLabel: "Back to Corporate",
            summary: "DIRACO is the parent company. Its interests are organised in three businesses.",
            sections: new object[]
            {
                Block("collection", heading: "Businesses", collection: "divisions", layout: "rows"),
                Block("collection", heading: "Subsidiaries", collection: "subsidiaries", layout: "rows",
                    emptyText: "Group companies will be listed here."),
            });

        yield return Page("corporate/legal", "Legal information", order++,
            kicker: "Corporate", backHref: "/corporate", backLabel: "Back to Corporate",
            summary: "Legal notice and regulatory information for the DIRACO group.",
            sections: new object[]
            {
                Block("contactDetails", heading: "Company details",
                    emptyText: "Company details will be published here."),
                Block("notice", heading: "Regulatory information",
                    body: "Insurance products and services are provided only by group companies that hold the required authorisation in the jurisdictions where they operate. DIRACO as the holding company does not itself provide insurance products."),
                Block("text", heading: "Use of this website",
                    body: "The information on this website is provided for general information about the DIRACO group. It is not an offer or solicitation to buy or sell any investment or insurance product."),
            });

        yield return Page("corporate/responsibility", "Corporate responsibility", order++,
            kicker: "Corporate", backHref: "/corporate", backLabel: "Back to Corporate",
            summary: "Our commitments as a responsible, long-term group.",
            sections: new object[]
            {
                Block("text", heading: "Our approach",
                    body: "As a long-term owner, DIRACO considers the effect of its decisions on employees, customers, partners and society. We expect the companies in the group to act responsibly and to comply with the laws and standards that apply to them."),
                Block("cards", heading: "Commitments", items: new[]
                {
                    Item("Responsible ownership", "Governing our companies with care and integrity.", icon: "shield"),
                    Item("Fair business conduct", "Honest dealings with customers, partners and authorities.", icon: "handshake"),
                    Item("Long-term value", "Decisions that hold up over years, not months.", icon: "clock"),
                }),
            });

        yield return Page("news", "News and announcements", order++,
            kicker: "Corporate",
            summary: "Corporate updates and announcements from DIRACO.",
            sections: new object[]
            {
                Block("collection", collection: "news", layout: "news",
                    emptyText: "There are no announcements yet."),
            });

        yield return Page("contact", "Contact", order++,
            kicker: "Get in touch",
            summary: "Contact the DIRACO corporate office for corporate, investment or partnership enquiries.",
            sections: new object[]
            {
                Block("contacts", heading: "Enquiries", items: new[]
                {
                    Item("Corporate enquiries", "Questions about the group, its governance or corporate matters.", icon: "building"),
                    Item("Investment enquiries", "Investment proposals, acquisitions and co-investment.", icon: "chart"),
                    Item("Partnership enquiries", "Strategic partnerships and business development.", icon: "handshake"),
                }),
                Block("contactDetails", heading: "General contact information",
                    emptyText: "Contact details will be published here."),
            });
    }

    // ------------------------------------------------------------------ Business divisions

    private static IEnumerable<SiteEntry> Divisions()
    {
        yield return Entry("holdings", "DIRACO Holdings", 0,
            kicker: "Holding & corporate management",
            summary: "Group ownership, subsidiaries, corporate structure and strategic management.",
            body: "DIRACO Holdings is the parent company of the group. It owns the group's interests, sets its strategy and provides the governance and oversight under which every business operates.\n\nActivities\n- Ownership of the group's companies and interests\n- Corporate structure and management of subsidiaries\n- Group strategy and capital allocation\n- Governance, risk oversight and reporting",
            link: null);

        yield return Entry("investments", "DIRACO Investments", 1,
            kicker: "Investments",
            summary: "Investment activities, portfolio companies, acquisitions, strategic partnerships and capital allocation.",
            body: "DIRACO Investments manages the group's investment activities. It looks for businesses and partnerships with long-term potential and supports them with capital and governance.\n\nActivities\n- Investments in businesses with long-term potential\n- Management of portfolio companies\n- Business acquisitions\n- Strategic partnerships and co-investment",
            link: "/investments");

        yield return Entry("insurance", "DIRACO Insurance", 2,
            kicker: "Insurance",
            summary: "Insurance-related activities, insurance companies, risk management and protection solutions.",
            body: "DIRACO Insurance brings together the group's insurance-related interests. Insurance products and services are provided only by group companies that hold the required authorisation; the holding company sets strategy and oversight.\n\nActivities\n- Interests in insurance companies\n- Risk management and protection solutions\n- Corporate insurance activities",
            link: "/insurance");
    }

    // ------------------------------------------------------------------ Helpers

    private static SitePage Page(string slug, string title, int order, string? kicker = null, string? summary = null,
        string? backHref = null, string? backLabel = null, string? seoTitle = null, object[]? sections = null) => new()
    {
        Slug = slug,
        Title = title,
        Kicker = kicker,
        Summary = summary,
        BackHref = backHref,
        BackLabel = backLabel,
        SeoTitle = seoTitle,
        SeoDescription = summary,
        SectionsJson = Serialize(sections ?? Array.Empty<object>()),
        IsPublished = true,
        SortOrder = order,
    };

    private static SiteEntry Entry(string slug, string title, int order, string kicker, string summary, string body, string? link) => new()
    {
        Collection = "divisions",
        Slug = slug,
        Title = title,
        Kicker = kicker,
        Summary = summary,
        Body = body,
        Link = link,
        SeoDescription = summary,
        IsPublished = true,
        IsFeatured = true,
        SortOrder = order,
        PublishedAtUtc = DateTime.UtcNow,
    };

    private static object Link(string label, string href) => new { label, href };

    private static object Item(string title, string text, string? href = null, string? icon = null) =>
        new { title, text, href, icon };

    private static Dictionary<string, object?> Block(
        string type,
        string? heading = null,
        string? intro = null,
        string? body = null,
        string? collection = null,
        string? layout = null,
        string? filter = null,
        bool featuredOnly = false,
        int limit = 0,
        string? emptyText = null,
        string? buttonLabel = null,
        string? buttonHref = null,
        string? linkLabel = null,
        string? linkHref = null,
        object[]? items = null,
        string? imageUrl = null)
    {
        var block = new Dictionary<string, object?> { ["type"] = type };
        void Set(string key, object? value)
        {
            if (value is null) return;
            if (value is string s && s.Length == 0) return;
            block[key] = value;
        }
        Set("heading", heading);
        Set("intro", intro);
        Set("imageUrl", imageUrl);
        Set("body", body);
        Set("collection", collection);
        Set("layout", layout);
        Set("filter", filter);
        if (featuredOnly) block["featuredOnly"] = true;
        if (limit > 0) block["limit"] = limit;
        Set("emptyText", emptyText);
        Set("buttonLabel", buttonLabel);
        Set("buttonHref", buttonHref);
        Set("linkLabel", linkLabel);
        Set("linkHref", linkHref);
        Set("items", items);
        return block;
    }

    private static string Serialize(object value) => JsonSerializer.Serialize(value, Json);
}
