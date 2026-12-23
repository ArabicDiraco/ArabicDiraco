import SwiftUI

struct StoryView: View {
    let story: Story
    @State private var detail: LoadState<StoryDetail> = .loading
    @State private var webPage: WebPage?
    @State private var attempt = 0
    @State private var more: [Story] = []

    private var isArabic: Bool { story.title.isArabic }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let image = API.image(story.image) {
                    Picture(url: image, size: 430).aspectRatio(4 / 3, contentMode: .fit)
                }
                VStack(alignment: .leading, spacing: Space.l) {
                    Text(story.section.translated).textStyle(.eyebrow).foregroundStyle(Color.palm)
                    Text(story.title)
                        .textStyle(.title, arabic: isArabic)
                        .foregroundStyle(Color.ink)
                        .accessibilityAddTraits(.isHeader)
                    if let summary = story.summary {
                        Text(summary).textStyle(.lead, arabic: isArabic).foregroundStyle(Color.muted)
                    }
                    byline
                    storyText
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .multilineTextAlignment(.leading)
                .textSelection(.enabled)
                .reads(isArabic)
                .padding(.horizontal, gutter)
                .padding(.top, Space.xl)
                .padding(.bottom, Space.xxl)
                if !more.isEmpty {
                    SectionTitle("Related stories").padding(.horizontal, gutter)
                    StoryRows(stories: more)
                }
            }
            .padding(.bottom, Space.xl)
        }
        .paper()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                BookmarkButton(story: story)
                ShareLink(item: API.page(story.path), subject: Text(story.title))
            }
        }
        .webPage($webPage)
        .task(id: attempt) { await load() }
        .task { await loadMore() }
    }

    /// The publication, who wrote it, when, and how long it takes to read.
    private var byline: some View {
        VStack(spacing: Space.m) {
            Hairline()
            HStack(spacing: Space.m) {
                if let image = API.image(story.authorImage) {
                    Picture(url: image, size: 40, sticker: "creators").frame(width: 40, height: 40).clipShape(Circle())
                }
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 5) {
                        Text(story.publication).textStyle(.label).foregroundStyle(Color.ink)
                        if let author = story.author, author != story.publication {
                            Text(verbatim: "·").foregroundStyle(Color.muted)
                            Text(author).textStyle(.text).foregroundStyle(Color.bodyText)
                        }
                    }
                    .lineLimit(1)
                    HStack(spacing: 5) {
                        Text(story.publishedAt, format: .dateTime.day().month(.wide).year())
                        if let minutes {
                            Text(verbatim: "·")
                            Text("\(minutes) min read")
                        }
                    }
                    .textStyle(.meta)
                    .foregroundStyle(Color.muted)
                }
                Spacer(minLength: 0)
            }
            Hairline()
        }
        .accessibilityElement(children: .combine)
    }

    private var minutes: Int? {
        if case .loaded(let loaded) = detail, let minutes = loaded.minutes { return minutes }
        return story.minutes
    }

    @ViewBuilder private var storyText: some View {
        if let text = story.sourceUrl, let url = URL(string: text) {
            VStack(alignment: .leading, spacing: Space.m) {
                Button { webPage = WebPage(url: url) } label: {
                    Text("Read at \(story.source)").frame(maxWidth: .infinity)
                }
                .buttonStyle(PrimaryButton())
                Text("The full story is on the publisher's own page.").textStyle(.meta).foregroundStyle(Color.muted)
            }
        } else if story.slug != nil {
            switch detail {
            case .loading:
                Skeleton {
                    VStack(spacing: Space.m) {
                        ForEach(0..<8, id: \.self) { line in Bone(width: line % 4 == 3 ? 190 : nil, height: 16) }
                    }
                }
            case .failed:
                EmptyNote.offline { attempt += 1 }
            case .loaded(let loaded):
                VStack(alignment: .leading, spacing: 20) {
                    ForEach(Array(loaded.blocks.enumerated()), id: \.offset) { _, block in
                        StoryBlockView(block: block)
                    }
                }
            }
        }
    }

    private func load() async {
        guard let slug = story.slug else { return }
        detail = .loading
        do {
            detail = .loaded(try await API.story(slug))
        } catch {
            if !isCancelled(error) { detail = .failed }
        }
    }

    /// Other stories of the same section, or the newest when it isn't one of ours.
    private func loadMore() async {
        guard more.isEmpty else { return }
        let known = AppConfig.standard.sections.map(\.key)
        let section = story.section.lowercased()
        guard let page = try? await API.news(section: known.contains(section) ? section : "all"), !Task.isCancelled else { return }
        more = Array(page.stories.filter { $0.id != story.id }.prefix(4))
    }
}

struct StoryBlockView: View {
    let block: StoryBlock

    var body: some View {
        let arabic = block.text.isArabic
        switch block.kind {
        case "heading":
            Text(block.text).textStyle(.section, arabic: arabic).foregroundStyle(Color.ink).padding(.top, Space.m)
        case "quote":
            HStack(spacing: Space.l) {
                Capsule().fill(Color.palm).frame(width: 3)
                Text(block.text).textStyle(.reading, arabic: arabic).italic(!arabic).foregroundStyle(Color.ink)
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(.vertical, Space.xs)
        case "item":
            HStack(alignment: .firstTextBaseline, spacing: Space.m) {
                Circle().fill(Color.muted).frame(width: 5, height: 5).alignmentGuide(.firstTextBaseline) { $0[.bottom] + 4 }
                Text(block.text).textStyle(.reading, arabic: arabic).foregroundStyle(Color.bodyText)
            }
        default:
            Text(block.text).textStyle(.reading, arabic: arabic).foregroundStyle(Color.bodyText)
        }
    }
}

struct SavedView: View {
    let title: String
    @Environment(SavedStories.self) private var saved
    @Environment(Account.self) private var account
    @Environment(AppSettings.self) private var settings
    @Environment(\.openTab) private var openTab
    @State private var asksLogin = false
    private var hasNews: Bool { settings.config.tabs.contains { $0.key == "news" && $0.visible } }

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    if saved.stories.isEmpty {
                        EmptyNote(sticker: "saved", title: "Nothing saved yet", text: "Tap the bookmark on a story to keep it here.", button: "Read the news", action: hasNews ? { openTab("news") } : nil)
                    } else {
                        Text("\(saved.stories.count) stories")
                            .textStyle(.meta)
                            .foregroundStyle(Color.muted)
                            .padding(.horizontal, gutter)
                            .padding(.bottom, Space.xs)
                        StoryRows(stories: saved.stories)
                        if account.token == nil, settings.config.features.login {
                            Button { asksLogin = true } label: { Text("Log in to keep these on every device").frame(maxWidth: .infinity) }
                                .buttonStyle(SecondaryButton())
                                .padding(.horizontal, gutter)
                                .padding(.vertical, Space.l)
                        }
                    }
                }
                .animation(.snappy(duration: 0.3), value: saved.stories.map(\.id))
            }
            .sky()
            .navigationTitle(title)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AccountButton() } }
            .places()
        }
        .miniPlayer()
        .sheet(isPresented: $asksLogin) { AccountView() }
    }
}
