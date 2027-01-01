import type { RequestHandler } from './$types';
import { v1Error, v1Ok } from '$lib/server/apiV1';
import { canLocals } from '$lib/server/core/rbac';
import { listRealtimeEvents, subscribeRealtime, type RealtimeTopic } from '$lib/server/global/realtimeBus';

/**
 * GET /api/v1/realtime/events — Real-time telecom updates for Website, iOS, Android & Admin.
 * Supports JSON polling (default) and Server-Sent Events (`?stream=1`).
 */
export const GET: RequestHandler = async (event) => {
  const isAdmin = canLocals(event.locals, 'system:metrics') || canLocals(event.locals, 'system:audit');
  const user = event.locals.user;
  if (!user && !isAdmin) {
    return v1Error(event, 401, 'UNAUTHORIZED', 'Sign in required.');
  }

  const ownerScope = isAdmin ? '*' : user!.id;
  const topic = (event.url.searchParams.get('topic') as RealtimeTopic | null) ?? undefined;
  const since = event.url.searchParams.get('since') ?? undefined;
  const wantsStream = event.url.searchParams.get('stream') === '1';

  if (!wantsStream) {
    const events = await listRealtimeEvents({ ownerScope, topic, since, limit: 50 });
    return v1Ok(event, { scope: isAdmin ? 'admin' : 'customer', count: events.length, events }, 200, {
      'cache-control': 'private, no-store'
    });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ ok: true, scope: ownerScope })}\n\n`));
      const unsubscribe = subscribeRealtime((ev) => {
        if (ownerScope !== '*' && ev.ownerScope !== ownerScope) return;
        if (topic && ev.topic !== topic) return;
        controller.enqueue(encoder.encode(`id: ${ev.id}\nevent: ${ev.topic}\ndata: ${JSON.stringify(ev)}\n\n`));
      });
      const heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(': heartbeat\n\n'));
      }, 20_000);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };
    },
    cancel() {
      cleanup?.();
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive'
    }
  });
};
