import SwiftUI

/// A wallet of the person's own: the keys are on this phone and nowhere else. Diraco can't see, move or restore anything.
struct WalletView: View {
    @Environment(Wallet.self) private var wallet
    @Environment(\.openURL) private var openURL
    @State private var hasCopied = false

    var body: some View {
        Group {
            if let address = wallet.address { home(address) } else { WalletWelcome() }
        }
        .paper()
        .navigationTitle("Wallet")
        .navigationBarTitleDisplayMode(.inline)
        .task { await wallet.loadPictures() }
    }

    private func home(_ address: String) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                VStack(alignment: .leading, spacing: Space.xl) {
                    TestNote()
                    Button { copy(address) } label: {
                        HStack(spacing: Space.s) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Your address").textStyle(.meta).foregroundStyle(Color.muted)
                                Text(verbatim: address.prefix(8) + "…" + address.suffix(6)).textStyle(.section, arabic: false).monospacedDigit().foregroundStyle(Color.ink)
                            }
                            Spacer()
                            Image(systemName: hasCopied ? "checkmark" : "square.on.square").foregroundStyle(Color.muted)
                        }
                    }
                    .buttonStyle(RowButton())
                    .accessibilityLabel("Copy your address")
                    HStack(alignment: .top) {
                        NavigationLink { SendView() } label: { WalletAction(icon: "arrow.up", title: "Send") }
                        NavigationLink { ReceiveView(address: address) } label: { WalletAction(icon: "arrow.down", title: "Receive") }
                        NavigationLink { SwapView() } label: { WalletAction(icon: "arrow.left.arrow.right", title: "Swap") }
                        NavigationLink { EarnView() } label: { WalletAction(icon: "percent", title: "Earn") }
                    }
                    .buttonStyle(RowButton())
                }
                coins
                if !Networks.isRealMoney, wallet.hasLoaded, wallet.silent.isEmpty, wallet.balances.values.allSatisfy(\.isZero) { faucets }
                activity
            }
            .padding(.horizontal, gutter)
            .padding(.top, Space.m)
            .padding(.bottom, Space.xxl)
        }
        .refreshable { await wallet.refresh() }
        .task {
            // Public servers allow a look every half minute easily.
            while !Task.isCancelled {
                await wallet.refresh()
                try? await Task.sleep(for: .seconds(30))
            }
        }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                NavigationLink { WalletSettings() } label: { Image(systemName: "gearshape") }.accessibilityLabel("Wallet settings")
            }
        }
        .sensoryFeedback(.success, trigger: hasCopied) { _, new in new }
    }

    private func copy(_ address: String) {
        UIPasteboard.general.string = address
        hasCopied = true
        Task {
            try? await Task.sleep(for: .seconds(2))
            hasCopied = false
        }
    }

    private var coins: some View {
        let all = Networks.all.flatMap { wallet.coins(on: $0) }
        // What the person has comes first; the order within stays the same.
        let sorted = all.filter { !(wallet.balances[$0.id] ?? .zero).isZero } + all.filter { (wallet.balances[$0.id] ?? .zero).isZero }
        return VStack(alignment: .leading, spacing: Space.xs) {
            SectionTitle("Coins")
            ForEach(sorted) { coin in
                HStack(spacing: Space.m) {
                    CoinLogo(coin: coin)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: coin.symbol).textStyle(.label, arabic: false).foregroundStyle(Color.ink)
                        Text(verbatim: networkName(coin.network)).textStyle(.meta).foregroundStyle(Color.muted)
                    }
                    Spacer(minLength: Space.s)
                    Text(verbatim: wallet.balances[coin.id]?.text(coin.decimals, atMost: 6) ?? "–")
                        .textStyle(.label, arabic: false)
                        .monospacedDigit()
                        .foregroundStyle(wallet.silent.contains(coin.network) ? Color.muted : Color.ink)
                }
                .padding(.vertical, 11)
                .overlay(alignment: .bottom) { if coin.id != sorted.last?.id { Hairline().padding(.leading, 52) } }
                .accessibilityElement(children: .combine)
            }
            if !wallet.silent.isEmpty {
                Text("No answer from \(wallet.silent.map(networkName).sorted().formatted(.list(type: .and))). Those amounts can be old.")
                    .textStyle(.meta)
                    .foregroundStyle(Color.muted)
                    .padding(.top, Space.s)
            }
        }
    }

    private var faucets: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            SectionTitle("Get free test coins")
            Text("Copy your address and ask for coins on one of these pages. You need a little ETH for the network fees.").textStyle(.text).foregroundStyle(Color.muted)
            HStack(spacing: Space.m) {
                Button { openURL(URL(string: "https://cloud.google.com/application/web3/faucet/ethereum/sepolia")!) } label: { Text("Test ETH").frame(maxWidth: .infinity) }
                Button { openURL(URL(string: "https://faucet.circle.com")!) } label: { Text("Test USDC").frame(maxWidth: .infinity) }
            }
            .buttonStyle(SecondaryButton())
        }
    }

    private var activity: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            SectionTitle("Activity")
            if wallet.history.isEmpty {
                Text("What you send, swap and save with this wallet shows up here.").textStyle(.text).foregroundStyle(Color.muted).padding(.top, Space.s)
            }
            ForEach(wallet.history.prefix(50)) { entry in
                Button { if let page = Networks.find(entry.coin.network)?.page(transaction: entry.hash) { openURL(page) } } label: { EntryRow(entry: entry) }
                    .buttonStyle(RowButton())
            }
            if !wallet.history.isEmpty {
                Text("Coins you receive only show in your balance. Tap a row to see it on the network.").textStyle(.meta).foregroundStyle(Color.muted).padding(.top, Space.s)
            }
        }
    }
}

private struct WalletAction: View {
    let icon: String
    let title: LocalizedStringKey

    var body: some View {
        VStack(spacing: Space.s) {
            Image(systemName: icon)
                .font(.system(size: 19, weight: .semibold))
                .foregroundStyle(Color.ink)
                .frame(width: 56, height: 56)
                .background(Color.fill, in: Circle())
            Text(title).textStyle(.eyebrow).foregroundStyle(Color.ink)
        }
        .frame(maxWidth: .infinity)
    }
}

private struct EntryRow: View {
    let entry: Entry

    var body: some View {
        HStack(spacing: Space.m) {
            Image(systemName: icon)
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(Color.ink)
                .frame(width: 40, height: 40)
                .background(Color.fill, in: Circle())
            VStack(alignment: .leading, spacing: 2) {
                Text(title).textStyle(.label).foregroundStyle(Color.ink)
                Text(verbatim: line).textStyle(.meta).foregroundStyle(entry.state == .failed ? Color.down : Color.muted)
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: Space.s)
            Text(verbatim: entry.amount.map { coinText($0, entry.coin, atMost: 4) } ?? "Everything".translated)
                .textStyle(.label)
                .monospacedDigit()
                .foregroundStyle(Color.ink)
        }
        .padding(.vertical, 11)
        .accessibilityElement(children: .combine)
    }

    private var title: LocalizedStringKey {
        switch entry.kind {
        case .sent: "Sent"
        case .traded: "Swapped to \(entry.other?.symbol ?? "")"
        case .deposited: "Put into Aave"
        case .withdrew: "Taken out of Aave"
        case .allowed: "Allowed"
        }
    }

    private var line: String {
        switch entry.state {
        case .waiting: "Waiting for the network".translated
        case .failed: "Failed".translated
        case .done: entry.date.formatted(.dateTime.day().month().hour().minute()) + " · " + networkName(entry.coin.network)
        }
    }

    private var icon: String {
        switch entry.kind {
        case .sent: "arrow.up"
        case .traded: "arrow.left.arrow.right"
        case .deposited, .withdrew: "percent"
        case .allowed: "checkmark"
        }
    }
}
