using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Api.BackgroundServices;

/// <summary>
/// The monthly fee scheduler: every 5 minutes it starts plans that can start, sends reminders, bills what is due today
/// (Gulf time) and retries failed fees on the policy's schedule. Running it again never bills a month twice.
/// Off with <c>Banking:BillingWorker=false</c>.
/// </summary>
public sealed class BillingWorker : BackgroundService
{
    private readonly IServiceProvider _services;
    private readonly ILogger<BillingWorker> _logger;

    public BillingWorker(IServiceProvider services, ILogger<BillingWorker> logger)
    {
        _services = services;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try { await Task.Delay(TimeSpan.FromSeconds(20), stoppingToken); }
        catch (OperationCanceledException) { return; }
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _services.CreateScope();
                var run = await scope.ServiceProvider.GetRequiredService<BillingService>().RunAsync(stoppingToken);
                if (run.Invoiced + run.Collected + run.Failed + run.Activated + run.Reminders > 0)
                    _logger.LogInformation("Billing: {Activated} started, {Invoiced} invoiced, {Collected} collected, {Failed} failed, {Reminders} reminders.",
                        run.Activated, run.Invoiced, run.Collected, run.Failed, run.Reminders);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Billing run skipped this round.");
            }
            try { await Task.Delay(TimeSpan.FromMinutes(5), stoppingToken); }
            catch (OperationCanceledException) { break; }
        }
    }
}
