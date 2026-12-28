// @ts-nocheck — local developer tooling, not part of the app build.
/**
 * Compares every DeFi address in src/lib/wallet/networks.ts with the published lists:
 * Aave's address book (npm) and Uniswap's deployment tables (its docs repository on GitHub).
 *   node --experimental-strip-types check-addresses.mjs
 */
import { createRequire } from 'node:module';
import { mainNetwork, testNetwork } from '../../src/lib/wallet/networks.ts';

const aave = createRequire(import.meta.url)('@bgd-labs/aave-address-book');
const DOCS = 'https://raw.githubusercontent.com/Uniswap/docs/HEAD/archive/docs/contracts/v3/reference/deployments/';
const PAGE = { ethereum: 'Ethereum', polygon: 'Polygon', arbitrum: 'Arbitrum', base: 'Base', bnb: 'BNB-Binance' };
const markets = Object.values(aave).filter((m) => m?.POOL && m?.ASSETS);
const eq = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
let bad = 0;
const check = (what, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', what); };

for (const net of [mainNetwork(), testNetwork()]) {
  for (const c of Object.values(net.chains)) {
    if (c.kind !== 'evm' || !c.defi) continue;
    const { uniswap: u, aave: a } = c.defi;
    if (u) {
      const res = await fetch(`${DOCS}${PAGE[c.chain]}-Deployments.md`);
      if (!res.ok) throw new Error(`Uniswap docs: HTTP ${res.status}`);
      const rows = (await res.text()).split('\n').filter((l) => l.startsWith('|')).map((l) => l.split('|').map((x) => x.replace(/[`\s]/g, '')));
      const col = net.mode === 'mainnet' ? 2 : 3;
      const contract = (n) => rows.find((r) => r[1].startsWith(`[${n}]`))?.[col];
      check(`${net.mode} ${c.chain} QuoterV2`, eq(contract('QuoterV2'), u.quoter));
      check(`${net.mode} ${c.chain} SwapRouter02`, eq(contract('SwapRouter02'), u.router));
      check(`${net.mode} ${c.chain} wrapped coin`, eq(rows.find((r) => r[2] === String(c.chainId))?.[4], u.wrappedNative));
    }
    if (a) {
      const m = markets.find((x) => x.CHAIN_ID === c.chainId && eq(x.POOL, a.pool));
      check(`${net.mode} ${c.chain} Aave pool`, !!m);
      for (const t of a.assets) check(`${net.mode} ${c.chain} Aave ${t.symbol}`, m && Object.values(m.ASSETS).some((x) => eq(x.UNDERLYING, t.token) && x.decimals === t.decimals));
    }
  }
}
console.log(bad ? `${bad} wrong` : 'All addresses match.');
process.exit(bad ? 1 : 0);
