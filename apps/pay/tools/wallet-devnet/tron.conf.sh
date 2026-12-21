#!/usr/bin/env bash
# Writes a one-node TRON private-net config into $1 (local only).
# Base: tronprotocol/tron-deployment private_net_config.conf. The witness key below is the
# well-known public dev key from that file: it only signs blocks on this local chain.
set -euo pipefail
out="$1"; mkdir -p "$out"
src="$out/private_net_config.conf"
[ -f "$src" ] || curl -sfL -o "$src" https://raw.githubusercontent.com/tronprotocol/tron-deployment/master/private_net_config.conf
sed -e 's/httpFullNodePort = 8545/httpFullNodePort = 8548/' \
    -e 's/httpSolidityPort = 8555/httpSolidityPort = 8558/' \
    -e 's/fullNodePort = 16667/fullNodePort = 8090/' \
    -e 's/solidityPort = 16668/solidityPort = 8091/' \
    -e 's/supportConstant = false/supportConstant = true/' \
    -e 's/minEffectiveConnection = 1/minEffectiveConnection = 0/' \
    -e 's|# estimateEnergy = false|estimateEnergy = true|' \
    -e 's|allowCreationOfContracts = 1 .*|allowCreationOfContracts = 1\n  allowMultiSign = 1\n  allowAdaptiveEnergy = 0\n  allowTvmTransferTrc10 = 1\n  allowTvmConstantinople = 1\n  allowTvmSolidity059 = 1\n  allowTvmIstanbul = 1\n  allowTvmLondon = 1\n  allowTvmCompatibleEvm = 1\n  allowNewResourceModel = 1\n  allowTvmFreeze = 1\n  allowDelegateResource = 1\n  allowTvmVote = 1\n  unfreezeDelayDays = 14\n  allowTvmShangHai = 1\n  allowEnergyAdjustment = 1|' \
    "$src" > "$out/config.conf"
