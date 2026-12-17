/** Whether the signed-in staff member has their DIRO authenticator on, and the code they type for a change. */
export function useDiroMfa() {
  const { call } = useDiracoPayApi();
  const mfaOn = useState<boolean | null>('diro-mfa-on', () => null);
  const code = useState<string>('diro-mfa-code', () => '');
  async function refresh() {
    try {
      mfaOn.value = (await call<{ enabled: boolean }>('/api/v1/diro/admin/mfa')).enabled;
    } catch {
      mfaOn.value = null;
    }
  }
  return { mfaOn, code, refresh };
}
