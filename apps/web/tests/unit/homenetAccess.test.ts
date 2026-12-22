import { describe, expect, it } from 'vitest';
import { homenetClosed } from '$lib/server/homenetAccess';

const closed = (route: string, method: string, query = '') => homenetClosed(route, method, new URLSearchParams(query));

describe('homenet api access', () => {
  it('never lists or changes the requests people sent', () => {
    expect(closed('/api/homenet/leads', 'GET')).toBe(true);
    expect(closed('/api/homenet/leads', 'HEAD')).toBe(true);
    expect(closed('/api/homenet/leads/[id]', 'PATCH')).toBe(true);
    expect(closed('/api/homenet/leads/[id]', 'DELETE')).toBe(true);
    expect(closed('/api/homenet/leads', 'POST')).toBe(false);
  });

  it('keeps listings readable but not editable', () => {
    expect(closed('/api/homenet/properties', 'GET', 'purpose=rent&status=active')).toBe(false);
    expect(closed('/api/homenet/properties', 'GET', 'all=1')).toBe(true);
    expect(closed('/api/homenet/properties', 'GET', 'status=pending')).toBe(true);
    expect(closed('/api/homenet/properties', 'POST')).toBe(true);
    expect(closed('/api/homenet/properties/[id]', 'DELETE')).toBe(true);
    expect(closed('/api/homenet/agents/[id]', 'PATCH')).toBe(true);
    expect(closed('/api/chat/people', 'POST')).toBe(false);
  });
});
