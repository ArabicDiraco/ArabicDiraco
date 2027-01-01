// Says whether a file of an incident, saved in Admin under Security, is still exactly as the server made it. Works without the site:
//   node check-evidence.mjs telebey-incident-12.txt [the key that Admin shows under Security]
import { createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [file, key] = process.argv.slice(2);
if (!file) throw new Error('Which file? node check-evidence.mjs telebey-incident-12.txt');
const [, text, signedWith, seal] = /^([\s\S]*)\n-----BEGIN SIGNATURE-----\r?\nEd25519 ([\w-]{43})\r?\n([\w-]{86})\r?\n-----END SIGNATURE-----\s*$/.exec(readFileSync(file, 'utf8')) ?? [];
if (!text) throw new Error(`${file} has no signature, so it isn’t a whole file of an incident.`);

const publicKey = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: signedWith }, format: 'jwk' });
const whole = verify(null, Buffer.from(text), publicKey, Buffer.from(seal, 'base64url'));
if (!whole) console.log('CHANGED. This file isn’t what the server made.');
else if (key && key !== signedWith) console.log(`ANOTHER KEY. Nobody changed it since it was signed, but with ${signedWith} and not with ${key}. The server has a new key, or somebody else made this file.`);
else console.log(`GOOD. Nobody changed it since the server signed it with ${signedWith}.${key ? '' : ' Compare that with the key that Admin shows under Security.'}`);
process.exitCode = whole && (!key || key === signedWith) ? 0 : 1;
