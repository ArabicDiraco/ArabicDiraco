#if !APP_STORE
import SwiftUI

/// Before there is a wallet: what it is, and the two ways to begin.
struct WalletWelcome: View {
    private let points: [(icon: String, title: LocalizedStringKey, text: LocalizedStringKey)] = [
        ("key", "Only you have the keys", "They stay on this iPhone, behind Face ID or your passcode. Diraco can't see them."),
        ("arrow.left.arrow.right", "Send, receive and swap", "Swaps go straight to Uniswap, an open market. Diraco adds no fee."),
        ("percent", "Earn on stablecoins", "Lend them through Aave and take them out when you want, as long as the market can pay."),
        ("exclamationmark.shield", "Twelve words are your only backup", "Whoever has them has your coins. If you lose them and this iPhone, nobody can help.")
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                Text("A crypto wallet that is really yours.").textStyle(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                TestNote()
                VStack(spacing: 0) {
                    ForEach(points, id: \.icon) { point in
                        HStack(alignment: .top, spacing: Space.l) {
                            Image(systemName: point.icon).font(.system(size: 20)).foregroundStyle(Color.ink).frame(width: 28, height: 24).accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(point.title).textStyle(.row).foregroundStyle(Color.ink)
                                Text(point.text).textStyle(.text).foregroundStyle(Color.muted)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.vertical, Space.l)
                        .overlay(alignment: .top) { Hairline() }
                        .accessibilityElement(children: .combine)
                    }
                }
                Text("Uses Wallet Core, the open-source engine by Trust Wallet. Trust Wallet has not made or checked this app.")
                    .textStyle(.meta)
                    .foregroundStyle(Color.muted)
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: Space.s) {
                NavigationLink { NewWalletView() } label: { Text("Create a wallet").frame(maxWidth: .infinity) }.buttonStyle(PrimaryButton())
                NavigationLink { ImportWalletView() } label: { Text("I already have a wallet").frame(maxWidth: .infinity) }.buttonStyle(SecondaryButton())
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.m)
            .background(Color.paper)
        }
    }
}

/// The twelve words in order. They hide when the app goes to the background, so they aren't in the app switcher.
struct WordGrid: View {
    let phrase: String
    @Environment(\.scenePhase) private var phase

    var body: some View {
        let words = phrase.split(separator: " ").map(String.init)
        LazyVGrid(columns: [GridItem(.flexible(), spacing: Space.m), GridItem(.flexible())], spacing: Space.m) {
            ForEach(Array(words.indices), id: \.self) { index in
                HStack(spacing: Space.s) {
                    Text(verbatim: "\(index + 1)").textStyle(.meta).monospacedDigit().foregroundStyle(Color.muted).frame(width: 22, alignment: .leading)
                    Text(verbatim: phase == .active ? words[index] : "•••••").textStyle(.label, arabic: false).foregroundStyle(Color.ink)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, Space.m)
                .frame(minHeight: 44)
                .background(Color.fill, in: RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
                .accessibilityElement(children: .combine)
            }
        }
        // The words are English and counted from left to right.
        .environment(\.layoutDirection, .leftToRight)
    }
}

/// Shows new words, checks that they were written down, and only then makes the wallet.
struct NewWalletView: View {
    @Environment(Wallet.self) private var wallet
    @Environment(\.dismiss) private var dismiss
    @State private var phrase: String?
    @State private var asked: [Int] = []
    @State private var answers = ["", "", ""]
    @State private var problem: LocalizedStringKey?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                if !asked.isEmpty { questions } else if let phrase { words(phrase) }
                Problem(text: problem)
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
        .paper()
        .navigationTitle("New wallet")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            guard phrase == nil else { return }
            phrase = Vault.hasPasscode ? Engine.newPhrase() : nil
            if phrase == nil { problem = WalletError.noPasscode.text }
        }
        // Away with the words as soon as the screen closes.
        .onDisappear { (phrase, asked, answers) = (nil, [], ["", "", ""]) }
    }

    private func words(_ phrase: String) -> some View {
        Group {
            VStack(alignment: .leading, spacing: Space.s) {
                Text("Write these words on paper").textStyle(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                Text("Keep them somewhere safe, in this order. Don't take a screenshot, and never give them to anyone, also not to Diraco.")
                    .textStyle(.text)
                    .foregroundStyle(Color.muted)
            }
            WordGrid(phrase: phrase)
            Button { asked = Array(Array(0..<12).shuffled().prefix(3)).sorted() } label: { Text("I wrote them down").frame(maxWidth: .infinity) }
                .buttonStyle(PrimaryButton())
        }
    }

    private var questions: some View {
        Group {
            VStack(alignment: .leading, spacing: Space.s) {
                Text("Now from your paper").textStyle(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                Text("Type these three words, so you know your backup is right.").textStyle(.text).foregroundStyle(Color.muted)
            }
            ForEach(Array(asked.indices), id: \.self) { index in
                Field(label: "Word \(asked[index] + 1)") {
                    TextField("", text: $answers[index]).wordTyping().accessibilityLabel("Word \(asked[index] + 1)")
                }
            }
            Button(action: finish) { Text("Create the wallet").frame(maxWidth: .infinity) }
                .buttonStyle(PrimaryButton())
                .disabled(answers.contains(""))
            Button {
                asked = []
                answers = ["", "", ""]
                problem = nil
            } label: { Text("Show the words again").frame(maxWidth: .infinity) }
                .buttonStyle(SecondaryButton())
        }
    }

    private func finish() {
        guard let phrase else { return }
        let words = phrase.split(separator: " ").map(String.init)
        guard zip(asked, answers).allSatisfy({ words[$0] == $1.trimmingCharacters(in: .whitespaces).lowercased() }) else {
            problem = "One of these words isn't right. Look at your paper."
            return
        }
        do {
            try wallet.open(phrase: phrase)
            dismiss()
        } catch {
            problem = error.walletText
        }
    }
}

struct ImportWalletView: View {
    @Environment(Wallet.self) private var wallet
    @Environment(\.dismiss) private var dismiss
    @State private var typed = ""
    @State private var problem: LocalizedStringKey?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                VStack(alignment: .leading, spacing: Space.s) {
                    Text("Your recovery words").textStyle(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                    Text("Type the 12 or 24 words of your wallet, with spaces between them. They stay on this iPhone.").textStyle(.text).foregroundStyle(Color.muted)
                }
                if !Networks.isRealMoney {
                    Text("This wallet only knows test coins. Don't use the words of a wallet with real money in it.").textStyle(.text).foregroundStyle(Color.down)
                }
                Field(label: "Words") {
                    TextField("", text: $typed, axis: .vertical).lineLimit(4...8).wordTyping().padding(.vertical, Space.m).accessibilityLabel("Words")
                }
                Problem(text: problem)
                Button(action: open) { Text("Open the wallet").frame(maxWidth: .infinity) }
                    .buttonStyle(PrimaryButton())
                    .disabled(typed.isEmpty)
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
        .paper()
        .navigationTitle("Import a wallet")
        .navigationBarTitleDisplayMode(.inline)
        .onDisappear { typed = "" }
    }

    private func open() {
        do {
            try wallet.open(phrase: typed.lowercased().split(whereSeparator: \.isWhitespace).joined(separator: " "))
            dismiss()
        } catch {
            problem = error.walletText
        }
    }
}

private extension View {
    /// Secret words: nothing is corrected, suggested or learned by the keyboard.
    func wordTyping() -> some View {
        textStyle(.text, arabic: false)
            .foregroundStyle(Color.ink)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .keyboardType(.asciiCapable)
            .environment(\.layoutDirection, .leftToRight)
    }
}

struct WalletSettings: View {
    @Environment(Wallet.self) private var wallet
    @Environment(\.dismiss) private var dismiss
    @State private var phrase: String?
    @State private var problem: LocalizedStringKey?
    @State private var asksRemoval = false
    @State private var network = Networks.all[0].id
    @State private var contract = ""
    @State private var found: Coin?
    @State private var isBusy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xxl) {
                Problem(text: problem)
                backup
                tokens
                VStack(alignment: .leading, spacing: Space.m) {
                    SectionTitle("Remove from this iPhone")
                    Text("Your coins stay on the network. You only get to them again with your recovery words.").textStyle(.text).foregroundStyle(Color.muted)
                    Button(role: .destructive) { asksRemoval = true } label: { Text("Remove the wallet").foregroundStyle(Color.down).frame(maxWidth: .infinity) }
                        .buttonStyle(SecondaryButton())
                }
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
        .paper()
        .navigationTitle("Wallet settings")
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Do you have your recovery words on paper? Without them your coins are gone for good.", isPresented: $asksRemoval, titleVisibility: .visible) {
            Button("I have them, remove the wallet", role: .destructive) { Task { await remove() } }
        }
        .onDisappear { phrase = nil }
    }

    private var backup: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            SectionTitle("Recovery words")
            Text("Nobody from Diraco will ever ask for these words. Anyone who does wants your coins.").textStyle(.text).foregroundStyle(Color.muted)
            if let phrase {
                WordGrid(phrase: phrase)
                Button { self.phrase = nil } label: { Text("Hide").frame(maxWidth: .infinity) }.buttonStyle(SecondaryButton())
            } else {
                Button { Task { await show() } } label: { Text("Show my words").frame(maxWidth: .infinity) }.buttonStyle(SecondaryButton())
            }
        }
    }

    private var tokens: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            SectionTitle("Add a token")
            Text("Anyone can make a token with a well-known name. Only add a contract you got from the maker's own site.").textStyle(.text).foregroundStyle(Color.muted)
            Field(label: "Network") {
                Picker("Network", selection: $network) { ForEach(Networks.all) { Text(verbatim: $0.name).tag($0.id) } }.tint(Color.ink)
            }
            Field(label: "Contract") {
                TextField("0x…", text: $contract).wordTyping().accessibilityLabel("Contract")
            }
            if let found {
                Button {
                    wallet.add(found)
                    (self.found, contract) = (nil, "")
                    Task { await wallet.refresh() }
                } label: { Text("Add \(found.symbol)").frame(maxWidth: .infinity) }
                    .buttonStyle(PrimaryButton())
            } else {
                Button { Task { await look() } } label: { Text(isBusy ? "Looking…" : "Look it up").frame(maxWidth: .infinity) }
                    .buttonStyle(SecondaryButton())
                    .disabled(contract.isEmpty || isBusy)
            }
            ForEach(wallet.added) { coin in
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: "\(coin.symbol) · \(networkName(coin.network))").textStyle(.label).foregroundStyle(Color.ink)
                        Text(verbatim: coin.contract ?? "").textStyle(.meta).foregroundStyle(Color.muted).lineLimit(1)
                    }
                    Spacer()
                    Button("Hide") { wallet.hide(coin) }.textStyle(.label).foregroundStyle(Color.palm).frame(minHeight: 44)
                }
            }
        }
        .onChange(of: network) { _, _ in found = nil }
        .onChange(of: contract) { _, _ in found = nil }
    }

    private func look() async {
        guard let chain = Networks.find(network), let address = Engine.checked(address: contract) else {
            problem = "This is not a contract address."
            return
        }
        isBusy = true
        defer { isBusy = false }
        problem = nil
        do {
            let coin = try await Chain(network: chain).token(at: address)
            guard network == chain.id, Engine.checked(address: contract) == address else { return }
            found = coin
            if coin == nil { problem = "There is no token at this address on \(chain.name)." }
        } catch {
            problem = error.walletText
        }
    }

    private func show() async {
        problem = nil
        do { phrase = try await Vault.phrase(reason: "Show your recovery words".translated) } catch { problem = error.walletText }
    }

    private func remove() async {
        do {
            _ = try await Vault.phrase(reason: "Remove the wallet".translated)
        } catch WalletError.noPhrase {
            // The words are already gone, so there is nothing left to protect.
        } catch {
            problem = "Not confirmed. The wallet is still here."
            return
        }
        wallet.remove()
        dismiss()
    }
}
#endif
