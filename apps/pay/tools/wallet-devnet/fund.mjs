// @ts-nocheck — local developer tooling, not part of the app build.
// node fund.mjs <chain> <address>: sends local test coins and USDT/USDC to an address.
// chain: ethereum|polygon|arbitrum|evm (all three)|solana|tron|bitcoin. Local only.
import fs from 'node:fs';
import { fundEvm } from './evm.mjs';
import { fundSolana } from './solana.mjs';
import { fundTron } from './tron.mjs';
import { fundBtc, mineBtc } from './btc.mjs';

const dir = new URL('./.devnet', import.meta.url).pathname;
const devnet = JSON.parse(fs.readFileSync(`${dir}/devnet.json`, 'utf8'));
const [chain, address] = process.argv.slice(2);
if (chain === 'mine') { mineBtc(dir, Number(address ?? 1)); process.exit(0); }
if (!chain || !address) { console.error('usage: node fund.mjs <evm|solana|tron|bitcoin|mine> <address>'); process.exit(2); }
if (chain === 'evm' || ['ethereum', 'polygon', 'arbitrum'].includes(chain)) await fundEvm(devnet, address);
else if (chain === 'solana') await fundSolana(dir, devnet, address);
else if (chain === 'tron') await fundTron(devnet, address);
else if (chain === 'bitcoin') console.log(fundBtc(dir, address));
console.log('funded', chain, address);
