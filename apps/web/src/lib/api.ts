import { W1Client } from '@w1/sdk';

let clientInstance: W1Client | null = null;

export function getBrowserClient(): W1Client {
  if (clientInstance) return clientInstance;

  const baseUrl = typeof window !== 'undefined'
    ? (window as any).__W1_API_URL__ || 'http://localhost:5000'
    : 'http://localhost:5000';

  clientInstance = new W1Client({ baseUrl });
  return clientInstance;
}
