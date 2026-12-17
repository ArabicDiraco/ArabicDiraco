using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;

namespace ArabicDiraco.Application.LiveChat;

/// <summary>
/// Live Chat for the Diro app and the Diraco Pay website, with staff answering from the admin.
/// Moved from the Diraco Pay website (which kept it in a JSON file) to the database; the JSON shapes and error codes
/// are the same, so the iOS SDK keeps working.
///
/// Security model:
/// - Apps start a session with a publishable SDK key (<c>dlive_pk_…</c>), stored only as a SHA-256 hash.
/// - Each conversation gets its own customer session token (<c>dlive_st_…</c>), also stored only as a hash. A customer
///   can only read, write and stream their own conversation and never sees internal staff notes.
/// - Staff endpoints need a signed-in admin (see the controllers).
/// </summary>
public sealed class LiveChatService
{
    public const int MaxBodyLength = 4000;
    public const int MaxNameLength = 120;
    public const int MaxSubjectLength = 200;
    private const int MaxMetaEntries = 20;
    private const int MaxMetaValue = 200;

    private readonly IApplicationDbContext _db;
    private readonly LiveChatHub _hub;

    public LiveChatService(IApplicationDbContext db, LiveChatHub hub)
    {
        _db = db;
        _hub = hub;
    }

    // ------------------------------------------------------------------ SDK keys

    public async Task<IReadOnlyList<ChatSdkKeyDto>> ListKeysAsync(CancellationToken ct) =>
        (await _db.LiveChatKeys.AsNoTracking().OrderByDescending(k => k.CreatedAtUtc).ToListAsync(ct)).Select(ToDto).ToList();

    public async Task<(ChatSdkKeyDto Key, string Secret)> CreateKeyAsync(string? name, string? createdBy, CancellationToken ct)
    {
        var cleanName = Clean(name, 80) ?? throw new LiveChatException(400, "INVALID_KEY_NAME", "Give the SDK key a name, e.g. \"Diraco iOS Production\".");
        var secret = "dlive_pk_" + Hex(24);
        var key = new LiveChatKey
        {
            Id = NewId("key"),
            Name = cleanName,
            Prefix = secret[..16] + "…",
            Hash = Sha256(secret),
            CreatedBy = Clean(createdBy, 120) ?? "staff",
            CreatedAtUtc = DateTime.UtcNow,
        };
        _db.LiveChatKeys.Add(key);
        await _db.SaveChangesAsync(ct);
        return (ToDto(key), secret);
    }

    /// <summary>Adds a key given by the server's configuration (<c>LiveChat:SdkKey</c>) once, so a deployed app keeps working.</summary>
    public async Task EnsureSeedKeyAsync(string? rawKey, CancellationToken ct)
    {
        var trimmed = (rawKey ?? string.Empty).Trim();
        if (trimmed.Length < 16) return;
        var hash = Sha256(trimmed);
        if (await _db.LiveChatKeys.AnyAsync(k => k.Hash == hash, ct)) return;
        _db.LiveChatKeys.Add(new LiveChatKey
        {
            Id = NewId("key"),
            Name = "Default iOS SDK key (configuration)",
            Prefix = trimmed[..Math.Min(16, trimmed.Length)] + "…",
            Hash = hash,
            CreatedBy = "system",
            CreatedAtUtc = DateTime.UtcNow,
        });
        await _db.SaveChangesAsync(ct);
    }

    public async Task<ChatSdkKeyDto> RevokeKeyAsync(string id, CancellationToken ct)
    {
        var key = await _db.LiveChatKeys.FirstOrDefaultAsync(k => k.Id == id, ct)
            ?? throw new LiveChatException(404, "KEY_NOT_FOUND", "SDK key not found.");
        if (key.RevokedAtUtc is null)
        {
            key.RevokedAtUtc = DateTime.UtcNow;
            await _db.SaveChangesAsync(ct);
        }
        return ToDto(key);
    }

    private async Task<LiveChatKey> VerifySdkKeyAsync(string? rawKey, CancellationToken ct)
    {
        var trimmed = (rawKey ?? string.Empty).Trim();
        if (trimmed.Length == 0) throw new LiveChatException(401, "MISSING_API_KEY", "Send your SDK key in the X-Diraco-Chat-Key header.");
        var hash = Sha256(trimmed);
        var key = await _db.LiveChatKeys.FirstOrDefaultAsync(k => k.Hash == hash && k.RevokedAtUtc == null, ct)
            ?? throw new LiveChatException(401, "INVALID_API_KEY", "Invalid or revoked Live Chat SDK key.");
        key.LastUsedAtUtc = DateTime.UtcNow;
        return key;
    }

    // ------------------------------------------------------------------ Sessions

    public async Task<LiveChatConversation> VerifyCustomerSessionAsync(string conversationId, string? sessionToken, CancellationToken ct)
    {
        var trimmed = (sessionToken ?? string.Empty).Trim();
        if (trimmed.Length == 0) throw new LiveChatException(401, "MISSING_SESSION", "Missing chat session token.");
        var conv = await _db.LiveChatConversations.FirstOrDefaultAsync(c => c.Id == conversationId, ct);
        if (conv is null || !HashEquals(trimmed, conv.SessionTokenHash))
            throw new LiveChatException(401, "INVALID_SESSION", "Invalid chat session token for this conversation.");
        return conv;
    }

    public async Task<ChatSessionDto> CreateOrResumeSessionAsync(string? rawSdkKey, CreateChatSessionInput? input, CancellationToken ct)
    {
        input ??= new CreateChatSessionInput(null, null, null, null);
        var sdkKey = await VerifySdkKeyAsync(rawSdkKey, ct);

        var resumeToken = (input.SessionToken ?? string.Empty).Trim();
        if (resumeToken.Length > 0)
        {
            var hash = Sha256(resumeToken);
            var existing = await _db.LiveChatConversations.FirstOrDefaultAsync(c => c.SessionTokenHash == hash, ct);
            if (existing is not null)
            {
                if (input.Customer is not null)
                {
                    SetCustomer(existing, Normalize(input.Customer, ReadCustomer(existing)));
                    existing.UpdatedAtUtc = DateTime.UtcNow;
                }
                await _db.SaveChangesAsync(ct);
                var pub = ToDto(existing);
                if (input.Customer is not null) _hub.Publish(existing.Id, ChatEvents.ConversationUpdated(pub), adminOnly: false);
                return new ChatSessionDto(resumeToken, pub, await MessagesAsync(existing.Id, includeInternal: false, afterId: null, ct), true);
            }
        }

        var now = DateTime.UtcNow;
        var sessionToken = "dlive_st_" + Hex(24);
        var conv = new LiveChatConversation
        {
            Id = NewId("chat"),
            Status = "open",
            Subject = Clean(input.Subject, MaxSubjectLength),
            LastMessageAtUtc = now,
            CreatedAtUtc = now,
            UpdatedAtUtc = now,
            SessionTokenHash = Sha256(sessionToken),
            SdkKeyId = sdkKey.Id,
        };
        SetCustomer(conv, Normalize(input.Customer, null));
        _db.LiveChatConversations.Add(conv);

        var initial = Clean(input.InitialMessage, MaxBodyLength);
        if (initial is not null)
        {
            var msg = NewMessage(conv.Id, 1, "customer", ReadCustomer(conv).Name, initial, false, null, now);
            _db.LiveChatMessages.Add(msg);
            conv.LastMessagePreview = Preview(initial);
            conv.UnreadForAgent = 1;
            await _db.SaveChangesAsync(ct);
            var pub = ToDto(conv);
            var m = ToDto(msg);
            _hub.Publish(conv.Id, ChatEvents.MessageCreated(pub, m), adminOnly: false);
            return new ChatSessionDto(sessionToken, pub, new[] { m }, false);
        }

        await _db.SaveChangesAsync(ct);
        var pubConv = ToDto(conv);
        _hub.Publish(conv.Id, ChatEvents.ConversationUpdated(pubConv), adminOnly: false);
        return new ChatSessionDto(sessionToken, pubConv, Array.Empty<ChatMessageDto>(), false);
    }

    // ------------------------------------------------------------------ Queries

    public async Task<ChatConversationSummaryDto> ListConversationsAsync(string? status, string? search, CancellationToken ct)
    {
        var all = _db.LiveChatConversations.AsNoTracking();
        var grouped = await all.GroupBy(c => c.Status).Select(g => new { g.Key, Count = g.Count(), Unread = g.Sum(c => c.UnreadForAgent) }).ToListAsync(ct);
        var counts = new ChatCountsDto(
            grouped.Where(g => g.Key == "open").Sum(g => g.Count),
            grouped.Where(g => g.Key == "pending").Sum(g => g.Count),
            grouped.Where(g => g.Key == "resolved").Sum(g => g.Count),
            grouped.Sum(g => g.Unread));

        var query = all;
        if (!string.IsNullOrWhiteSpace(status) && status != "all") query = query.Where(c => c.Status == status);
        var q = (search ?? string.Empty).Trim().ToLowerInvariant();
        if (q.Length > 0)
            query = query.Where(c => c.Id.Contains(q) || c.SearchText.Contains(q) || (c.Subject != null && c.Subject.ToLower().Contains(q)) || c.LastMessagePreview.ToLower().Contains(q));
        var list = await query.OrderByDescending(c => c.LastMessageAtUtc).Take(500).ToListAsync(ct);
        return new ChatConversationSummaryDto(list.Select(ToDto).ToList(), counts);
    }

    public async Task<ChatConversationDto> GetConversationAsync(string id, CancellationToken ct) =>
        ToDto(await FindAsync(id, ct));

    public async Task<IReadOnlyList<ChatMessageDto>> MessagesAsync(string conversationId, bool includeInternal, string? afterId, CancellationToken ct)
    {
        var query = _db.LiveChatMessages.AsNoTracking().Where(m => m.ConversationId == conversationId);
        if (!includeInternal) query = query.Where(m => !m.Internal);
        if (!string.IsNullOrEmpty(afterId))
        {
            var after = await query.Where(m => m.Id == afterId).Select(m => (long?)m.Sequence).FirstOrDefaultAsync(ct);
            if (after is not null) query = query.Where(m => m.Sequence > after);
        }
        return (await query.OrderBy(m => m.Sequence).ToListAsync(ct)).Select(ToDto).ToList();
    }

    // ------------------------------------------------------------------ Changes

    public async Task<ChatMessageResultDto> SendCustomerMessageAsync(string conversationId, string? sessionToken, ChatMessageInput? input, CancellationToken ct)
    {
        var conv = await VerifyCustomerSessionAsync(conversationId, sessionToken, ct);
        var body = Clean(input?.Body, MaxBodyLength) ?? throw new LiveChatException(400, "EMPTY_MESSAGE", "Message cannot be empty.");
        var clientId = Clean(input?.ClientMessageId, 80);
        if (clientId is not null)
        {
            var dup = await _db.LiveChatMessages.AsNoTracking().FirstOrDefaultAsync(m => m.ConversationId == conv.Id && m.SenderRole == "customer" && m.ClientMessageId == clientId, ct);
            if (dup is not null) return new ChatMessageResultDto(ToDto(conv), ToDto(dup));
        }

        var now = DateTime.UtcNow;
        var msg = NewMessage(conv.Id, await NextSequenceAsync(conv.Id, ct), "customer", ReadCustomer(conv).Name, body, false, clientId, now);
        _db.LiveChatMessages.Add(msg);
        if (conv.Status == "resolved") conv.Status = "open";
        conv.LastMessagePreview = Preview(body);
        conv.LastMessageAtUtc = now;
        conv.UpdatedAtUtc = now;
        conv.UnreadForAgent += 1;
        await _db.SaveChangesAsync(ct);

        var pub = ToDto(conv);
        var m = ToDto(msg);
        _hub.Publish(conv.Id, ChatEvents.MessageCreated(pub, m), adminOnly: false);
        return new ChatMessageResultDto(pub, m);
    }

    public async Task<ChatMessageResultDto> SendAgentMessageAsync(string conversationId, AgentMessageInput? input, string? agentName, CancellationToken ct)
    {
        var conv = await FindAsync(conversationId, ct);
        var body = Clean(input?.Body, MaxBodyLength) ?? throw new LiveChatException(400, "EMPTY_MESSAGE", "Reply cannot be empty.");
        var clientId = Clean(input?.ClientMessageId, 80);
        if (clientId is not null)
        {
            var dup = await _db.LiveChatMessages.AsNoTracking().FirstOrDefaultAsync(m => m.ConversationId == conv.Id && m.SenderRole == "agent" && m.ClientMessageId == clientId, ct);
            if (dup is not null) return new ChatMessageResultDto(ToDto(conv), ToDto(dup));
        }

        var now = DateTime.UtcNow;
        var isInternal = input?.Internal == true;
        var sender = Clean(input?.AgentName, MaxNameLength) ?? Clean(agentName, MaxNameLength) ?? "Support";
        var msg = NewMessage(conv.Id, await NextSequenceAsync(conv.Id, ct), "agent", sender, body, isInternal, clientId, now);
        _db.LiveChatMessages.Add(msg);
        conv.AssignedAgent ??= sender;
        if (!isInternal)
        {
            conv.LastMessagePreview = Preview(body);
            conv.LastMessageAtUtc = now;
            conv.UnreadForCustomer += 1;
        }
        conv.UnreadForAgent = 0;
        conv.UpdatedAtUtc = now;
        await _db.SaveChangesAsync(ct);

        var pub = ToDto(conv);
        var m = ToDto(msg);
        _hub.Publish(conv.Id, ChatEvents.MessageCreated(pub, m), adminOnly: isInternal);
        return new ChatMessageResultDto(pub, m);
    }

    public async Task<ChatConversationDto> UpdateCustomerAsync(string conversationId, string? sessionToken, ChatCustomerInput? patch, CancellationToken ct)
    {
        var conv = await VerifyCustomerSessionAsync(conversationId, sessionToken, ct);
        SetCustomer(conv, Normalize(patch, ReadCustomer(conv)));
        conv.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        var pub = ToDto(conv);
        _hub.Publish(conv.Id, ChatEvents.ConversationUpdated(pub), adminOnly: false);
        return pub;
    }

    public async Task<ChatConversationDto> UpdateConversationAsync(string conversationId, ConversationPatchInput? patch, string? actorName, CancellationToken ct)
    {
        var conv = await FindAsync(conversationId, ct);
        patch ??= new ConversationPatchInput(null, null, null, false, false);
        var now = DateTime.UtcNow;
        string? systemBody = null;
        var actor = actorName ?? "support";

        if (!string.IsNullOrEmpty(patch.Status) && patch.Status != conv.Status)
        {
            if (patch.Status is not ("open" or "pending" or "resolved"))
                throw new LiveChatException(400, "INVALID_STATUS", "Status must be open, pending, or resolved.");
            conv.Status = patch.Status;
            systemBody = patch.Status switch
            {
                "resolved" => $"Conversation marked resolved by {actor}.",
                "open" => $"Conversation reopened by {actor}.",
                _ => $"Conversation marked waiting by {actor}.",
            };
        }
        if (patch.AssignedAgentSet) conv.AssignedAgent = Clean(patch.AssignedAgent, MaxNameLength);
        if (patch.SubjectSet) conv.Subject = Clean(patch.Subject, MaxSubjectLength);
        conv.UpdatedAtUtc = now;

        if (systemBody is not null)
        {
            var msg = NewMessage(conv.Id, await NextSequenceAsync(conv.Id, ct), "system", "System", systemBody, false, null, now);
            _db.LiveChatMessages.Add(msg);
            conv.LastMessageAtUtc = now;
            await _db.SaveChangesAsync(ct);
            var pub = ToDto(conv);
            _hub.Publish(conv.Id, ChatEvents.MessageCreated(pub, ToDto(msg)), adminOnly: false);
            return pub;
        }

        await _db.SaveChangesAsync(ct);
        var pubConv = ToDto(conv);
        _hub.Publish(conv.Id, ChatEvents.ConversationUpdated(pubConv), adminOnly: false);
        return pubConv;
    }

    public async Task<ChatConversationDto> MarkReadAsync(string conversationId, string reader, CancellationToken ct)
    {
        var conv = await FindAsync(conversationId, ct);
        if (reader == "agent") conv.UnreadForAgent = 0; else conv.UnreadForCustomer = 0;
        conv.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);
        var pub = ToDto(conv);
        _hub.Publish(conv.Id, ChatEvents.Read(conv.Id, reader), adminOnly: false);
        _hub.Publish(conv.Id, ChatEvents.ConversationUpdated(pub), adminOnly: false);
        return pub;
    }

    public async Task SetTypingAsync(string conversationId, string senderRole, string? senderName, bool isTyping, CancellationToken ct)
    {
        var conv = await FindAsync(conversationId, ct);
        var name = Clean(senderName, MaxNameLength) ?? (senderRole == "agent" ? "Support" : ReadCustomer(conv).Name);
        _hub.Publish(conv.Id, ChatEvents.Typing(conv.Id, senderRole, name, isTyping), adminOnly: false);
    }

    // ------------------------------------------------------------------ Helpers

    private async Task<LiveChatConversation> FindAsync(string id, CancellationToken ct) =>
        await _db.LiveChatConversations.FirstOrDefaultAsync(c => c.Id == id, ct)
            ?? throw new LiveChatException(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");

    private async Task<long> NextSequenceAsync(string conversationId, CancellationToken ct) =>
        (await _db.LiveChatMessages.Where(m => m.ConversationId == conversationId).MaxAsync(m => (long?)m.Sequence, ct) ?? 0) + 1;

    private static LiveChatMessage NewMessage(string conversationId, long seq, string role, string name, string body, bool isInternal, string? clientId, DateTime at) => new()
    {
        Id = NewId("msg"),
        ConversationId = conversationId,
        Sequence = seq,
        SenderRole = role,
        SenderName = name,
        Body = body,
        Internal = isInternal,
        ClientMessageId = clientId,
        CreatedAtUtc = at,
    };

    internal static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public static ChatCustomerDto ReadCustomer(LiveChatConversation c)
    {
        try { return JsonSerializer.Deserialize<ChatCustomerDto>(c.CustomerJson, Json) ?? DefaultCustomer; }
        catch (JsonException) { return DefaultCustomer; }
    }

    private static readonly ChatCustomerDto DefaultCustomer = new(null, "Diraco User", null, null, "ios", null, null, null, null, null);

    private static void SetCustomer(LiveChatConversation c, ChatCustomerDto customer)
    {
        c.CustomerJson = JsonSerializer.Serialize(customer, Json);
        c.SearchText = string.Join(' ', new[] { customer.Name, customer.Email, customer.ExternalUserId, customer.DeviceModel }.Where(s => !string.IsNullOrEmpty(s))).ToLowerInvariant();
        if (c.SearchText.Length > 600) c.SearchText = c.SearchText[..600];
    }

    public static ChatCustomerDto Normalize(ChatCustomerInput? input, ChatCustomerDto? existing)
    {
        Dictionary<string, string>? meta = existing?.Metadata;
        if (input?.Metadata is { } raw)
        {
            var merged = new Dictionary<string, string>(existing?.Metadata ?? new Dictionary<string, string>());
            var count = 0;
            foreach (var (k, v) in raw)
            {
                if (count >= MaxMetaEntries) break;
                var key = Clean(k, 64);
                var val = Clean(v.ValueKind == JsonValueKind.String ? v.GetString() : v.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined ? null : v.ToString(), MaxMetaValue);
                if (key is null || val is null) continue;
                merged[key] = val;
                count++;
            }
            meta = merged;
        }
        return new ChatCustomerDto(
            Clean(input?.ExternalUserId, 128) ?? existing?.ExternalUserId,
            Clean(input?.Name, MaxNameLength) ?? existing?.Name ?? "Diraco User",
            Clean(input?.Email, 160) ?? existing?.Email,
            Clean(input?.Locale, 24) ?? existing?.Locale,
            input?.Platform is not null ? Platform(input.Platform) : existing?.Platform ?? "ios",
            Clean(input?.AppVersion, 40) ?? existing?.AppVersion,
            Clean(input?.OsVersion, 40) ?? existing?.OsVersion,
            Clean(input?.DeviceModel, 80) ?? existing?.DeviceModel,
            Clean(input?.PushToken, 256) ?? existing?.PushToken,
            meta is { Count: > 0 } ? meta : null);
    }

    private static string Platform(string value) => value is "ios" or "android" or "web" or "other" ? value : "ios";

    public static string? Clean(string? value, int max)
    {
        if (value is null) return null;
        var trimmed = value.Trim();
        if (trimmed.Length == 0) return null;
        return trimmed.Length > max ? trimmed[..max] : trimmed;
    }

    public static string Preview(string body)
    {
        var compact = string.Join(' ', body.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        return compact.Length > 96 ? compact[..95] + "…" : compact;
    }

    private static string NewId(string prefix) => $"{prefix}_{Hex(10)}";
    private static string Hex(int bytes) => Convert.ToHexString(RandomNumberGenerator.GetBytes(bytes)).ToLowerInvariant();
    public static string Sha256(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value))).ToLowerInvariant();

    private static bool HashEquals(string raw, string storedHex)
    {
        var actual = Encoding.ASCII.GetBytes(Sha256(raw));
        var expected = Encoding.ASCII.GetBytes(storedHex ?? string.Empty);
        return actual.Length == expected.Length && CryptographicOperations.FixedTimeEquals(actual, expected);
    }

    public static ChatConversationDto ToDto(LiveChatConversation c) => new(
        c.Id, c.Status, c.Subject, ReadCustomer(c), c.AssignedAgent, c.UnreadForAgent, c.UnreadForCustomer,
        c.LastMessagePreview, c.LastMessageAtUtc, c.CreatedAtUtc, c.UpdatedAtUtc);

    public static ChatMessageDto ToDto(LiveChatMessage m) => new(
        m.Id, m.ConversationId, m.SenderRole, m.SenderName, m.Body, m.Internal ? true : null, m.ClientMessageId, m.CreatedAtUtc);

    public static ChatSdkKeyDto ToDto(LiveChatKey k) => new(k.Id, k.Name, k.Prefix, k.CreatedBy, k.CreatedAtUtc, k.LastUsedAtUtc, k.RevokedAtUtc);
}

public sealed class LiveChatException : Exception
{
    public LiveChatException(int status, string code, string message) : base(message)
    {
        Status = status;
        Code = code;
    }

    public int Status { get; }
    public string Code { get; }
}

// ---------------------------------------------------------------------- DTOs (same JSON as the Diraco Pay website had)

public sealed record ChatCustomerDto(
    string? ExternalUserId, string Name, string? Email, string? Locale, string Platform,
    string? AppVersion, string? OsVersion, string? DeviceModel, string? PushToken, Dictionary<string, string>? Metadata);

public sealed record ChatCustomerInput(
    string? ExternalUserId, string? Name, string? Email, string? Locale, string? Platform,
    string? AppVersion, string? OsVersion, string? DeviceModel, string? PushToken, Dictionary<string, JsonElement>? Metadata);

public sealed record ChatConversationDto(
    string Id, string Status, string? Subject, ChatCustomerDto Customer,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] string? AssignedAgent,
    int UnreadForAgent, int UnreadForCustomer, string LastMessagePreview,
    DateTime LastMessageAt, DateTime CreatedAt, DateTime UpdatedAt);

public sealed record ChatMessageDto(
    string Id, string ConversationId, string SenderRole, string SenderName, string Body, bool? Internal, string? ClientMessageId, DateTime CreatedAt);

public sealed record ChatSdkKeyDto(
    string Id, string Name, string Prefix, string CreatedBy, DateTime CreatedAt,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] DateTime? LastUsedAt,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.Never)] DateTime? RevokedAt);

public sealed record ChatCountsDto(int Open, int Pending, int Resolved, int Unread);
public sealed record ChatConversationSummaryDto(IReadOnlyList<ChatConversationDto> Conversations, ChatCountsDto Counts);
public sealed record ChatSessionDto(string SessionToken, ChatConversationDto Conversation, IReadOnlyList<ChatMessageDto> Messages, bool Resumed);
public sealed record ChatMessageResultDto(ChatConversationDto Conversation, ChatMessageDto Message);

public sealed record CreateChatSessionInput(string? SessionToken, string? Subject, string? InitialMessage, ChatCustomerInput? Customer);
public sealed record ChatMessageInput(string? Body, string? ClientMessageId);
public sealed record AgentMessageInput(string? Body, string? AgentName, bool? Internal, string? ClientMessageId);
public sealed record ChatTypingInput(bool IsTyping, string? SenderName);

/// <summary>A staff change to a conversation. <c>…Set</c> tells "leave as is" apart from "clear".</summary>
public sealed record ConversationPatchInput(string? Status, string? AssignedAgent, string? Subject, bool AssignedAgentSet, bool SubjectSet);

// ---------------------------------------------------------------------- Real time

/// <summary>Events in the shapes the SDK and admin expect (<c>type</c> plus fields).</summary>
public static class ChatEvents
{
    public static ChatEvent Hello() => new("hello", new { type = "hello", serverTime = DateTime.UtcNow });
    public static ChatEvent ConversationUpdated(ChatConversationDto c) => new("conversation.updated", new { type = "conversation.updated", conversation = c });
    public static ChatEvent MessageCreated(ChatConversationDto c, ChatMessageDto m) => new("message.created", new { type = "message.created", conversation = c, message = m });
    public static ChatEvent Typing(string id, string role, string name, bool isTyping) =>
        new("typing", new { type = "typing", conversationId = id, senderRole = role, senderName = name, isTyping, at = DateTime.UtcNow });
    public static ChatEvent Read(string id, string reader) => new("read", new { type = "read", conversationId = id, reader, at = DateTime.UtcNow });
}

public sealed record ChatEvent(string Type, object Payload)
{
    /// <summary>One Server-Sent Events frame: <c>event: type</c> and the JSON payload.</summary>
    public string ToSse() => $"event: {Type}\ndata: {JsonSerializer.Serialize(Payload, LiveChatService.Json)}\n\n";
}

/// <summary>
/// In-process publish/subscribe for the SSE streams. Staff streams get every event (internal notes too); a
/// customer's stream only gets events of their own conversation and never internal notes. With more than one API
/// instance, a staff member and a customer on different instances see each other's messages after a reload, not live.
/// </summary>
public sealed class LiveChatHub
{
    private readonly ConcurrentDictionary<Guid, Channel<ChatEvent>> _admins = new();
    private readonly ConcurrentDictionary<string, ConcurrentDictionary<Guid, Channel<ChatEvent>>> _conversations = new();

    public (ChannelReader<ChatEvent> Reader, IDisposable Subscription) SubscribeAdmin()
    {
        var id = Guid.NewGuid();
        var channel = NewChannel();
        _admins[id] = channel;
        return (channel.Reader, new Unsubscribe(() => { _admins.TryRemove(id, out _); channel.Writer.TryComplete(); }));
    }

    public (ChannelReader<ChatEvent> Reader, IDisposable Subscription) SubscribeConversation(string conversationId)
    {
        var id = Guid.NewGuid();
        var channel = NewChannel();
        var set = _conversations.GetOrAdd(conversationId, _ => new ConcurrentDictionary<Guid, Channel<ChatEvent>>());
        set[id] = channel;
        return (channel.Reader, new Unsubscribe(() =>
        {
            set.TryRemove(id, out _);
            if (set.IsEmpty) _conversations.TryRemove(new KeyValuePair<string, ConcurrentDictionary<Guid, Channel<ChatEvent>>>(conversationId, set));
            channel.Writer.TryComplete();
        }));
    }

    public void Publish(string conversationId, ChatEvent e, bool adminOnly)
    {
        foreach (var c in _admins.Values) c.Writer.TryWrite(e);
        if (adminOnly || !_conversations.TryGetValue(conversationId, out var set)) return;
        foreach (var c in set.Values) c.Writer.TryWrite(e);
    }

    /// <summary>A slow reader loses its oldest events instead of holding memory.</summary>
    private static Channel<ChatEvent> NewChannel() =>
        Channel.CreateBounded<ChatEvent>(new BoundedChannelOptions(256) { FullMode = BoundedChannelFullMode.DropOldest, SingleReader = true });

    private sealed class Unsubscribe(Action action) : IDisposable
    {
        private int _done;
        public void Dispose() { if (Interlocked.Exchange(ref _done, 1) == 0) action(); }
    }
}
