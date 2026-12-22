import SwiftUI

/// The account and the rest of Diraco. The tiles are set in the admin; most open on the website.
struct MoreView: View {
    let title: String
    @Environment(AppSettings.self) private var settings
    @Environment(Account.self) private var account
    @State private var showsAccount = false
    @State private var webPage: WebPage?

    var body: some View {
        NavigationStack {
            ScrollView {
                if settings.config.features.login { accountCard }
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible())], spacing: 12) {
                    ForEach(settings.config.tiles.filter(\.visible)) { tile in
                        PathLink(href: tile.href) {
                            VStack(alignment: .leading, spacing: 3) {
                                Sticker(name: tile.sticker, size: 68).padding(.bottom, 8)
                                Text(tile.label).font(.subheading(16)).foregroundStyle(Color.ink)
                                Text(tile.arabic ?? " ").font(.footnote).foregroundStyle(Color.muted)
                            }
                            .padding(16)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.fill, in: RoundedRectangle(cornerRadius: 18))
                        }
                    }
                }
                .padding(.horizontal, gutter)
                .padding(.top, 12)

                if settings.config.features.stickers {
                    NavigationLink(value: Place.stickers) {
                        HStack(spacing: 14) {
                            Sticker(name: "like", size: 52)
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Stickers").font(.subheading(16)).foregroundStyle(Color.ink)
                                Text("Share the Diraco pack with friends").font(.footnote).foregroundStyle(Color.muted)
                            }
                            Spacer()
                            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.muted)
                        }
                        .padding(16)
                        .background(Color.fill, in: RoundedRectangle(cornerRadius: 18))
                    }
                    .buttonStyle(.plain)
                    .padding(.horizontal, gutter)
                }

                HStack(spacing: 20) {
                    Button("About") { webPage = WebPage(url: API.page("/about")) }
                    Button("Privacy") { webPage = WebPage(url: API.page("/privacy")) }
                    Button("Contact") { webPage = WebPage(url: API.page("/contact")) }
                }
                .font(.footnote)
                .foregroundStyle(Color.muted)
                .padding(24)
            }
            .background(.white)
            .navigationTitle(title)
            .places()
        }
        .miniPlayer()
        .sheet(item: $webPage) { SafariView(url: $0.url).ignoresSafeArea() }
        .sheet(isPresented: $showsAccount) { AccountView() }
    }

    private var accountCard: some View {
        Button { showsAccount = true } label: {
            HStack(spacing: 14) {
                Avatar(person: account.person, size: 60)
                VStack(alignment: .leading, spacing: 2) {
                    Text(account.person?.name ?? "Log in").font(.subheading(18)).foregroundStyle(Color.ink)
                    Text(account.person.map { "@\($0.username)" } ?? "Keep your saved stories and watchlist")
                        .font(.footnote)
                        .foregroundStyle(Color.muted)
                }
                .lineLimit(1)
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.muted)
            }
            .padding(16)
            .background(Color.fill, in: RoundedRectangle(cornerRadius: 18))
        }
        .buttonStyle(.plain)
        .padding(.horizontal, gutter)
        .padding(.top, 12)
    }
}

struct StickersView: View {
    private let names = [
        ("hello", "Hello"), ("yalla", "Let's go"), ("shukran", "Thank you"), ("sleepy", "Sleepy"), ("lost", "Lost"),
        ("like", "Thumbs up"), ("tamam", "All good"), ("mabrook", "Congratulations"), ("meetings", "Coffee pot"),
        ("oud", "Oud"), ("discover", "Dhow"), ("home", "Wind tower"), ("saved", "Date palm"), ("science", "Astrolabe"),
        ("news", "Newspaper"), ("radio", "Radio"), ("podcast", "Microphone"), ("tv", "Television"), ("books", "Books"),
        ("creators", "Reed pen"), ("markets", "Chart"), ("bank", "Bank cards"), ("technology", "Phone"),
        ("search", "Magnifier"), ("unplugged", "Unplugged")
    ]

    var body: some View {
        ScrollView {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 3), spacing: 20) {
                ForEach(names, id: \.0) { name, label in
                    let image = Image("Stickers/\(name)")
                    ShareLink(item: image, preview: SharePreview(label, image: image)) {
                        VStack(spacing: 6) {
                            Sticker(name: name, size: 92)
                            Text(label).font(.caption).foregroundStyle(Color.muted).lineLimit(1)
                        }
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Share \(label)")
                }
            }
            .padding(gutter)
        }
        .background(.white)
        .navigationTitle("Stickers")
        .navigationBarTitleDisplayMode(.inline)
    }
}
