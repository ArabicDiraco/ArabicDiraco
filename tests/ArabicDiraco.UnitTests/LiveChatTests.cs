using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.LiveChat;
using ArabicDiraco.Infrastructure.Persistence;
using Xunit;

namespace ArabicDiraco.UnitTests;

/// <summary>Live Chat, moved from the Diraco Pay website: the same rules as its tests there.</summary>
public class LiveChatTests
{
    private static ArabicDiracoDbContext NewDb() =>
        new(new DbContextOptionsBuilder<ArabicDiracoDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static readonly ChatCustomerInput Sara = new("u-1", "Sara", "sara@example.com", "en", "ios", "1.0", "18.0", "iPhone 16", null, null);

    [Fact]
    public async Task Sdk_keys_are_stored_as_hashes_and_can_be_revoked()
    {
        using var db = NewDb();
        var chat = new LiveChatService(db, new LiveChatHub());
        var (key, secret) = await chat.CreateKeyAsync("Diraco iOS", "staff@diraco.com", default);

        secret.Should().StartWith("dlive_pk_");
        key.Prefix.Should().EndWith("…");
        db.LiveChatKeys.Single().Hash.Should().Be(LiveChatService.Sha256(secret)).And.NotContain(secret);

        (await chat.CreateOrResumeSessionAsync(secret, null, default)).Resumed.Should().BeFalse();
        await chat.RevokeKeyAsync(key.Id, default);
        var revoked = () => chat.CreateOrResumeSessionAsync(secret, null, default);
        (await revoked.Should().ThrowAsync<LiveChatException>()).Which.Code.Should().Be("INVALID_API_KEY");
        var missing = () => chat.CreateOrResumeSessionAsync(null, null, default);
        (await missing.Should().ThrowAsync<LiveChatException>()).Which.Status.Should().Be(401);
        var unnamed = () => chat.CreateKeyAsync("  ", "x", default);
        (await unnamed.Should().ThrowAsync<LiveChatException>()).Which.Code.Should().Be("INVALID_KEY_NAME");
    }

    [Fact]
    public async Task Sessions_resume_conversations_stay_apart_and_retries_are_not_stored_twice()
    {
        using var db = NewDb();
        var chat = new LiveChatService(db, new LiveChatHub());
        var (_, secret) = await chat.CreateKeyAsync("iOS", "staff", default);

        var a = await chat.CreateOrResumeSessionAsync(secret, new CreateChatSessionInput(null, "Card", "Hello", Sara), default);
        a.Resumed.Should().BeFalse();
        a.SessionToken.Should().StartWith("dlive_st_");
        a.Messages.Should().ContainSingle(m => m.Body == "Hello" && m.SenderRole == "customer");
        a.Conversation.UnreadForAgent.Should().Be(1);
        db.LiveChatConversations.Single().SessionTokenHash.Should().NotContain(a.SessionToken);

        var again = await chat.CreateOrResumeSessionAsync(secret, new CreateChatSessionInput(a.SessionToken, null, null, null), default);
        again.Resumed.Should().BeTrue();
        again.Conversation.Id.Should().Be(a.Conversation.Id);

        var b = await chat.CreateOrResumeSessionAsync(secret, new CreateChatSessionInput(null, null, null, null), default);
        b.Conversation.Id.Should().NotBe(a.Conversation.Id);
        var wrong = () => chat.SendCustomerMessageAsync(a.Conversation.Id, b.SessionToken, new ChatMessageInput("hi", null), default);
        (await wrong.Should().ThrowAsync<LiveChatException>()).Which.Code.Should().Be("INVALID_SESSION");

        var m1 = await chat.SendCustomerMessageAsync(a.Conversation.Id, a.SessionToken, new ChatMessageInput("Still there?", "c-1"), default);
        var m2 = await chat.SendCustomerMessageAsync(a.Conversation.Id, a.SessionToken, new ChatMessageInput("Still there?", "c-1"), default);
        m2.Message.Id.Should().Be(m1.Message.Id);
        (await chat.MessagesAsync(a.Conversation.Id, false, null, default)).Should().HaveCount(2);
        (await chat.MessagesAsync(a.Conversation.Id, false, a.Messages[0].Id, default)).Should().ContainSingle(m => m.Id == m1.Message.Id);

        var empty = () => chat.SendCustomerMessageAsync(a.Conversation.Id, a.SessionToken, new ChatMessageInput("   ", null), default);
        (await empty.Should().ThrowAsync<LiveChatException>()).Which.Code.Should().Be("EMPTY_MESSAGE");
    }

    [Fact]
    public async Task Internal_notes_stay_with_staff_and_events_reach_the_right_streams()
    {
        using var db = NewDb();
        var hub = new LiveChatHub();
        var chat = new LiveChatService(db, hub);
        var (_, secret) = await chat.CreateKeyAsync("iOS", "staff", default);
        var s = await chat.CreateOrResumeSessionAsync(secret, new CreateChatSessionInput(null, null, "Hi", Sara), default);

        var (admin, adminSub) = hub.SubscribeAdmin();
        var (customer, customerSub) = hub.SubscribeConversation(s.Conversation.Id);
        using (adminSub)
        using (customerSub)
        {
            await chat.SendAgentMessageAsync(s.Conversation.Id, new AgentMessageInput("Check KYC first", null, true, null), "Omar", default);
            await chat.SendAgentMessageAsync(s.Conversation.Id, new AgentMessageInput("Hello Sara", null, false, null), "Omar", default);

            var visible = await chat.MessagesAsync(s.Conversation.Id, includeInternal: false, null, default);
            visible.Select(m => m.Body).Should().Equal("Hi", "Hello Sara");
            (await chat.MessagesAsync(s.Conversation.Id, includeInternal: true, null, default)).Should().HaveCount(3);

            var adminEvents = Drain(admin);
            var customerEvents = Drain(customer);
            adminEvents.Should().HaveCount(2);
            customerEvents.Should().ContainSingle().Which.ToSse().Should().Contain("Hello Sara").And.NotContain("KYC");

            var conv = await chat.GetConversationAsync(s.Conversation.Id, default);
            conv.AssignedAgent.Should().Be("Omar");
            conv.UnreadForAgent.Should().Be(0);
            conv.UnreadForCustomer.Should().Be(1);
            conv.LastMessagePreview.Should().Be("Hello Sara");

            var resolved = await chat.UpdateConversationAsync(s.Conversation.Id, new ConversationPatchInput("resolved", null, null, false, false), "omar@diraco.com", default);
            resolved.Status.Should().Be("resolved");
            (await chat.MessagesAsync(s.Conversation.Id, false, null, default)).Last().Body.Should().Be("Conversation marked resolved by omar@diraco.com.");
            await chat.SendCustomerMessageAsync(s.Conversation.Id, s.SessionToken, new ChatMessageInput("One more thing", null), default);
            (await chat.GetConversationAsync(s.Conversation.Id, default)).Status.Should().Be("open");

            var bad = () => chat.UpdateConversationAsync(s.Conversation.Id, new ConversationPatchInput("closed", null, null, false, false), null, default);
            (await bad.Should().ThrowAsync<LiveChatException>()).Which.Code.Should().Be("INVALID_STATUS");
        }
    }

    [Fact]
    public async Task Seed_key_from_configuration_is_added_once()
    {
        using var db = NewDb();
        var chat = new LiveChatService(db, new LiveChatHub());
        await chat.EnsureSeedKeyAsync("dlive_pk_short", default);
        db.LiveChatKeys.Should().BeEmpty("a key under 16 characters is ignored");
        await chat.EnsureSeedKeyAsync("dlive_pk_0123456789abcdef", default);
        await chat.EnsureSeedKeyAsync("dlive_pk_0123456789abcdef", default);
        db.LiveChatKeys.Should().ContainSingle();
        (await chat.CreateOrResumeSessionAsync("dlive_pk_0123456789abcdef", null, default)).Resumed.Should().BeFalse();
    }

    private static List<ChatEvent> Drain(System.Threading.Channels.ChannelReader<ChatEvent> reader)
    {
        var list = new List<ChatEvent>();
        while (reader.TryRead(out var e)) list.Add(e);
        return list;
    }
}
