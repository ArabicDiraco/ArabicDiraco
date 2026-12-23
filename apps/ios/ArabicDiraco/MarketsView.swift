import SwiftUI

struct MarketsView: View {
    private enum Kind: String, CaseIterable, Identifiable {
        case stocks = "Stocks", coins = "Crypto", watchlist = "Watchlist"
        var id: String { rawValue }
    }

    private enum Order: String, CaseIterable, Identifiable {
        case usual = "Most followed", change = "Biggest change", price = "Price", name = "Name"
        var id: String { rawValue }
    }

    let title: String
    @Environment(AppSettings.self) private var settings
    @Environment(Account.self) private var account
    @Environment(Watchlist.self) private var watchlist
    @Environment(Wallet.self) private var wallet
    @State private var state: LoadState<Markets> = .loading
    @State private var chosen: Kind?
    @State private var sector: String?
    @State private var order = Order.usual
    @State private var attempt = 0
    @State private var asksLogin = false

    private var kinds: [Kind] {
        let features = settings.config.features
        return (features.stocks ? [.stocks] : []) + (features.crypto ? [.coins] : []) + (features.login ? [.watchlist] : [])
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                switch state {
                case .loading:
                    RowsSkeleton()
                case .failed:
                    EmptyNote.offline { attempt += 1 }
                case .loaded(let markets):
                    loaded(markets)
                }
            }
            .paper()
            .navigationTitle(title)
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    if wallet.isShown(settings.config) {
                        NavigationLink(value: Place.wallet) { Image(systemName: "wallet.pass") }.accessibilityLabel("Wallet")
                    }
                    NavigationLink { AssetSearchView() } label: { Image(systemName: "magnifyingglass") }
                        .accessibilityLabel("Search stocks and crypto")
                    AccountButton()
                }
            }
            .places()
            .refreshable { await load() }
        }
        .miniPlayer()
        .sheet(isPresented: $asksLogin) { AccountView() }
        .task(id: attempt) { await load() }
    }

    private func loaded(_ markets: Markets) -> some View {
        // Without stock prices the tab starts on crypto.
        let start = kinds.first { $0 != .stocks || !markets.stocks.isEmpty } ?? kinds.first ?? .stocks
        let kind = chosen.flatMap { kinds.contains($0) ? $0 : nil } ?? start
        return VStack(alignment: .leading, spacing: Space.xl) {
            if !markets.indices.isEmpty, settings.config.features.stocks { IndexStrip(indices: markets.indices) }
            if kinds.count > 1 {
                Picker("Market", selection: Binding(get: { kind }, set: { chosen = $0 })) {
                    ForEach(kinds) { Text($0.rawValue.translated).tag($0) }
                }
                .pickerStyle(.segmented)
                .padding(.horizontal, gutter)
                .sensoryFeedback(.selection, trigger: kind)
            }
            switch kind {
            case .stocks: overview(markets.stocks, all: "All stocks", hasSectors: true, note: closeNote(markets.asOf))
            case .coins: overview(markets.coins, all: "All coins", hasSectors: false, note: Text("Change over 24 hours. Prices in US dollars."))
            case .watchlist: watched
            }
        }
        .padding(.vertical, Space.m)
    }

    private func closeNote(_ day: String?) -> Text {
        guard let day = day.flatMap(tradingDay) else { return Text("Prices in US dollars.") }
        return Text("Closing prices of \(day.formatted(.dateTime.day().month(.wide))). The indexes show the price of a fund that follows them.")
    }

    /// The mood of the market, the biggest moves, and then everything.
    @ViewBuilder private func overview(_ assets: [Asset], all: LocalizedStringKey, hasSectors: Bool, note: Text) -> some View {
        let ranked = assets.filter { $0.change != nil }.sorted { ($0.change ?? 0) > ($1.change ?? 0) }
        if assets.isEmpty {
            EmptyNote(sticker: "markets", title: "No prices right now", text: "Prices will show up here.") { Task { await load() } }
        } else {
            if ranked.count > 6 {
                Breadth(assets: ranked).padding(.horizontal, gutter)
                block("Top gainers", Array(ranked.filter { ($0.change ?? 0) > 0 }.prefix(3)))
                block("Top losers", Array(ranked.filter { ($0.change ?? 0) < 0 }.suffix(3).reversed()))
            }
            VStack(alignment: .leading, spacing: Space.xs) {
                HStack {
                    SectionTitle(all)
                    orderMenu
                }
                .padding(.horizontal, gutter)
                if hasSectors { sectors(assets) }
                AssetRows(assets: arranged(hasSectors && sector != nil ? assets.filter { $0.sector == sector } : assets))
            }
            note.textStyle(.meta).foregroundStyle(Color.muted).padding(.horizontal, gutter)
        }
    }

    @ViewBuilder private func block(_ title: LocalizedStringKey, _ assets: [Asset]) -> some View {
        if !assets.isEmpty {
            VStack(alignment: .leading, spacing: Space.xs) {
                SectionTitle(title).padding(.horizontal, gutter)
                AssetRows(assets: assets)
            }
        }
    }

    private var orderMenu: some View {
        Menu {
            Picker("Order", selection: $order) {
                ForEach(Order.allCases) { Text($0.rawValue.translated).tag($0) }
            }
        } label: {
            Image(systemName: "arrow.up.arrow.down")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(order == .usual ? Color.muted : Color.ink)
                .frame(width: 44, height: 44, alignment: .trailing)
        }
        .accessibilityLabel("Order")
    }

    private func arranged(_ assets: [Asset]) -> [Asset] {
        switch order {
        case .usual: assets
        case .change: assets.sorted { abs($0.change ?? 0) > abs($1.change ?? 0) }
        case .price: assets.sorted { ($0.price ?? 0) > ($1.price ?? 0) }
        case .name: assets.sorted { $0.name.localizedCompare($1.name) == .orderedAscending }
        }
    }

    private func sectors(_ assets: [Asset]) -> some View {
        let names = assets.compactMap(\.sector).reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 0) {
                Pill(title: "All".translated, isOn: sector == nil) { sector = nil }
                ForEach(names, id: \.self) { name in
                    Pill(title: name.translated, isOn: name == sector) { sector = name }
                }
            }
            .padding(.horizontal, gutter - Space.m)
        }
        .sensoryFeedback(.selection, trigger: sector)
    }

    @ViewBuilder private var watched: some View {
        if account.token == nil {
            EmptyNote(sticker: "markets", title: "Follow stocks and coins", text: "Log in, then tap the star on a stock or coin.", button: "Log in") {
                asksLogin = true
            }
        } else if watchlist.assets.isEmpty {
            EmptyNote(sticker: "markets", title: "Your watchlist is empty", text: "Tap the star on a stock or coin to follow it.")
        } else {
            AssetRows(assets: watchlist.assets)
        }
    }

    private func load() async {
        if let token = account.token { await watchlist.load(token) }
        do {
            state = .loaded(try await API.markets())
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }
}

/// "2026-12-21" as a day of the calendar here, without shifting to another day in other time zones.
func tradingDay(_ text: String) -> Date? {
    let parts = text.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return Calendar(identifier: .gregorian).date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2], hour: 12))
}

/// The indexes side by side, with a line between them.
private struct IndexStrip: View {
    let indices: [Asset]

    var body: some View {
        VStack(spacing: 0) {
            Hairline()
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 0) {
                    ForEach(indices) { index in
                        NavigationLink(value: index.place) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(index.name).textStyle(.meta).foregroundStyle(Color.muted)
                                Text(priceText(index.price)).textStyle(.row).monospacedDigit().foregroundStyle(Color.ink)
                                ChangeText(change: index.change)
                            }
                            .lineLimit(1)
                            .padding(.trailing, Space.xl)
                            .accessibilityElement(children: .combine)
                        }
                        .buttonStyle(RowButton())
                        if index.id != indices.last?.id { Color.line.frame(width: 1, height: 40).padding(.trailing, Space.xl) }
                    }
                }
                .padding(.leading, gutter)
                .padding(.vertical, Space.m)
            }
            Hairline()
        }
    }
}

/// How many went up and how many down, counted from the list itself.
private struct Breadth: View {
    let assets: [Asset]

    var body: some View {
        let up = assets.filter { ($0.change ?? 0) > 0 }.count
        let down = assets.filter { ($0.change ?? 0) < 0 }.count
        VStack(spacing: Space.s) {
            HStack {
                Text("\(up) up").foregroundStyle(Color.up)
                Spacer()
                Text("\(down) down").foregroundStyle(Color.down)
            }
            .textStyle(.eyebrow)
            GeometryReader { space in
                let width = max(space.size.width - 3, 0)
                HStack(spacing: 3) {
                    Capsule().fill(Color.up).frame(width: width * CGFloat(up) / CGFloat(max(up + down, 1)))
                    Capsule().fill(Color.down)
                }
            }
            .frame(height: 5)
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: Rows

struct AssetRows: View {
    let assets: [Asset]

    var body: some View {
        LazyVStack(spacing: 0) {
            ForEach(assets) { asset in
                NavigationLink(value: asset.place) {
                    AssetRow(asset: asset)
                        .overlay(alignment: .bottom) { if asset.id != assets.last?.id { Hairline().padding(.leading, 52) } }
                }
                .buttonStyle(RowButton())
            }
        }
        .padding(.horizontal, gutter)
    }
}

struct AssetRow: View {
    let asset: Asset

    var body: some View {
        HStack(spacing: Space.m) {
            AssetLogo(asset: asset)
            VStack(alignment: .leading, spacing: 2) {
                Text(asset.ticker).textStyle(.label).foregroundStyle(Color.ink)
                Text(asset.name).textStyle(.meta).foregroundStyle(Color.muted).reads(asset.name.isArabic)
            }
            .lineLimit(1)
            Spacer(minLength: Space.s)
            if asset.spark.count > 1 {
                Sparkline(values: asset.spark)
                    .stroke((asset.spark.last ?? 0) < (asset.spark.first ?? 0) ? Color.down : Color.up, style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
                    .frame(width: 60, height: 26)
                    .accessibilityHidden(true)
            }
            VStack(alignment: .trailing, spacing: 2) {
                Text(priceText(asset.price)).textStyle(.label).monospacedDigit().foregroundStyle(Color.ink)
                ChangeText(change: asset.change)
            }
            .frame(minWidth: 88, alignment: .trailing)
            .fixedSize()
        }
        .padding(.vertical, 13)
        .accessibilityElement(children: .combine)
    }
}

struct AssetLogo: View {
    let asset: Asset
    var size: CGFloat = 40

    var body: some View {
        WebImage(url: API.image(asset.image), size: size, mode: .fit) { _ in
            Text(asset.ticker.prefix(1)).textStyle(.label).foregroundStyle(Color(hex: 0x121417))
        }
        .frame(width: size, height: size)
        // Light in the dark too: many logos are black.
        .background(Color(hex: 0xF4F4F6))
        .clipShape(Circle())
        .accessibilityHidden(true)
    }
}

/// The change in percent. An arrow says the direction too, for people who don't see the colours apart.
struct ChangeText: View {
    let change: Double?

    var body: some View {
        if let change {
            HStack(spacing: 3) {
                if change != 0 {
                    Image(systemName: change < 0 ? "arrowtriangle.down.fill" : "arrowtriangle.up.fill")
                        .font(.system(size: 7))
                        .accessibilityHidden(true)
                }
                Text(percentText(change))
            }
            .font(.footnote.weight(.semibold).monospacedDigit())
            .foregroundStyle(change == 0 ? Color.muted : change < 0 ? Color.down : Color.up)
            .environment(\.layoutDirection, .leftToRight)
        }
    }
}

func percentText(_ change: Double) -> String {
    (change / 100).formatted(.percent.precision(.fractionLength(2)).sign(strategy: .always(includingZero: false)))
}

func priceText(_ price: Double?) -> String {
    guard let price else { return "–" }
    let digits = abs(price) >= 1 ? 2 : abs(price) >= 0.01 ? 4 : 6
    return price.formatted(.currency(code: "USD").precision(.fractionLength(digits)))
}

struct Sparkline: Shape {
    let values: [Double]

    func path(in rect: CGRect) -> Path {
        var path = Path()
        guard values.count > 1, let low = values.min(), let high = values.max() else { return path }
        let span = high > low ? high - low : 1
        for (index, value) in values.enumerated() {
            let point = CGPoint(
                x: rect.minX + rect.width * CGFloat(index) / CGFloat(values.count - 1),
                y: rect.maxY - rect.height * CGFloat((value - low) / span)
            )
            if index == 0 { path.move(to: point) } else { path.addLine(to: point) }
        }
        return path
    }

    /// Time runs from left to right in Arabic too.
    var layoutDirectionBehavior: LayoutDirectionBehavior { .fixed }
}

// MARK: Search

/// Finds any US stock and any coin, not only those in the lists.
struct AssetSearchView: View {
    @Environment(AppSettings.self) private var settings
    @State private var query = ""
    @State private var results: LoadState<[Asset]>?
    @State private var attempt = 0

    private struct SearchKey: Equatable {
        let query: String
        let attempt: Int
    }

    var body: some View {
        ScrollView {
            switch results {
            case nil:
                EmptyNote(sticker: "search", title: "Search the markets", text: "Type a company, ticker or coin.")
            case .loading:
                RowsSkeleton()
            case .failed:
                EmptyNote.offline { attempt += 1 }
            case .loaded(let assets) where assets.isEmpty:
                EmptyNote(sticker: "lost", title: "Nothing found", text: "Try another name.")
            case .loaded(let assets):
                AssetRows(assets: assets)
            }
        }
        .paper()
        .scrollDismissesKeyboard(.immediately)
        .navigationTitle("Search")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Stocks and crypto")
        .autocorrectionDisabled()
        .task(id: SearchKey(query: query, attempt: attempt)) { await search() }
    }

    private func search() async {
        let text = query.trimmingCharacters(in: .whitespaces)
        guard !text.isEmpty else {
            results = nil
            return
        }
        // Wait for a pause in typing.
        try? await Task.sleep(for: .milliseconds(450))
        guard !Task.isCancelled else { return }
        results = .loading
        let features = settings.config.features
        async let stocks = find("stock", text, isOn: features.stocks)
        async let coins = find("crypto", text, isOn: features.crypto)
        let found = await (stocks, coins)
        guard !Task.isCancelled else { return }
        // One of the two may be down: show what the other found.
        results = found.0 == nil && found.1 == nil ? .failed : .loaded((found.0 ?? []) + (found.1 ?? []))
    }

    private func find(_ kind: String, _ text: String, isOn: Bool) async -> [Asset]? {
        isOn ? await assets(kind, text) : []
    }

    private func assets(_ kind: String, _ text: String) async -> [Asset]? {
        try? await API.assets(kind: kind, query: text)
    }
}
