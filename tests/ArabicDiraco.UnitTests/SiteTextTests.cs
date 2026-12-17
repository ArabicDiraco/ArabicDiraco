using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.LiveChat;
using ArabicDiraco.Infrastructure.Persistence;
using Xunit;

namespace ArabicDiraco.UnitTests;

/// <summary>Website interface texts and languages (Diraco Pay), moved from the website: the same rules.</summary>
public class SiteTextTests
{
    private static ArabicDiracoDbContext NewDb() =>
        new(new DbContextOptionsBuilder<ArabicDiracoDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static readonly SiteTextCatalogueDto Catalogue = new(
        new() { new("home", "Home", null), new("footer", "Footer", null) },
        new() { new("home.title", "home", "Title", null), new("home.lead", "home", "Lead", true), new("footer.copy", "footer", "Copyright", null) },
        new() { ["en"] = new() { ["home.title"] = "Pay DIRACO invoices", ["footer.copy"] = "© DIRACO" }, ["ar"] = new() { ["home.title"] = "ادفع فواتير DIRACO" } },
        new() { new("en", "English", "English", "ltr", true), new("ar", "Arabic", "العربية", "rtl", true) });

    private static Dictionary<string, JsonElement> Entries(params (string Key, string Value)[] items) =>
        items.ToDictionary(i => i.Key, i => JsonSerializer.SerializeToElement(i.Value));

    [Fact]
    public async Task Unregistered_site_reads_english_and_arabic_and_cannot_be_changed()
    {
        using var db = NewDb();
        var texts = new SiteTextService(db);
        var snap = await texts.SnapshotAsync("diraco-pay", default);
        snap.DefaultLanguage.Should().Be("en");
        snap.Languages.Select(l => l.Code).Should().Equal("en", "ar");
        var change = () => texts.UpdateTranslationsAsync("diraco-pay", "en", Entries(("home.title", "x")), "e", default);
        (await change.Should().ThrowAsync<SiteTextException>()).Which.Code.Should().Be("SITE_NOT_REGISTERED");
        SiteTextService.IsValidSiteKey("diraco-pay").Should().BeTrue();
        SiteTextService.IsValidSiteKey("../etc").Should().BeFalse();
    }

    [Fact]
    public async Task Edits_languages_and_section_resets_follow_the_website_rules()
    {
        using var db = NewDb();
        var texts = new SiteTextService(db);
        await texts.RegisterCatalogueAsync("diraco-pay", Catalogue, default);

        var snap = await texts.UpdateTranslationsAsync("diraco-pay", "en",
            Entries(("home.title", "  Pay your invoice  "), ("footer.copy", "© DIRACO"), ("unknown.key", "ignored")), "editor@diraco.com", default);
        snap.Overrides["en"].Should().BeEquivalentTo(new Dictionary<string, string> { ["home.title"] = "Pay your invoice" },
            "unknown keys are ignored and a text equal to the default is no override");
        snap.UpdatedBy.Should().Be("editor@diraco.com");

        (await texts.UpdateTranslationsAsync("diraco-pay", "en", Entries(("home.title", "")), "e", default)).Overrides.Should().NotContainKey("en");
        var missing = () => texts.UpdateTranslationsAsync("diraco-pay", "nl", Entries(("home.title", "x")), "e", default);
        (await missing.Should().ThrowAsync<SiteTextException>()).Which.Code.Should().Be("LANGUAGE_NOT_FOUND");

        snap = await texts.AddLanguageAsync("diraco-pay", "NL", "Dutch", "Nederlands", "ltr", "e", default);
        snap.Languages.Should().Contain(l => l.Code == "nl" && l.Enabled && l.NativeName == "Nederlands");
        var dup = () => texts.AddLanguageAsync("diraco-pay", "nl", "Dutch", null, null, "e", default);
        (await dup.Should().ThrowAsync<SiteTextException>()).Which.Status.Should().Be(409);

        await texts.UpdateTranslationsAsync("diraco-pay", "nl", Entries(("home.title", "Betaal je factuur"), ("footer.copy", "© DIRACO NL")), "e", default);
        snap = await texts.ResetSectionAsync("diraco-pay", "nl", "home", "e", default);
        snap.Overrides["nl"].Keys.Should().Equal("footer.copy");

        var offDefault = () => texts.ToggleLanguageAsync("diraco-pay", "en", false, "e", default);
        (await offDefault.Should().ThrowAsync<SiteTextException>()).Which.Code.Should().Be("DEFAULT_LANGUAGE");
        snap = await texts.SetDefaultLanguageAsync("diraco-pay", "ar", "e", default);
        snap.DefaultLanguage.Should().Be("ar");
        await texts.ToggleLanguageAsync("diraco-pay", "en", false, "e", default);
        await texts.ToggleLanguageAsync("diraco-pay", "nl", false, "e", default);
        var last = () => texts.ToggleLanguageAsync("diraco-pay", "ar", false, "e", default);
        (await last.Should().ThrowAsync<SiteTextException>()).Which.Code.Should().BeOneOf("DEFAULT_LANGUAGE", "LAST_LANGUAGE");

        // Registering the catalogue again (a new website release) keeps the editors' work.
        snap = await texts.RegisterCatalogueAsync("diraco-pay", Catalogue, default);
        snap.DefaultLanguage.Should().Be("ar");
        snap.Overrides["nl"].Should().ContainKey("footer.copy");
        (await texts.AdminAsync("diraco-pay", default)).Catalogue!.Fields.Should().HaveCount(3);
    }
}
