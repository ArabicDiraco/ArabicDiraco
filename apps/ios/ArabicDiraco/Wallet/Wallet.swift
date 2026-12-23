#if !APP_STORE
import Foundation
import Observation

/// Something the person did with the wallet. Kept on this phone only.
struct Entry: Codable, Identifiable, Hashable {
    enum Kind: String, Codable { case sent, traded, deposited, withdrew, allowed }
    enum State: String, Codable { case waiting, done, failed }

    let hash: String
    let kind: Kind
    let coin: Coin
    /// Nil: everything that was in the market.
    let amount: Amount?
    /// A trade: what was bought, and at least how much.
    var other: Coin?
    var otherAmount: Amount?
    var receiver: String?
    let date: Date
    var state = State.waiting
    var id: String { hash }
}

/// One transaction as the person sees it before agreeing. Exactly this is signed.
struct Plan: Hashable, Identifiable {
    let id = UUID()
    let network: String
    let kind: Entry.Kind
    let coin: Coin
    let amount: Amount?
    var other: Coin?
    var otherAmount: Amount?
    var receiver: String?
    /// A trade gets a fresh one at the last moment, with the same fee.
    var call: Call
    let fee: Fee
}

@MainActor
@Observable
final class Wallet {
    private(set) var address = Vault.address
    private(set) var balances: [String: Amount] = [:]
    /// Networks whose server didn't answer. Their balances are old or missing, and the screen says so.
    private(set) var silent: Set<String> = []
    private(set) var hasLoaded = false
    /// Coins the person added, by their contract.
    private(set) var added: [Coin]
    private(set) var history: [Entry]

    /// What is lent out through Aave, by coin. Part of the total: it is still the person's money.
    private(set) var saved: [String: Amount] = [:]
    /// Logos and dollar prices by ticker, from the website's market list (`loadMarket`).
    var pictures: [String: String] = [:]
    var prices: [String: Double] = [:]
    @ObservationIgnored var pricesFrom: Date?

    @ObservationIgnored private let store = UserDefaults.standard

    init() {
        added = Self.read("wallet.added") ?? []
        history = Self.read("wallet.history") ?? []
    }

    private static func read<T: Decodable>(_ key: String) -> T? {
        UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
    }

    private func write(_ value: some Encodable, _ key: String) {
        if let data = try? JSONEncoder().encode(value) { store.set(data, forKey: key) }
    }

    // MARK: The wallet itself

    func open(phrase: String) throws {
        guard Engine.isValid(phrase: phrase), let address = Engine.address(phrase: phrase) else { throw WalletError.noPhrase }
        try Vault.save(phrase: phrase, address: address)
        self.address = address
    }

    /// Without the recovery phrase on paper the coins are gone for good. The screen says that first.
    func remove() {
        Vault.delete()
        for key in ["wallet.added", "wallet.history"] { store.removeObject(forKey: key) }
        (address, balances, saved, silent, hasLoaded, added, history) = (nil, [:], [:], [], false, [], [])
    }

    // MARK: Coins

    func coins(on network: Network) -> [Coin] { network.coins + added.filter { $0.network == network.id } }

    /// Everything in dollars, with what is lent out. Only the coins of the app itself: a token somebody added can call
    /// itself USDC. `isWhole` is false when a balance or a price is missing.
    var total: (dollars: Double, isWhole: Bool) {
        var dollars = 0.0, isWhole = silent.isEmpty
        for coin in Networks.all.flatMap(\.coins) {
            let units = [balances[coin.id], saved[coin.id]].compactMap { $0 }.reduce(0) { $0 + $1.double } / pow(10, Double(coin.decimals))
            guard units > 0 else { continue }
            if let price = prices[coin.symbol] { dollars += units * price } else { isWhole = false }
        }
        return (dollars, isWhole)
    }

    /// What is free of one coin in dollars. Nil for nothing, without a price, and for tokens somebody added.
    func dollars(_ coin: Coin) -> Double? {
        guard !added.contains(coin), let price = prices[coin.symbol], let amount = balances[coin.id], !amount.isZero else { return nil }
        return amount.double / pow(10, Double(coin.decimals)) * price
    }

    func add(_ coin: Coin) {
        guard let network = Networks.find(coin.network), !coins(on: network).contains(where: { $0.id == coin.id }) else { return }
        added.append(coin)
        write(added, "wallet.added")
    }

    func hide(_ coin: Coin) {
        added.removeAll { $0.id == coin.id }
        write(added, "wallet.added")
    }

    func refresh() async {
        guard let address else { return }
        await withTaskGroup(of: (String, [String: Amount]?).self) { group in
            for network in Networks.all {
                let coins = coins(on: network)
                group.addTask {
                    var found: [String: Amount] = [:]
                    for coin in coins {
                        do { found[coin.id] = try await Chain(network: network).balance(of: coin, owner: address) } catch WalletError.refused { continue } catch { return (network.id, nil) }
                    }
                    return (network.id, found)
                }
            }
            for await (network, found) in group {
                guard !Task.isCancelled, self.address == address else { continue }
                if let found {
                    balances.merge(found) { $1 }
                    silent.remove(network)
                } else {
                    silent.insert(network)
                }
            }
        }
        guard !Task.isCancelled, self.address == address else { return }
        hasLoaded = true
        for network in Networks.all where network.aave != nil {
            guard let markets = try? await Exchange(chain: Chain(network: network), owner: address).markets(), self.address == address else { continue }
            for market in markets { saved[market.coin.id] = market.saved }
        }
        for entry in history where entry.state == .waiting { await check(entry) }
    }

    // MARK: Sending

    /// Looks up the fee and checks that there is enough for the amount and the fee together.
    func plan(
        _ kind: Entry.Kind, _ coin: Coin, _ amount: Amount?, call: Call,
        other: Coin? = nil, otherAmount: Amount? = nil, receiver: String? = nil
    ) async throws -> Plan {
        guard let address, let network = Networks.find(coin.network) else { throw WalletError.noPhrase }
        let chain = Chain(network: network)
        if kind != .withdrew, kind != .allowed, let amount {
            guard try await chain.balance(of: coin, owner: address) >= amount else { throw WalletError.tooLittle }
        }
        let fee = try await chain.fee(call, from: address, spare: kind != .sent || !call.data.isEmpty)
        let own = try await chain.balance(of: network.own, owner: address)
        guard let needed = fee.most.plus(call.value), own >= needed else { throw WalletError.tooLittleForFee(network.own.symbol) }
        return Plan(network: network.id, kind: kind, coin: coin, amount: amount, other: other, otherAmount: otherAmount, receiver: receiver, call: call, fee: fee)
    }

    /// Asks for Face ID, signs and sends. The entry is kept before it leaves, so nothing is ever sent without a trace.
    @discardableResult
    func send(_ plan: Plan) async throws -> Entry {
        guard let address, let network = Networks.find(plan.network) else { throw WalletError.noPhrase }
        let chain = Chain(network: network)
        let count = try await chain.count(of: address)
        let phrase = try await Vault.phrase(reason: "Confirm this transaction".translated)
        guard Engine.address(phrase: phrase) == address else { throw WalletError.noPhrase }
        let signed = try Engine.sign(plan.call, fee: plan.fee, count: count, chainID: network.chainID, phrase: phrase)
        let entry = Entry(
            hash: signed.hash, kind: plan.kind, coin: plan.coin, amount: plan.amount,
            other: plan.other, otherAmount: plan.otherAmount, receiver: plan.receiver, date: .now
        )
        history.insert(entry, at: 0)
        write(history, "wallet.history")
        do {
            try await chain.send(signed.bytes)
        } catch WalletError.unsure {
            throw WalletError.unsure
        } catch {
            history.removeAll { $0.hash == entry.hash }
            write(history, "wallet.history")
            throw error
        }
        return entry
    }

    /// Waits until the network has done it, for three minutes at most.
    func follow(_ entry: Entry) async throws {
        for _ in 0..<90 {
            await check(entry)
            switch history.first(where: { $0.hash == entry.hash })?.state {
            case .done: return
            case .failed: throw WalletError.failedOnNetwork
            default: try await Task.sleep(for: .seconds(2))
            }
        }
        throw WalletError.unsure
    }

    private func check(_ entry: Entry) async {
        guard let network = Networks.find(entry.coin.network), let worked = try? await Chain(network: network).result(of: entry.hash),
              let index = history.firstIndex(where: { $0.hash == entry.hash })
        else { return }
        history[index].state = worked ? .done : .failed
        write(history, "wallet.history")
    }

    /// Lets Uniswap or Aave take exactly `amount`, and waits until the network knows.
    func allow(_ coin: Coin, _ amount: Amount, for use: Exchange.Use, exchange: Exchange) async throws {
        for call in try await exchange.permission(coin, amount, for: use) {
            try await follow(try await send(try await plan(.allowed, coin, amount, call: call)))
        }
        // A public server is many machines; the one that answers next may be a moment behind.
        for _ in 0..<10 {
            if try await exchange.isAllowed(coin, amount, for: use) { return }
            try await Task.sleep(for: .seconds(1.5))
        }
        throw WalletError.unreachable
    }
}
#endif
