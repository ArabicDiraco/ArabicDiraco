import SwiftUI

struct StoryView: View {
    let story: Story
    @Environment(SavedStories.self) private var saved
    @State private var detail: LoadState<StoryDetail> = .loading
    @State private var webPage: WebPage?
    @State private var attempt = 0
    @State private var more: [Story] = []

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let image = API.image(story.image) {
                    Picture(url: image).aspectRatio(16 / 10, contentMode: .fit)
                }
                VStack(alignment: .leading, spacing: 14) {
                    Text(story.section)
                        .font(.subheading(13, relativeTo: .footnote))
                        .foregroundStyle(Color.palm)
                    Text(story.title)
                        .font(.heading(29, relativeTo: .largeTitle))
                        .foregroundStyle(Color.ink)
                        .accessibilityAddTraits(.isHeader)
                    HStack(spacing: 5) {
                        Text(story.source).fontWeight(.semibold)
                        Text("·")
                        Text(story.publishedAt, format: .dateTime.day().month(.wide).year())
                        if case .loaded(let loaded) = detail, let minutes = loaded.minutes {
                            Text("· \(minutes) min read")
                        }
                    }
                    .font(.footnote)
                    .foregroundStyle(Color.muted)
                    if let summary = story.summary {
                        Text(summary)
                            .font(.title3)
                            .foregroundStyle(Color.bodyText)
                            .lineSpacing(3)
                    }
                    storyText
                }
                .padding(.horizontal, gutter)
                .padding(.top, 20)
                .padding(.bottom, 40)
                if !more.isEmpty {
                    SectionTitle(text: "More stories").padding(.horizontal, gutter).padding(.bottom, 14)
                    ForEach(more) { other in
                        NavigationLink(value: other) { StoryRow(story: other) }.buttonStyle(.plain)
                    }
                }
            }
            .padding(.bottom, 20)
            .frame(maxWidth: .infinity, alignment: .leading)
            .textSelection(.enabled)
        }
        .background(.white)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button { saved.toggle(story) } label: {
                    Image(systemName: saved.contains(story) ? "bookmark.fill" : "bookmark")
                }
                .accessibilityLabel(saved.contains(story) ? "Remove from saved" : "Save")
                ShareLink(item: API.page(story.path), subject: Text(story.title))
            }
        }
        .sheet(item: $webPage) { SafariView(url: $0.url).ignoresSafeArea() }
        .task(id: attempt) { await load() }
        .task { await loadMore() }
    }

    @ViewBuilder private var storyText: some View {
        if let text = story.sourceUrl, let url = URL(string: text) {
            Button("Read at \(story.source)") { webPage = WebPage(url: url) }
                .buttonStyle(InkButton())
                .padding(.top, 6)
        } else if story.slug != nil {
            switch detail {
            case .loading:
                ProgressView().frame(maxWidth: .infinity).padding(.vertical, 40)
            case .failed:
                EmptyNote.offline { attempt += 1 }
            case .loaded(let loaded):
                ForEach(Array(loaded.blocks.enumerated()), id: \.offset) { _, block in
                    StoryBlockView(block: block)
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
        switch block.kind {
        case "heading":
            Text(block.text).font(.heading(21)).foregroundStyle(Color.ink).padding(.top, 10)
        case "quote":
            Text(block.text)
                .font(.title3.italic())
                .foregroundStyle(Color.ink)
                .padding(16)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.fill, in: RoundedRectangle(cornerRadius: 14))
        case "item":
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("•")
                Text(block.text).lineSpacing(5)
            }
            .foregroundStyle(Color.bodyText)
        default:
            Text(block.text).lineSpacing(6).foregroundStyle(Color.bodyText)
        }
    }
}

struct SavedView: View {
    let title: String
    @Environment(SavedStories.self) private var saved

    var body: some View {
        NavigationStack {
            ScrollView {
                LazyVStack(spacing: 0) {
                    if saved.stories.isEmpty {
                        EmptyNote(sticker: "saved", title: "Nothing saved yet", text: "Tap the bookmark on a story to keep it here.")
                    }
                    ForEach(saved.stories) { story in
                        NavigationLink(value: story) { StoryRow(story: story) }
                            .buttonStyle(.plain)
                            .contextMenu {
                                Button("Remove", systemImage: "bookmark.slash", role: .destructive) { saved.toggle(story) }
                            }
                    }
                }
            }
            .background(.white)
            .navigationTitle(title)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AccountButton() } }
            .places()
        }
        .miniPlayer()
    }
}
