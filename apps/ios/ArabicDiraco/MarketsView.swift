import SwiftUI

struct MarketsView: View {
    private enum Kind: String, Identifiable {
        case stocks = "Stocks", coins = "Crypto", watchlist = "Watchlist"
        var id: String { rawValue }
    }

    let title: String
    @Environment(AppSettings.self) private var settings
    @Environment(Account.self) private var account
    @Environment(Watchlist.self) private var watchlist
    @State private var state: LoadState<Markets> = .loading
    @State private var chosen: Kind?
    @State private var sector: String?
    @State private var attempt = 0

    private var kinds: [Kind] {
        let features = settings.config.features
        return (features.stocks ? [.stocks] : []) + (features.crypto ? [.coins] : []) + (features.login ? [.watchlist] : [])
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                switch state {
                case .loading:
                    ProgressView().frame(maxWidth: .infinity).padding(.vertical, 120)
                case .failed:
                    EmptyNote.offline { attempt += 1 }
                case .loaded(let markets):
                    loaded(markets)
                }
            }
            .background(.white)
            .navigationTitle(title)
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    NavigationLink { AssetSearchView() } label: { Image(systemName: "magnifyingglass") }
                        .accessibilityLabel("Search stocks and crypto")
                    AccountButton()
                }
            }
            .places()
            .refreshable { await load() }
        }
        .miniPlayer()
        .task(id: attempt) { await load() }
    }

    private func loaded(_ markets: Markets) -> some View {
        // Without stock prices the tab starts on crypto.
        let start = kinds.first { $0 != .stocks || !markets.stocks.isEmpty } ?? kinds.first
        let kind = chosen.flatMap { kinds.contains($0) ? $0 : nil } ?? start
        return VStack(alignment: .leading, spacing: 18) {
            if !markets.indices.isEmpty, settings.config.features.stocks {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(markets.indices) { index in
                            NavigationLink(value: index.place) { IndexCard(asset: index) }.buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, gutter)
                }
            }
            HStack(spacing: 8) {
                ForEach(kinds) { item in
                    Chip(title: item.rawValue, isOn: item == kind) { chosen = item }
                }
            }
            .padding(.horizontal, gutter)
            switch kind {
            case .stocks: stocks(markets)
            case .coins: rows(markets.coins)
            case .watchlist: watched
            case nil: EmptyNote(sticker: "markets", title: "Nothing here yet", text: "Prices will show up here.")
            }
        }
        .padding(.vertical, 12)
    }

    @ViewBuilder private func stocks(_ markets: Markets) -> some View {
        let sectors = markets.stocks.compactMap(\.sector).reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        let ranked = markets.stocks.filter { $0.change != nil }.sorted { $0.change! > $1.change! }
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                Chip(title: "All", isOn: sector == nil) { sector = nil }
                ForEach(sectors, id: \.self) { name in
                    Chip(title: name, isOn: name == sector) { sector = name }
                }
            }
            .padding(.horizontal, gutter)
        }
        if sector == nil, ranked.count > 6 {
            SectionTitle(text: "Top gainers").padding(.horizontal, gutter)
            rows(Array(ranked.prefix(3)))
            SectionTitle(text: "Top losers").padding(.horizontal, gutter)
            rows(ranked.suffix(3).reversed())
            SectionTitle(text: "All stocks").padding(.horizontal, gutter)
        }
        rows(sector == nil ? markets.stocks : markets.stocks.filter { $0.sector == sector })
        if let day = markets.asOf, !markets.stocks.isEmpty {
            Text("Closing prices of \(day).").font(.footnote).foregroundStyle(Color.muted).padding(.horizontal, gutter)
        }
    }

    @ViewBuilder private var watched: some View {
        if watchlist.assets.isEmpty {
            EmptyNote(
                sticker: "markets",
                title: "Your watchlist is empty",
                text: account.token == nil ? "Log in, then tap the star on a stock or coin." : "Tap the star on a stock or coin to follow it."
            )
        } else {
            rows(watchlist.assets)
        }
    }

    @ViewBuilder private func rows(_ assets: [Asset]) -> some View {
        if assets.isEmpty {
            EmptyNote(sticker: "markets", title: "No prices right now", text: "Pull down to try again.")
        }
        AssetRows(assets: assets)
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

struct AssetRows: View {
    let assets: [Asset]

    var body: some View {
        LazyVStack(spacing: 0) {
            ForEach(assets) { asset in
                NavigationLink(value: asset.place) { AssetRow(asset: asset) }.buttonStyle(.plain)
            }
        }
        .padding(.horizontal, gutter)
    }
}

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
                ProgressView().frame(maxWidth: .infinity).padding(.vertical, 120)
            case .failed:
                EmptyNote.offline { attempt += 1 }
            case .loaded(let assets) where assets.isEmpty:
                EmptyNote(sticker: "lost", title: "Nothing found", text: "Try another name.")
            case .loaded(let assets):
                AssetRows(assets: assets)
            }
        }
        .background(.white)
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

struct ChangeText: View {
    let change: Double?

    var body: some View {
        if let change {
            Text((change / 100).formatted(.percent.precision(.fractionLength(2)).sign(strategy: .always(includingZero: false))))
                .font(.footnote.weight(.semibold).monospacedDigit())
                .foregroundStyle(change < 0 ? Color.down : Color.up)
        }
    }
}

func priceText(_ price: Double?) -> String {
    guard let price else { return "–" }
    let digits = abs(price) >= 1 ? 2 : abs(price) >= 0.01 ? 4 : 6
    return price.formatted(.currency(code: "USD").precision(.fractionLength(digits)))
}

struct IndexCard: View {
    let asset: Asset

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(asset.name).font(.caption).foregroundStyle(Color.muted).lineLimit(1)
            Text(priceText(asset.price)).font(.subheading(17)).foregroundStyle(Color.ink)
            ChangeText(change: asset.change)
        }
        .padding(14)
        .frame(width: 148, alignment: .leading)
        .background(Color.fill, in: RoundedRectangle(cornerRadius: 16))
        .accessibilityElement(children: .combine)
    }
}

struct AssetRow: View {
    let asset: Asset

    var body: some View {
        HStack(spacing: 12) {
            AssetLogo(asset: asset)
            VStack(alignment: .leading, spacing: 2) {
                Text(asset.name).font(.subheading(15)).foregroundStyle(Color.ink)
                Text(asset.ticker).font(.caption).foregroundStyle(Color.muted)
            }
            .lineLimit(1)
            Spacer(minLength: 8)
            if asset.spark.count > 1 {
                Sparkline(values: asset.spark)
                    .stroke((asset.spark.last ?? 0) < (asset.spark.first ?? 0) ? Color.down : Color.up, style: StrokeStyle(lineWidth: 1.5, lineJoin: .round))
                    .frame(width: 56, height: 24)
                    .accessibilityHidden(true)
            }
            VStack(alignment: .trailing, spacing: 2) {
                Text(priceText(asset.price)).font(.subheadline.weight(.semibold).monospacedDigit()).foregroundStyle(Color.ink)
                ChangeText(change: asset.change)
            }
            .fixedSize()
        }
        .padding(.vertical, 12)
        .overlay(alignment: .bottom) { Rectangle().fill(Color.line).frame(height: 1) }
        .contentShape(Rectangle())
    }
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
}
