import SwiftUI

/// The accounts, cards and payment links of the person who is logged in. Nothing can be changed here: that is for the Diro app.
struct BankHome: View {
    let bank: Bank
    @Binding var diro: DiroShortcut
    let choose: (String) -> Void
    @Environment(Wallet.self) private var wallet
    @Environment(AppSettings.self) private var settings
    @State private var paysLink = false

    var body: some View {
        VStack(alignment: .leading, spacing: 40) {
            VStack(alignment: .leading, spacing: Space.xl) {
                if bank.isTest {
                    Label("Test money only. No real payments are made.", systemImage: "testtube.2")
                        .textStyle(.meta)
                        .foregroundStyle(Color.payText)
                        .padding(.horizontal, Space.m)
                        .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                        .background(Color.payCard, in: RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
                }
                owner
                shortcuts
                if bank.waiting > 0 {
                    BankNote(text: "Payments are waiting for your approval.", button: "Open the Diro app") { diro.open() }
                }
            }
            accounts
            if !bank.cards.isEmpty { cards }
            MakeCardRow()
            links
            VStack(alignment: .leading, spacing: Space.xs) {
                BankTitle("Recent activity")
                BankMoves(moves: bank.recent)
            }
        }
        .padding(.horizontal, gutter)
        .sheet(isPresented: $paysLink) { PayLinkSheet(diro: $diro, site: bank.diro) }
    }

    @ViewBuilder private var owner: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            if bank.customers.count > 1 {
                Menu {
                    ForEach(bank.customers) { customer in Button(customer.name) { choose(customer.id) } }
                } label: {
                    HStack(spacing: Space.s) {
                        Text(bank.customer?.name ?? "").textStyle(.label)
                        Image(systemName: "chevron.up.chevron.down").font(.footnote.weight(.semibold))
                    }
                    .foregroundStyle(Color.paySky)
                    .frame(minHeight: 44)
                }
            } else {
                Text(bank.customer?.name ?? "").textStyle(.label).foregroundStyle(Color.paySky)
            }
            if let first = bank.accounts.first {
                Text(verbatim: first.available)
                    .textStyle(.display, arabic: false)
                    .monospacedDigit()
                    .foregroundStyle(.white)
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .environment(\.layoutDirection, .leftToRight)
                Text("Available on \(first.name)").textStyle(.meta).foregroundStyle(Color.payText)
            }
            if bank.customer?.status == "pending" {
                Text("This account is still being checked.").textStyle(.text).foregroundStyle(Color.payText)
            }
        }
    }

    private var shortcuts: some View {
        HStack(alignment: .top) {
            Button { diro.open() } label: { BankAction(icon: "paperplane", title: "Send") }
            Button { paysLink = true } label: { BankAction(icon: "link", title: "Pay a link") }
            if wallet.isShown(settings.config) {
                NavigationLink { if wallet.address == nil { WalletView() } else { EarnView() } } label: { BankAction(icon: "percent", title: "Lend and earn") }
            }
            Button { diro.open() } label: { BankAction(icon: "arrow.up.forward.app", title: "Diro app") }
        }
        .buttonStyle(RowButton())
    }

    private var accounts: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            BankTitle("Accounts")
            ForEach(bank.accounts) { account in
                NavigationLink(value: Place.bankAccount(account, customer: bank.customer?.id ?? "")) {
                    HStack(spacing: Space.m) {
                        Text(verbatim: account.currency)
                            .textStyle(.eyebrow, arabic: false)
                            .foregroundStyle(Color.paySky)
                            .frame(width: 48, height: 48)
                            .background(Color.payCard, in: Circle())
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(account.name).textStyle(.label).foregroundStyle(.white)
                            Text(verbatim: account.number).textStyle(.meta, arabic: false).foregroundStyle(Color.payText)
                        }
                        Spacer(minLength: 0)
                        Text(verbatim: account.available).textStyle(.label, arabic: false).monospacedDigit().foregroundStyle(.white)
                        Chevron()
                    }
                    .frame(minHeight: 68)
                    .overlay(alignment: .bottom) { BankLine() }
                }
                .buttonStyle(RowButton())
            }
        }
    }

    private var cards: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            BankTitle("Cards")
            ForEach(bank.cards) { card in
                VStack(alignment: .leading, spacing: Space.m) {
                    PayCard()
                        .overlay(alignment: .bottomLeading) {
                            VStack(alignment: .leading, spacing: Space.xs) {
                                Text(verbatim: "•••• \(card.last4)").textStyle(.row, arabic: false).monospacedDigit()
                                Text(verbatim: "\(card.holder)  \(card.expiry)").textStyle(.meta, arabic: false)
                            }
                            .foregroundStyle(.white)
                            .padding(Space.xl)
                        }
                        .opacity(card.status == "active" ? 1 : 0.5)
                    BankFact("Status", cardStatus(card.status))
                    if let limit = card.dailyLimit { BankFact("Daily limit", limit) }
                    if let limit = card.monthlyLimit { BankFact("Monthly limit", limit) }
                    BankFact("Online payments", (card.online ? "On" : "Off").translated)
                    BankFact("Contactless", (card.contactless ? "On" : "Off").translated)
                    Button("Change your card in the Diro app") { diro.open() }
                        .textStyle(.label)
                        .foregroundStyle(Color.paySky)
                        .frame(minHeight: 44)
                }
            }
        }
    }

    private func cardStatus(_ status: String) -> String {
        switch status {
        case "active": "Active".translated
        case "frozen": "Frozen".translated
        default: "Not active yet".translated
        }
    }

    private var links: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            BankTitle("Payment links")
            if bank.links.isEmpty {
                Text("You make a payment link in the Diro app. It then stands here to share.").textStyle(.text).foregroundStyle(Color.payText)
            }
            ForEach(bank.links) { link in
                HStack(spacing: Space.m) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(link.title).textStyle(.label).foregroundStyle(.white)
                        Text(verbatim: link.amount ?? "Any amount".translated).textStyle(.meta).foregroundStyle(Color.payText)
                        if link.payments > 0 { Text("\(link.paid) received").textStyle(.meta).foregroundStyle(Color.payText) }
                    }
                    Spacer(minLength: 0)
                    if link.status == "active", let url = URL(string: link.url) {
                        ShareLink(item: url) { Image(systemName: "square.and.arrow.up").frame(width: 44, height: 44) }
                            .foregroundStyle(Color.paySky)
                            .accessibilityLabel("Share \(link.title)")
                    } else {
                        Text(link.payments > 0 ? "Paid" : "Closed").textStyle(.meta).foregroundStyle(Color.payText)
                    }
                }
                .frame(minHeight: 68)
                .overlay(alignment: .bottom) { BankLine() }
            }
        }
    }
}

/// One account: its number to share, and what happened on it.
struct BankAccountView: View {
    let account: BankAccount
    let customer: String
    @Environment(Account.self) private var login
    @State private var state: LoadState<BankAccountPage> = .loading
    @State private var older: [BankMove] = []
    @State private var page = 1
    @State private var hasMore = false
    @State private var isLoadingMore = false
    @State private var copied: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                VStack(alignment: .leading, spacing: Space.xs) {
                    Text("Available").textStyle(.meta).foregroundStyle(Color.payText)
                    Text(verbatim: account.available)
                        .textStyle(.display, arabic: false)
                        .monospacedDigit()
                        .foregroundStyle(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                        .environment(\.layoutDirection, .leftToRight)
                    if let held = account.held {
                        Text("\(held) is set aside for payments that aren't finished.").textStyle(.meta).foregroundStyle(Color.payText)
                    }
                }
                switch state {
                case .loading:
                    ProgressView().tint(.white).frame(maxWidth: .infinity, minHeight: 160)
                case .failed:
                    BankNote(text: "The bank didn't answer.", button: "Try again") { Task { await load() } }
                case .loaded(let details):
                    VStack(spacing: 0) {
                        copyRow("Account number", details.number)
                        ForEach(details.addresses, id: \.self) { copyRow("\($0.network.capitalized) address", $0.address) }
                    }
                    VStack(alignment: .leading, spacing: Space.xs) {
                        BankTitle("Activity")
                        BankMoves(moves: details.activity + older)
                        if hasMore {
                            Button("Show more") { Task { await loadMore() } }
                                .textStyle(.label)
                                .foregroundStyle(Color.paySky)
                                .frame(minHeight: 44)
                                .disabled(isLoadingMore)
                        }
                    }
                }
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
        .refreshable { await load() }
        .background(Color.payNavy)
        .navigationTitle(account.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbarBackground(Color.payNavy, for: .navigationBar)
        .toolbarColorScheme(.dark, for: .navigationBar)
        .sensoryFeedback(.success, trigger: copied) { _, new in new != nil }
        .task { await load() }
    }

    private func copyRow(_ label: LocalizedStringKey, _ value: String) -> some View {
        Button {
            UIPasteboard.general.string = value
            copied = value
        } label: {
            HStack(spacing: Space.l) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(label).textStyle(.meta).foregroundStyle(Color.payText)
                    Text(verbatim: value).textStyle(.label, arabic: false).foregroundStyle(.white).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Image(systemName: copied == value ? "checkmark" : "square.on.square").foregroundStyle(Color.paySky)
            }
            .frame(minHeight: 64)
            .overlay(alignment: .bottom) { BankLine() }
        }
        .buttonStyle(RowButton())
        .accessibilityHint("Copies it")
    }

    private func load() async {
        guard let token = login.token else { return state = .failed }
        do {
            let first = try await API.bankAccount(account.id, customer: customer, page: 1, token)
            older = []
            page = 1
            hasMore = first.more
            state = .loaded(first)
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }

    private func loadMore() async {
        guard let token = login.token else { return }
        isLoadingMore = true
        defer { isLoadingMore = false }
        guard let next = try? await API.bankAccount(account.id, customer: customer, page: page + 1, token) else { return }
        // A payment that came in meanwhile pushes others to the next page.
        var seen = Set(older.map(\.id))
        if case .loaded(let first) = state { seen.formUnion(first.activity.map(\.id)) }
        older += next.activity.filter { !seen.contains($0.id) }
        page += 1
        hasMore = next.more
    }
}

/// Pays a link somebody sent: in the Diro app, or on Diro's website when the app isn't there.
private struct PayLinkSheet: View {
    @Binding var diro: DiroShortcut
    let site: String
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""

    var body: some View {
        let link = DiroLink(text)
        VStack(alignment: .leading, spacing: Space.l) {
            SectionTitle("Pay a link")
            Text("Paste the payment link or type its code. You see who gets the money before you pay.").textStyle(.text).foregroundStyle(Color.muted)
            TextField("Link or code", text: $text)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .padding(.horizontal, Space.l)
                .frame(minHeight: 50)
                .background(Color.fill, in: RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
            if !text.isEmpty, link == nil {
                Text("This isn't a payment link of Diro.").textStyle(.meta).foregroundStyle(Color.down)
            }
            Button {
                guard let link else { return }
                dismiss()
                // The page over this one has to be gone before another can open.
                Task {
                    try? await Task.sleep(for: .milliseconds(600))
                    diro.open(link, on: site)
                }
            } label: { Text("Continue").frame(maxWidth: .infinity) }
                .buttonStyle(PrimaryButton())
                .disabled(link == nil)
            Spacer(minLength: 0)
        }
        .padding(gutter)
        .padding(.top, Space.m)
        .paper()
        .presentationDetents([.height(340), .large])
        .presentationDragIndicator(.visible)
    }
}

// MARK: Parts

struct BankMoves: View {
    let moves: [BankMove]

    var body: some View {
        if moves.isEmpty {
            Text("Nothing has happened here yet.").textStyle(.text).foregroundStyle(Color.payText)
        }
        ForEach(moves) { move in
            HStack(spacing: Space.m) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(move.text).textStyle(.label).foregroundStyle(.white).lineLimit(2)
                    Text(move.date, format: .dateTime.day().month().hour().minute()).textStyle(.meta).foregroundStyle(Color.payText)
                }
                Spacer(minLength: 0)
                Text(verbatim: (move.incoming ? "+" : "") + move.amount)
                    .textStyle(.label, arabic: false)
                    .monospacedDigit()
                    .foregroundStyle(move.incoming ? Color.payUp : .white)
                    .environment(\.layoutDirection, .leftToRight)
            }
            .frame(minHeight: 64)
            .overlay(alignment: .bottom) { BankLine() }
            .accessibilityElement(children: .combine)
        }
    }
}

/// A line of text on navy with at most one thing to do.
struct BankNote: View {
    let text: LocalizedStringKey
    let button: LocalizedStringKey?
    let action: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            Text(text).textStyle(.text).foregroundStyle(.white)
            if let button { Button(button, action: action).textStyle(.label).foregroundStyle(Color.paySky).frame(minHeight: 44) }
        }
        .padding(Space.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.payCard, in: RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
    }
}

struct BankSkeleton: View {
    var body: some View {
        ProgressView().tint(.white).frame(maxWidth: .infinity, minHeight: 320).accessibilityLabel("Loading")
    }
}

private struct BankTitle: View {
    let text: LocalizedStringKey
    init(_ text: LocalizedStringKey) { self.text = text }

    var body: some View {
        Text(text).textStyle(.section).foregroundStyle(.white).accessibilityAddTraits(.isHeader)
    }
}

private struct BankFact: View {
    let label: LocalizedStringKey
    let value: String

    init(_ label: LocalizedStringKey, _ value: String) {
        self.label = label
        self.value = value
    }

    var body: some View {
        HStack {
            Text(label).textStyle(.text).foregroundStyle(Color.payText)
            Spacer(minLength: Space.m)
            Text(verbatim: value).textStyle(.label).foregroundStyle(.white)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct BankAction: View {
    let icon: String
    let title: LocalizedStringKey

    var body: some View {
        VStack(spacing: Space.s) {
            Image(systemName: icon).font(.system(size: 20)).foregroundStyle(.white).frame(width: 56, height: 56).background(Color.payCard, in: Circle())
            Text(title).textStyle(.meta).foregroundStyle(.white).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }
}

private struct BankLine: View {
    var body: some View { Color.white.opacity(0.1).frame(height: 1).accessibilityHidden(true) }
}

private extension Color {
    static let payUp = Color(hex: 0x6FD39A)
}
