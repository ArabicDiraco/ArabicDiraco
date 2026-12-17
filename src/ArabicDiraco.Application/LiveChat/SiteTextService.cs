using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.LiveChat;

/// <summary>
/// Interface texts and languages of a website that keeps its own text catalogue (Diraco Pay: <c>diraco-pay</c>).
/// The website registers its sections, fields and default texts; editors override texts per language, add languages,
/// switch them on or off and choose the default in the admin. The website reads the snapshot and fills in its own
/// defaults. Same rules as the Diraco Pay website had when it kept this in a JSON file.
/// </summary>
public sealed partial class SiteTextService
{
    public const int MaxTextLength = 2000;
    private readonly IApplicationDbContext _db;

    public SiteTextService(IApplicationDbContext db) => _db = db;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static readonly SiteTextLanguageDto[] FallbackLanguages =
    {
        new("en", "English", "English", "ltr", true),
        new("ar", "Arabic", "العربية", "rtl", true),
    };

    public static bool IsValidSiteKey(string? key) => key is not null && SiteKeyPattern().IsMatch(key);

    public async Task<SiteTextSnapshotDto> SnapshotAsync(string siteKey, CancellationToken ct)
    {
        var row = await _db.SiteTextSettings.AsNoTracking().FirstOrDefaultAsync(s => s.SiteKey == siteKey, ct);
        return row is null ? new SiteTextSnapshotDto(siteKey, "en", FallbackLanguages, new(), null, null) : ToSnapshot(row);
    }

    public async Task<SiteTextAdminDto> AdminAsync(string siteKey, CancellationToken ct)
    {
        var row = await _db.SiteTextSettings.AsNoTracking().FirstOrDefaultAsync(s => s.SiteKey == siteKey, ct);
        var snapshot = row is null ? new SiteTextSnapshotDto(siteKey, "en", FallbackLanguages, new(), null, null) : ToSnapshot(row);
        return new SiteTextAdminDto(snapshot, row is null ? null : Catalogue(row), row?.CatalogueAtUtc);
    }

    /// <summary>The website tells which fields it has and their default texts (called by the website at start-up).</summary>
    public async Task<SiteTextSnapshotDto> RegisterCatalogueAsync(string siteKey, SiteTextCatalogueDto? catalogue, CancellationToken ct)
    {
        if (catalogue?.Fields is not { Count: > 0 }) throw new SiteTextException(400, "INVALID_CATALOGUE", "Send at least one text field.");
        if (catalogue.Fields.Count > 5000) throw new SiteTextException(400, "INVALID_CATALOGUE", "Too many text fields.");
        var row = await _db.SiteTextSettings.FirstOrDefaultAsync(s => s.SiteKey == siteKey, ct);
        if (row is null)
        {
            var languages = (catalogue.Languages is { Count: > 0 } ? catalogue.Languages : FallbackLanguages.ToList())
                .Select(l => l with { Code = CleanCode(l.Code), Dir = l.Dir == "rtl" ? "rtl" : "ltr" }).Where(l => l.Code.Length >= 2).ToList();
            row = new SiteTextSettings
            {
                SiteKey = siteKey,
                DefaultLanguage = languages.FirstOrDefault()?.Code ?? "en",
                LanguagesJson = JsonSerializer.Serialize(languages, Json),
            };
            _db.SiteTextSettings.Add(row);
        }
        row.CatalogueJson = JsonSerializer.Serialize(catalogue with { Languages = null }, Json);
        row.CatalogueAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        return ToSnapshot(row);
    }

    public Task<SiteTextSnapshotDto> UpdateTranslationsAsync(string siteKey, string lang, Dictionary<string, JsonElement>? entries, string actor, CancellationToken ct) =>
        ChangeAsync(siteKey, actor, ct, (state, catalogue) =>
        {
            var code = CleanCode(lang);
            if (!state.Languages.Any(l => l.Code == code)) throw new SiteTextException(404, "LANGUAGE_NOT_FOUND", $"Language \"{lang}\" does not exist.");
            var valid = catalogue.Fields!.Select(f => f.Key).ToHashSet();
            var defaults = catalogue.Defaults?.GetValueOrDefault(code) ?? new Dictionary<string, string>();
            var bucket = state.Overrides.TryGetValue(code, out var b) ? b : state.Overrides[code] = new Dictionary<string, string>();
            foreach (var (key, raw) in entries ?? new())
            {
                if (!valid.Contains(key) || raw.ValueKind != JsonValueKind.String) continue;
                var text = (raw.GetString() ?? string.Empty).Trim();
                if (text.Length > MaxTextLength) text = text[..MaxTextLength];
                if (text.Length == 0 || defaults.GetValueOrDefault(key) == text) bucket.Remove(key);
                else bucket[key] = text;
            }
            if (bucket.Count == 0) state.Overrides.Remove(code);
        });

    public Task<SiteTextSnapshotDto> ResetSectionAsync(string siteKey, string lang, string section, string actor, CancellationToken ct) =>
        ChangeAsync(siteKey, actor, ct, (state, catalogue) =>
        {
            var code = CleanCode(lang);
            if (!state.Overrides.TryGetValue(code, out var bucket)) return;
            foreach (var f in catalogue.Fields!.Where(f => f.Section == section)) bucket.Remove(f.Key);
            if (bucket.Count == 0) state.Overrides.Remove(code);
        });

    public Task<SiteTextSnapshotDto> AddLanguageAsync(string siteKey, string? code, string? name, string? nativeName, string? dir, string actor, CancellationToken ct) =>
        ChangeAsync(siteKey, actor, ct, (state, _) =>
        {
            var c = CleanCode(code ?? string.Empty);
            if (c.Length < 2) throw new SiteTextException(400, "INVALID_CODE", "Language code must be at least 2 letters (e.g. nl, fr, de).");
            if (state.Languages.Any(l => l.Code == c)) throw new SiteTextException(409, "LANGUAGE_EXISTS", $"Language \"{c}\" already exists.");
            var n = Cut((name ?? string.Empty).Trim(), 48);
            if (n.Length == 0) throw new SiteTextException(400, "INVALID_NAME", "Enter a language name.");
            var native = Cut(string.IsNullOrWhiteSpace(nativeName) ? n : nativeName.Trim(), 48);
            state.Languages.Add(new SiteTextLanguageDto(c, n, native, dir == "rtl" ? "rtl" : "ltr", true));
        }, needsCatalogue: false);

    public Task<SiteTextSnapshotDto> ToggleLanguageAsync(string siteKey, string? code, bool enabled, string actor, CancellationToken ct) =>
        ChangeAsync(siteKey, actor, ct, (state, _) =>
        {
            var c = CleanCode(code ?? string.Empty);
            var i = state.Languages.FindIndex(l => l.Code == c);
            if (i < 0) throw new SiteTextException(404, "LANGUAGE_NOT_FOUND", $"Language \"{code}\" does not exist.");
            if (!enabled)
            {
                if (state.DefaultLanguage == c) throw new SiteTextException(400, "DEFAULT_LANGUAGE", "Change the default language before disabling this one.");
                if (!state.Languages.Any(l => l.Enabled && l.Code != c)) throw new SiteTextException(400, "LAST_LANGUAGE", "At least one language must stay enabled.");
            }
            state.Languages[i] = state.Languages[i] with { Enabled = enabled };
        }, needsCatalogue: false);

    public Task<SiteTextSnapshotDto> SetDefaultLanguageAsync(string siteKey, string? code, string actor, CancellationToken ct) =>
        ChangeAsync(siteKey, actor, ct, (state, _) =>
        {
            var c = CleanCode(code ?? string.Empty);
            var i = state.Languages.FindIndex(l => l.Code == c);
            if (i < 0) throw new SiteTextException(404, "LANGUAGE_NOT_FOUND", $"Language \"{code}\" does not exist.");
            state.Languages[i] = state.Languages[i] with { Enabled = true };
            state.DefaultLanguage = c;
        }, needsCatalogue: false);

    private sealed class State
    {
        public string DefaultLanguage { get; set; } = "en";
        public List<SiteTextLanguageDto> Languages { get; set; } = new();
        public Dictionary<string, Dictionary<string, string>> Overrides { get; set; } = new();
    }

    private async Task<SiteTextSnapshotDto> ChangeAsync(string siteKey, string actor, CancellationToken ct, Action<State, SiteTextCatalogueDto> change, bool needsCatalogue = true)
    {
        var row = await _db.SiteTextSettings.FirstOrDefaultAsync(s => s.SiteKey == siteKey, ct)
            ?? throw new SiteTextException(404, "SITE_NOT_REGISTERED", "This website has not registered its texts yet. Open the website once, then try again.");
        var catalogue = Catalogue(row);
        if (needsCatalogue && catalogue.Fields is not { Count: > 0 })
            throw new SiteTextException(409, "CATALOGUE_MISSING", "This website has not registered its text fields yet.");
        var state = new State
        {
            DefaultLanguage = row.DefaultLanguage,
            Languages = Languages(row).ToList(),
            Overrides = Overrides(row),
        };
        change(state, catalogue);
        row.DefaultLanguage = state.DefaultLanguage;
        row.LanguagesJson = JsonSerializer.Serialize(state.Languages, Json);
        row.OverridesJson = JsonSerializer.Serialize(state.Overrides, Json);
        row.UpdatedAtUtc = DateTime.UtcNow;
        row.UpdatedBy = Cut(actor, 254);
        await _db.SaveChangesAsync(ct);
        return ToSnapshot(row);
    }

    private static SiteTextSnapshotDto ToSnapshot(SiteTextSettings row) =>
        new(row.SiteKey, row.DefaultLanguage, Languages(row), Overrides(row), row.UpdatedAtUtc, row.UpdatedBy);

    private static IReadOnlyList<SiteTextLanguageDto> Languages(SiteTextSettings row)
    {
        try
        {
            var list = JsonSerializer.Deserialize<List<SiteTextLanguageDto>>(row.LanguagesJson, Json);
            return list is { Count: > 0 } ? list : FallbackLanguages;
        }
        catch (JsonException) { return FallbackLanguages; }
    }

    private static Dictionary<string, Dictionary<string, string>> Overrides(SiteTextSettings row)
    {
        try { return JsonSerializer.Deserialize<Dictionary<string, Dictionary<string, string>>>(row.OverridesJson, Json) ?? new(); }
        catch (JsonException) { return new(); }
    }

    private static SiteTextCatalogueDto Catalogue(SiteTextSettings row)
    {
        try { return JsonSerializer.Deserialize<SiteTextCatalogueDto>(row.CatalogueJson, Json) ?? new(null, null, null, null); }
        catch (JsonException) { return new(null, null, null, null); }
    }

    private static string CleanCode(string raw) => Cut(Regex.Replace(raw.Trim().ToLowerInvariant(), "[^a-z-]", ""), 10);
    private static string Cut(string s, int max) => s.Length > max ? s[..max] : s;

    [GeneratedRegex("^[a-z0-9][a-z0-9-]{1,39}$")]
    private static partial Regex SiteKeyPattern();
}

public sealed class SiteTextException : Exception
{
    public SiteTextException(int status, string code, string message) : base(message) { Status = status; Code = code; }
    public int Status { get; }
    public string Code { get; }
}

public sealed record SiteTextLanguageDto(string Code, string Name, string NativeName, string Dir, bool Enabled);
public sealed record SiteTextSectionDto(string Id, string Label, string? Description);
public sealed record SiteTextFieldDto(string Key, string Section, string Label, bool? Multiline);
public sealed record SiteTextCatalogueDto(
    List<SiteTextSectionDto>? Sections, List<SiteTextFieldDto>? Fields, Dictionary<string, Dictionary<string, string>>? Defaults, List<SiteTextLanguageDto>? Languages);
public sealed record SiteTextSnapshotDto(
    string SiteKey, string DefaultLanguage, IReadOnlyList<SiteTextLanguageDto> Languages, Dictionary<string, Dictionary<string, string>> Overrides,
    DateTime? UpdatedAt, string? UpdatedBy);
public sealed record SiteTextAdminDto(SiteTextSnapshotDto Snapshot, SiteTextCatalogueDto? Catalogue, DateTime? CatalogueAt);
public sealed record SiteTextUpdateInput(string? Lang, Dictionary<string, JsonElement>? Entries);
public sealed record SiteTextLanguageInput(string? Action, string? Code, string? Name, string? NativeName, string? Dir, bool? Enabled, string? Lang, string? Section);
