import SwiftUI

struct NewsView: View {
    @Environment(AppSettings.self) private var settings
    @State private var section = "all"
    @State private var stories: [Story] = []
    @State private var page = 1
    @State private var hasMore = false
    @State private var isLoading = true
    @State private var failed = false
    @State private var isLoadingMore = false
    @State private var attempt = 0

    private struct LoadKey: Equatable {
        let section: String
        let attempt: Int
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                if settings.config.notice.visible { NoticeCard(notice: settings.config.notice) }
                LazyVStack(spacing: 0, pinnedViews: .sectionHeaders) {
                    Section {
                        content
                    } header: {
                        chips
                    }
                }
            }
            .background(.white)
            .refreshable { await load() }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Image("Logo")
                        .resizable()
                        .scaledToFit()
                        .frame(height: 36)
                        .accessibilityLabel("Arabic Diraco")
                }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    NavigationLink {
                        SearchView()
                    } label: {
                        Image(systemName: "magnifyingglass")
                    }
                    .accessibilityLabel("Search")
                    AccountButton()
                }
            }
            .toolbarBackground(.white, for: .navigationBar)
            .navigationBarTitleDisplayMode(.inline)
            .places()
        }
        .miniPlayer()
        .task(id: LoadKey(section: section, attempt: attempt)) {
            stories = []
            isLoading = true
            await load()
        }
    }

    private var chips: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(settings.config.sections.filter(\.visible)) { item in
                    Chip(title: item.label, isOn: item.key == section) { section = item.key }
                }
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, 10)
        }
        .background(.white)
    }

    @ViewBuilder private var content: some View {
        if let lead = stories.first {
            NavigationLink(value: lead) { LeadStory(story: lead) }
                .buttonStyle(.plain)
            ForEach(stories.dropFirst()) { story in
                NavigationLink(value: story) { StoryRow(story: story) }
                    .buttonStyle(.plain)
            }
            if hasMore {
                ProgressView()
                    .padding(28)
                    .id(page)
                    .task { await loadMore() }
            }
        } else if isLoading {
            ProgressView().padding(.vertical, 120)
        } else if failed {
            EmptyNote.offline { attempt += 1 }
        } else {
            EmptyNote(sticker: "news", title: "No stories yet", text: "New stories in this section will show up here.")
        }
    }

    private func load() async {
        let wanted = section
        do {
            let result = try await API.news(section: wanted)
            guard wanted == section, !Task.isCancelled else { return }
            stories = result.stories
            hasMore = result.hasMore
            page = 1
            failed = false
            isLoading = false
        } catch {
            guard wanted == section, !isCancelled(error), !Task.isCancelled else { return }
            failed = true
            isLoading = false
        }
    }

    private func loadMore() async {
        guard !isLoadingMore else { return }
        isLoadingMore = true
        defer { isLoadingMore = false }
        let wanted = section
        do {
            let result = try await API.news(section: wanted, page: page + 1)
            guard wanted == section, !Task.isCancelled else { return }
            let known = Set(stories.map(\.id))
            stories += result.stories.filter { !known.contains($0.id) }
            hasMore = result.hasMore
            page += 1
        } catch {
            if wanted == section, !isCancelled(error) { hasMore = false }
        }
    }
}

/// A message from the editors, set in the admin.
private struct NoticeCard: View {
    let notice: AppConfig.Notice

    var body: some View {
        Group {
            if let href = notice.href {
                PathLink(href: href) { card(opens: true) }
            } else {
                card(opens: false)
            }
        }
        .padding(.horizontal, gutter)
        .padding(.top, 8)
    }

    private func card(opens: Bool) -> some View {
        HStack(spacing: 12) {
            Text(notice.text).font(.subheading(15)).foregroundStyle(Color.ink)
            Spacer(minLength: 0)
            if opens { Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.muted) }
        }
        .padding(16)
        .background(Color.fill, in: RoundedRectangle(cornerRadius: 16))
        .contentShape(Rectangle())
    }
}

struct StoryMeta: View {
    let story: Story

    var body: some View {
        HStack(spacing: 5) {
            Text(story.source).fontWeight(.semibold)
            Text("·")
            Text(story.publishedAt, format: .relative(presentation: .named))
        }
        .font(.caption)
        .foregroundStyle(Color.muted)
        .lineLimit(1)
    }
}

/// The top story: picture edge to edge, square corners, like the site on a phone.
struct LeadStory: View {
    let story: Story

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Picture(url: API.image(story.image))
                .aspectRatio(16 / 10, contentMode: .fit)
            VStack(alignment: .leading, spacing: 9) {
                Text(story.breaking ? "Breaking" : story.section)
                    .font(.subheading(13, relativeTo: .footnote))
                    .foregroundStyle(story.breaking ? Color.down : Color.palm)
                Text(story.title)
                    .font(.heading(26, relativeTo: .title))
                    .foregroundStyle(Color.ink)
                if let summary = story.summary {
                    Text(summary).font(.subheadline).foregroundStyle(Color.muted).lineLimit(3)
                }
                StoryMeta(story: story)
            }
            .padding(.horizontal, gutter)
            .padding(.top, 16)
            .padding(.bottom, 22)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
    }
}

struct StoryRow: View {
    let story: Story

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 7) {
                Text(story.title)
                    .font(.subheading(16))
                    .foregroundStyle(Color.ink)
                    .lineLimit(4)
                StoryMeta(story: story)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Picture(url: API.image(story.image))
                .frame(width: 92, height: 92)
                .clipShape(RoundedRectangle(cornerRadius: 14))
        }
        .padding(.vertical, 15)
        .overlay(alignment: .top) { Rectangle().fill(Color.line).frame(height: 1) }
        .padding(.horizontal, gutter)
        .contentShape(Rectangle())
    }
}

struct SearchView: View {
    @State private var query = ""
    @State private var results: LoadState<[Story]>?
    @State private var attempt = 0

    private struct SearchKey: Equatable {
        let query: String
        let attempt: Int
    }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                switch results {
                case nil:
                    EmptyNote(sticker: "search", title: "Search the news", text: "Type a name, place or topic.")
                case .loading:
                    ProgressView().padding(.vertical, 120)
                case .failed:
                    EmptyNote.offline { attempt += 1 }
                case .loaded(let stories) where stories.isEmpty:
                    EmptyNote(sticker: "lost", title: "Nothing found", text: "Try another word.")
                case .loaded(let stories):
                    ForEach(stories) { story in
                        NavigationLink(value: story) { StoryRow(story: story) }
                            .buttonStyle(.plain)
                    }
                }
            }
        }
        .background(.white)
        .navigationTitle("Search")
        .navigationBarTitleDisplayMode(.inline)
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search stories")
        .task(id: SearchKey(query: query, attempt: attempt)) { await search() }
    }

    private func search() async {
        let text = query.trimmingCharacters(in: .whitespaces)
        guard text.count > 1 else {
            results = nil
            return
        }
        // Wait for a pause in typing.
        try? await Task.sleep(for: .milliseconds(350))
        guard !Task.isCancelled else { return }
        results = .loading
        do {
            let found = try await API.news(query: text).stories
            if !Task.isCancelled { results = .loaded(found) }
        } catch {
            if !isCancelled(error), !Task.isCancelled { results = .failed }
        }
    }
}
