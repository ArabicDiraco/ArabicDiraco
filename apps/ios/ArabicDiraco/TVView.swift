import SwiftUI
import WebKit

/// The news channels, by language.
struct TVView: View {
    @State private var state: LoadState<[Channel]> = .loading
    @State private var attempt = 0

    var body: some View {
        ScrollView {
            switch state {
            case .loading:
                RowsSkeleton()
            case .failed:
                OfflineNote(path: "/tv") { attempt += 1 }
            case .loaded(let channels):
                VStack(alignment: .leading, spacing: Space.xxl) {
                    Text("News channels that broadcast all day.").textStyle(.text).foregroundStyle(Color.muted)
                    group("In Arabic", channels.filter { $0.language == "Arabic" })
                    group("In English", channels.filter { $0.language != "Arabic" })
                }
                .padding(.horizontal, gutter)
                .padding(.vertical, Space.m)
            }
        }
        .paper()
        .navigationTitle("Live TV")
        .refreshable { await load() }
        .task(id: attempt) { await load() }
    }

    @ViewBuilder private func group(_ title: LocalizedStringKey, _ channels: [Channel]) -> some View {
        if !channels.isEmpty {
            VStack(alignment: .leading, spacing: Space.xs) {
                SectionTitle(title)
                ForEach(channels) { channel in
                    NavigationLink(value: Place.channel(channel.id)) {
                        HStack(spacing: Space.l) {
                            Sticker(name: "tv", size: 40)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(channel.title).textStyle(.row).foregroundStyle(Color.ink)
                                Text(channel.about.translated).textStyle(.meta).foregroundStyle(Color.muted)
                            }
                            .multilineTextAlignment(.leading)
                            Spacer(minLength: 0)
                            Chevron()
                        }
                        .frame(minHeight: 68)
                    }
                    .buttonStyle(RowButton())
                }
            }
        }
    }

    private func load() async {
        do {
            state = .loaded(try await API.channels())
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }
}

/// One channel: its broadcast and its newest videos. Nothing comes from YouTube before somebody presses play.
struct ChannelView: View {
    let id: String
    @Environment(Player.self) private var player
    @Environment(\.openURL) private var openURL
    @State private var state: LoadState<ChannelPage> = .loading
    @State private var attempt = 0
    @State private var isOn = false
    /// Nil is the live broadcast.
    @State private var video: Video?

    var body: some View {
        Group {
            switch state {
            case .loading:
                Skeleton {
                    VStack(spacing: Space.l) {
                        Color.fill.aspectRatio(16 / 9, contentMode: .fit)
                        Bone(width: 200, height: 22).padding(.horizontal, gutter)
                        Spacer()
                    }
                }
            case .failed:
                ScrollView { OfflineNote(path: "/tv/\(id)") { attempt += 1 }.frame(maxWidth: .infinity) }
            case .loaded(let page):
                loaded(page)
            }
        }
        .paper()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { ShareLink(item: API.page("/tv/\(id)")) } }
        .task(id: attempt) { await load() }
    }

    private func loaded(_ page: ChannelPage) -> some View {
        // The picture stays in view while the videos scroll.
        VStack(spacing: 0) {
            stage(page.channel)
            ScrollView {
                VStack(alignment: .leading, spacing: Space.xl) {
                    about(page.channel)
                    if !page.videos.isEmpty {
                        VStack(alignment: .leading, spacing: Space.xs) {
                            SectionTitle("New videos")
                            ForEach(page.videos) { row($0) }
                        }
                    }
                }
                .padding(.horizontal, gutter)
                .padding(.vertical, Space.l)
            }
        }
    }

    private func stage(_ channel: Channel) -> some View {
        Color.black
            .overlay {
                if isOn, let url = URL(string: video?.playerUrl ?? channel.playerUrl) {
                    // A new player for every address.
                    VideoFrame(url: url).id(url)
                } else {
                    Button { play(nil) } label: {
                        ZStack {
                            Color.fill
                            Sticker(name: "tv", size: 96).offset(y: -26)
                            Label("Watch live", systemImage: "play.fill")
                                .textStyle(.label)
                                .foregroundStyle(Color.onAccent)
                                .padding(.horizontal, Space.xl)
                                .frame(minHeight: 44)
                                .background(.tint, in: Capsule())
                                .frame(maxHeight: .infinity, alignment: .bottom)
                                .padding(.bottom, Space.l)
                        }
                    }
                    .buttonStyle(RowButton())
                }
            }
            .aspectRatio(16 / 9, contentMode: .fit)
            .clipped()
    }

    private func about(_ channel: Channel) -> some View {
        VStack(alignment: .leading, spacing: Space.s) {
            Text(video?.title ?? channel.title)
                .textStyle(.section, arabic: (video?.title ?? channel.title).isArabic)
                .foregroundStyle(Color.ink)
                .accessibilityAddTraits(.isHeader)
            if let video {
                Text(video.publishedAt, format: .dateTime.day().month(.wide).year()).textStyle(.meta).foregroundStyle(Color.muted)
            } else {
                Text(channel.about.translated).textStyle(.text).foregroundStyle(Color.muted)
            }
            HStack(spacing: Space.xl) {
                if video != nil { Button("Back to live") { play(nil) } }
                Button("Open on YouTube") {
                    if let url = URL(string: video?.youtubeUrl ?? channel.youtubeUrl) { openURL(url) }
                }
            }
            .textStyle(.label)
            .foregroundStyle(Color.palm)
            .frame(minHeight: 44)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(_ item: Video) -> some View {
        Button { play(item) } label: {
            HStack(alignment: .top, spacing: Space.l) {
                Picture(url: API.image(item.image), size: 128, sticker: "tv")
                    .frame(width: 128, height: 72)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
                VStack(alignment: .leading, spacing: Space.xs) {
                    Text(item.title)
                        .textStyle(.label, arabic: item.title.isArabic)
                        .foregroundStyle(isOn && video == item ? Color.palm : Color.ink)
                        .lineLimit(3)
                    Text(item.publishedAt, format: .relative(presentation: .named)).textStyle(.meta).foregroundStyle(Color.muted)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .padding(.vertical, Space.m)
        }
        .buttonStyle(RowButton())
    }

    private func play(_ next: Video?) {
        // Not two sounds at once.
        if player.isPlaying { player.pause() }
        video = next
        isOn = true
    }

    private func load() async {
        do {
            state = .loaded(try await API.channel(id))
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }
}

/// YouTube's own player. It stands in a small page of our site, because YouTube wants to know who shows the video.
private struct VideoFrame: UIViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let settings = WKWebViewConfiguration()
        settings.allowsInlineMediaPlayback = true
        settings.mediaTypesRequiringUserActionForPlayback = []
        let view = WKWebView(frame: .zero, configuration: settings)
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.isScrollEnabled = false
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.uiDelegate = context.coordinator
        guard url.scheme == "https", url.host()?.hasSuffix("youtube-nocookie.com") == true else { return view }
        let address = url.absoluteString.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "\"", with: "&quot;")
        view.loadHTMLString("""
        <!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
        <style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
        <iframe src="\(address)" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"></iframe>
        """, baseURL: API.site)
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.stopLoading()
        view.loadHTMLString("", baseURL: nil)
    }

    final class Coordinator: NSObject, WKUIDelegate {
        /// A link in the player, such as its logo, opens outside the app.
        func webView(
            _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
            for action: WKNavigationAction, windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = action.request.url, url.scheme == "https" { UIApplication.shared.open(url) }
            return nil
        }
    }
}
