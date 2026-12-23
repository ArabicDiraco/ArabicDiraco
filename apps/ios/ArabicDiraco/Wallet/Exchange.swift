#if !APP_STORE
import Foundation

/// Trading through Uniswap and lending through Aave, straight from the wallet to their public contracts. The same rules as
/// on the website (`apps/pay/src/lib/wallet-core/src/wdk/defi.ts`):
///
/// - Only the contracts in `Networks` are called, and what comes out always goes to the person's own address.
/// - Permission is for the exact amount of one trade or deposit, never for everything.
/// - A trade is priced again right before signing and stops after ten minutes.
struct Exchange: Sendable {
    let chain: Chain
    let owner: String

    struct Quote: Hashable, Sendable {
        let from: Coin
        let to: Coin
        let amount: Amount
        /// What the market gives now, and the least the person accepts.
        let out: Amount
        let least: Amount
        fileprivate let path: Data
        /// Of the pools, in percent. Already in the price.
        let poolFee: Double
        /// How much worse the price is than for a small trade, in percent. Nil when it can't be measured.
        let effect: Double?
        let needsPermission: Bool
    }

    struct Market: Identifiable, Hashable, Sendable {
        let coin: Coin
        /// What the person has in it, with the interest so far.
        let saved: Amount
        /// What the market can pay out now.
        let available: Amount
        /// 0.03 is 3% a year at the rate of this moment.
        let rate: Double
        let canDeposit: Bool
        let canWithdraw: Bool
        var id: String { coin.id }
    }

    private var network: Network { chain.network }

    // MARK: Trading (Uniswap v3)

    /// The best price of single pools and of routes through the network's own coin. `slippage` is in hundredths of a percent.
    func quote(from: Coin, to: Coin, amount: Amount, slippage: UInt32) async throws -> Quote {
        guard let uniswap = network.uniswap, from.network == network.id, to.network == network.id, !amount.isZero, slippage <= 500 else { throw WalletError.noMarket }
        let start = from.contract ?? uniswap.wrapped, end = to.contract ?? uniswap.wrapped, middle = uniswap.wrapped
        guard start.lowercased() != end.lowercased() else { throw WalletError.noMarket }
        var routes = [100, 500, 3000, 10_000].map { (path: path([start, end], [$0]), fees: [$0]) }
        if from.contract?.lowercased() != middle.lowercased(), to.contract?.lowercased() != middle.lowercased(), from.contract != nil, to.contract != nil {
            for first in [500, 3000] {
                for second in [500, 3000] { routes.append((path([start, middle, end], [first, second]), [first, second])) }
            }
        }
        // A pool that doesn't exist says no. A server that doesn't answer must not look like that.
        var best: (path: Data, fees: [Int], out: Amount)?
        var isUnreachable = false
        await withTaskGroup(of: (Data, [Int], Result<Amount, Error>).self) { group in
            for route in routes {
                group.addTask {
                    do { return (route.path, route.fees, .success(try await price(route.path, amount))) } catch { return (route.path, route.fees, .failure(error)) }
                }
            }
            for await (path, fees, result) in group {
                switch result {
                case .success(let out): if out > best?.out ?? .zero { best = (path, fees, out) }
                case .failure(let error): if error as? WalletError != .refused { isUnreachable = true }
                }
            }
        }
        try Task.checkCancellation()
        guard let best else { throw isUnreachable ? WalletError.unreachable : WalletError.noMarket }
        guard let least = best.out.times(10_000 - slippage)?.divided(by: 10_000), !least.isZero else { throw WalletError.noMarket }
        var needsPermission = false
        if let contract = from.contract { needsPermission = try await chain.allowance(contract, owner: owner, spender: uniswap.router) < amount }
        return Quote(
            from: from, to: to, amount: amount, out: best.out, least: least, path: best.path,
            poolFee: (1 - best.fees.reduce(1.0) { $0 * (1 - Double($1) / 1_000_000) }) * 100,
            effect: await effect(best.path, amount, best.out), needsPermission: needsPermission
        )
    }

    /// The trade itself. Refuses when the market no longer gives the agreed least, or when that is far under the market.
    func trade(_ quote: Quote) async throws -> Call {
        guard let uniswap = network.uniswap else { throw WalletError.noMarket }
        let now: Amount
        do { now = try await price(quote.path, quote.amount) } catch WalletError.refused { throw WalletError.priceMoved }
        guard now >= quote.least, let floor = now.times(95)?.divided(by: 100), quote.least >= floor else { throw WalletError.priceMoved }
        let isOwn = quote.to.contract == nil
        // The network's own coin comes out wrapped: it stays in the router (2) for a moment, which unwraps it for the owner.
        let receiver = isOwn ? ABI.number(2) : ABI.address(owner)
        var steps = [ABI.call("b858183f", ABI.number(32), ABI.number(128), receiver, quote.amount.word, quote.least.word, ABI.bytes(quote.path))]
        if isOwn { steps.append(ABI.call("49404b7c", quote.least.word, ABI.address(owner))) }
        var places = Data(), bodies = Data()
        for step in steps {
            places += ABI.number(UInt64(steps.count * 32 + bodies.count))
            bodies += ABI.bytes(step)
        }
        let deadline = try await chain.now() + 600
        return Call(
            to: uniswap.router, value: quote.from.contract == nil ? quote.amount : .zero,
            data: ABI.call("5ae401dc", ABI.number(deadline), ABI.number(64), ABI.number(UInt64(steps.count)), places, bodies)
        )
    }

    private func price(_ path: Data, _ amount: Amount) async throws -> Amount {
        let answer = try await chain.call(Call(to: network.uniswap!.quoter, data: ABI.call("cdca1753", ABI.number(64), amount.word, ABI.bytes(path))))
        guard let out = ABI.words(answer).first.flatMap({ Amount(bytes: $0) }) else { throw WalletError.refused }
        return out
    }

    private func effect(_ path: Data, _ amount: Amount, _ out: Amount) async -> Double? {
        let small = amount.divided(by: 1000)
        // With only a few digits the comparison would be a guess.
        guard !small.isZero, let little = try? await price(path, small), little >= Amount(1000) else { return nil }
        return max(0, (1 - out.double / amount.double / (little.double / small.double)) * 100)
    }

    private func path(_ tokens: [String], _ fees: [Int]) -> Data {
        var path = Data(hex: tokens[0])!
        for (token, fee) in zip(tokens.dropFirst(), fees) { path += Data([UInt8(fee >> 16 & 0xFF), UInt8(fee >> 8 & 0xFF), UInt8(fee & 0xFF)]) + Data(hex: token)! }
        return path
    }

    // MARK: Lending (Aave v3)

    func markets() async throws -> [Market] {
        guard let aave = network.aave else { return [] }
        var markets: [Market] = []
        for coin in aave.tokens {
            guard let contract = coin.contract else { continue }
            let words = ABI.words(try await chain.call(Call(to: aave.pool, data: ABI.call("35ea6a75", ABI.address(contract)))))
            guard words.count >= 15, let perSecond = Amount(bytes: words[2]) else { throw WalletError.unreachable }
            // The token that stands for a deposit. What it holds is what the market can pay out.
            let receipt = "0x" + words[8].suffix(20).hex
            let saved = try await chain.balance(of: Coin(network: network.id, symbol: coin.symbol, name: coin.name, decimals: coin.decimals, contract: receipt), owner: owner)
            let available = try await chain.balance(of: coin, owner: receipt)
            func flag(_ bit: Int) -> Bool { words[0][31 - bit / 8] >> UInt8(bit % 8) & 1 == 1 }
            let isOpen = flag(56) && !flag(60)
            let year = 31_536_000.0
            markets.append(Market(
                coin: coin, saved: saved, available: available, rate: pow(1 + perSecond.double / 1e27 / year, year) - 1,
                canDeposit: isOpen && !flag(57), canWithdraw: isOpen
            ))
        }
        return markets
    }

    func deposit(_ coin: Coin, _ amount: Amount) throws -> Call {
        let (pool, contract) = try lending(coin)
        return Call(to: pool, data: ABI.call("617ba037", ABI.address(contract), amount.word, ABI.address(owner), ABI.number(0)))
    }

    /// Without an amount everything, with the interest that arrives until then.
    func withdraw(_ coin: Coin, _ amount: Amount?) throws -> Call {
        let (pool, contract) = try lending(coin)
        return Call(to: pool, data: ABI.call("69328dec", ABI.address(contract), (amount ?? .max).word, ABI.address(owner)))
    }

    private func lending(_ coin: Coin) throws -> (String, String) {
        guard let aave = network.aave, aave.tokens.contains(coin), let contract = coin.contract else { throw WalletError.noMarket }
        return (aave.pool, contract)
    }

    // MARK: Permission

    enum Use: Hashable, Sendable { case trade, deposit }

    /// What lets Uniswap or Aave take exactly this amount. USDT on Ethereum only accepts a new amount after a zero.
    func permission(_ coin: Coin, _ amount: Amount, for use: Use) async throws -> [Call] {
        guard let contract = coin.contract, let spender = use == .trade ? network.uniswap?.router : network.aave?.pool else { throw WalletError.noMarket }
        let had = try await chain.allowance(contract, owner: owner, spender: spender)
        guard had < amount else { return [] }
        func allow(_ amount: Amount) -> Call { Call(to: contract, data: ABI.call("095ea7b3", ABI.address(spender), amount.word)) }
        let needsZero = network.chainID == 1 && coin.symbol == "USDT" && !had.isZero
        return (needsZero ? [allow(.zero)] : []) + [allow(amount)]
    }

    func isAllowed(_ coin: Coin, _ amount: Amount, for use: Use) async throws -> Bool { try await permission(coin, amount, for: use).isEmpty }

    static func transfer(_ coin: Coin, to receiver: String, _ amount: Amount) -> Call {
        guard let contract = coin.contract else { return Call(to: receiver, value: amount) }
        return Call(to: contract, data: ABI.call("a9059cbb", ABI.address(receiver), amount.word))
    }
}
#endif
