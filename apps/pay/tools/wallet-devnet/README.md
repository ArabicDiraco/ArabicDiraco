# Local test chains for the wallet

Six local blockchains for developing and testing the Diraco Pay wallet without any public network: three Anvil EVM chains (stand-ins for Ethereum, Polygon and Arbitrum), Bitcoin regtest with Fulcrum (Electrum over WebSocket), a Solana test validator and a one-node TRON private net. Everything binds to 127.0.0.1; the coins have no value.

```bash
npm install
./start.sh                      # start all chains
node setup.mjs                  # deploy test USDT/USDC everywhere, write .devnet/devnet.json
node fund.mjs evm 0x…           # fund an address: evm | solana | tron | bitcoin
node fund.mjs mine 1            # mine Bitcoin blocks
node deploy-token.mjs ethereum DRC "Test token" 0x…   # an extra ERC-20, for "add a token"
./stop.sh
```

Then start the site with `WALLET_DEVNET_FILE=$PWD/.devnet/devnet.json` and choose **Local test chains** in the wallet.

Needs: Foundry (`anvil`), Nix (bitcoind, Fulcrum, Solana CLI, JDK 8) and java-tron's `FullNode.jar` (from its GitHub releases) at `.devnet/FullNode.jar` (or set `TRON_JAR`). `tron.conf.sh` downloads the private-net config from tron-deployment. The keys in these scripts are the chains' well-known public development keys; never use them on a real network. `.devnet/` holds chain data and is not committed.
