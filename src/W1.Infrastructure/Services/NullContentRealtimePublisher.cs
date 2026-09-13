using W1.Application.Interfaces;

namespace W1.Infrastructure.Services;

public sealed class NullContentRealtimePublisher : IContentRealtimePublisher
{
    public Task PublishAsync(ContentRealtimeEvent change, CancellationToken cancellationToken = default)
        => Task.CompletedTask;
}
