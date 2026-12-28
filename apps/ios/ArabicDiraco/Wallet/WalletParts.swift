#if !APP_STORE
import SwiftUI

extension WalletError {
    var text: LocalizedStringKey {
        switch self {
        case .unreachable: "The network didn't answer. Nothing was sent. Try again in a moment."
        case .unsure: "We don't know yet if it arrived. Look at your activity before you try again."
        case .refused: "The network refused this. Nothing was sent."
        case .tooLittle: "You don't have that much."
        case .tooLittleForFee(let coin): "Not enough \(coin) for the network fee."
        case .noMarket: "There is no market for this pair and amount."
        case .priceMoved: "The price changed. Nothing was sent. Look at the new price first."
        case .needsPermission: "This token has to be allowed first."
        case .failedOnNetwork: "The network tried it and it failed. Your coins stayed where they were; only the fee is gone."
        case .cancelled: "Not confirmed. Nothing was sent."
        case .noPasscode: "Set a passcode on this iPhone first. It protects your wallet."
        case .noPhrase: "These words don't open a wallet. Check the spelling and the order."
        }
    }
}

extension Error {
    var walletText: LocalizedStringKey { ((self as? WalletError) ?? .unreachable).text }
}

/// Says that the coins have no value, on every screen where money would be.
struct TestNote: View {
    var body: some View {
        if !Networks.isRealMoney {
            Label("Test coins only. They have no value.", systemImage: "testtube.2")
                .textStyle(.meta)
                .foregroundStyle(Color.bodyText)
                .padding(.horizontal, Space.m)
                .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                .background(Color.fill, in: RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
        }
    }
}

struct Problem: View {
    let text: LocalizedStringKey?

    var body: some View {
        if let text {
            Label(text, systemImage: "exclamationmark.circle")
                .textStyle(.text)
                .foregroundStyle(Color.down)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

extension Wallet {
    /// The admin can hide the wallet, but never from somebody who has one: their coins are in it.
    func isShown(_ config: AppConfig) -> Bool { config.features.wallet != false || address != nil }

    /// Every five minutes at most.
    func loadMarket() async {
        if let pricesFrom, Date.now.timeIntervalSince(pricesFrom) < 300 { return }
        guard var coins = try? await API.markets().coins else { return }
        // The list has the 50 largest coins. The others are looked up by name.
        for coin in Networks.all.map(\.own) where !coins.contains(where: { $0.ticker.uppercased() == coin.symbol }) {
            coins += ((try? await API.assets(kind: "crypto", query: coin.name)) ?? []).filter { $0.ticker.uppercased() == coin.symbol }
        }
        // The largest coin wins when two have the same ticker.
        for coin in coins.reversed() {
            pictures[coin.ticker.uppercased()] = coin.image
            if let price = coin.price { prices[coin.ticker.uppercased()] = price }
        }
        pricesFrom = .now
    }
}

struct CoinLogo: View {
    let coin: Coin
    var size: CGFloat = 40
    @Environment(Wallet.self) private var wallet

    var body: some View {
        // A token somebody added can call itself anything, so it never gets the logo of a known coin.
        let isKnown = !wallet.added.contains(coin)
        WebImage(url: isKnown ? API.image(wallet.pictures[coin.symbol]) : nil, size: size, mode: .fit) { _ in
            Text(verbatim: String(coin.symbol.prefix(1))).textStyle(.label, arabic: false).foregroundStyle(Color(hex: 0x121417))
        }
        .frame(width: size, height: size)
        .background(Color(hex: 0xF4F4F6))
        .clipShape(Circle())
        .accessibilityHidden(true)
    }
}

/// 12.5 USDC. Numbers and coin names run from left to right in both languages.
func coinText(_ amount: Amount, _ coin: Coin, atMost: Int = 8) -> String {
    "\u{2066}\(amount.text(coin.decimals, atMost: atMost)) \(coin.symbol)\u{2069}"
}

func networkName(_ id: String) -> String { Networks.find(id)?.name ?? id }

/// A label with a filled field under it.
struct Field<Content: View>: View {
    let label: LocalizedStringKey
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            Text(label).textStyle(.eyebrow).foregroundStyle(Color.muted)
            content
                .padding(.horizontal, Space.l)
                .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
                .background(Color.fill, in: RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
        }
    }
}

struct CoinPicker: View {
    let label: LocalizedStringKey
    let coins: [Coin]
    @Binding var coin: Coin

    var body: some View {
        Field(label: label) {
            Menu {
                Picker(label, selection: $coin) {
                    ForEach(coins) { Text(verbatim: "\($0.symbol) · \(networkName($0.network))").tag($0) }
                }
            } label: {
                HStack(spacing: Space.m) {
                    CoinLogo(coin: coin, size: 28)
                    Text(verbatim: coin.symbol).textStyle(.label, arabic: false).foregroundStyle(Color.ink)
                    Text(verbatim: networkName(coin.network)).textStyle(.meta).foregroundStyle(Color.muted).lineLimit(1)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Color.muted)
                }
            }
        }
    }
}

/// How much, with what there is under it. Tokens have a button for everything; the network's own coin doesn't, as some of
/// it has to stay for the fee.
struct AmountField: View {
    let coin: Coin
    let most: Amount?
    @Binding var typed: String

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            Field(label: "Amount") {
                HStack(spacing: Space.s) {
                    TextField("0", text: $typed)
                        .textStyle(.section, arabic: false)
                        .monospacedDigit()
                        .foregroundStyle(Color.ink)
                        .keyboardType(.decimalPad)
                        .accessibilityLabel("Amount")
                    Text(verbatim: coin.symbol).textStyle(.label, arabic: false).foregroundStyle(Color.muted)
                }
                .environment(\.layoutDirection, .leftToRight)
            }
            if let most {
                HStack {
                    Text("You have \(coinText(most, coin))").textStyle(.meta).foregroundStyle(Color.muted)
                    Spacer()
                    if coin.contract != nil, !most.isZero {
                        Button("Use all") { typed = most.text(coin.decimals).replacingOccurrences(of: ",", with: "") }
                            .textStyle(.eyebrow)
                            .foregroundStyle(Color.palm)
                            .frame(minHeight: 44)
                    }
                }
            }
        }
    }
}

struct Fact: Identifiable {
    let label: LocalizedStringKey
    let value: String
    let id = UUID()
}

struct Facts: View {
    let facts: [Fact]

    var body: some View {
        VStack(spacing: 0) {
            ForEach(facts) { fact in
                HStack(alignment: .top, spacing: Space.xl) {
                    Text(fact.label).textStyle(.text).foregroundStyle(Color.muted)
                    Spacer(minLength: 0)
                    Text(verbatim: fact.value).textStyle(.label).monospacedDigit().foregroundStyle(Color.ink).multilineTextAlignment(.trailing)
                }
                .padding(.vertical, Space.m)
                .overlay(alignment: .bottom) { Hairline() }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// The button text, or a turning wheel while something happens.
struct Waiting: View {
    let title: LocalizedStringKey
    let isBusy: Bool

    var body: some View {
        ZStack {
            Text(title).opacity(isBusy ? 0 : 1)
            if isBusy { ProgressView().tint(Color.onAccent) }
        }
        .frame(maxWidth: .infinity)
    }
}

/// The last look before Face ID, and then what became of it.
struct ConfirmView: View {
    let plan: Plan
    var extra: [Fact] = []
    /// A trade is priced once more right before signing.
    var last: ((Plan) async throws -> Plan)?
    let onDone: () -> Void

    @Environment(Wallet.self) private var wallet
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var stage = Stage.ready
    @State private var problem: LocalizedStringKey?
    @State private var entry: Entry?

    private enum Stage { case ready, signing, waiting, done, open }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                Text(title).textStyle(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                if stage == .done { Sticker(name: "tamam", size: 112).frame(maxWidth: .infinity) }
                Facts(facts: facts)
                if stage == .waiting {
                    HStack(spacing: Space.m) {
                        ProgressView()
                        Text("Sent. Waiting for the network. You can close this.").textStyle(.text).foregroundStyle(Color.muted)
                    }
                }
                Problem(text: problem)
                TestNote()
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.xl)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { buttons.padding(.horizontal, gutter).padding(.vertical, Space.m).background(Color.paper) }
        .paper()
        .presentationDetents([.large])
        .interactiveDismissDisabled(stage == .signing)
        .sensoryFeedback(.success, trigger: stage) { _, new in new == .done }
        .onDisappear { if entry != nil || stage == .open { onDone() } }
    }

    private var title: LocalizedStringKey {
        switch stage {
        case .done: "Done"
        case .open: "Look at your activity"
        default: "Check and confirm"
        }
    }

    private var facts: [Fact] {
        var facts: [Fact] = []
        let amount = plan.amount.map { coinText($0, plan.coin, atMost: .max) } ?? "Everything".translated
        switch plan.kind {
        case .traded:
            facts.append(Fact(label: "You pay", value: amount))
            if let other = plan.other, let least = plan.otherAmount { facts.append(Fact(label: "You get at least", value: coinText(least, other))) }
        case .withdrew: facts.append(Fact(label: "You take out", value: amount))
        case .deposited: facts.append(Fact(label: "You put in", value: amount))
        default: facts.append(Fact(label: "You send", value: amount))
        }
        // The whole address: people compare it with the one they meant.
        if let receiver = plan.receiver { facts.append(Fact(label: "To", value: receiver)) }
        facts += extra
        if let own = Networks.find(plan.network)?.own { facts.append(Fact(label: "Network fee, at most", value: coinText(plan.fee.most, own))) }
        facts.append(Fact(label: "Network", value: networkName(plan.network)))
        return facts
    }

    @ViewBuilder private var buttons: some View {
        switch stage {
        case .ready, .signing:
            Button { Task { await confirm() } } label: { Waiting(title: "Confirm", isBusy: stage == .signing) }
                .buttonStyle(PrimaryButton())
                .disabled(stage == .signing)
        case .waiting, .done, .open:
            VStack(spacing: Space.s) {
                if let entry, let page = Networks.find(plan.network)?.page(transaction: entry.hash) {
                    Button { openURL(page) } label: { Text("See it on the network").frame(maxWidth: .infinity) }.buttonStyle(SecondaryButton())
                }
                Button { dismiss() } label: { Text("Close").frame(maxWidth: .infinity) }.buttonStyle(PrimaryButton())
            }
        }
    }

    private func confirm() async {
        stage = .signing
        problem = nil
        do {
            let final = try await last?(plan) ?? plan
            let sent = try await wallet.send(final)
            entry = sent
            stage = .waiting
            try await wallet.follow(sent)
            stage = .done
        } catch {
            problem = error.walletText
            // Once it left the phone there is no second try from here.
            stage = entry != nil || error as? WalletError == .unsure ? .open : .ready
        }
        await wallet.refresh()
    }
}
#endif
