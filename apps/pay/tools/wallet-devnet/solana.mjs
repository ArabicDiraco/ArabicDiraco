// @ts-nocheck — local developer tooling, not part of the app build.
// Local Solana devnet (solana-test-validator): test USDT and USDC SPL mints, 6 decimals.
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from '@solana/spl-token';
import fs from 'node:fs';

export const SOL_RPC = 'http://127.0.0.1:8899';
const conn = () => new Connection(SOL_RPC, 'confirmed');

function devKeypair(file) {
  if (fs.existsSync(file)) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(file, 'utf8'))));
  const k = Keypair.generate();
  fs.writeFileSync(file, JSON.stringify(Array.from(k.secretKey)));
  return k;
}

export async function deploySolana(dir) {
  const c = conn();
  const dev = devKeypair(`${dir}/solana-dev.json`); // local-only funding key
  const sig = await c.requestAirdrop(dev.publicKey, 1000 * LAMPORTS_PER_SOL);
  await c.confirmTransaction(sig, 'confirmed');
  const tokens = {};
  for (const sym of ['USDT', 'USDC']) tokens[sym] = (await createMint(c, dev, dev.publicKey, null, 6)).toBase58();
  return { rpc: SOL_RPC, tokens };
}

export async function fundSolana(dir, devnet, address, { native = 10, tokens = 1000 } = {}) {
  const c = conn();
  const dev = devKeypair(`${dir}/solana-dev.json`);
  const to = new PublicKey(address);
  await sendAndConfirmTransaction(c, new Transaction().add(SystemProgram.transfer({ fromPubkey: dev.publicKey, toPubkey: to, lamports: native * LAMPORTS_PER_SOL })), [dev]);
  for (const mint of Object.values(devnet.solana.tokens)) {
    const ata = await getOrCreateAssociatedTokenAccount(c, dev, new PublicKey(mint), to);
    await mintTo(c, dev, new PublicKey(mint), ata.address, dev, BigInt(tokens) * 1_000_000n);
  }
}
