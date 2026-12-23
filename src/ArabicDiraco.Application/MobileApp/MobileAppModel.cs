using System.Text.RegularExpressions;

namespace ArabicDiraco.Application.MobileApp;

/// <summary>
/// Everything an administrator can change in the iPhone app without a new version. Installed apps read this document,
/// so never rename or remove a field: only add.
/// </summary>
public sealed class MobileAppDocument
{
    /// <summary>The tab bar, in order. The keys are fixed (<see cref="MobileAppRules.TabKeys"/>).</summary>
    public List<MobileAppItem> Tabs { get; set; } = new();
    /// <summary>The news sections above the stories, in order. The first, <c>all</c>, is always there.</summary>
    public List<MobileAppItem> Sections { get; set; } = new();
    /// <summary>Tiles of the More tab, in order. They open a page.</summary>
    public List<MobileAppTile> Tiles { get; set; } = new();
    public MobileAppFeatures Features { get; set; } = new();
    /// <summary>Slug of one of our own stories to keep on top of the news, or empty for the newest.</summary>
    public string? TopStorySlug { get; set; }
    public MobileAppNotice Notice { get; set; } = new();
    public MobileAppMaintenance Maintenance { get; set; } = new();
    /// <summary>Buttons and the selected tab, as <c>#rrggbb</c>.</summary>
    public string AccentColor { get; set; } = MobileAppRules.DefaultAccent;
    /// <summary>Apps older than this ask for an update. Empty: never.</summary>
    public string? MinimumVersion { get; set; }
    /// <summary>Where the update button goes: the App Store page.</summary>
    public string? UpdateUrl { get; set; }
    /// <summary>Diraco Pay in the App Store: its screen has one button, which opens this. Empty: "Coming soon".</summary>
    public string? PayAppUrl { get; set; }
}

public sealed class MobileAppItem
{
    public string Key { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public bool Visible { get; set; } = true;
}

public sealed class MobileAppTile
{
    public string Id { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string? Arabic { get; set; }
    /// <summary>A sticker of the Diraco pack.</summary>
    public string Sticker { get; set; } = string.Empty;
    /// <summary>A path of the website (<c>/tv</c>) or an https address.</summary>
    public string Href { get; set; } = string.Empty;
    public bool Visible { get; set; } = true;
    /// <summary>The heading it stands under (<see cref="MobileAppRules.TileGroups"/>). Empty: the app chooses.</summary>
    public string? Group { get; set; }
    /// <summary>A short line under the name.</summary>
    public string? Text { get; set; }
    public string? TextArabic { get; set; }
}

public sealed class MobileAppFeatures
{
    public bool Login { get; set; } = true;
    public bool Radio { get; set; } = true;
    public bool Podcasts { get; set; } = true;
    public bool Stocks { get; set; } = true;
    public bool Crypto { get; set; } = true;
    public bool Stickers { get; set; } = true;
    /// <summary>The crypto wallet. People who already have one keep seeing it.</summary>
    public bool Wallet { get; set; } = true;
    /// <summary>Mix in stories of other publishers. Off: only our own stories.</summary>
    public bool OutsideNews { get; set; } = true;
}

public sealed class MobileAppNotice
{
    public bool Visible { get; set; }
    public string Text { get; set; } = string.Empty;
    public string? Href { get; set; }
}

public sealed class MobileAppMaintenance
{
    /// <summary>On: the whole app shows only the message.</summary>
    public bool On { get; set; }
    public string Message { get; set; } = string.Empty;
}

public sealed record MobileAppUpdateInput(MobileAppDocument? Document, int Revision);

public sealed record MobileAppAdminDto(
    MobileAppDocument Document,
    int Revision,
    bool IsDefault,
    MobileAppDocument DefaultDocument,
    IReadOnlyList<string> Stickers,
    DateTime? UpdatedAtUtc,
    string? UpdatedBy,
    bool CanEdit);

/// <summary>Checks and tidies the app's document.</summary>
public static class MobileAppRules
{
    public const string DefaultAccent = "#121417";
    public const int MaxTiles = 20, MaxLabel = 30, MaxTileText = 60, MaxTabLabel = 12, MaxHref = 500, MaxMessage = 200;

    public static readonly IReadOnlyList<string> TabKeys = new[] { "news", "listen", "markets", "saved", "more" };
    public static readonly IReadOnlyList<string> SectionKeys = new[] { "all", "world", "business", "technology", "science", "culture", "opinion" };
    /// <summary>Headings of the More tab, in the order the app shows them.</summary>
    public static readonly IReadOnlyList<string> TileGroups = new[] { "finance", "entertainment", "reading", "communication", "lifestyle" };
    /// <summary>The names in <c>apps/web/src/lib/stickers.ts</c>; the app has the same drawings.</summary>
    public static readonly IReadOnlyList<string> StickerNames = new[]
    {
        "hello", "yalla", "shukran", "sleepy", "lost", "like", "tamam", "mabrook", "meetings", "oud", "discover", "home", "saved",
        "science", "news", "radio", "podcast", "tv", "books", "creators", "markets", "bank", "technology", "search", "unplugged", "wallet"
    };

    private static readonly Regex IdPattern = new("^[A-Za-z0-9_-]{1,40}$", RegexOptions.Compiled);
    private static readonly Regex SlugPattern = new("^[A-Za-z0-9_-]{1,200}$", RegexOptions.Compiled);
    private static readonly Regex ColorPattern = new("^#[0-9a-f]{6}$", RegexOptions.Compiled);
    private static readonly Regex VersionPattern = new(@"^\d{1,4}(\.\d{1,4}){0,2}$", RegexOptions.Compiled);

    public static MobileAppDocument Default() => new()
    {
        Tabs = TabKeys.Select(k => new MobileAppItem { Key = k, Label = Name(k) }).ToList(),
        Sections = SectionKeys.Select(k => new MobileAppItem { Key = k, Label = Name(k) }).ToList(),
        Tiles = new()
        {
            T("tv", "TV", "تلفزيون", "tv", "/tv", "entertainment", "Watch Diraco TV", "شاهد تلفزيون درعكو"),
            T("books", "Books", "كتب", "books", "/books", "reading", "Books to read online", "كتب للقراءة"),
            T("audio", "Audio", "صوتيات", "oud", "/audio", "entertainment", "Music and recordings", "موسيقى وتسجيلات"),
            T("messages", "Messages", "رسائل", "hello", "/messages", "communication", "Chat with other members", "تحدّث مع الأعضاء"),
            T("banking", "Diraco Pay", "درعكو باي", "bank", "/Banking", "finance", "Accounts, cards and transfers", "حسابات وبطاقات وتحويلات"),
            T("homenet", "HomeNet", "هوم نت", "home", "/homenet", "lifestyle", "Homes to buy and rent", "منازل للبيع والإيجار"),
            T("meetings", "Meetings", "لقاءات", "meetings", "/meetings", "lifestyle", "Events in and around Dubai", "فعاليات في دبي وحولها"),
            T("creators", "Creators", "صنّاع المحتوى", "creators", "/creators", "communication", "The people who make Diraco", "من يصنعون درعكو"),
        }
    };

    private static string Name(string key) => char.ToUpperInvariant(key[0]) + key[1..];
    private static MobileAppTile T(string id, string label, string arabic, string sticker, string href, string group, string text, string textArabic) =>
        new() { Id = id, Label = label, Arabic = arabic, Sticker = sticker, Href = href, Group = group, Text = text, TextArabic = textArabic };

    /// <summary>A tidied copy and the problems found, keyed by field path (<c>tiles[2].href</c>).</summary>
    public static (MobileAppDocument Document, Dictionary<string, string> Errors) Normalize(MobileAppDocument input)
    {
        var errors = new Dictionary<string, string>();
        var features = input.Features ?? new();
        var doc = new MobileAppDocument
        {
            Tabs = Items(input.Tabs, TabKeys, MaxTabLabel, "tabs", errors),
            Sections = Items(input.Sections, SectionKeys, MaxLabel, "sections", errors),
            Features = features,
            TopStorySlug = Blank(input.TopStorySlug),
            MinimumVersion = Blank(input.MinimumVersion),
            UpdateUrl = Blank(input.UpdateUrl),
            PayAppUrl = Blank(input.PayAppUrl),
            AccentColor = (Blank(input.AccentColor) ?? DefaultAccent).ToLowerInvariant(),
            Notice = new() { Visible = input.Notice?.Visible ?? false, Text = input.Notice?.Text?.Trim() ?? "", Href = Blank(input.Notice?.Href) },
            Maintenance = new() { On = input.Maintenance?.On ?? false, Message = input.Maintenance?.Message?.Trim() ?? "" }
        };

        if (doc.Tabs.All(t => !t.Visible)) errors["tabs"] = "Show at least one tab.";
        // "All" is where the app starts.
        var all = doc.Sections.First(s => s.Key == "all");
        doc.Sections.Remove(all);
        doc.Sections.Insert(0, all);
        all.Visible = true;

        var tiles = input.Tiles ?? new();
        if (tiles.Count > MaxTiles) errors["tiles"] = $"At most {MaxTiles} tiles.";
        var ids = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < Math.Min(tiles.Count, MaxTiles); i++)
        {
            var src = tiles[i] ?? new();
            var path = $"tiles[{i}]";
            var id = src.Id?.Trim() ?? "";
            if (!IdPattern.IsMatch(id) || !ids.Add(id))
            {
                id = Guid.NewGuid().ToString("N")[..10];
                ids.Add(id);
            }
            var tile = new MobileAppTile
            {
                Id = id, Label = src.Label?.Trim() ?? "", Arabic = Blank(src.Arabic), Sticker = src.Sticker?.Trim() ?? "",
                Href = src.Href?.Trim() ?? "", Visible = src.Visible,
                Group = Blank(src.Group), Text = Blank(src.Text), TextArabic = Blank(src.TextArabic)
            };
            Label(tile.Label, MaxLabel, $"{path}.label", errors);
            if (tile.Arabic?.Length > MaxLabel) errors[$"{path}.arabic"] = $"At most {MaxLabel} characters.";
            if (tile.Group is not null && !TileGroups.Contains(tile.Group)) errors[$"{path}.group"] = "Choose a heading.";
            if (tile.Text?.Length > MaxTileText) errors[$"{path}.text"] = $"At most {MaxTileText} characters.";
            if (tile.TextArabic?.Length > MaxTileText) errors[$"{path}.textArabic"] = $"At most {MaxTileText} characters.";
            if (!StickerNames.Contains(tile.Sticker)) errors[$"{path}.sticker"] = "Choose a sticker.";
            if (!IsAddress(tile.Href)) errors[$"{path}.href"] = AddressHelp;
            doc.Tiles.Add(tile);
        }

        if (doc.TopStorySlug is not null && !SlugPattern.IsMatch(doc.TopStorySlug))
            errors["topStorySlug"] = "Use the last part of the story's address, such as dubai-metro-blue-line.";
        if (!ColorPattern.IsMatch(doc.AccentColor)) errors["accentColor"] = "Use a colour such as #121417.";
        else if (ContrastWithWhite(doc.AccentColor) < 4.5) errors["accentColor"] = "This colour is too light: white text on it can't be read.";
        if (doc.MinimumVersion is not null && !VersionPattern.IsMatch(doc.MinimumVersion)) errors["minimumVersion"] = "Use a version such as 1.2.";
        if (doc.UpdateUrl is not null && !IsAppStore(doc.UpdateUrl)) errors["updateUrl"] = AppStoreHelp;
        if (doc.PayAppUrl is not null && !IsAppStore(doc.PayAppUrl)) errors["payAppUrl"] = AppStoreHelp;
        if (doc.MinimumVersion is not null && doc.UpdateUrl is null) errors["updateUrl"] = "Enter the App Store address, or people can't update.";
        Message(doc.Notice.Text, doc.Notice.Visible, "notice.text", errors);
        if (doc.Notice.Href is not null && !IsAddress(doc.Notice.Href)) errors["notice.href"] = AddressHelp;
        Message(doc.Maintenance.Message, doc.Maintenance.On, "maintenance.message", errors);
        return (doc, errors);
    }

    private const string AddressHelp = "Use a page such as /tv, or an address starting with https://.";

    private const string AppStoreHelp = "Use the app's App Store address, starting with https://apps.apple.com/.";

    /// <summary>The known keys in the given order; missing ones are added at the end, hidden, so nothing appears by surprise.</summary>
    private static List<MobileAppItem> Items(List<MobileAppItem>? input, IReadOnlyList<string> keys, int max, string path, Dictionary<string, string> errors)
    {
        var result = new List<MobileAppItem>();
        var source = input ?? new();
        for (var i = 0; i < source.Count; i++)
        {
            var key = source[i]?.Key?.Trim() ?? "";
            if (!keys.Contains(key) || result.Any(r => r.Key == key)) continue;
            var label = source[i].Label?.Trim() ?? "";
            Label(label, max, $"{path}[{i}].label", errors);
            result.Add(new MobileAppItem { Key = key, Label = label, Visible = source[i].Visible });
        }
        result.AddRange(keys.Where(k => result.All(r => r.Key != k)).Select(k => new MobileAppItem { Key = k, Label = Name(k), Visible = false }).ToList());
        return result;
    }

    private static void Label(string value, int max, string path, Dictionary<string, string> errors)
    {
        if (value.Length == 0) errors[path] = "Enter a name.";
        else if (value.Length > max) errors[path] = $"At most {max} characters.";
    }

    private static void Message(string value, bool on, string path, Dictionary<string, string> errors)
    {
        if (on && value.Length == 0) errors[path] = "Enter a message.";
        else if (value.Length > MaxMessage) errors[path] = $"At most {MaxMessage} characters.";
    }

    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static bool IsAddress(string value)
    {
        if (value.Length is 0 or > MaxHref || value.Any(c => char.IsControl(c) || char.IsWhiteSpace(c))) return false;
        return value.StartsWith('/') ? !value.StartsWith("//") && !value.Contains('\\') : IsHttps(value);
    }

    private static bool IsHttps(string value) =>
        value.Length <= MaxHref && Uri.TryCreate(value, UriKind.Absolute, out var uri) && uri.Scheme == "https" && uri.Host.Length > 0 && uri.UserInfo.Length == 0;

    private static bool IsAppStore(string value) => IsHttps(value) && new Uri(value).Host == "apps.apple.com";

    private static double ContrastWithWhite(string hex)
    {
        double Channel(int at)
        {
            var v = Convert.ToInt32(hex.Substring(at, 2), 16) / 255.0;
            return v <= 0.03928 ? v / 12.92 : Math.Pow((v + 0.055) / 1.055, 2.4);
        }
        return 1.05 / (0.2126 * Channel(1) + 0.7152 * Channel(3) + 0.0722 * Channel(5) + 0.05);
    }
}
