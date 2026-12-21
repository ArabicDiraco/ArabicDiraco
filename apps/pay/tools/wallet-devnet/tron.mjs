// @ts-nocheck — local developer tooling, not part of the app build.
// Local TRON private net (java-tron, one witness): test USDT and USDC as TRC-20, 6 decimals.
import { TronWeb } from 'tronweb';
import fs from 'node:fs';

export const TRON_RPC = 'http://127.0.0.1:8090';
// Genesis witness key from tron-deployment's private_net_config.conf (public dev key, local only).
const DEV_KEY = 'da146374a75310b9666e834ee4ad0866d6f4035967bfc76217c5a495fff9f0d0';
const art = JSON.parse(fs.readFileSync(new URL('./TestToken.json', import.meta.url)));
export const TRON_SOLIDITY = 'http://127.0.0.1:8091';
const tw = () => new TronWeb({ fullNode: TRON_RPC, solidityNode: TRON_SOLIDITY, eventServer: TRON_RPC, privateKey: DEV_KEY });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitTx(t, id) {
  for (let i = 0; i < 40; i++) {
    const info = await t.trx.getTransactionInfo(id);
    if (info && info.id) {
      if (info.receipt?.result && info.receipt.result !== 'SUCCESS') throw new Error(`tron tx ${id} ${info.receipt.result}`);
      return info;
    }
    await sleep(1000);
  }
  throw new Error(`tron tx ${id} not confirmed`);
}

export async function deployTron() {
  const t = tw();
  const tokens = {};
  for (const [sym, name] of [['USDT', 'Test Tether USD'], ['USDC', 'Test USD Coin']]) {
    const tx = await t.transactionBuilder.createSmartContract({
      abi: art.abi, bytecode: art.bytecode.replace(/^0x/, ''), feeLimit: 1_000_000_000,
      parameters: [name, sym, 1_000_000_000_000], name: sym
    }, t.defaultAddress.hex);
    const signed = await t.trx.sign(tx);
    const res = await t.trx.sendRawTransaction(signed);
    if (!res.result) throw new Error('tron deploy failed: ' + JSON.stringify(res));
    const info = await waitTx(t, signed.txID);
    tokens[sym] = t.address.fromHex(info.contract_address);
  }
  // The app (a browser) reaches the node through cors-relay.mjs.
  return { rpc: 'http://127.0.0.1:18090', solidity: 'http://127.0.0.1:18091', jsonRpc: 'http://127.0.0.1:18548/jsonrpc', tokens };
}

export async function fundTron(devnet, address, { native = 1000, tokens = 1000 } = {}) {
  const t = tw();
  const r = await t.trx.sendTransaction(address, native * 1_000_000);
  if (!r.result) throw new Error('tron fund failed: ' + JSON.stringify(r));
  await waitTx(t, r.txid ?? r.transaction.txID);
  for (const addr of Object.values(devnet.tron.tokens)) {
    const c = await t.contract(art.abi, addr);
    const id = await c.transfer(address, BigInt(tokens) * 1_000_000n).send({ feeLimit: 100_000_000 });
    await waitTx(t, id);
  }
}
