// @ts-nocheck — local developer tooling, not part of the app build.
// Local Bitcoin regtest (bitcoind + Fulcrum's Electrum WebSocket on 50003).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

export const BTC_ELECTRUM_WS = 'ws://127.0.0.1:50003';
function cli(dir, ...args) {
  const bin = fs.readFileSync(`${dir}/btc.bin`, 'utf8').trim();
  return execFileSync(`${bin}/bitcoin-cli`, ['-regtest', '-rpcuser=dev', '-rpcpassword=dev', '-rpcport=18443', '-rpcwallet=dev', ...args], { encoding: 'utf8' }).trim();
}
export const mineBtc = (dir, n = 1) => cli(dir, 'generatetoaddress', String(n), cli(dir, 'getnewaddress'));
export function fundBtc(dir, address, amount = '1') {
  const txid = cli(dir, 'sendtoaddress', address, amount);
  mineBtc(dir, 1);
  return txid;
}
