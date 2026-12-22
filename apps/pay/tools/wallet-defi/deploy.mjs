// @ts-nocheck — local developer tooling, not part of the app build.
/**
 * A local chain with the REAL Uniswap v3 and Aave v3 contracts (from their own npm packages), so the
 * wallet's swap and earn code can be tested end to end without a public network or an API key.
 *
 *   node deploy.mjs [port]     starts Anvil, deploys everything, writes .devnet/devnet.json, keeps running
 *   node deploy.mjs fund 0x…   sends test ETH, USDC and USDT to an address on that chain
 *
 * Local only: the key below is Anvil's public, well-known test key.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ethers } from 'ethers';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const DEV_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const CHAIN_ID = 31337;
const OUT = path.join(here, '.devnet/devnet.json');
const TEST_TOKEN = JSON.parse(fs.readFileSync(path.join(here, '../wallet-devnet/TestToken.json'), 'utf8'));
const AAVE = path.join(here, 'node_modules/@aave/core-v3/artifacts/contracts');
const PERIPHERY = '@uniswap/v3-periphery/artifacts/contracts';
const ROUTERS = '@uniswap/swap-router-contracts/artifacts/contracts';

/** Fixed gas: an exact estimate can fall short when the next block is a second later (Uniswap then
    also records a price observation). The wallet itself adds 25% for the same reason. */
class Dev extends ethers.NonceManager {
  sendTransaction(tx) {
    return super.sendTransaction({ gasLimit: 12_000_000n, ...tx });
  }
}
const connect = (rpc) => {
  const provider = new ethers.JsonRpcProvider(rpc, CHAIN_ID, { staticNetwork: true, cacheTimeout: -1 });
  provider.pollingInterval = 50;
  return new Dev(new ethers.Wallet(DEV_KEY, provider));
};
const done = async (tx) => (await tx).wait();
const U = (n, d = 6) => ethers.parseUnits(String(n), d);

export async function deployDefi(rpc) {
  const dev = connect(rpc);
  const me = await dev.getAddress();
  const deploy = async (art, ...args) => {
    const c = await new ethers.ContractFactory(art.abi, art.bytecode, dev).deploy(...args);
    await c.waitForDeployment();
    return c;
  };

  /* tokens */
  const weth = await deploy(require('@aave/core-v3/artifacts/contracts/dependencies/weth/WETH9.sol/WETH9.json'));
  const usdc = await deploy(TEST_TOKEN, 'Test USD Coin', 'USDC', U(100_000_000));
  const usdt = await deploy(TEST_TOKEN, 'Test Tether USD', 'USDT', U(100_000_000));
  await done(weth.deposit({ value: U(3000, 18) }));

  /* Uniswap v3: ETH/USDC (0.05%) and ETH/USDT (0.3%) at 3,000. There is no USDC/USDT pool on
     purpose, so that pair has to route through ETH. */
  const factory = await deploy(require('@uniswap/v3-core/artifacts/contracts/UniswapV3Factory.sol/UniswapV3Factory.json'));
  const pm = await deploy(require(`${PERIPHERY}/NonfungiblePositionManager.sol/NonfungiblePositionManager.json`), factory, weth, ethers.ZeroAddress);
  const quoter = await deploy(require(`${ROUTERS}/lens/QuoterV2.sol/QuoterV2.json`), factory, weth);
  const router = await deploy(require(`${ROUTERS}/SwapRouter02.sol/SwapRouter02.json`), ethers.ZeroAddress, factory, pm, weth);
  for (const t of [weth, usdc, usdt]) await done(t.approve(pm, ethers.MaxUint256));
  for (const [usd, fee, spacing] of [[usdc, 500, 10], [usdt, 3000, 60]]) {
    const wethFirst = BigInt(weth.target) < BigInt(usd.target);
    const [t0, t1] = wethFirst ? [weth, usd] : [usd, weth];
    const [a0, a1] = wethFirst ? [U(1000, 18), U(3_000_000)] : [U(3_000_000), U(1000, 18)];
    const price = sqrt((a1 << 192n) / a0);
    await done(pm.createAndInitializePoolIfNecessary(t0, t1, fee, price));
    const edge = Math.floor(887272 / spacing) * spacing;
    await done(pm.mint({ token0: t0, token1: t1, fee, tickLower: -edge, tickUpper: edge, amount0Desired: a0, amount1Desired: a1, amount0Min: 0, amount1Min: 0, recipient: me, deadline: 2n ** 40n }));
  }

  /* Aave v3: USDC and WETH markets. The dev account borrows USDC so depositors earn real interest. */
  const libs = {};
  const linked = async (file) => {
    const art = JSON.parse(fs.readFileSync(path.join(AAVE, file), 'utf8'));
    let code = art.bytecode.slice(2);
    for (const [src, names] of Object.entries(art.linkReferences)) {
      for (const [name, refs] of Object.entries(names)) {
        libs[name] ??= (await deploy(await linked(`${src.replace(/^contracts\//, '')}/${name}.json`))).target;
        for (const { start } of refs) code = code.slice(0, start * 2) + libs[name].slice(2).toLowerCase() + code.slice(start * 2 + 40);
      }
    }
    return { abi: art.abi, bytecode: '0x' + code };
  };
  const at = async (file, address) => new ethers.Contract(address, (await linked(file)).abi, dev);
  const POOL = 'protocol/pool/Pool.sol/Pool.json';
  const CONF = 'protocol/pool/PoolConfigurator.sol/PoolConfigurator.json';
  const provider = await deploy(await linked('protocol/configuration/PoolAddressesProvider.sol/PoolAddressesProvider.json'), 'Local test market', me);
  await done(provider.setACLAdmin(me));
  const acl = await deploy(await linked('protocol/configuration/ACLManager.sol/ACLManager.json'), provider);
  await done(provider.setACLManager(acl));
  await done(acl.addPoolAdmin(me));
  await done(provider.setPoolImpl(await deploy(await linked(POOL), provider)));
  await done(provider.setPoolConfiguratorImpl(await deploy(await linked(CONF), provider)));
  const pool = await at(POOL, await provider.getPool());
  const conf = await at(CONF, await provider.getPoolConfigurator());
  const oracle = await deploy(await linked('mocks/oracle/PriceOracle.sol/PriceOracle.json'));
  await done(oracle.setAssetPrice(weth, U(3000, 8)));
  await done(oracle.setAssetPrice(usdc, U(1, 8)));
  await done(provider.setPriceOracle(oracle));
  const ray = (n) => U(n, 27);
  const rates = await deploy(await linked('protocol/pool/DefaultReserveInterestRateStrategy.sol/DefaultReserveInterestRateStrategy.json'), provider, ray('0.9'), 0, ray('0.06'), ray('0.6'), ray('0.005'), ray('0.75'), ray('0.01'), ray('0.08'), ray('0.2'));
  const T = 'protocol/tokenization';
  const aToken = await deploy(await linked(`${T}/AToken.sol/AToken.json`), pool);
  const stable = await deploy(await linked(`${T}/StableDebtToken.sol/StableDebtToken.json`), pool);
  const variable = await deploy(await linked(`${T}/VariableDebtToken.sol/VariableDebtToken.json`), pool);
  await done(conf.initReserves([[usdc, 6, 'USDC'], [weth, 18, 'WETH']].map(([asset, decimals, s]) => ({
    aTokenImpl: aToken.target, stableDebtTokenImpl: stable.target, variableDebtTokenImpl: variable.target,
    underlyingAssetDecimals: decimals, interestRateStrategyAddress: rates.target, underlyingAsset: asset.target,
    treasury: me, incentivesController: ethers.ZeroAddress, aTokenName: `Local a${s}`, aTokenSymbol: `a${s}`,
    variableDebtTokenName: `Local v${s}`, variableDebtTokenSymbol: `v${s}`, stableDebtTokenName: `Local s${s}`, stableDebtTokenSymbol: `s${s}`, params: '0x10'
  }))));
  await done(conf.configureReserveAsCollateral(weth, 8000, 8250, 10500));
  await done(conf.setReserveBorrowing(usdc, true));
  await done(usdc.approve(pool, ethers.MaxUint256));
  await done(weth.approve(pool, ethers.MaxUint256));
  await done(pool.supply(usdc, U(1_000_000), me, 0));
  await done(pool.supply(weth, U(500, 18), me, 0));
  await done(pool.borrow(usdc, U(700_000), 2, 0, me));

  return {
    ethereum: {
      rpc, chainId: CHAIN_ID, tokens: { USDC: usdc.target, USDT: usdt.target },
      defi: { uniswap: { quoter: quoter.target, router: router.target, wrappedNative: weth.target }, aave: { pool: pool.target, tokens: [usdc.target] } }
    }
  };
}

/** Dev actions for the tests. */
export function devTools(devnet) {
  const { rpc, tokens, defi } = devnet.ethereum;
  const dev = connect(rpc);
  const erc20 = (a) => new ethers.Contract(a, TEST_TOKEN.abi, dev);
  return {
    provider: dev.provider,
    erc20,
    async fund(to, { eth = 10, usd = 1000 } = {}) {
      await done(dev.sendTransaction({ to, value: U(eth, 18) }));
      for (const t of Object.values(tokens)) await done(erc20(t).transfer(to, U(usd)));
    },
    /** Someone else trades first: buys ETH with `usd` USDC, which moves the price. */
    async movePrice(usd) {
      const router = new ethers.Contract(defi.uniswap.router, ['function exactInputSingle((address,address,uint24,address,uint256,uint256,uint160)) payable returns (uint256)'], dev);
      await done(erc20(tokens.USDC).approve(router, ethers.MaxUint256));
      await done(router.exactInputSingle([tokens.USDC, defi.uniswap.wrappedNative, 500, await dev.getAddress(), U(usd), 0, 0]));
    },
    async passTime(seconds) {
      await dev.provider.send('evm_increaseTime', [seconds]);
      await dev.provider.send('evm_mine', []);
    }
  };
}

/** Start Anvil and wait until it answers. */
export async function startAnvil(port) {
  const bin = process.env.ANVIL || path.join(here, `node_modules/@foundry-rs/anvil-${process.platform === 'win32' ? 'win32' : process.platform}-${process.arch === 'x64' ? 'amd64' : process.arch}/bin/anvil`);
  const child = spawn(bin, ['--port', String(port), '--chain-id', String(CHAIN_ID), '--silent', '--disable-code-size-limit', '--host', '127.0.0.1'], { stdio: ['ignore', 'inherit', 'inherit'] });
  child.on('error', (e) => { throw e; });
  const rpc = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    const ok = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' }).then((r) => r.ok, () => false);
    if (ok) return { rpc, stop: () => child.kill() };
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill();
  throw new Error('Anvil did not start');
}

function sqrt(n) {
  let x = 1n << BigInt((n.toString(2).length + 1) >> 1);
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'fund') {
    await devTools(JSON.parse(fs.readFileSync(OUT, 'utf8'))).fund(process.argv[3]);
    console.log('Funded with 10 ETH, 1,000 USDC and 1,000 USDT.');
  } else {
    const { rpc, stop } = await startAnvil(Number(process.argv[2] ?? 8545));
    for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => (stop(), process.exit()));
    const net = await deployDefi(rpc);
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(net, null, 2));
    console.log(`Ready at ${rpc}. Wrote ${OUT}`);
  }
}
