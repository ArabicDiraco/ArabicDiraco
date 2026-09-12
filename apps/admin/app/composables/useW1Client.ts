import { W1Client } from '@w1/sdk';

let clientInstance: W1Client | null = null;

export const useW1Client = (): W1Client => {
  const config = useRuntimeConfig();
  const baseUrl = import.meta.server
    ? (config.w1InternalApiUrl || 'http://localhost:5000')
    : (config.public?.w1ApiUrl || 'http://localhost:5000');

  const tokenCookie = useCookie<string | null>('w1_admin_token', { readonly: true });

  if (import.meta.server) {
    return new W1Client({
      baseUrl,
      accessToken: tokenCookie.value || undefined,
    });
  }

  if (!clientInstance) {
    clientInstance = new W1Client({
      baseUrl,
      accessToken: tokenCookie.value || undefined,
    });
  } else if (tokenCookie.value) {
    clientInstance.setAccessToken(tokenCookie.value);
  }

  return clientInstance;
};
