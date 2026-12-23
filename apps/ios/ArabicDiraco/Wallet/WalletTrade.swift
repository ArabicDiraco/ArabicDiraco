#if !APP_STORE
import SwiftUI

/// From a coin's page in Markets: first a wallet, if there is none yet, then the swap.
struct SwapEntry: View {
    let coin: Coin
    @Environment(Wallet.self) private var wallet

    var body: some View {
        if wallet.address == nil {
            WalletView()
        } else {
            SwapView(buying: coin).task {
                await wallet.loadMarket()
                await wallet.refresh()
            }
        }
    }
}

/// One coin for another on the same network, through Uniswap.
struct SwapView: View {
    private static let networks = Networks.all.filter { $0.uniswap != nil }

    @Environment(Wallet.self) private var wallet
    @State private var network: String
    @State private var from: Coin
    @State private var to: Coin
    @State private var typed = ""
    @State private var slippage: UInt32 = 50
    @State private var quote: Exchange.Quote?
    @State private var agrees = false
    @State private var problem: LocalizedStringKey?
    @State private var plan: Plan?
    @State private var isBusy = false

    /// Everything a price depends on. When it changes, the old price is gone.
    private struct Wish: Equatable {
        let from, to: Coin
        let typed: String
        let slippage: UInt32
    }

    /// With a coin from Markets the swap starts with that one as what the person gets.
    init(buying coin: Coin? = nil) {
        let start = coin.flatMap { Networks.find($0.network) } ?? Self.networks[0]
        let to = coin ?? start.tokens[0]
        _network = State(initialValue: start.id)
        _to = State(initialValue: to)
        _from = State(initialValue: to.contract == nil ? start.tokens[0] : start.own)
    }

    private var wish: Wish { Wish(from: from, to: to, typed: typed, slippage: slippage) }
    private var exchange: Exchange? {
        guard let owner = wallet.address, let found = Networks.find(network) else { return nil }
        return Exchange(chain: Chain(network: found), owner: owner)
    }

    var body: some View {
        let coins = Networks.find(network).map { wallet.coins(on: $0) } ?? []
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                TestNote()
                Field(label: "Network") {
                    Picker("Network", selection: $network) { ForEach(Self.networks) { Text(verbatim: $0.name).tag($0.id) } }.tint(Color.ink)
                }
                CoinPicker(label: "You pay", coins: coins, coin: $from)
                AmountField(coin: from, most: wallet.balances[from.id], typed: $typed)
                CoinPicker(label: "You get", coins: coins.filter { $0.id != from.id }, coin: $to)
                Field(label: "Accept a price change of up to") {
                    Picker("Accept a price change of up to", selection: $slippage) {
                        ForEach([UInt32(10), 50, 100, 300], id: \.self) { Text(verbatim: (Double($0) / 100).formatted() + "%").tag($0) }
                    }
                    .tint(Color.ink)
                }
                if let quote { price(quote) }
                Problem(text: problem)
                action
                Text("Swaps go from your wallet to Uniswap, an open market on the blockchain. Diraco adds no fee and never holds the coins.").textStyle(.meta).foregroundStyle(Color.muted)
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
            .disabled(isBusy)
        }
        .scrollDismissesKeyboard(.immediately)
        .paper()
        .navigationTitle("Swap")
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: network) { _, id in
            guard let found = Networks.find(id) else { return }
            (from, to) = (found.own, found.tokens[0])
        }
        .onChange(of: from) { old, new in if new.id == to.id { to = old.network == new.network ? old : coins.first { $0.id != new.id } ?? to } }
        .onChange(of: wish) { _, _ in (quote, agrees, problem) = (nil, false, nil) }
        .sheet(item: $plan) { plan in
            if let quote, let exchange {
                ConfirmView(plan: plan, extra: [Fact(label: "You get about", value: coinText(quote.out, quote.to))], last: { plan in
                    var plan = plan
                    plan.call = try await exchange.trade(quote)
                    return plan
                }) { typed = "" }
            }
        }
    }

    private func price(_ quote: Exchange.Quote) -> some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Facts(facts: [
                Fact(label: "You get about", value: coinText(quote.out, quote.to)),
                Fact(label: "At least, or nothing happens", value: coinText(quote.least, quote.to)),
                Fact(label: "Market fee, in the price", value: percent(quote.poolFee)),
                Fact(label: "Your trade moves the price", value: quote.effect.map(percent) ?? "Unknown".translated)
            ])
            if isCostly(quote) {
                Toggle(isOn: $agrees) {
                    Text("This is a bad price: the market is small for this amount. I want it anyway.").textStyle(.text).foregroundStyle(Color.down)
                }
            }
        }
    }

    private func percent(_ value: Double) -> String { (value / 100).formatted(.percent.precision(.fractionLength(0...2))) }
    /// Also when it can't be measured: then nobody can say that the price is fair.
    private func isCostly(_ quote: Exchange.Quote) -> Bool { (quote.effect ?? 100) >= 3 }

    @ViewBuilder private var action: some View {
        if let quote, quote.needsPermission {
            VStack(alignment: .leading, spacing: Space.m) {
                Text("Two steps: first you allow Uniswap to take exactly this amount, then you swap. Each step has a network fee.").textStyle(.text).foregroundStyle(Color.muted)
                Button { run { try await allow(quote) } } label: { Waiting(title: "Allow \(coinText(quote.amount, quote.from))", isBusy: isBusy) }.buttonStyle(PrimaryButton())
            }
            .disabled(isCostly(quote) && !agrees)
        } else if let quote {
            Button { run { try await prepare(quote) } } label: { Waiting(title: "Continue", isBusy: isBusy) }
                .buttonStyle(PrimaryButton())
                .disabled(isCostly(quote) && !agrees)
        } else {
            Button { run { try await look() } } label: { Waiting(title: "See the price", isBusy: isBusy) }
                .buttonStyle(PrimaryButton())
                .disabled(typed.isEmpty)
        }
    }

    private func run(_ work: @escaping () async throws -> Void) {
        isBusy = true
        problem = nil
        Task {
            do { try await work() } catch {
                problem = error.walletText
                if error as? WalletError == .priceMoved { quote = nil }
            }
            isBusy = false
        }
    }

    private func look() async throws {
        guard let exchange, let amount = Amount(typed: typed, decimals: from.decimals), !amount.isZero else {
            problem = "This amount isn't right."
            return
        }
        quote = try await exchange.quote(from: from, to: to, amount: amount, slippage: slippage)
    }

    private func allow(_ old: Exchange.Quote) async throws {
        guard let exchange else { return }
        try await wallet.allow(old.from, old.amount, for: .trade, exchange: exchange)
        // The price of before the wait is old. A worse one has to be seen and agreed to again.
        quote = try await exchange.quote(from: old.from, to: old.to, amount: old.amount, slippage: slippage)
        agrees = false
    }

    private func prepare(_ quote: Exchange.Quote) async throws {
        guard let exchange else { return }
        plan = try await wallet.plan(.traded, quote.from, quote.amount, call: try await exchange.trade(quote), other: quote.to, otherAmount: quote.least)
    }
}

/// Lending stablecoins through Aave.
struct EarnView: View {
    @Environment(Wallet.self) private var wallet
    @State private var state: LoadState<[Exchange.Market]> = .loading
    @State private var attempt = 0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                VStack(alignment: .leading, spacing: Space.l) {
                    TestNote()
                    Text("Lend your stablecoins through Aave, an open market on the blockchain, and earn interest.").textStyle(.text).foregroundStyle(Color.bodyText)
                }
                .padding(.horizontal, gutter)
                switch state {
                case .loading: RowsSkeleton(count: 3)
                case .failed: EmptyNote.offline { attempt += 1 }
                case .loaded(let markets): list(markets)
                }
                Text("This is not a bank account and nobody guarantees the money. The rate changes all the time, and a fault in Aave or in the coin itself can cost you some or all of it.")
                    .textStyle(.meta)
                    .foregroundStyle(Color.muted)
                    .padding(.horizontal, gutter)
            }
            .padding(.vertical, Space.l)
        }
        .paper()
        .navigationTitle("Earn")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: attempt) { await load() }
    }

    private func list(_ markets: [Exchange.Market]) -> some View {
        VStack(spacing: 0) {
            ForEach(markets) { market in
                VStack(alignment: .leading, spacing: Space.m) {
                    HStack(spacing: Space.m) {
                        CoinLogo(coin: market.coin)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(verbatim: market.coin.symbol).textStyle(.label, arabic: false).foregroundStyle(Color.ink)
                            Text(verbatim: networkName(market.coin.network)).textStyle(.meta).foregroundStyle(Color.muted)
                        }
                        Spacer()
                        VStack(alignment: .trailing, spacing: 2) {
                            Text("\(market.rate.formatted(.percent.precision(.fractionLength(2)))) a year").textStyle(.label).foregroundStyle(Color.ink)
                            Text("\(coinText(market.saved, market.coin, atMost: 6)) saved").textStyle(.meta).foregroundStyle(Color.muted)
                        }
                        .monospacedDigit()
                    }
                    .accessibilityElement(children: .combine)
                    HStack(spacing: Space.m) {
                        NavigationLink { LendView(market: market, isDeposit: false) } label: { Text("Take out").frame(maxWidth: .infinity) }
                            .disabled(!market.canWithdraw || market.saved.isZero)
                            .opacity(!market.canWithdraw || market.saved.isZero ? 0.5 : 1)
                        NavigationLink { LendView(market: market, isDeposit: true) } label: { Text("Put in").frame(maxWidth: .infinity) }
                            .disabled(!market.canDeposit)
                            .opacity(market.canDeposit ? 1 : 0.5)
                    }
                    .buttonStyle(SecondaryButton())
                }
                .padding(.vertical, Space.l)
                .overlay(alignment: .bottom) { Hairline() }
            }
        }
        .padding(.horizontal, gutter)
    }

    private func load() async {
        guard let owner = wallet.address else { return }
        var markets: [Exchange.Market] = []
        var hasAnswer = false
        for network in Networks.all where network.aave != nil {
            guard let found = try? await Exchange(chain: Chain(network: network), owner: owner).markets() else { continue }
            hasAnswer = true
            markets += found
        }
        guard !Task.isCancelled else { return }
        if hasAnswer { state = .loaded(markets) } else if case .loaded = state {} else { state = .failed }
    }
}

struct LendView: View {
    let market: Exchange.Market
    let isDeposit: Bool

    @Environment(Wallet.self) private var wallet
    @Environment(\.dismiss) private var dismiss
    @State private var typed = ""
    @State private var problem: LocalizedStringKey?
    @State private var plan: Plan?
    @State private var isBusy = false

    var body: some View {
        let most = isDeposit ? wallet.balances[market.coin.id] : market.saved
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                TestNote()
                AmountField(coin: market.coin, most: most, typed: $typed)
                if isDeposit {
                    Text("Two steps the first time: you allow Aave to take exactly this amount, then you put it in. Each step has a network fee.").textStyle(.text).foregroundStyle(Color.muted)
                } else if market.available < market.saved {
                    Text("The market can pay out \(coinText(market.available, market.coin)) right now. The rest is lent out.").textStyle(.text).foregroundStyle(Color.muted)
                }
                Problem(text: problem)
                Button { Task { await prepare() } } label: { Waiting(title: "Continue", isBusy: isBusy) }
                    .buttonStyle(PrimaryButton())
                    .disabled(isBusy || typed.isEmpty)
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
        .scrollDismissesKeyboard(.immediately)
        .paper()
        .navigationTitle(isDeposit ? "Put in \(market.coin.symbol)" : "Take out \(market.coin.symbol)")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $plan) { plan in ConfirmView(plan: plan) { dismiss() } }
    }

    private func prepare() async {
        let coin = market.coin
        guard let owner = wallet.address, let network = Networks.find(coin.network), let amount = Amount(typed: typed, decimals: coin.decimals), !amount.isZero else {
            problem = "This amount isn't right."
            return
        }
        let exchange = Exchange(chain: Chain(network: network), owner: owner)
        isBusy = true
        defer { isBusy = false }
        problem = nil
        do {
            if isDeposit {
                guard try await exchange.chain.balance(of: coin, owner: owner) >= amount else { throw WalletError.tooLittle }
                try await wallet.allow(coin, amount, for: .deposit, exchange: exchange)
                plan = try await wallet.plan(.deposited, coin, amount, call: try exchange.deposit(coin, amount))
            } else {
                guard amount <= market.saved, amount <= market.available else { throw WalletError.tooLittle }
                // All of it: then the interest of the last minutes comes along, and no dust stays behind.
                let isAll = amount == market.saved
                plan = try await wallet.plan(.withdrew, coin, isAll ? nil : amount, call: try exchange.withdraw(coin, isAll ? nil : amount))
            }
        } catch {
            problem = error.walletText
        }
    }
}
#endif
