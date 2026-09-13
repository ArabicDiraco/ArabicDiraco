using Microsoft.AspNetCore.SignalR;
using W1.Api.Hubs;
using W1.Application.Interfaces;

namespace W1.Api.Realtime;

public sealed class SignalRContentRealtimePublisher : IContentRealtimePublisher
{
    private readonly IHubContext<ContentHub> _hub;

    public SignalRContentRealtimePublisher(IHubContext<ContentHub> hub)
    {
        _hub = hub;
    }

    public Task PublishAsync(ContentRealtimeEvent change, CancellationToken cancellationToken = default)
    {
        return _hub.Clients.All.SendAsync("ContentChanged", change, cancellationToken);
    }
}
