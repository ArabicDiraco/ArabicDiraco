using System.Net;
using System.Text.Json.Nodes;
using FluentAssertions;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>The iPhone app's settings: everyone reads them, only administrators change them, and bad input is refused.</summary>
public class MobileAppIntegrationTests : PlatformApiTestBase
{
    public MobileAppIntegrationTests(CustomWebApplicationFactory factory) : base(factory) { }

    [Fact]
    public async Task Administrators_change_what_the_app_shows_and_the_app_gets_it()
    {
        var visitor = Factory.CreateClient();
        var before = await Get(visitor, "/api/v1/mobile-app/public");
        before.Status.Should().Be(HttpStatusCode.OK, before.Body?.ToJsonString());
        before.Json["tabs"]!.AsArray().Select(t => t!["key"]!.GetValue<string>()).Should().Equal("news", "listen", "markets", "saved", "more");
        (await Get(visitor, "/api/v1/mobile-app")).Status.Should().Be(HttpStatusCode.Unauthorized);

        var editor = await As("editor@diraco.com");
        (await Get(editor, "/api/v1/mobile-app")).Status.Should().Be(HttpStatusCode.Forbidden);
        (await Put(editor, "/api/v1/mobile-app", new { revision = 0, document = new { } })).Status.Should().Be(HttpStatusCode.Forbidden);

        var admin = await As("admin@diraco.com");
        (await Get(admin, "/api/v1/cms/registry")).Json["navigation"]!.AsArray().Select(n => n!["path"]!.GetValue<string>()).Should().Contain("/mobile-app");
        var current = await Get(admin, "/api/v1/mobile-app");
        current.Json["isDefault"]!.GetValue<bool>().Should().BeTrue();
        current.Json["canEdit"]!.GetValue<bool>().Should().BeTrue();

        var doc = current.Json["document"]!.DeepClone();
        doc["tabs"] = new JsonArray(Item("markets", "Prices"), Item("news", "News"), Item("bogus", "X"));
        doc["sections"] = new JsonArray(Item("culture", "Culture"), Item("all", "Top"));
        doc["features"]!["crypto"] = false;
        doc["notice"] = new JsonObject { ["visible"] = true, ["text"] = " Eid Mubarak ", ["href"] = "/news" };
        doc["accentColor"] = "#0B5FA5";
        doc["tiles"]![0]!["group"] = "reading";
        doc["tiles"]![0]!["text"] = " Watch ";
        var saved = await Put(admin, "/api/v1/mobile-app", new { revision = 0, document = doc });
        saved.Status.Should().Be(HttpStatusCode.OK, saved.Body?.ToJsonString());
        saved.Json["revision"]!.GetValue<int>().Should().Be(1);
        saved.Json["updatedBy"]!.GetValue<string>().Should().Be("admin@diraco.com");

        var app = (await Get(visitor, "/api/v1/mobile-app/public")).Json;
        app["tabs"]!.AsArray().Where(t => t!["visible"]!.GetValue<bool>()).Select(t => t!["label"]!.GetValue<string>()).Should().Equal("Prices", "News");
        app["tabs"]!.AsArray().Should().HaveCount(5, "tabs left out are kept, hidden");
        app["sections"]![0]!["label"]!.GetValue<string>().Should().Be("Top", "the app starts on all stories");
        app["features"]!["crypto"]!.GetValue<bool>().Should().BeFalse();
        app["notice"]!["text"]!.GetValue<string>().Should().Be("Eid Mubarak");
        app["tiles"]![0]!["group"]!.GetValue<string>().Should().Be("reading");
        app["tiles"]![0]!["text"]!.GetValue<string>().Should().Be("Watch");
        app["accentColor"]!.GetValue<string>().Should().Be("#0b5fa5");

        (await Put(admin, "/api/v1/mobile-app", new { revision = 0, document = doc })).Status.Should().Be(HttpStatusCode.Conflict);

        doc["tiles"] = new JsonArray(new JsonObject { ["label"] = "", ["sticker"] = "nope", ["href"] = "javascript:alert(1)", ["group"] = "nope" });
        doc["accentColor"] = "#ffee00";
        doc["minimumVersion"] = "2.0";
        doc["payAppUrl"] = "https://pay.example.org/app";
        doc["maintenance"] = new JsonObject { ["on"] = true, ["message"] = "" };
        var refused = await Put(admin, "/api/v1/mobile-app", new { revision = 1, document = doc });
        refused.Status.Should().Be(HttpStatusCode.BadRequest);
        var text = refused.Body!.ToJsonString();
        foreach (var field in new[] { "tiles[0].label", "tiles[0].sticker", "tiles[0].href", "tiles[0].group", "accentColor", "updateUrl", "payAppUrl", "maintenance.message" })
            text.Should().Contain(field);
    }

    private static JsonObject Item(string key, string label) => new() { ["key"] = key, ["label"] = label, ["visible"] = true };
}
