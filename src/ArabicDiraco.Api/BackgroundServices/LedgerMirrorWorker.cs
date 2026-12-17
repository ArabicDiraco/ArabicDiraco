using Microsoft.Extensions.Options;
using ArabicDiraco.Application.Banking;

namespace ArabicDiraco.Api.BackgroundServices;

/// <summary>
/// Copies new banking ledger transactions to the self-hosted Formance ledger every <c>Banking:Formance:IntervalSeconds</c>
/// seconds. Does nothing unless <c>Banking:Formance:Enabled</c> is true. A transaction that can't be copied is retried
/// with growing pauses; DIRACO's own ledger is never held up by the copy.
/// </summary>
public sealed class LedgerMirrorWorker : BackgroundService
{
    private readonly IServiceProvider _services;
    private readonly ILogger<LedgerMirrorWorker> _logger;
    private readonly FormanceOptions _options;

    public LedgerMirrorWorker(IServiceProvider services, ILogger<LedgerMirrorWorker> logger, IOptions<FormanceOptions> options)
    {
        _services = services;
        _logger = logger;
        _options = options.Value;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!_options.Enabled) return;
        var interval = TimeSpan.FromSeconds(Math.Clamp(_options.IntervalSeconds, 2, 3600));
        try { await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken); }
        catch (OperationCanceledException) { return; }
        while (!stoppingToken.IsCancellationRequested)
        {
            var sent = 0;
            try
            {
                using var scope = _services.CreateScope();
                sent = await scope.ServiceProvider.GetRequiredService<BankLedgerMirror>().RunOnceAsync(stoppingToken);
                if (sent > 0) _logger.LogInformation("Copied {Count} ledger transaction(s) to Formance.", sent);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                // Formance unreachable or the banking tables not there yet (first-run setup): try again later.
                _logger.LogWarning(ex, "Ledger copy to Formance skipped this round.");
            }
            // A full batch means more may be waiting: go again straight away.
            if (sent >= Math.Clamp(_options.BatchSize, 1, 500)) continue;
            try { await Task.Delay(interval, stoppingToken); }
            catch (OperationCanceledException) { break; }
        }
    }
}
