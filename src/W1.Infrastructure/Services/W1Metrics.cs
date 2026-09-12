using System.Diagnostics;
using System.Diagnostics.Metrics;

namespace W1.Infrastructure.Services;

public static class W1Telemetry
{
    public const string ServiceName = "W1.Platform";
    public const string ServiceVersion = "1.0.0";

    // OpenTelemetry Tracing ActivitySource
    public static readonly ActivitySource ActivitySource = new(ServiceName, ServiceVersion);

    // OpenTelemetry Metrics Meter
    public static readonly Meter Meter = new(ServiceName, ServiceVersion);

    // Metric Instruments
    public static readonly Counter<long> RequestCount =
        Meter.CreateCounter<long>("w1.requests.total", description: "Total HTTP requests received");

    public static readonly Histogram<double> RequestDurationMs =
        Meter.CreateHistogram<double>("w1.requests.duration_ms", unit: "ms", description: "HTTP request latency in milliseconds");

    public static readonly Counter<long> ErrorCount =
        Meter.CreateCounter<long>("w1.errors.total", description: "Total unhandled or 5xx application errors");

    public static readonly Counter<long> AuthFailures =
        Meter.CreateCounter<long>("w1.auth.failures.total", description: "Total authentication failures or suspicious login attempts");

    public static readonly Counter<long> UploadFailures =
        Meter.CreateCounter<long>("w1.uploads.failures.total", description: "Total failed media uploads");

    public static readonly Counter<long> MediaProcessingFailures =
        Meter.CreateCounter<long>("w1.media.processing_failures.total", description: "Total media transcoding or processing failures");

    public static readonly Counter<long> PaymentFailures =
        Meter.CreateCounter<long>("w1.payments.failures.total", description: "Total failed payment transactions or webhook errors");

    public static readonly Counter<long> OutboxEventsProcessed =
        Meter.CreateCounter<long>("w1.outbox.processed.total", description: "Total outbox messages successfully delivered");

    public static readonly Counter<long> OutboxEventsFailed =
        Meter.CreateCounter<long>("w1.outbox.failed.total", description: "Total outbox message processing failures");

    public static Activity? StartActivity(string operationName, ActivityKind kind = ActivityKind.Internal)
    {
        return ActivitySource.StartActivity(operationName, kind);
    }
}
