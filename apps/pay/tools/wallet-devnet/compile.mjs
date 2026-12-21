// @ts-nocheck — local developer tooling, not part of the app build.
import solc from 'solc'; import fs from 'fs';
const input = { language: 'Solidity', sources: { 'TestToken.sol': { content: fs.readFileSync('TestToken.sol', 'utf8') } },
  settings: { evmVersion: 'istanbul', optimizer: { enabled: true, runs: 200 }, outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } } } };
const out = JSON.parse(solc.compile(JSON.stringify(input)));
if (out.errors?.some((e) => e.severity === 'error')) { console.error(out.errors); process.exit(1); }
const c = out.contracts['TestToken.sol'].TestToken;
fs.writeFileSync('TestToken.json', JSON.stringify({ abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }));
console.log('compiled', c.evm.bytecode.object.length / 2, 'bytes');
