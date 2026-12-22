import Charts
import SwiftUI

/// The page of one stock or coin: price, chart, figures, the company and news about it.
struct AssetView: View {
    let kind: String
    let symbol: String

    @Environment(Account.self) private var account
    @Environment(Watchlist.self) private var watchlist
    @State private var state: LoadState<AssetPage> = .loading
    @State private var range: String?
    @State private var attempt = 0
    @State private var stories: [Story] = []
    @State private var showsAll = false
    @State private var asksLogin = false
    @State private var webPage: WebPage?

    private struct LoadKey: Equatable {
        let range: String?
        let attempt: Int
    }

    var body: some View {
        ScrollView {
            switch state {
            case .loading:
                ProgressView().frame(maxWidth: .infinity).padding(.vertical, 120)
            case .failed:
                EmptyNote.offline { attempt += 1 }
            case .loaded(let page):
                loaded(page)
            }
        }
        .background(.white)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if case .loaded(let page) = state {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button { watch(page.asset) } label: {
                        Image(systemName: watchlist.contains(page.asset) ? "star.fill" : "star")
                    }
                    .accessibilityLabel(watchlist.contains(page.asset) ? "Remove from watchlist" : "Add to watchlist")
                    ShareLink(item: API.page(page.asset.path), subject: Text(page.asset.name))
                }
            }
        }
        .sheet(isPresented: $asksLogin) { AccountView() }
        .sheet(item: $webPage) { SafariView(url: $0.url).ignoresSafeArea() }
        .task(id: LoadKey(range: range, attempt: attempt)) { await load() }
    }

    private func loaded(_ page: AssetPage) -> some View {
        VStack(alignment: .leading, spacing: 22) {
            HStack(spacing: 14) {
                AssetLogo(asset: page.asset, size: 54)
                VStack(alignment: .leading, spacing: 2) {
                    Text(page.asset.name)
                        .font(.heading(23))
                        .foregroundStyle(Color.ink)
                        .accessibilityAddTraits(.isHeader)
                    Text(page.line).font(.footnote).foregroundStyle(Color.muted)
                }
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(priceText(page.asset.price)).font(.heading(36, relativeTo: .largeTitle)).foregroundStyle(Color.ink)
                if let text = page.changeText {
                    Text(text)
                        .font(.subheadline.weight(.semibold).monospacedDigit())
                        .foregroundStyle((page.asset.change ?? 0) < 0 ? Color.down : Color.up)
                }
                Text(page.note).font(.footnote).foregroundStyle(Color.muted)
            }
            chart(page.chart)
            if !page.figures.isEmpty {
                SectionTitle(text: "Key figures")
                FigureGrid(figures: page.figures)
            }
            if let about = page.about {
                SectionTitle(text: "About \(page.asset.name)")
                VStack(alignment: .leading, spacing: 8) {
                    Text(about).font(.subheadline).foregroundStyle(Color.bodyText).lineSpacing(3).lineLimit(showsAll ? nil : 5)
                    if about.count > 260 {
                        Button(showsAll ? "Show less" : "Read more") { showsAll.toggle() }.font(.subheading(14, relativeTo: .subheadline))
                    }
                }
            }
            if !page.facts.isEmpty { FigureGrid(figures: page.facts) }
            if let text = page.website, let url = URL(string: text) {
                Button("Company website") { webPage = WebPage(url: url) }.font(.subheading(15))
            }
            if !stories.isEmpty {
                VStack(spacing: 0) {
                    SectionTitle(text: "In the news").padding(.bottom, 12)
                    ForEach(stories) { story in
                        NavigationLink(value: story) { StoryRow(story: story).padding(.horizontal, -gutter) }.buttonStyle(.plain)
                    }
                }
            }
            Text(page.source).font(.caption).foregroundStyle(Color.muted)
        }
        .padding(.horizontal, gutter)
        .padding(.vertical, 12)
    }

    private func chart(_ chart: PriceHistory) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            if chart.points.count > 1 {
                PriceChart(points: chart.points)
            } else {
                Text("The chart isn't available right now. Try again in a minute.")
                    .font(.footnote)
                    .foregroundStyle(Color.muted)
                    .frame(maxWidth: .infinity, minHeight: 120)
            }
            HStack(spacing: 6) {
                ForEach(chart.ranges, id: \.self) { item in
                    Chip(title: item, isOn: item == (range ?? chart.range)) { range = item }
                }
                Spacer(minLength: 0)
                ChangeText(change: chart.rangeChange)
            }
        }
        .padding(14)
        .background(Color.fill.opacity(0.6), in: RoundedRectangle(cornerRadius: 18))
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
            state = .loaded(page)
            if stories.isEmpty, let found = try? await API.news(query: page.newsQuery, stock: kind == "stock" ? symbol : nil), !Task.isCancelled {
                stories = Array(found.stories.prefix(4))
            }
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error), !Task.isCancelled { state = .failed }
        }
    }
}

struct PriceChart: View {
    let points: [PricePoint]
    @State private var picked: Date?

    private var color: Color { (points.last?.price ?? 0) < (points.first?.price ?? 0) ? .down : .up }
    private var chosen: PricePoint? {
        guard let picked else { return nil }
        return points.min { abs($0.date.timeIntervalSince(picked)) < abs($1.date.timeIntervalSince(picked)) }
    }

    var body: some View {
        let low = points.map(\.price).min() ?? 0
        let high = points.map(\.price).max() ?? 1
        let room = max((high - low) * 0.08, high * 0.001)
        VStack(alignment: .leading, spacing: 8) {
            Group {
                if let chosen {
                    Text("\(priceText(chosen.price)) · \(chosen.date.formatted(.dateTime.day().month().year()))").foregroundStyle(Color.ink)
                } else {
                    Text("Hold and slide to see a price").foregroundStyle(Color.muted)
                }
            }
            .font(.caption.monospacedDigit())
            Chart {
                ForEach(points) { point in
                    AreaMark(x: .value("Day", point.date), yStart: .value("Low", low - room), yEnd: .value("Price", point.price))
                        .foregroundStyle(LinearGradient(colors: [color.opacity(0.16), color.opacity(0)], startPoint: .top, endPoint: .bottom))
                    LineMark(x: .value("Day", point.date), y: .value("Price", point.price))
                        .foregroundStyle(color)
                        .lineStyle(StrokeStyle(lineWidth: 2, lineJoin: .round))
                }
                if let chosen {
                    RuleMark(x: .value("Day", chosen.date)).foregroundStyle(Color.muted.opacity(0.5))
                    PointMark(x: .value("Day", chosen.date), y: .value("Price", chosen.price)).foregroundStyle(color)
                }
            }
            .chartYScale(domain: (low - room)...(high + room))
            .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) { _ in AxisValueLabel() } }
            .chartYAxis {
                AxisMarks(position: .trailing, values: .automatic(desiredCount: 4)) { _ in
                    AxisGridLine().foregroundStyle(Color.line)
                    AxisValueLabel()
                }
            }
            .chartXSelection(value: $picked)
            .frame(height: 210)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Price chart, from \(priceText(points.first?.price)) to \(priceText(points.last?.price))")
    }
}

struct FigureGrid: View {
    let figures: [Figure]

    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 20, alignment: .topLeading), GridItem(.flexible(), alignment: .topLeading)], alignment: .leading, spacing: 16) {
            ForEach(figures) { figure in
                VStack(alignment: .leading, spacing: 3) {
                    Text(figure.label).font(.caption).foregroundStyle(Color.muted)
                    Text(figure.value).font(.subheading(16)).foregroundStyle(Color.ink)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

struct AssetLogo: View {
    let asset: Asset
    var size: CGFloat = 40

    var body: some View {
        AsyncImage(url: API.image(asset.image)) { image in
            image.resizable().scaledToFit()
        } placeholder: {
            Text(asset.ticker.prefix(1)).font(.subheading(size * 0.4)).foregroundStyle(Color.ink)
        }
        .frame(width: size, height: size)
        .background(Color.fill)
        .clipShape(Circle())
        .accessibilityHidden(true)
    }
}
