// Someone else on the local chain: gives money, moves the price, lets a year pass.
import fs from 'node:fs';

const pay = new URL('../../pay/tools/wallet-defi/', import.meta.url);
const { devTools } = await import(new URL('deploy.mjs', pay));
const tools = devTools(JSON.parse(fs.readFileSync(new URL('.devnet/devnet.json', pay), 'utf8')));
const [what, who] = process.argv.slice(2);
if (what === 'fund') await tools.fund(who);
if (what === 'move') await tools.movePrice(500_000);
if (what === 'year') await tools.passTime(365 * 86_400);
process.exit(0);
