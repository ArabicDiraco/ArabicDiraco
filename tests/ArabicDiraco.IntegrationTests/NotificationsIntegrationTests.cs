using System.Net;
using System.Net.Http.Headers;
using System.Text.Json.Nodes;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ArabicDiraco.Application.Identity;
using ArabicDiraco.Domain.Entities;
using ArabicDiraco.Domain.Enums;
using ArabicDiraco.Infrastructure.Persistence;
using Xunit;

namespace ArabicDiraco.IntegrationTests;

/// <summary>
/// The in-app notification routes the website uses: a paged list (still a plain list, newest first), the unread
/// total, marking one or all as read, and nobody reaching another person's notifications.
/// </summary>
public class NotificationsIntegrationTests : PlatformApiTestBase
{
    public NotificationsIntegrationTests(CustomWebApplicationFactory factory) : base(factory) { }

    /// <summary>A new customer account (signed in through the central sign-in), with its API token.</summary>
    private async Task<(HttpClient Client, Guid UserId)> NewPerson()
    {
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var person = new CentralUser($"central-n-{suffix}", $"notify_{suffix}@example.com", $"Notify {suffix}", $"notify.{suffix}", null,
            null, null, "user", true);
        var r = await Post(Factory.CreateClient(), "/api/v1/auth/central/exchange",
            new { app = FakeCentralAuthClient.AppKey, code = Factory.CentralAuth.Issue(person) });
        r.Status.Should().Be(HttpStatusCode.OK, r.Body?.ToJsonString());
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", r.Json["api"]!["accessToken"]!.GetValue<string>());
        return (client, r.Json["api"]!["user"]!["id"]!.GetValue<Guid>());
    }

    private async Task<List<Guid>> AddNotifications(Guid userId, int count, int alreadyRead = 0)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        var start = DateTime.UtcNow.AddMinutes(-count);
        var rows = Enumerable.Range(0, count).Select(i => new Notification
        {
            UserId = userId,
            Title = $"Note {i}",
            Message = $"Message {i}",
            Type = NotificationType.CommentReply,
            TargetContentType = ContentType.Book,
            TargetContentId = Guid.NewGuid(),
            IsRead = i < alreadyRead
        }).ToList();
        db.Notifications.AddRange(rows);
        await db.SaveChangesAsync();
        // Saving stamps the creation time; set fixed, one-minute-apart times afterwards so "newest first" is certain.
        for (var i = 0; i < rows.Count; i++) rows[i].CreatedAtUtc = start.AddMinutes(i);
        await db.SaveChangesAsync();
        return rows.Select(n => n.Id).ToList();
    }

    private static int UnreadCount(Reply r) => r.Json["unreadCount"]!.GetValue<int>();

    [Fact]
    public async Task The_list_is_paged_newest_first_and_the_unread_total_is_separate()
    {
        var (client, userId) = await NewPerson();
        await AddNotifications(userId, 5, alreadyRead: 2);

        var count = await Get(client, "/api/v1/notifications/unread-count");
        count.Status.Should().Be(HttpStatusCode.OK);
        UnreadCount(count).Should().Be(3);

        var first = await Get(client, "/api/v1/notifications?page=1&pageSize=2");
        first.Status.Should().Be(HttpStatusCode.OK);
        var items = first.Json.AsArray();
        items.Select(n => n!["title"]!.GetValue<string>()).Should().Equal("Note 4", "Note 3");
        items[0]!["type"]!.GetValue<int>().Should().Be((int)NotificationType.CommentReply);
        items[0]!["targetContentType"]!.GetValue<int>().Should().Be((int)ContentType.Book);

        var third = await Get(client, "/api/v1/notifications?page=3&pageSize=2");
        third.Json.AsArray().Select(n => n!["title"]!.GetValue<string>()).Should().Equal("Note 0");

        // Without paging the old answer is unchanged: everything (up to 50), newest first.
        (await Get(client, "/api/v1/notifications")).Json.AsArray().Should().HaveCount(5);
        (await Get(client, "/api/v1/notifications?unreadOnly=true")).Json.AsArray().Should().HaveCount(3);
        // Out-of-range paging is clamped, not an error.
        (await Get(client, "/api/v1/notifications?page=0&pageSize=1000")).Json.AsArray().Should().HaveCount(5);
    }

    [Fact]
    public async Task Marking_one_and_then_all_as_read_updates_the_total()
    {
        var (client, userId) = await NewPerson();
        var ids = await AddNotifications(userId, 3);

        (await Send(client, HttpMethod.Put, $"/api/v1/notifications/{ids[0]}/read")).Status.Should().Be(HttpStatusCode.NoContent);
        UnreadCount(await Get(client, "/api/v1/notifications/unread-count")).Should().Be(2);
        // The documented POST form does the same.
        (await Post(client, $"/api/v1/notifications/{ids[1]}/read")).Status.Should().Be(HttpStatusCode.NoContent);
        UnreadCount(await Get(client, "/api/v1/notifications/unread-count")).Should().Be(1);

        (await Post(client, "/api/v1/notifications/mark-all-read")).Status.Should().Be(HttpStatusCode.NoContent);
        UnreadCount(await Get(client, "/api/v1/notifications/unread-count")).Should().Be(0);
        (await Get(client, "/api/v1/notifications?unreadOnly=true")).Json.AsArray().Should().BeEmpty();
        // Again with nothing left: still fine. The older PUT route answers too.
        (await Send(client, HttpMethod.Put, "/api/v1/notifications/read-all")).Status.Should().Be(HttpStatusCode.NoContent);

        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ArabicDiracoDbContext>();
        var rows = await db.Notifications.AsNoTracking().Where(n => n.UserId == userId).ToListAsync();
        rows.Should().OnlyContain(n => n.IsRead && n.ReadAtUtc != null);
    }

    [Fact]
    public async Task Nobody_reads_or_changes_another_persons_notifications()
    {
        var (alice, aliceId) = await NewPerson();
        var (bob, _) = await NewPerson();
        var aliceIds = await AddNotifications(aliceId, 2);

        (await Get(bob, "/api/v1/notifications")).Json.AsArray().Should().BeEmpty();
        UnreadCount(await Get(bob, "/api/v1/notifications/unread-count")).Should().Be(0);

        // Bob marking Alice's notification or "all" changes nothing of hers.
        await Send(bob, HttpMethod.Put, $"/api/v1/notifications/{aliceIds[0]}/read");
        await Post(bob, "/api/v1/notifications/mark-all-read");
        UnreadCount(await Get(alice, "/api/v1/notifications/unread-count")).Should().Be(2);

        // Signed out: no access.
        var anonymous = Factory.CreateClient();
        (await Get(anonymous, "/api/v1/notifications")).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Get(anonymous, "/api/v1/notifications/unread-count")).Status.Should().Be(HttpStatusCode.Unauthorized);
        (await Post(anonymous, "/api/v1/notifications/mark-all-read")).Status.Should().Be(HttpStatusCode.Unauthorized);
    }
}
