using ArabicDiraco.Application.Diro;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Infrastructure.Diro;
using Microsoft.EntityFrameworkCore;

namespace ArabicDiraco.Api.BackgroundServices;

/// <summary>
/// Delivers DIRO events to merchants' endpoints: signed, retried with back-off, and dead after 8 tries (kept, and
/// retryable by hand). Each delivery is leased with a conditional update first, so two API instances never send it twice at once.
/// </summary>
public sealed class DiroWebhookWorker : BackgroundService
{
    private readonly IServiceProvider _services;
    private readonly ILogger<DiroWebhookWorker> _log;

    public DiroWebhookWorker(IServiceProvider services, ILogger<DiroWebhookWorker> log)
    {
        _services = services;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        while (!stop.IsCancellationRequested)
        {
            var sent = 0;
            try { sent = await RunOnceAsync(_services, stop); }
            catch (Exception e) when (e is not OperationCanceledException) { _log.LogError(e, "DIRO webhook delivery round failed"); }
            await Task.Delay(sent > 0 ? TimeSpan.FromMilliseconds(200) : TimeSpan.FromSeconds(3), stop);
        }
    }

    public static async Task<int> RunOnceAsync(IServiceProvider services, CancellationToken ct)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<IApplicationDbContext>();
        var hooks = scope.ServiceProvider.GetRequiredService<DiroWebhookService>();
        var sender = scope.ServiceProvider.GetRequiredService<DiroWebhookSender>();
        var now = DateTime.UtcNow;
        var due = await db.DiroWebhookDeliveries.AsNoTracking()
            .Where(d => (d.Status == "pending" || d.Status == "retrying") && d.NextAttemptAtUtc <= now)
            .OrderBy(d => d.NextAttemptAtUtc).Take(20).Select(d => new { d.Id, d.NextAttemptAtUtc }).ToListAsync(ct);
        var count = 0;
        foreach (var item in due)
        {
            var lease = DateTime.UtcNow.AddMinutes(2);
            var claimed = await db.DiroWebhookDeliveries.Where(d => d.Id == item.Id && d.NextAttemptAtUtc == item.NextAttemptAtUtc && (d.Status == "pending" || d.Status == "retrying"))
                .ExecuteUpdateAsync(s => s.SetProperty(d => d.NextAttemptAtUtc, lease), ct);
            if (claimed != 1) continue;
            var d = await db.DiroWebhookDeliveries.FirstAsync(x => x.Id == item.Id, ct);
            var evt = await db.DiroWebhookEvents.AsNoTracking().FirstAsync(e => e.Id == d.EventId, ct);
            var endpoint = await db.DiroWebhookEndpoints.AsNoTracking().FirstOrDefaultAsync(e => e.Id == d.EndpointId, ct);
            d.Attempts++;
            d.UpdatedAtUtc = DateTime.UtcNow;
            if (endpoint is null || endpoint.Status != "active")
            {
                d.Status = "dead";
                d.LastError = "The endpoint was disabled or deleted.";
            }
            else
            {
                var result = await sender.SendAsync(endpoint.Url, hooks.Secret(endpoint), evt.PublicId, d.Id, evt.PayloadJson, ct);
                d.ResponseStatus = result.Status;
                d.DurationMs = result.DurationMs;
                d.LastError = result.Error;
                if (result.Delivered)
                {
                    d.Status = "delivered";
                    d.DeliveredAtUtc = DateTime.UtcNow;
                }
                else if (result.Retry && DiroWebhookService.NextDelay(d.Attempts) is { } wait)
                {
                    d.Status = "retrying";
                    d.NextAttemptAtUtc = DateTime.UtcNow.Add(wait);
                }
                else d.Status = "dead";
            }
            await db.SaveChangesAsync(ct);
            count++;
        }
        return count;
    }
}

/// <summary>Every minute: reads back payments that stayed open past their expiry, and marks them expired only if the provider agrees they were not paid.</summary>
public sealed class DiroExpiryWorker : BackgroundService
{
    private readonly IServiceProvider _services;
    private readonly ILogger<DiroExpiryWorker> _log;

    public DiroExpiryWorker(IServiceProvider services, ILogger<DiroExpiryWorker> log)
    {
        _services = services;
        _log = log;
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        while (!stop.IsCancellationRequested)
        {
            try
            {
                using var scope = _services.CreateScope();
                var n = await scope.ServiceProvider.GetRequiredService<DiroEngine>().ExpireStaleAsync(stop);
                if (n > 0) _log.LogInformation("DIRO: {Count} open payments checked past their expiry", n);
            }
            catch (Exception e) when (e is not OperationCanceledException) { _log.LogError(e, "DIRO expiry round failed"); }
            await Task.Delay(TimeSpan.FromMinutes(1), stop);
        }
    }
}
