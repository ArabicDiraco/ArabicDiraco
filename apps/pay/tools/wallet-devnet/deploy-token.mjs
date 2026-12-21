// @ts-nocheck — local developer tooling, not part of the app build.
// node deploy-token.mjs <ethereum|polygon|arbitrum> <SYMBOL> "<Name>" [fundAddress]
// Deploys an extra 6-decimal test token on a local EVM chain (for testing "add a token").
import { ethers } from 'ethers';
import fs from 'node:fs';
import { EVM_CHAINS } from './evm.mjs';
const DEV_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const art = JSON.parse(fs.readFileSync(new URL('./TestToken.json', import.meta.url)));
const [chain, sym, name, fund] = process.argv.slice(2);
const c = EVM_CHAINS.find((x) => x.chain === chain);
const dev = new ethers.NonceManager(new ethers.Wallet(DEV_KEY, new ethers.JsonRpcProvider(`http://127.0.0.1:${c.port}`, c.chainId, { staticNetwork: true })));
const t = await new ethers.ContractFactory(art.abi, art.bytecode, dev).deploy(name, sym, 1_000_000_000_000n);
await t.waitForDeployment();
if (fund) await (await t.transfer(fund, 500_000_000n)).wait();
console.log(await t.getAddress());
