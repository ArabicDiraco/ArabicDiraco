// @ts-nocheck — local developer tooling, not part of the app build.
// Deploys test tokens on the running local chains and writes .devnet/devnet.json.
// Run after ./start.sh. Local only.
import fs from 'node:fs';
import { deployEvm } from './evm.mjs';
import { deploySolana } from './solana.mjs';
import { deployTron } from './tron.mjs';
import { BTC_ELECTRUM_WS } from './btc.mjs';

const dir = new URL('./.devnet', import.meta.url).pathname;
const evm = await deployEvm();
const solana = await deploySolana(dir);
const tron = await deployTron();
const devnet = { ...evm, solana, tron, bitcoin: { electrumWs: BTC_ELECTRUM_WS, network: 'regtest' } };
fs.writeFileSync(`${dir}/devnet.json`, JSON.stringify(devnet, null, 2));
console.log(JSON.stringify(devnet, null, 2));
