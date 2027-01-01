import type { RequestHandler } from './$types';
import { chatscanEvents, getMergedStatus } from '$lib/server/chatscanEngine';

export const GET: RequestHandler = async ({ request }) => {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      // Initial snapshot
      try {
        const status = await getMergedStatus();
        send('status', status);
      } catch {
        // ignore initial error
      }

      const onRecord = (record: unknown) => send('record', record);
      const onBlock = (block: unknown) => send('block', block);
      const onRejection = (info: unknown) => send('rejection', info);

      chatscanEvents.on('record', onRecord);
      chatscanEvents.on('block', onBlock);
      chatscanEvents.on('rejection', onRejection);

      const heartbeat = setInterval(async () => {
        if (closed) return;
        try {
          const status = await getMergedStatus();
          send('status', status);
        } catch {
          send('ping', { ts: Date.now() });
        }
      }, 20_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        chatscanEvents.off('record', onRecord);
        chatscanEvents.off('block', onBlock);
        chatscanEvents.off('rejection', onRejection);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener('abort', cleanup);
    }
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no'
    }
  });
};
