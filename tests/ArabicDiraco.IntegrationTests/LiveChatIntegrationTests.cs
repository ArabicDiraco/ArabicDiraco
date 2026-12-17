using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using FluentAssertions;
using ArabicDiraco.Application.DTOs;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>Live Chat over HTTP: the app's SDK endpoints and the admin's inbox, with the database underneath.</summary>
public class LiveChatIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private const string SeedPassword = "ArabicDiracoPlatform2025!";
    private readonly CustomWebApplicationFactory _factory;

    public LiveChatIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
    }

    private async Task<HttpClient> SignedInAs(string email)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest(email, SeedPassword));
        res.StatusCode.Should().Be(HttpStatusCode.OK);
        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return client;
    }

    [Fact]
    public async Task App_and_staff_chat_through_the_api()
    {
        var anonymous = _factory.CreateClient();
        (await anonymous.GetAsync("/api/v1/admin/live-chat/conversations")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        var listener = await SignedInAs("listener@diraco.com");
        (await listener.GetAsync("/api/v1/admin/live-chat/conversations")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        var admin = await SignedInAs("admin@diraco.com");
        var created = await admin.PostAsJsonAsync("/api/v1/admin/live-chat/keys", new { name = "Diro iOS test" });
        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var secret = (await created.Content.ReadFromJsonAsync<JsonObject>())!["secret"]!.GetValue<string>();

        var app = _factory.CreateClient();
        var start = new HttpRequestMessage(HttpMethod.Post, "/api/v1/live-chat/sessions")
        {
            Content = JsonContent.Create(new { subject = "Card", initialMessage = "My card is locked", customer = new { name = "Sara", platform = "ios" } }),
        };
        start.Headers.Add("X-Diraco-Chat-Key", secret);
        var session = await app.SendAsync(start);
        session.StatusCode.Should().Be(HttpStatusCode.Created);
        var s = (await session.Content.ReadFromJsonAsync<JsonObject>())!;
        var token = s["sessionToken"]!.GetValue<string>();
        var id = s["conversation"]!["id"]!.GetValue<string>();
        s["conversation"]!["assignedAgent"].Should().BeNull();
        s["messages"]!.AsArray().Should().ContainSingle();

        var reply = await admin.PostAsJsonAsync($"/api/v1/admin/live-chat/conversations/{id}/messages", new { body = "We unlocked it", agentName = "spoofed" });
        reply.StatusCode.Should().Be(HttpStatusCode.Created);
        (await reply.Content.ReadFromJsonAsync<JsonObject>())!["message"]!["senderName"]!.GetValue<string>().Should().NotBe("spoofed");
        (await admin.PostAsJsonAsync($"/api/v1/admin/live-chat/conversations/{id}/messages", new { body = "note", @internal = true })).StatusCode.Should().Be(HttpStatusCode.Created);

        var read = new HttpRequestMessage(HttpMethod.Get, $"/api/v1/live-chat/conversations/{id}");
        read.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var conv = (await (await app.SendAsync(read)).Content.ReadFromJsonAsync<JsonObject>())!;
        conv["messages"]!.AsArray().Select(m => m!["body"]!.GetValue<string>()).Should().Equal("My card is locked", "We unlocked it");

        var noSession = await app.GetAsync($"/api/v1/live-chat/conversations/{id}");
        noSession.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await noSession.Content.ReadFromJsonAsync<JsonObject>())!["error"]!.GetValue<string>().Should().Be("MISSING_SESSION");

        var inbox = (await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/live-chat/conversations?status=open&q=sara"))!;
        inbox["conversations"]!.AsArray().Should().ContainSingle(c => c!["id"]!.GetValue<string>() == id);
        var patched = await admin.PatchAsJsonAsync($"/api/v1/admin/live-chat/conversations/{id}", new { status = "resolved" });
        patched.StatusCode.Should().Be(HttpStatusCode.OK);
        (await patched.Content.ReadFromJsonAsync<JsonObject>())!["conversation"]!["status"]!.GetValue<string>().Should().Be("resolved");
    }
}
