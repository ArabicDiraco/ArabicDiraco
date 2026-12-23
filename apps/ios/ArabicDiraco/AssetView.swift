import Charts
import SwiftUI

/// The page of one stock or coin: price, chart, figures, the company and news about it.
struct AssetView: View {
    let kind: String
    let symbol: String

    @Environment(Account.self) private var account
    @Environment(Watchlist.self) private var watchlist
    @Environment(AppSettings.self) private var settings
    @Environment(Wallet.self) private var wallet
    @State private var state: LoadState<AssetPage> = .loading
    @State private var range: String?
    @State private var attempt = 0
    @State private var stories: [Story] = []
    @State private var showsAll = false
    @State private var asksLogin = false
    @State private var webPage: WebPage?
    /// The point under the finger. The price on top follows it.
    @State private var picked: PricePoint?

    private struct LoadKey: Equatable {
        let range: String?
        let attempt: Int
    }

    var body: some View {
        ScrollView {
            switch state {
            case .loading:
                AssetSkeleton()
            case .failed:
                EmptyNote.offline { attempt += 1 }
            case .loaded(let page):
                loaded(page)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) { swap }
        .paper()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if case .loaded(let page) = state {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    let isWatched = watchlist.contains(page.asset)
                    Button { watch(page.asset) } label: {
                        Image(systemName: isWatched ? "star.fill" : "star")
                            .contentTransition(.symbolEffect(.replace))
                            .symbolEffect(.bounce, value: isWatched)
                    }
                    .sensoryFeedback(.impact(weight: .light), trigger: isWatched)
                    .accessibilityLabel(isWatched ? "Remove from watchlist" : "Add to watchlist")
                    ShareLink(item: API.page(page.asset.path), subject: Text(page.asset.name))
                }
            }
        }
        .sheet(isPresented: $asksLogin) { AccountView() }
        .webPage($webPage)
        .task(id: LoadKey(range: range, attempt: attempt)) { await load() }
    }

    /// Only for coins the wallet can swap. Stocks and other coins have no button, as it couldn't do anything.
    @ViewBuilder private var swap: some View {
        if kind == "crypto", wallet.isShown(settings.config), let coin = Networks.tradable(marketName: symbol) {
            VStack(spacing: Space.s) {
                NavigationLink(value: Place.swap(coin)) { Text("Swap \(coin.symbol)").frame(maxWidth: .infinity) }.buttonStyle(PrimaryButton())
                if !Networks.isRealMoney {
                    Text("In your wallet, with test coins without value.").textStyle(.meta).foregroundStyle(Color.muted)
                }
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.m)
            .background(Color.paper)
        }
    }

    private func loaded(_ page: AssetPage) -> some View {
        VStack(alignment: .leading, spacing: Space.xxl) {
            VStack(alignment: .leading, spacing: Space.l) {
                header(page).padding(.horizontal, gutter)
                chart(page.chart)
            }
            VStack(alignment: .leading, spacing: Space.xxl) {
                figures(page)
                about(page)
            }
            .padding(.horizontal, gutter)
            if !stories.isEmpty {
                VStack(spacing: 0) {
                    SectionTitle("In the news").padding(.horizontal, gutter)
                    StoryRows(stories: stories)
                }
            }
            Text(page.source.translated).textStyle(.meta).foregroundStyle(Color.muted).padding(.horizontal, gutter)
        }
        .padding(.top, Space.s)
        .padding(.bottom, Space.xxl)
    }

    private func header(_ page: AssetPage) -> some View {
        VStack(alignment: .leading, spacing: Space.l) {
            HStack(spacing: Space.m) {
                AssetLogo(asset: page.asset, size: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(page.asset.name).textStyle(.row).foregroundStyle(Color.ink).reads(page.asset.name.isArabic).accessibilityAddTraits(.isHeader)
                    Text(page.line.replacingOccurrences(of: "Rank", with: "Rank".translated)).textStyle(.meta).foregroundStyle(Color.muted)
                }
            }
            VStack(alignment: .leading, spacing: Space.xs) {
                Text(priceText(picked?.price ?? page.asset.price))
                    .textStyle(.display)
                    .monospacedDigit()
                    .foregroundStyle(Color.ink)
                if let picked, let first = page.chart.points.first {
                    HStack(spacing: Space.s) {
                        ChangeText(change: first.price > 0 ? (picked.price / first.price - 1) * 100 : nil)
                        Text(picked.date, format: page.chart.isIntraday ? .dateTime.day().month().hour().minute() : .dateTime.day().month().year())
                            .textStyle(.meta)
                            .foregroundStyle(Color.muted)
                    }
                } else {
                    HStack(spacing: Space.s) {
                        ChangeText(change: page.asset.change)
                        note(page).textStyle(.meta).foregroundStyle(Color.muted)
                    }
                    // The colour of the chart belongs to this one. For one day it says the same as the line above.
                    if page.chart.range != "1D", let change = page.chart.rangeChange, let period = Self.periods[page.chart.range] {
                        HStack(spacing: Space.s) {
                            ChangeText(change: change)
                            Text(period).textStyle(.meta).foregroundStyle(Color.muted)
                        }
                    }
                }
            }
        }
    }

    private static let periods: [String: LocalizedStringKey] = [
        "7D": "In 7 days, as in the chart", "1M": "In 1 month, as in the chart", "3M": "In 3 months, as in the chart",
        "6M": "In 6 months, as in the chart", "1Y": "In 1 year, as in the chart"
    ]

    private func note(_ page: AssetPage) -> Text {
        if kind == "crypto" { return Text("24 hours · US dollars") }
        guard let day = page.asOf.flatMap(tradingDay) else { return Text(page.note.translated) }
        return Text("Close of \(day.formatted(.dateTime.weekday().day().month())) · US dollars")
    }

    private func chart(_ chart: PriceHistory) -> some View {
        VStack(spacing: Space.s) {
            Group {
                if chart.points.count > 1 {
                    PriceChart(history: chart, picked: $picked)
                } else {
                    Text("The chart isn't available right now. Try again in a minute.")
                        .textStyle(.text)
                        .foregroundStyle(Color.muted)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, Space.xxl)
                }
            }
            .frame(height: 260)
            // The old line stays, faded, until the new period is here.
            .opacity(range == nil || range == chart.range ? 1 : 0.35)
            .animation(.easeOut(duration: 0.2), value: chart.range)
            HStack(spacing: 0) {
                ForEach(chart.ranges, id: \.self) { item in
                    Pill(title: item, isOn: item == (range ?? chart.range), fillsWidth: true) { range = item }
                }
            }
            .environment(\.layoutDirection, .leftToRight)
            .padding(.horizontal, gutter)
            .sensoryFeedback(.selection, trigger: range)
        }
    }

    @ViewBuilder private func figures(_ page: AssetPage) -> some View {
        if !page.figures.isEmpty {
            VStack(alignment: .leading, spacing: Space.l) {
                SectionTitle("Key figures")
                if let price = page.asset.price {
                    ForEach(page.spans ?? []) { SpanBar(span: $0, price: price) }
                }
                FigureGrid(figures: page.figures)
            }
        }
    }

    @ViewBuilder private func about(_ page: AssetPage) -> some View {
        if page.about != nil || !page.facts.isEmpty {
            VStack(alignment: .leading, spacing: Space.l) {
                SectionTitle("About \(page.asset.name)")
                if let about = page.about {
                    VStack(alignment: .leading, spacing: Space.s) {
                        Text(about)
                            .textStyle(.text, arabic: false)
                            .foregroundStyle(Color.bodyText)
                            .lineLimit(showsAll ? nil : 5)
                            .reads(about.isArabic)
                        if about.count > 260 {
                            Button(showsAll ? "Show less" : "Read more") { withAnimation(.snappy) { showsAll.toggle() } }
                                .textStyle(.label)
                                .foregroundStyle(Color.palm)
                        }
                    }
                }
                if !page.facts.isEmpty { FigureGrid(figures: page.facts) }
                if let text = page.website, let url = URL(string: text) {
                    Button { webPage = WebPage(url: url) } label: { Text("Company website").frame(maxWidth: .infinity) }
                        .buttonStyle(SecondaryButton())
                }
            }
        }
    }

    private func watch(_ asset: Asset) {
        guard let token = account.token else {
            asksLogin = true
            return
        }
        Task { await watchlist.toggle(asset, token) }
    }

    private func load() async {
        do {
            let page = try await API.asset(kind: kind, symbol: symbol, range: range)
            guard !Task.isCancelled else { return }
            picked = nil
            state = .loaded(page)
            if stories.isEmpty, let found = try? await API.news(query: page.newsQuery, stock: kind == "stock" ? symbol : nil), !Task.isCancelled {
                stories = Array(found.stories.prefix(4))
            }
        } catch {
            guard !isCancelled(error), !Task.isCancelled else { return }
            // The page stays as it was, with the period it shows.
            if case .loaded(let page) = state { range = page.chart.range } else { state = .failed }
        }
    }
}

private struct AssetSkeleton: View {
    var body: some View {
        Skeleton {
            VStack(alignment: .leading, spacing: Space.xl) {
                HStack(spacing: Space.m) {
                    Circle().fill(Color.fill).frame(width: 44, height: 44)
                    VStack(spacing: Space.s) {
                        Bone(width: 140, height: 16)
                        Bone(width: 80, height: 10)
                    }
                }
                Bone(width: 190, height: 34)
                Bone(height: 230, radius: Radius.medium)
                ForEach(0..<4, id: \.self) { _ in Bone() }
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.m)
        }
    }
}

/// The price over time. Slide a finger over it to read a day.
struct PriceChart: View {
    let history: PriceHistory
    @Binding var picked: PricePoint?
    @State private var touched: Date?

    var body: some View {
        let points = history.points
        let first = points.first?.price ?? 0
        let low = points.map(\.price).min() ?? 0
        let high = points.map(\.price).max() ?? 1
        let room = max((high - low) * 0.12, high * 0.001)
        let color: Color = (points.last?.price ?? 0) < first ? .down : .up
        Chart {
            ForEach(points) { point in
                AreaMark(x: .value("Day", point.date), yStart: .value("Low", low - room), yEnd: .value("Price", point.price))
                    .foregroundStyle(LinearGradient(colors: [color.opacity(0.14), color.opacity(0)], startPoint: .top, endPoint: .bottom))
                LineMark(x: .value("Day", point.date), y: .value("Price", point.price))
                    .foregroundStyle(color)
                    .lineStyle(StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
            }
            // Where the period started: above it is a gain, below it a loss.
            RuleMark(y: .value("Start", first))
                .foregroundStyle(Color.muted.opacity(0.45))
                .lineStyle(StrokeStyle(lineWidth: 1, dash: [2, 4]))
            if let picked {
                RuleMark(x: .value("Day", picked.date)).foregroundStyle(Color.muted.opacity(0.5)).lineStyle(StrokeStyle(lineWidth: 1))
                PointMark(x: .value("Day", picked.date), y: .value("Price", picked.price)).foregroundStyle(Color.paper).symbolSize(150)
                PointMark(x: .value("Day", picked.date), y: .value("Price", picked.price)).foregroundStyle(color).symbolSize(70)
            }
        }
        .chartYScale(domain: (low - room)...(high + room))
        .chartXAxis {
            AxisMarks(values: .automatic(desiredCount: 4)) { _ in
                AxisValueLabel(format: labelFormat).font(.caption2).foregroundStyle(Color.muted)
            }
        }
        .chartYAxis {
            AxisMarks(position: .trailing, values: [low, high]) { mark in
                AxisValueLabel {
                    if let price = mark.as(Double.self) { Text(priceText(price)).font(.caption2.monospacedDigit()).foregroundStyle(Color.muted) }
                }
            }
        }
        .chartXSelection(value: $touched)
        .onChange(of: touched) { _, date in
            picked = date.flatMap { date in points.min { abs($0.date.timeIntervalSince(date)) < abs($1.date.timeIntervalSince(date)) } }
        }
        .sensoryFeedback(trigger: picked) { _, new in new == nil ? nil : .selection }
        .padding(.leading, gutter)
        .padding(.trailing, Space.s)
        // Time runs from left to right in Arabic too.
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Price chart, from \(priceText(first)) to \(priceText(points.last?.price))")
    }

    private var labelFormat: Date.FormatStyle {
        switch history.range {
        case "1D": .dateTime.hour()
        case "7D", "1M": .dateTime.day().month(.abbreviated)
        default: .dateTime.month(.abbreviated)
        }
    }
}

/// Where the price is between a low and a high.
struct SpanBar: View {
    let span: Span
    let price: Double

    var body: some View {
        let share = min(max((price - span.low) / max(span.high - span.low, .ulpOfOne), 0), 1)
        VStack(alignment: .leading, spacing: Space.s) {
            Text(span.label.translated).textStyle(.meta).foregroundStyle(Color.muted)
            GeometryReader { space in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.line).frame(height: 4)
                    Capsule().fill(Color.ink).frame(width: 4, height: 16).offset(x: (space.size.width - 4) * CGFloat(share))
                }
                .frame(maxHeight: .infinity)
            }
            .frame(height: 16)
            HStack {
                Text(priceText(span.low))
                Spacer()
                Text(priceText(span.high))
            }
            .textStyle(.label)
            .monospacedDigit()
            .foregroundStyle(Color.ink)
        }
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(span.label.translated), from \(priceText(span.low)) to \(priceText(span.high))")
    }
}

/// Figures in two columns with lines between the rows.
struct FigureGrid: View {
    let figures: [Figure]

    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: Space.xl), GridItem(.flexible())], spacing: 0) {
            ForEach(figures) { figure in
                VStack(alignment: .leading, spacing: 3) {
                    Text(figure.label.translated).textStyle(.meta).foregroundStyle(Color.muted)
                    Text(figure.value.translated).textStyle(.label).monospacedDigit().foregroundStyle(Color.ink).lineLimit(2).reads(figure.value.translated.isArabic)
                }
                .frame(maxWidth: .infinity, minHeight: 62, alignment: .leading)
                .overlay(alignment: .top) { Hairline() }
                .accessibilityElement(children: .combine)
            }
        }
    }
}
