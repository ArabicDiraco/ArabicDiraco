using System.Threading.Channels;
using W1.Application.Interfaces;

namespace W1.Infrastructure.Services;

public class ChannelMediaProcessingQueue : IMediaProcessingQueue
{
    private readonly Channel<Guid> _channel;

    public ChannelMediaProcessingQueue()
    {
        var options = new BoundedChannelOptions(1000)
        {
            FullMode = BoundedChannelFullMode.Wait
        };
        _channel = Channel.CreateBounded<Guid>(options);
    }

    public ValueTask EnqueueAsync(Guid mediaId, CancellationToken ct = default)
    {
        return _channel.Writer.WriteAsync(mediaId, ct);
    }

    public ValueTask<Guid> DequeueAsync(CancellationToken ct = default)
    {
        return _channel.Reader.ReadAsync(ct);
    }
}
