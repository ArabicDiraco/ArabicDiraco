import { browserSupportsWebAuthn, startAuthentication, startRegistration, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';

/** The second step: everything a page can ask for at the door. The pass that comes out of it never gets here, see server/api/session/door.post.ts. */
export const useDoor = () => {
  const busy = ref(false);
  const error = ref('');

  const ask = <T = Record<string, never>>(action: string, data: Record<string, unknown> = {}) =>
    $fetch<T>('/api/session/door', { method: 'POST', body: { action, ...data } });

  /** Undefined when it didn't work. Then `error` says why. */
  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    busy.value = true;
    error.value = '';
    try {
      return await fn();
    } catch (err: any) {
      // Browsers don't tell whether somebody closed their window or something else went wrong.
      const closed = ['NotAllowedError', 'AbortError'].includes(err?.name) || ['NotAllowedError', 'AbortError'].includes(err?.cause?.name);
      const known = err?.name === 'InvalidStateError' || err?.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED';
      error.value = err?.data?.error || (known ? 'This device already has a passkey here.' : closed ? 'Nothing happened. Try again.' : 'That didn’t work. Try again.');
      return undefined;
    } finally {
      busy.value = false;
    }
  }

  const passkey = () =>
    run(async () => {
      const { options, ticket } = await ask<{ options: PublicKeyCredentialRequestOptionsJSON; ticket: string }>('ask-passkey');
      await ask('passkey', { ticket, answer: await startAuthentication({ optionsJSON: options }) });
      return true;
    });

  const addPasskey = (setup: string) =>
    run(async () => {
      const { options, ticket } = await ask<{ options: PublicKeyCredentialCreationOptionsJSON; ticket: string }>('start-passkey', { setup });
      return ask<{ recovery?: string[] }>('finish-passkey', { ticket, answer: await startRegistration({ optionsJSON: options }) });
    });

  return { busy, error, ask, run, passkey, addPasskey, canPasskey: () => browserSupportsWebAuthn() };
};
