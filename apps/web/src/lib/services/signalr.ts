import * as signalR from '@microsoft/signalr';
import { browser } from '$app/environment';
import { getApiUrl } from '$lib/api';

export interface RadioNowPlayingEvent {
  stationId: string;
  trackTitle: string;
  artistName?: string;
  albumArtUrl?: string;
}

export interface NotificationEvent {
  id: string;
  title: string;
  message: string;
  type: string;
  targetUrl?: string;
  createdAtUtc: string;
}

export function createRadioHub(callbacks: {
  onNowPlaying?: (event: RadioNowPlayingEvent) => void;
  onListenerCount?: (stationId: string, count: number) => void;
}) {
  if (!browser || !getApiUrl()) return null;

  const url = `${getApiUrl()}/hubs/radio`;
  const connection = new signalR.HubConnectionBuilder()
    .withUrl(url)
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(signalR.LogLevel.None)
    .build();

  if (callbacks.onNowPlaying) {
    connection.on('ReceiveNowPlaying', (event: RadioNowPlayingEvent) => {
      callbacks.onNowPlaying?.(event);
    });
  }

  if (callbacks.onListenerCount) {
    connection.on('ReceiveListenerCount', (stationId: string, count: number) => {
      callbacks.onListenerCount?.(stationId, count);
    });
  }

  // The page asks for a station before the connection is there, and after a break it has to be asked again.
  let wanted: string | null = null;
  const join = async () => {
    if (wanted && connection.state === signalR.HubConnectionState.Connected) await connection.invoke('JoinStationGroup', wanted).catch(() => {});
  };
  connection.onreconnected(join);
  connection
    .start()
    .then(join)
    .catch(() => {
      // Non-fatal if offline
    });

  return {
    connection,
    joinStation: (stationId: string) => {
      wanted = stationId;
      return join();
    },
    leaveStation: async (stationId: string) => {
      if (wanted === stationId) wanted = null;
      if (connection.state === signalR.HubConnectionState.Connected) {
        await connection.invoke('LeaveStationGroup', stationId).catch(() => {});
      }
    },
    disconnect: () => {
      connection.stop().catch(() => {});
    }
  };
}

export function createContentHub(onChange: (event: ContentChangedEvent) => void) {
  if (!browser || !getApiUrl()) return null;

  const url = `${getApiUrl()}/hubs/content`;
  const connection = new signalR.HubConnectionBuilder()
    .withUrl(url)
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(signalR.LogLevel.None)
    .build();

  connection.on('ContentChanged', (event: ContentChangedEvent) => {
    onChange(event);
  });

  connection.start().catch(() => {
    // Non-fatal if the API is offline
  });

  return {
    connection,
    disconnect: () => {
      connection.stop().catch(() => {});
    }
  };
}

export interface ContentChangedEvent {
  contentType: string;
  id: string;
  action: string;
  slug?: string;
  title?: string;
}

export function createNotificationHub(accessToken?: string, onNotification?: (event: NotificationEvent) => void) {
  if (!browser || !accessToken || !getApiUrl()) return null;

  const url = `${getApiUrl()}/hubs/notifications`;
  const connection = new signalR.HubConnectionBuilder()
    .withUrl(url, {
      accessTokenFactory: () => accessToken
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(signalR.LogLevel.None)
    .build();

  if (onNotification) {
    connection.on('ReceiveNotification', (event: NotificationEvent) => {
      onNotification(event);
    });
  }

  connection.start().catch(() => {});

  return {
    connection,
    disconnect: () => {
      connection.stop().catch(() => {});
    }
  };
}
