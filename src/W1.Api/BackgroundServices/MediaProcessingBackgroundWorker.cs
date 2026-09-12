using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using W1.Application.Interfaces;

namespace W1.Api.BackgroundServices;

public class MediaProcessingBackgroundWorker : BackgroundService
{
    private readonly IMediaProcessingQueue _queue;
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<MediaProcessingBackgroundWorker> _logger;
    private readonly string _workerId = $"worker_{Guid.NewGuid():N}";

    public MediaProcessingBackgroundWorker(
        IMediaProcessingQueue queue,
        IServiceProvider serviceProvider,
        ILogger<MediaProcessingBackgroundWorker> logger)
    {
        _queue = queue;
        _serviceProvider = serviceProvider;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("MediaProcessingBackgroundWorker started with ID {WorkerId}.", _workerId);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                // Wait for either a queued signal or run periodic check
                var dequeuedTask = _queue.DequeueAsync(stoppingToken).AsTask();
                var delayTask = Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);

                await Task.WhenAny(dequeuedTask, delayTask);

                // Process all claimed jobs available in database
                while (!stoppingToken.IsCancellationRequested)
                {
                    using var scope = _serviceProvider.CreateScope();
                    var jobService = scope.ServiceProvider.GetRequiredService<IMediaProcessingJobService>();
                    var processor = scope.ServiceProvider.GetRequiredService<IMediaProcessor>();

                    var job = await jobService.ClaimNextJobAsync(_workerId, stoppingToken);
                    if (job == null)
                        break; // No more queued jobs ready for claim

                    _logger.LogInformation("Worker {WorkerId} processing job {JobId} for media {MediaId}",
                        _workerId, job.Id, job.MediaId);

                    try
                    {
                        await jobService.UpdateProgressAsync(job.Id, 20, stoppingToken);
                        await processor.ProcessMediaAsync(job.MediaId, stoppingToken);
                        await jobService.CompleteJobAsync(job.Id, stoppingToken);
                    }
                    catch (Exception ex)
                    {
                        var isPermanent = ex is FormatException or NotSupportedException or ArgumentException;
                        await jobService.FailJobAsync(job.Id, ex, isPermanent, stoppingToken);
                    }
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Unexpected error in MediaProcessingBackgroundWorker loop.");
                await Task.Delay(1000, stoppingToken);
            }
        }

        _logger.LogInformation("MediaProcessingBackgroundWorker {WorkerId} stopped.", _workerId);
    }
}

