using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Text;
using ArabicDiraco.Application.Diro;
using ArabicDiraco.Infrastructure.Services;

namespace ArabicDiraco.Infrastructure.Diro;

public sealed record DiroSendResult(bool Delivered, int? Status, long DurationMs, string? Error, bool Retry);

/// <summary>
/// Posts one signed DIRO event to a merchant's endpoint. The address is checked when the connection is made (not only
/// when the URL is saved), so a name that later points at a private network is refused. Redirects are not followed.
/// </summary>
public sealed class DiroWebhookSender
{
    public const string ClientName = "diro-webhooks";
    private readonly IHttpClientFactory _factory;

    public DiroWebhookSender(IHttpClientFactory factory) => _factory = factory;

    /// <summary>For local development and tests only: lets endpoints on loopback and private networks receive events.</summary>
    public static bool AllowPrivateTargets { get; set; }

    public static SocketsHttpHandler Handler() => new()
    {
        AllowAutoRedirect = false,
        UseCookies = false,
        ConnectTimeout = TimeSpan.FromSeconds(5),
        PooledConnectionLifetime = TimeSpan.FromMinutes(2),
        ConnectCallback = async (ctx, ct) =>
        {
            var addresses = await Dns.GetHostAddressesAsync(ctx.DnsEndPoint.Host, ct);
            var allowed = addresses.Where(a => AllowPrivateTargets || !Restricted(a)).ToArray();
            if (allowed.Length == 0) throw new HttpRequestException($"{ctx.DnsEndPoint.Host} points at a private or reserved network.");
            var socket = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
            try
            {
                await socket.ConnectAsync(allowed, ctx.DnsEndPoint.Port, ct);
                return new NetworkStream(socket, ownsSocket: true);
            }
            catch
            {
                socket.Dispose();
                throw;
            }
        }
    };

    public static bool Restricted(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (WebhookDeliveryClient.IsPrivateOrRestrictedIp(ip) || ip.Equals(IPAddress.Any) || ip.Equals(IPAddress.IPv6Any) || ip.Equals(IPAddress.Broadcast)) return true;
        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            var b = ip.GetAddressBytes();
            if (b[0] == 100 && b[1] >= 64 && b[1] <= 127) return true; // carrier-grade NAT
            if (b[0] >= 224) return true; // multicast and reserved
            if (b[0] == 192 && b[1] == 0 && b[2] == 0) return true;
            if (b[0] == 198 && b[1] is 18 or 19) return true;
        }
        return false;
    }

    public async Task<DiroSendResult> SendAsync(string url, string secret, string eventId, Guid deliveryId, string payload, CancellationToken ct)
    {
        var sw = Stopwatch.StartNew();
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme is not ("https" or "http") || !string.IsNullOrEmpty(uri.UserInfo))
            return new DiroSendResult(false, null, 0, "Not a valid endpoint URL.", false);
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        using var req = new HttpRequestMessage(HttpMethod.Post, uri) { Content = new StringContent(payload, Encoding.UTF8, "application/json") };
        req.Headers.TryAddWithoutValidation(DiroSignatures.Header, DiroSignatures.HeaderValue(secret, ts, payload));
        req.Headers.TryAddWithoutValidation("Diro-Event-Id", eventId);
        req.Headers.TryAddWithoutValidation("Diro-Delivery-Id", deliveryId.ToString());
        req.Headers.TryAddWithoutValidation("User-Agent", "DIRO-Webhooks/1.0");
        try
        {
            using var res = await _factory.CreateClient(ClientName).SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
            var code = (int)res.StatusCode;
            if (res.IsSuccessStatusCode) return new DiroSendResult(true, code, sw.ElapsedMilliseconds, null, false);
            // 4xx other than timeouts and rate limits won't get better by themselves, but a merchant may fix their
            // endpoint, so they are retried on the same schedule; 410 Gone stops at once.
            return new DiroSendResult(false, code, sw.ElapsedMilliseconds, $"HTTP {code}", code != 410);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException && !ct.IsCancellationRequested)
        {
            return new DiroSendResult(false, null, sw.ElapsedMilliseconds, e is TaskCanceledException ? "Timed out after 10 s." : e.Message, true);
        }
    }
}
