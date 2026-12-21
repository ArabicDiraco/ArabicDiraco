#!/usr/bin/env bash
# Starts local test chains for the Diraco Pay wallet: 3 Anvil EVM chains, bitcoind regtest + Fulcrum
# (Electrum over WebSocket), solana-test-validator and a one-node TRON private net.
# Needs: anvil (Foundry), Nix (for bitcoind, Fulcrum, Solana, JDK 8) and java-tron's FullNode.jar.
# Everything binds to 127.0.0.1 and lives in $DEVNET_DIR. Local only: no public network is used.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
DEVNET_DIR="${DEVNET_DIR:-$here/.devnet}"
mkdir -p "$DEVNET_DIR"/{btc,fulcrum,sol,tron,logs}
export NIX_CONFIG="experimental-features = nix-command flakes"
nixbin() { echo "$(nix build --no-link --print-out-paths "nixpkgs#$1")/bin"; }
ANVIL="${ANVIL:-$(command -v anvil || true)}"
BTC="$(nixbin bitcoind)"; FUL="$(nixbin fulcrum)"; SOL="$(nixbin solana-cli)"; JDK8="$(nixbin jdk8)"
pid() { echo $! > "$DEVNET_DIR/$1.pid"; }

# --- EVM: Ethereum / Polygon / Arbitrum stand-ins -------------------------------------------
for spec in 8545:31337 8546:31338 8547:31339; do
  port=${spec%:*}; id=${spec#*:}
  nohup "$ANVIL" --host 127.0.0.1 --port "$port" --chain-id "$id" --block-time 1 --silent > "$DEVNET_DIR/logs/anvil-$port.log" 2>&1 & pid "anvil-$port"
done

# --- Bitcoin: regtest + Fulcrum (Electrum protocol over WebSocket on 50003) -----------------
nohup "$BTC/bitcoind" -regtest -datadir="$DEVNET_DIR/btc" -server -txindex -fallbackfee=0.0002 \
  -rpcuser=dev -rpcpassword=dev -rpcbind=127.0.0.1 -rpcallowip=127.0.0.1 -rpcport=18443 > "$DEVNET_DIR/logs/bitcoind.log" 2>&1 & pid bitcoind
cat > "$DEVNET_DIR/fulcrum/fulcrum.conf" <<CONF
datadir = $DEVNET_DIR/fulcrum/db
bitcoind = 127.0.0.1:18443
rpcuser = dev
rpcpassword = dev
tcp = 127.0.0.1:50001
ws = 127.0.0.1:50003
peering = false
announce = false
CONF
mkdir -p "$DEVNET_DIR/fulcrum/db"

# --- Solana -----------------------------------------------------------------------------------
# --limit-ledger-size: the default keeps only ~2 minutes of history, too short for the History tab.
nohup "$SOL/solana-test-validator" --reset --quiet --limit-ledger-size 50000000 --ledger "$DEVNET_DIR/sol" --bind-address 127.0.0.1 \
  --rpc-port 8899 --faucet-port 9900 > "$DEVNET_DIR/logs/solana.log" 2>&1 & pid solana

# --- TRON: one-node private net (config written by tron.conf.sh) ------------------------------
if [ -f "${TRON_JAR:-$here/.devnet/FullNode.jar}" ]; then
  bash "$here/tron.conf.sh" "$DEVNET_DIR/tron"
  ( cd "$DEVNET_DIR/tron" && nohup "$JDK8/java" -Xmx1g -jar "${TRON_JAR:-$here/.devnet/FullNode.jar}" --witness -c config.conf > "$DEVNET_DIR/logs/tron.log" 2>&1 & echo $! > "$DEVNET_DIR/tron.pid" )
fi

# bitcoind must be up before Fulcrum starts
for i in $(seq 1 60); do "$BTC/bitcoin-cli" -regtest -rpcuser=dev -rpcpassword=dev -rpcport=18443 getblockchaininfo >/dev/null 2>&1 && break; sleep 1; done
"$BTC/bitcoin-cli" -regtest -rpcuser=dev -rpcpassword=dev -rpcport=18443 createwallet dev >/dev/null 2>&1 || true
addr=$("$BTC/bitcoin-cli" -regtest -rpcuser=dev -rpcpassword=dev -rpcport=18443 -rpcwallet=dev getnewaddress)
"$BTC/bitcoin-cli" -regtest -rpcuser=dev -rpcpassword=dev -rpcport=18443 generatetoaddress 101 "$addr" >/dev/null
nohup "$FUL/Fulcrum" "$DEVNET_DIR/fulcrum/fulcrum.conf" > "$DEVNET_DIR/logs/fulcrum.log" 2>&1 & pid fulcrum
nohup node "$here/cors-relay.mjs" > "$DEVNET_DIR/logs/cors-relay.log" 2>&1 & pid cors-relay
echo "$BTC" > "$DEVNET_DIR/btc.bin"; echo "$SOL" > "$DEVNET_DIR/sol.bin"
echo "started; logs in $DEVNET_DIR/logs"
