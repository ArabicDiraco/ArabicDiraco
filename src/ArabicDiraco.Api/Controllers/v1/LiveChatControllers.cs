using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ArabicDiraco.Application.LiveChat;

namespace ArabicDiraco.Api.Controllers.v1;

/// <summary>
/// Live Chat for apps (the Diro iOS SDK), the same API the Diraco Pay website served before.
/// Start: <c>X-Diraco-Chat-Key: dlive_pk_…</c>. After that: <c>X-Diraco-Chat-Session: dlive_st_…</c> (or <c>Authorization: Bearer</c>).
/// </summary>
[ApiController]
[Route("api/v1/live-chat")]
[EnableRateLimiting("public")]
[Produces("application/json")]
public class LiveChatController : ControllerBase
{
    private static int _seeded;
    private readonly LiveChatService _chat;
    private readonly LiveChatHub _hub;
    private readonly IConfiguration _config;

    public LiveChatController(LiveChatService chat, LiveChatHub hub, IConfiguration config)
    {
        _chat = chat;
        _hub = hub;
        _config = config;
    }

    /// <summary>Starts a chat session, or resumes one when a valid <c>sessionToken</c> is sent.</summary>
    [HttpPost("sessions")]
    public Task<IActionResult> Session([FromBody] CreateChatSessionInput? input, CancellationToken ct) => LiveChatHttp.Run(async () =>
    {
        if (Interlocked.Exchange(ref _seeded, 1) == 0) await _chat.EnsureSeedKeyAsync(_config["LiveChat:SdkKey"], ct);
        var result = await _chat.CreateOrResumeSessionAsync(LiveChatHttp.Secret(Request, "X-Diraco-Chat-Key"), input, ct);
        return new ObjectResult(result) { StatusCode = result.Resumed ? 200 : 201 };
    });

    /// <summary>The conversation and its messages (never internal notes); <c>?after=msg_…</c> for newer ones only.</summary>
    [HttpGet("conversations/{id}")]
    public Task<IActionResult> Get(string id, [FromQuery] string? after, CancellationToken ct) => LiveChatHttp.Run(async () =>
    {
        var conv = await _chat.VerifyCustomerSessionAsync(id, LiveChatHttp.Secret(Request, "X-Diraco-Chat-Session"), ct);
        return Ok(new { conversation = LiveChatService.ToDto(conv), messages = await _chat.MessagesAsync(id, false, after, ct) });
    });

    [HttpPost("conversations/{id}/messages")]
    public Task<IActionResult> Send(string id, [FromBody] ChatMessageInput? input, CancellationToken ct) => LiveChatHttp.Run(async () =>
        new ObjectResult(await _chat.SendCustomerMessageAsync(id, LiveChatHttp.Secret(Request, "X-Diraco-Chat-Session"), input, ct)) { StatusCode = 201 });

    [HttpPatch("conversations/{id}/customer")]
    public Task<IActionResult> Customer(string id, [FromBody] ChatCustomerInput? input, CancellationToken ct) => LiveChatHttp.Run(async () =>
        Ok(new { conversation = await _chat.UpdateCustomerAsync(id, LiveChatHttp.Secret(Request, "X-Diraco-Chat-Session"), input, ct) }));

    [HttpPost("conversations/{id}/read")]
    public Task<IActionResult> Read(string id, CancellationToken ct) => LiveChatHttp.Run(async () =>
    {
        await _chat.VerifyCustomerSessionAsync(id, LiveChatHttp.Secret(Request, "X-Diraco-Chat-Session"), ct);
        return Ok(new { conversation = await _chat.MarkReadAsync(id, "customer", ct) });
    });

    [HttpPost("conversations/{id}/typing")]
    public Task<IActionResult> Typing(string id, [FromBody] ChatTypingInput? input, CancellationToken ct) => LiveChatHttp.Run(async () =>
    {
        await _chat.VerifyCustomerSessionAsync(id, LiveChatHttp.Secret(Request, "X-Diraco-Chat-Session"), ct);
        await _chat.SetTypingAsync(id, "customer", null, input?.IsTyping == true, ct);
        return Ok(new { ok = true });
    });

    /// <summary>Server-Sent Events for one conversation (<c>?session=</c> for a browser EventSource).</summary>
    [HttpGet("conversations/{id}/stream")]
    [DisableRateLimiting]
    public async Task Stream(string id, [FromQuery] string? session, CancellationToken ct)
    {
        try
        {
            await _chat.VerifyCustomerSessionAsync(id, LiveChatHttp.Secret(Request, "X-Diraco-Chat-Session") ?? session, ct);
        }
        catch (LiveChatException e)
        {
            Response.StatusCode = e.Status;
            await Response.WriteAsJsonAsync(new { error = e.Code, message = e.Message }, ct);
            return;
        }
        var (reader, sub) = _hub.SubscribeConversation(id);
        using (sub) await LiveChatHttp.StreamAsync(Response, reader, ct);
    }
}

/// <summary>Live Chat for staff in the admin: inbox, replies and internal notes, status, SDK keys, real time.</summary>
[ApiController]
[Route("api/v1/admin/live-chat")]
[Authorize(Policy = "Moderator")]
[Produces("application/json")]
public class AdminLiveChatController : ControllerBase
{
    private readonly LiveChatService _chat;
    private readonly LiveChatHub _hub;

    public AdminLiveChatController(LiveChatService chat, LiveChatHub hub)
    {
        _chat = chat;
        _hub = hub;
    }

    private string Staff => User.FindFirstValue(ClaimTypes.Email) ?? User.FindFirstValue("email") ?? User.Identity?.Name ?? "staff";
    private string StaffName => User.FindFirstValue("display_name") ?? User.FindFirstValue(ClaimTypes.GivenName) ?? User.Identity?.Name ?? Staff;

    [HttpGet("conversations")]
    public Task<IActionResult> List([FromQuery] string? status, [FromQuery] string? q, CancellationToken ct) => LiveChatHttp.Run(async () =>
        Ok(await _chat.ListConversationsAsync(status, q, ct)));

    [HttpGet("conversations/{id}")]
    public Task<IActionResult> Get(string id, CancellationToken ct) => LiveChatHttp.Run(async () =>
        Ok(new { conversation = await _chat.GetConversationAsync(id, ct), messages = await _chat.MessagesAsync(id, true, null, ct) }));

    /// <summary>Status (open, pending, resolved), assigned agent and subject. Leave a field out to keep it.</summary>
    [HttpPatch("conversations/{id}")]
    public Task<IActionResult> Patch(string id, [FromBody] JsonElement body, CancellationToken ct) => LiveChatHttp.Run(async () =>
    {
        string? Str(string name) => body.ValueKind == JsonValueKind.Object && body.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        bool Has(string name) => body.ValueKind == JsonValueKind.Object && body.TryGetProperty(name, out _);
        var patch = new ConversationPatchInput(Str("status"), Str("assignedAgent"), Str("subject"), Has("assignedAgent"), Has("subject"));
        return Ok(new { conversation = await _chat.UpdateConversationAsync(id, patch, Staff, ct) });
    });

    [HttpPost("conversations/{id}/messages")]
    public Task<IActionResult> Reply(string id, [FromBody] AgentMessageInput? input, CancellationToken ct) => LiveChatHttp.Run(async () =>
        new ObjectResult(await _chat.SendAgentMessageAsync(id, input is null ? null : input with { AgentName = null }, StaffName, ct)) { StatusCode = 201 });

    [HttpPost("conversations/{id}/read")]
    public Task<IActionResult> Read(string id, CancellationToken ct) => LiveChatHttp.Run(async () =>
        Ok(new { conversation = await _chat.MarkReadAsync(id, "agent", ct) }));

    [HttpPost("conversations/{id}/typing")]
    public Task<IActionResult> Typing(string id, [FromBody] ChatTypingInput? input, CancellationToken ct) => LiveChatHttp.Run(async () =>
    {
        await _chat.SetTypingAsync(id, "agent", StaffName, input?.IsTyping == true, ct);
        return Ok(new { ok = true });
    });

    [HttpGet("keys")]
    public Task<IActionResult> Keys(CancellationToken ct) => LiveChatHttp.Run(async () => Ok(new { keys = await _chat.ListKeysAsync(ct) }));

    /// <summary>A new SDK key. The secret is shown once, in this answer only.</summary>
    [HttpPost("keys")]
    [Authorize(Policy = "AdminOnly")]
    public Task<IActionResult> CreateKey([FromBody] JsonElement body, CancellationToken ct) => LiveChatHttp.Run(async () =>
    {
        var name = body.ValueKind == JsonValueKind.Object && body.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String ? n.GetString() : null;
        var (key, secret) = await _chat.CreateKeyAsync(name, Staff, ct);
        return new ObjectResult(new { key, secret }) { StatusCode = 201 };
    });

    [HttpDelete("keys/{id}")]
    [Authorize(Policy = "AdminOnly")]
    public Task<IActionResult> RevokeKey(string id, CancellationToken ct) => LiveChatHttp.Run(async () =>
        Ok(new { key = await _chat.RevokeKeyAsync(id, ct) }));

    /// <summary>Every Live Chat event, internal notes included, as Server-Sent Events (read with fetch and the bearer token).</summary>
    [HttpGet("stream")]
    public async Task Stream(CancellationToken ct)
    {
        var (reader, sub) = _hub.SubscribeAdmin();
        using (sub) await LiveChatHttp.StreamAsync(Response, reader, ct);
    }
}

internal static class LiveChatHttp
{
    public static readonly TimeSpan Heartbeat = TimeSpan.FromSeconds(20);

    public static string? Secret(HttpRequest request, string header)
    {
        var direct = request.Headers[header].ToString().Trim();
        if (direct.Length > 0) return direct;
        var auth = request.Headers.Authorization.ToString();
        return auth.StartsWith("Bearer ", StringComparison.Ordinal) && auth.Length > 7 ? auth[7..].Trim() : null;
    }

    public static async Task<IActionResult> Run(Func<Task<IActionResult>> action)
    {
        try { return await action(); }
        catch (LiveChatException e) { return new ObjectResult(new { error = e.Code, message = e.Message }) { StatusCode = e.Status }; }
    }

    public static async Task StreamAsync(HttpResponse response, System.Threading.Channels.ChannelReader<ChatEvent> reader, CancellationToken ct)
    {
        response.StatusCode = 200;
        response.Headers.ContentType = "text/event-stream; charset=utf-8";
        response.Headers.CacheControl = "no-cache, no-transform";
        response.Headers["X-Accel-Buffering"] = "no";
        await Write(response, ChatEvents.Hello().ToSse(), ct);
        try
        {
            while (!ct.IsCancellationRequested)
            {
                using var wait = CancellationTokenSource.CreateLinkedTokenSource(ct);
                wait.CancelAfter(Heartbeat);
                try
                {
                    if (!await reader.WaitToReadAsync(wait.Token)) return;
                    while (reader.TryRead(out var e)) await Write(response, e.ToSse(), ct);
                }
                catch (OperationCanceledException) when (!ct.IsCancellationRequested)
                {
                    await Write(response, $": ping {DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}\n\n", ct);
                }
            }
        }
        catch (OperationCanceledException) { }
    }

    private static async Task Write(HttpResponse response, string text, CancellationToken ct)
    {
        await response.Body.WriteAsync(Encoding.UTF8.GetBytes(text), ct);
        await response.Body.FlushAsync(ct);
    }
}
