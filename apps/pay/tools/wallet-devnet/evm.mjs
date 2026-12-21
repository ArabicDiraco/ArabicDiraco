// @ts-nocheck — local developer tooling, not part of the app build.
// Local EVM devnet: three Anvil chains standing in for Ethereum, Polygon and Arbitrum, each with
// test USDT and USDC (6 decimals). Local only — nothing here touches a public network.
import { ethers } from 'ethers';
import fs from 'node:fs';

// Anvil's first well-known dev account (public test key, never use outside a devnet).
const DEV_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
export const EVM_CHAINS = [
  { chain: 'ethereum', port: 8545, chainId: 31337 },
  { chain: 'polygon', port: 8546, chainId: 31338 },
  { chain: 'arbitrum', port: 8547, chainId: 31339 }
];
const art = JSON.parse(fs.readFileSync(new URL('./TestToken.json', import.meta.url)));

export async function deployEvm() {
  const out = {};
  for (const c of EVM_CHAINS) {
    const provider = new ethers.JsonRpcProvider(`http://127.0.0.1:${c.port}`, c.chainId, { staticNetwork: true });
    const dev = new ethers.Wallet(DEV_KEY, provider);
    const f = new ethers.ContractFactory(art.abi, art.bytecode, dev);
    const tokens = {};
    for (const [sym, name] of [['USDT', 'Test Tether USD'], ['USDC', 'Test USD Coin']]) {
      const t = await f.deploy(name, sym, 1_000_000_000_000n); // 1,000,000 tokens
      await t.waitForDeployment();
      tokens[sym] = await t.getAddress();
    }
    out[c.chain] = { rpc: `http://127.0.0.1:${c.port}`, chainId: c.chainId, tokens };
  }
  return out;
}

/** Fund an address with native coin and test tokens on every local EVM chain. */
export async function fundEvm(devnet, address, { native = '10', tokens = '1000' } = {}) {
  for (const c of EVM_CHAINS) {
    const provider = new ethers.JsonRpcProvider(`http://127.0.0.1:${c.port}`, c.chainId, { staticNetwork: true });
    const dev = new ethers.NonceManager(new ethers.Wallet(DEV_KEY, provider));
    await (await dev.sendTransaction({ to: address, value: ethers.parseEther(native) })).wait();
    for (const addr of Object.values(devnet[c.chain].tokens)) {
      const t = new ethers.Contract(addr, art.abi, dev);
      await (await t.transfer(address, ethers.parseUnits(tokens, 6))).wait();
    }
  }
}
