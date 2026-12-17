using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Api.BackgroundServices;

/// <summary>
/// Applies what the server clock decides for crypto withdrawal security every 30 seconds: whitelisted addresses whose
/// waiting time passed become active, ended holds close, scheduled unlocks happen, and held withdrawals are scored
/// again (approved when still safe, sent to the security team when not). Reads by the customer do the same for them.
/// </summary>
public sealed class BankSecurityWorker : BackgroundService
{
    private readonly IServiceProvider _services;
    private readonly ILogger<BankSecurityWorker> _logger;

    public BankSecurityWorker(IServiceProvider services, ILogger<BankSecurityWorker> logger)
    {
        _services = services;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try { await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken); }
        catch (OperationCanceledException) { return; }
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _services.CreateScope();
                var done = await scope.ServiceProvider.GetRequiredService<BankSecurityService>().SweepAllAsync(stoppingToken);
                if (done > 0) _logger.LogInformation("Crypto security: time-based changes applied for {Count} customer(s).", done);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                // The banking tables may not exist yet (first-run setup): try again next round.
                _logger.LogWarning(ex, "Crypto security sweep skipped this round.");
            }
            try { await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken); }
            catch (OperationCanceledException) { break; }
        }
    }
}
