import SwiftUI

/// Diraco Pay as the website passes it on: to look at. Amounts come as finished text, so nothing is rounded here.
struct Bank: Decodable {
    /// `off`: the website has no bank connected. `none`: this person has no account there.
    enum State: String, Decodable { case off, none, open }

    struct Customer: Decodable, Identifiable, Hashable {
        let id: String
        let name: String
        let type: String
        let status: String
    }

    let state: State
    let customer: Customer?
    let customers: [Customer]
    let accounts: [BankAccount]
    let recent: [BankMove]
    let cards: [BankCard]
    let links: [PayLink]
    /// Payments that wait for this person's approval, in the Diro app.
    let waiting: Int
    let isTest: Bool
    /// The website where payment links are paid. Empty when there is none yet.
    let diro: String
}

struct BankAccount: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let number: String
    let currency: String
    let status: String
    let available: String
    /// Set aside for payments that aren't finished.
    let held: String?
}

struct BankMove: Decodable, Identifiable {
    let id: String
    let kind: String
    let text: String
    let amount: String
    let incoming: Bool
    let date: Date
}

struct BankCard: Decodable, Identifiable {
    let id: String
    let holder: String
    let brand: String
    let form: String
    let last4: String
    let expiry: String
    let status: String
    let dailyLimit: String?
    let monthlyLimit: String?
    let online: Bool
    let contactless: Bool
}

struct PayLink: Decodable, Identifiable {
    let id: String
    let title: String
    let amount: String?
    let status: String
    let reusable: Bool
    let payments: Int
    let paid: String
    let url: String
}

struct BankAccountPage: Decodable {
    struct Address: Decodable, Hashable {
        let network: String
        let address: String
    }

    let number: String
    let addresses: [Address]
    let activity: [BankMove]
    let more: Bool
}

// MARK: The Diro app

/// A payment link of Diro: `https://…/l/CODE`, also with `t` (someone's own pay link) or `r` (a request), or only the code.
struct DiroLink: Equatable {
    let kind: String
    let code: String

    init?(_ text: String) {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        var parts = ["l", text]
        if text.contains("/") {
            guard let url = URLComponents(string: text.contains("://") ? text : "https://" + text) else { return nil }
            let path = url.path.split(separator: "/").map(String.init)
            parts = url.scheme == "diro" ? [url.host ?? ""] + path : path
        }
        guard parts.count == 2, ["l", "t", "r"].contains(parts[0]), (4...80).contains(parts[1].count),
              parts[1].unicodeScalars.allSatisfy({ CharacterSet.alphanumerics.contains($0) && $0.isASCII || "-_".unicodeScalars.contains($0) })
        else { return nil }
        kind = parts[0]
        code = parts[1]
    }

    var app: URL? { URL(string: "diro://\(kind)/\(code)") }
    /// Always on Diro's own website, wherever the pasted link went, so a false link can't lead to another page.
    func web(_ diro: String) -> URL? { diro.isEmpty ? nil : URL(string: "\(diro)/\(kind)/\(code)") }
}

/// Opens the Diro app. iOS says whether it is there; without it the web page opens, or the app says so.
struct DiroShortcut: Equatable {
    struct Request: Equatable {
        let id = UUID()
        let app: URL
        let web: URL?
    }

    fileprivate var request: Request?

    mutating func open(_ link: DiroLink? = nil, on diro: String = "") {
        guard let app = link?.app ?? URL(string: "diro://") else { return }
        request = Request(app: app, web: link?.web(diro))
    }
}

private struct DiroOpener: ViewModifier {
    @Binding var shortcut: DiroShortcut
    @Environment(\.openURL) private var openURL
    @Environment(AppSettings.self) private var settings
    @State private var isMissing = false
    @State private var webPage: WebPage?

    func body(content: Content) -> some View {
        content
            .onChange(of: shortcut) { _, new in
                guard let request = new.request else { return }
                openURL(request.app) { opened in
                    if opened { return }
                    if let web = request.web { webPage = WebPage(url: web) } else { isMissing = true }
                }
            }
            .webPage($webPage)
            .alert("Diro isn't on this iPhone", isPresented: $isMissing) {
                if let text = settings.config.payAppUrl, let url = URL(string: text) {
                    Button("App Store") { openURL(url) }
                }
                Button("OK", role: .cancel) {}
            } message: {
                Text("Diro is the banking app of Diraco Pay. Install it to send money, change your card or make payment links.")
            }
    }
}

extension View {
    func diroShortcut(_ shortcut: Binding<DiroShortcut>) -> some View { modifier(DiroOpener(shortcut: shortcut)) }
}
