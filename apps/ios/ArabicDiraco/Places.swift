import SwiftUI

/// Pages of the website that have their own screen in the app. Everything else opens as a web page.
enum Place: Hashable {
    case asset(kind: String, symbol: String)
    case pay
    case bankAccount(BankAccount, customer: String)
    case stickers
    case wallet
    /// Swap in the wallet, to get this coin.
    case swap(Coin)
    case tv
    case channel(String)
    case books
    case book(String)
    /// The place of the chapter in the book, from 1.
    case chapter(book: String, position: Int)
    case meetings
    case meeting(String)

    init?(path: String) {
        let parts = path.split(separator: "/").map { String($0).removingPercentEncoding ?? String($0) }
        switch parts.first?.lowercased() {
        case "banking" where parts.count == 1: self = .pay
        case "stickers" where parts.count == 1: self = .stickers
        case "markets" where parts.count == 3 && parts[1] == "stocks": self = .asset(kind: "stock", symbol: parts[2])
        case "markets" where parts.count == 3 && parts[1] == "crypto": self = .asset(kind: "crypto", symbol: parts[2])
        case "tv" where parts.count == 1: self = .tv
        case "tv" where parts.count == 2: self = .channel(parts[1])
        case "books" where parts.count == 1: self = .books
        case "books" where parts.count == 2: self = .book(parts[1])
        case "meetings" where parts.count == 1: self = .meetings
        case "meetings" where parts.count == 2 && parts[1] != "manage": self = .meeting(parts[1])
        default: return nil
        }
    }
}

extension View {
    /// The screens every tab can open.
    func places() -> some View {
        navigationDestination(for: Story.self) { StoryView(story: $0) }
            .navigationDestination(for: Place.self) { place in
                switch place {
                case .asset(let kind, let symbol): AssetView(kind: kind, symbol: symbol)
                case .pay: PayView()
                case .bankAccount(let account, let customer): BankAccountView(account: account, customer: customer)
                case .stickers: StickersView()
                case .wallet: WalletView()
                case .swap(let coin): SwapEntry(coin: coin)
                case .tv: TVView()
                case .channel(let id): ChannelView(id: id)
                case .books: BooksView()
                case .book(let slug): BookView(slug: slug)
                case .chapter(let book, let position): ChapterView(slug: book, position: position)
                case .meetings: MeetingsView()
                case .meeting(let id): MeetingView(id: id)
                }
            }
    }
}

/// Opens a path of the website, or an address elsewhere.
struct PathLink<Content: View>: View {
    let href: String
    @ViewBuilder let label: Content
    @State private var webPage: WebPage?

    var body: some View {
        Group {
            if let place = Place(path: href) {
                NavigationLink(value: place) { label }
            } else {
                Button { webPage = WebPage(url: API.page(href)) } label: { label }
            }
        }
        .buttonStyle(RowButton())
        .webPage($webPage)
    }
}

/// Goes to another tab, such as from an empty Saved to the news.
private struct OpenTabKey: EnvironmentKey {
    static let defaultValue: (String) -> Void = { _ in }
}

extension EnvironmentValues {
    var openTab: (String) -> Void {
        get { self[OpenTabKey.self] }
        set { self[OpenTabKey.self] = newValue }
    }
}
