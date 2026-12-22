import SwiftUI

struct MarketsView: View {
    private enum Kind: String, CaseIterable, Identifiable {
        case stocks = "Stocks", coins = "Crypto"
        var id: String { rawValue }
    }

    @State private var state: LoadState<Markets> = .loading
    @State private var kind = Kind.stocks
    @State private var attempt = 0
    @State private var webPage: WebPage?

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
            .navigationTitle("Markets")
            .refreshable { await load() }
        }
        .miniPlayer()
        .sheet(item: $webPage) { SafariView(url: $0.url).ignoresSafeArea() }
        .task(id: attempt) { await load() }
    }

    private func loaded(_ markets: Markets) -> some View {
        let rows = kind == .stocks ? markets.stocks : markets.coins
        return VStack(alignment: .leading, spacing: 18) {
            if !markets.indices.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(markets.indices) { IndexCard(asset: $0) }
                    }
                    .padding(.horizontal, gutter)
                }
            }
            HStack(spacing: 8) {
                ForEach(Kind.allCases) { item in
                    Chip(title: item.rawValue, isOn: item == kind) { kind = item }
                }
            }
            .padding(.horizontal, gutter)
            if rows.isEmpty {
                EmptyNote(sticker: "markets", title: "No prices right now", text: "Pull down to try again.")
            }
            LazyVStack(spacing: 0) {
                ForEach(rows) { asset in
                    Button { webPage = WebPage(url: API.page(asset.path)) } label: { AssetRow(asset: asset) }
                        .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, gutter)
            if kind == .stocks, let day = markets.asOf, !rows.isEmpty {
                Text("Closing prices of \(day).")
                    .font(.footnote)
                    .foregroundStyle(Color.muted)
                    .padding(.horizontal, gutter)
            }
        }
        .padding(.vertical, 12)
    }

    private func load() async {
        do {
            let markets = try await API.markets()
            if markets.stocks.isEmpty, !markets.coins.isEmpty, case .loading = state { kind = .coins }
            state = .loaded(markets)
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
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

private func priceText(_ price: Double?) -> String {
    guard let price else { return "–" }
    let digits = abs(price) < 1 ? 4 : 2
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
            AsyncImage(url: API.image(asset.image)) { image in
                image.resizable().scaledToFit()
            } placeholder: {
                Text(asset.ticker.prefix(1)).font(.subheading(16)).foregroundStyle(Color.ink)
            }
            .frame(width: 40, height: 40)
            .background(Color.fill)
            .clipShape(Circle())
            .accessibilityHidden(true)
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
