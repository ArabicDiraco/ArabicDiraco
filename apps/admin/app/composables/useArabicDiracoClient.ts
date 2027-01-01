import { ArabicDiracoClient } from '@arabicdiraco/sdk';

let inBrowser: ArabicDiracoClient | null = null;
/** Never asked: it only keeps the client from thinking of an address of its own. */
const HERE = 'http://admin';

/**
 * The client goes through Admin's own server, which adds the key. That way no page has to hold it, and the second step counts for
 * Arabic Diraco too.
 */
export const useArabicDiracoClient = (): ArabicDiracoClient => {
  if (import.meta.server) {
    const { api } = useRequestEvent()!.context.admin;
    return new ArabicDiracoClient({ baseUrl: HERE, customFetch: (input, init) => api(String(input).slice(HERE.length), init as Parameters<typeof api>[1]) });
  }
  return (inBrowser ??= new ArabicDiracoClient({ baseUrl: `${location.origin}/api/diraco`, customFetch: fetchWithStep }));
};
