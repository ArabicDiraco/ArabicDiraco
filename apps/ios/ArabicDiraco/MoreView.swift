import SwiftUI

/// The rest of Diraco. These open on the website, where people sign in.
struct MoreView: View {
    private struct Place: Identifiable {
        let name: String
        let arabic: String
        let sticker: String
        let path: String
        var id: String { path }
    }

    private let places = [
        Place(name: "TV", arabic: "تلفزيون", sticker: "tv", path: "/tv"),
        Place(name: "Books", arabic: "كتب", sticker: "books", path: "/books"),
        Place(name: "Audio", arabic: "صوتيات", sticker: "oud", path: "/audio"),
        Place(name: "Messages", arabic: "رسائل", sticker: "hello", path: "/messages"),
        Place(name: "Online Banking", arabic: "خدمات بنكية", sticker: "bank", path: "/Banking"),
        Place(name: "HomeNet", arabic: "هوم نت", sticker: "home", path: "/homenet"),
        Place(name: "Meetings", arabic: "لقاءات", sticker: "meetings", path: "/meetings"),
        Place(name: "Creators", arabic: "صنّاع المحتوى", sticker: "creators", path: "/creators")
    ]

    @State private var webPage: WebPage?

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible())], spacing: 12) {
                    ForEach(places) { place in
                        Button { webPage = WebPage(url: API.page(place.path)) } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Sticker(name: place.sticker, size: 68).padding(.bottom, 8)
                                Text(place.name).font(.subheading(16)).foregroundStyle(Color.ink)
                                Text(place.arabic).font(.footnote).foregroundStyle(Color.muted)
                            }
                            .padding(16)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.fill, in: RoundedRectangle(cornerRadius: 18))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, gutter)
                .padding(.top, 12)

                NavigationLink {
                    StickersView()
                } label: {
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
            .navigationTitle("More")
        }
        .miniPlayer()
        .sheet(item: $webPage) { SafariView(url: $0.url).ignoresSafeArea() }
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
