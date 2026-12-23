#!/bin/bash
# Checks the wallet of the iPhone app: sums, keys, sending, Uniswap and Aave. Works on a Mac and on Linux with Swift 6 and Node.
# First, once: npm install here and in apps/pay/tools/wallet-defi.
set -euo pipefail
cd "$(dirname "$0")"
defi=../../pay/tools/wallet-defi
rm -rf .build && mkdir -p .build/src
node $defi/deploy.mjs 8546 > .build/chain.log 2>&1 & chain=$!
node -e "require('http').createServer((q,r)=>r.writeHead(429).end('busy')).listen(8547,'127.0.0.1')" & busy=$!
trap 'kill $chain $busy' EXIT
for _ in $(seq 120); do grep -q Ready .build/chain.log && break; sleep 0.5; done
grep -q Ready .build/chain.log || { cat .build/chain.log; exit 1; }

cp ../ArabicDiraco/Wallet/{Amount,Networks,Chain,Engine,Exchange,Wallet}.swift Stand-ins.swift main.swift .build/src/
# The app's own list of networks, replaced by the local chain.
node - <<'JS'
const fs = require('fs');
const { ethereum: e } = JSON.parse(fs.readFileSync('../../pay/tools/wallet-defi/.devnet/devnet.json'));
const file = '.build/src/Networks.swift', u = e.defi.uniswap;
const line = 'static let all = isRealMoney ? real : test';
const text = fs.readFileSync(file, 'utf8');
if (!text.includes(line)) throw new Error('Networks.swift changed: update run.sh');
fs.writeFileSync(file, text.replace(line, `static let all = [make("ethereum", "Local", ${e.chainId}, "http://127.0.0.1:8546", "", ("ETH", "Ether"), usdt: "${e.tokens.USDT}", usdc: "${e.tokens.USDC}", uniswap: .init(quoter: "${u.quoter}", router: "${u.router}", wrapped: "${u.wrappedNative}"), aave: "${e.defi.aave.pool}", lends: ["USDC"])]`));
JS
swiftc=${SWIFTC:-swiftc}
if [ "$(uname)" = Linux ]; then for f in Chain; do sed -i '1i import FoundationNetworking' .build/src/$f.swift; done; fi
$swiftc -swift-version 5 -parse-as-library -emit-library -static -emit-module -module-name WalletCore -o .build/libWalletCore.a -emit-module-path .build/WalletCore.swiftmodule WalletCore.swift
$swiftc -swift-version 5 -I .build -L .build -lWalletCore -o .build/check .build/src/*.swift
ENGINE=$PWD/engine.mjs HELPER=$PWD/helper.mjs BUSY=http://127.0.0.1:8547 .build/check
