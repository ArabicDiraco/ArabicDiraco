// For tests of a live account: what the site sends to an address on the web goes to a stand-in here. HOSTS says which address goes where.
// Loaded before the site itself, so the site knows nothing about it.
const swap = Object.entries(JSON.parse(process.env.HOSTS || '{}'));
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const to = typeof input === 'string' || input instanceof URL ? String(input) : '';
  const found = swap.find(([from]) => to.startsWith(from));
  return real(found ? found[1] + to.slice(found[0].length) : input, init);
};
