using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using ArabicDiraco.Application.Interfaces;
using ArabicDiraco.Domain.Entities;
using ArabicDiraco.Domain.Enums;
using ArabicDiraco.Infrastructure.Services;

namespace ArabicDiraco.Api.BackgroundServices;

public class OutboxProcessingWorker : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<OutboxProcessingWorker> _logger;

    public OutboxProcessingWorker(
        IServiceProvider serviceProvider,
        ILogger<OutboxProcessingWorker> logger)
    {
        _serviceProvider = serviceProvider;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("OutboxProcessingWorker started.");

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _serviceProvider.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<IApplicationDbContext>();
                var now = DateTime.UtcNow;

                // Query pending or retryable outbox messages ordered by Priority descending then CreatedAtUtc ascending
                var pendingMessages = await db.OutboxMessages
                    .Where(m => m.ProcessedAtUtc == null &&
                                (m.NextRetryAtUtc == null || m.NextRetryAtUtc <= now) &&
                                m.Attempts < m.MaxAttempts)
                    .OrderByDescending(m => m.Priority)
                    .ThenBy(m => m.CreatedAtUtc)
                    .Take(20)
                    .ToListAsync(stoppingToken);

                if (pendingMessages.Count > 0)
                {
                    foreach (var msg in pendingMessages)
                    {
                        using var activity = ArabicDiracoTelemetry.StartActivity($"ProcessOutbox_{msg.Type}");
                        try
                        {
                            msg.Attempts++;
                            await DispatchOutboxEventAsync(scope.ServiceProvider, msg, stoppingToken);
                            msg.ProcessedAtUtc = DateTime.UtcNow;
                            msg.Error = null;
                            ArabicDiracoTelemetry.OutboxEventsProcessed.Add(1);
                        }
                        catch (Exception ex)
                        {
                            ArabicDiracoTelemetry.OutboxEventsFailed.Add(1);
                            msg.Error = ex.Message.Length > 500 ? ex.Message[..500] : ex.Message;
                            // Exponential backoff: 2^attempts * 5 seconds
                            var backoffSeconds = Math.Pow(2, msg.Attempts) * 5;
                            msg.NextRetryAtUtc = DateTime.UtcNow.AddSeconds(backoffSeconds);

                            _logger.LogWarning(ex, "Failed to process outbox message {Id} (Type: {Type}, Attempt: {Attempt}/{Max})",
                                msg.Id, msg.Type, msg.Attempts, msg.MaxAttempts);
                        }
                    }

                    await db.SaveChangesAsync(stoppingToken);
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Unexpected error in OutboxProcessingWorker loop.");
            }

            await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
        }
    }

    private static async Task DispatchOutboxEventAsync(IServiceProvider sp, OutboxMessage message, CancellationToken ct)
    {
        // Route to handlers based on event type idempotently
        switch (message.Type)
        {
            case "EpisodePublished":
            case "ArticlePublished":
                var notifService = sp.GetRequiredService<INotificationService>();
                // Dispatch notification to followers
                break;

            case "PaymentCompleted":
            case "SubscriptionCreated":
            case "ContentPurchased":
                var analyticsPipeline = sp.GetRequiredService<IAnalyticsPipelineService>();
                // Record revenue and entitlement metrics
                break;

            case "CreatorVerified":
                // Handle badge or verification state
                break;

            default:
                // Generic domain event handled
                break;
        }

        await Task.CompletedTask;
    }
}
