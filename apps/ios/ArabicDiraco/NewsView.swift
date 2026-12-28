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
                VStack(alignment: .leading, spacing: Space.m) {
                    Text(Date.now, format: .dateTime.weekday(.wide).day().month(.wide))
                        .textStyle(.meta)
                        .foregroundStyle(Color.muted)
                    if settings.config.notice.visible { NoticeLine(notice: settings.config.notice) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, gutter)
                .padding(.top, Space.xs)
                LazyVStack(spacing: 0, pinnedViews: .sectionHeaders) {
                    Section {
                        content
                    } header: {
                        TextTabs(items: settings.config.sections.filter(\.visible).map { ($0.key, $0.label.translated) }, selection: $section)
                            .paper()
                    }
                }
            }
            .paper()
            .refreshable { await load() }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Image("Logo")
                        .resizable()
                        .scaledToFit()
                        .frame(height: 34)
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
            .toolbarBackground(Color.paper, for: .navigationBar)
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

    @ViewBuilder private var content: some View {
        if let lead = stories.first {
            NavigationLink(value: lead) { LeadStory(story: lead) }.buttonStyle(RowButton())
            // Two more stories share the next line, when both have a picture.
            let pair = stories.dropFirst().prefix(2)
            let isPair = pair.count == 2 && pair.allSatisfy { $0.image != nil }
            if isPair {
                HStack(alignment: .top, spacing: Space.l) {
                    ForEach(pair) { story in
                        NavigationLink(value: story) { StoryCard(story: story) }.buttonStyle(RowButton())
                    }
                }
                .padding(.horizontal, gutter)
                .padding(.bottom, Space.xl)
            }
            SectionTitle("Latest").padding(.horizontal, gutter).padding(.top, Space.s).padding(.bottom, Space.xs)
            StoryRows(stories: Array(stories.dropFirst(isPair ? 3 : 1)))
            if hasMore {
                ProgressView()
                    .padding(28)
                    .id(page)
                    .task { await loadMore() }
            }
        } else if isLoading {
            NewsSkeleton()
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

private struct NewsSkeleton: View {
    var body: some View {
        Skeleton {
            VStack(spacing: Space.xl) {
                Color.fill.aspectRatio(4 / 3, contentMode: .fit)
                VStack(spacing: Space.m) {
                    Bone(width: 80, height: 12)
                    Bone(height: 26)
                    Bone(width: 230, height: 26)
                    Bone(width: 140, height: 12)
                }
                .padding(.horizontal, gutter)
                ForEach(0..<3, id: \.self) { _ in
                    HStack(alignment: .top, spacing: Space.l) {
                        VStack(spacing: Space.s) {
                            Bone()
                            Bone(width: 170)
                            Bone(width: 100, height: 10)
                        }
                        RoundedRectangle(cornerRadius: Radius.small).fill(Color.fill).frame(width: 104, height: 78)
                    }
                    .padding(.horizontal, gutter)
                }
            }
        }
    }
}

/// A message from the editors, set in the admin.
private struct NoticeLine: View {
    let notice: AppConfig.Notice

    var body: some View {
        if let href = notice.href {
            PathLink(href: href) { line(opens: true) }
        } else {
            line(opens: false)
        }
    }

    private func line(opens: Bool) -> some View {
        HStack(spacing: Space.m) {
            Capsule().fill(.tint).frame(width: 3)
            Text(notice.text).textStyle(.label, arabic: notice.text.isArabic).foregroundStyle(Color.ink)
            Spacer(minLength: 0)
            if opens { Chevron() }
        }
        .fixedSize(horizontal: false, vertical: true)
        .padding(.vertical, Space.xs)
    }
}

// MARK: Stories in a list

struct BookmarkButton: View {
    let story: Story
    @Environment(SavedStories.self) private var saved

    var body: some View {
        let isSaved = saved.contains(story)
        Button { saved.toggle(story) } label: {
            Image(systemName: isSaved ? "bookmark.fill" : "bookmark")
                .foregroundStyle(isSaved ? Color.ink : Color.muted)
                .contentTransition(.symbolEffect(.replace))
                .symbolEffect(.bounce, value: isSaved)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.impact(weight: .light), trigger: isSaved)
        .accessibilityLabel(isSaved ? "Remove from saved" : "Save")
    }
}

/// Publisher, time and reading time, with the bookmark at the end.
struct StoryMeta: View {
    let story: Story
    var showsBookmark = true

    var body: some View {
        HStack(spacing: 5) {
            Text(story.publication).fontWeight(.semibold).foregroundStyle(Color.bodyText)
            Text(verbatim: "·")
            Text(story.publishedAt, format: .relative(presentation: .named, unitsStyle: .abbreviated)).layoutPriority(1)
            if let minutes = story.minutes {
                Text(verbatim: "·")
                Text("\(minutes) min").layoutPriority(1)
            }
            Spacer(minLength: 0)
            if showsBookmark { BookmarkButton(story: story).font(.subheadline).padding(.trailing, -Space.m).padding(.vertical, -Space.m) }
        }
        .textStyle(.meta)
        .foregroundStyle(Color.muted)
        .lineLimit(1)
    }
}

private struct Eyebrow: View {
    let story: Story

    var body: some View {
        Text(story.breaking ? "Breaking".translated : story.section.translated)
            .textStyle(.eyebrow)
            .foregroundStyle(story.breaking ? Color.down : Color.palm)
    }
}

/// The top story: the picture runs from edge to edge.
struct LeadStory: View {
    let story: Story

    var body: some View {
        let arabic = story.title.isArabic
        VStack(alignment: .leading, spacing: 0) {
            if let image = API.image(story.image) {
                Picture(url: image, size: 430).aspectRatio(4 / 3, contentMode: .fit)
            }
            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 10) {
                    Eyebrow(story: story)
                    Text(story.title).textStyle(.title, arabic: arabic).foregroundStyle(Color.ink)
                    if let summary = story.summary {
                        Text(summary).textStyle(.text).foregroundStyle(Color.muted).lineLimit(3)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .reads(arabic)
                StoryMeta(story: story)
            }
            .padding(.horizontal, gutter)
            .padding(.top, 18)
            .padding(.bottom, 28)
        }
        .multilineTextAlignment(.leading)
    }
}

private struct StoryCard: View {
    let story: Story

    var body: some View {
        let arabic = story.title.isArabic
        VStack(alignment: .leading, spacing: Space.s) {
            Picture(url: API.image(story.image), size: 190)
                .aspectRatio(3 / 2, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
            Text(story.title)
                .textStyle(.label, arabic: arabic)
                .foregroundStyle(Color.ink)
                .lineLimit(4)
                .frame(maxWidth: .infinity, alignment: .leading)
                .reads(arabic)
            StoryMeta(story: story, showsBookmark: false)
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .topLeading)
    }
}

/// Headline and a small picture. A story without a picture gives its text the whole line.
struct StoryRow: View {
    let story: Story

    var body: some View {
        let arabic = story.title.isArabic
        HStack(alignment: .top, spacing: Space.l) {
            VStack(alignment: .leading, spacing: Space.s) {
                Text(story.title)
                    .textStyle(.row, arabic: arabic)
                    .foregroundStyle(Color.ink)
                    .lineLimit(4)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .reads(arabic)
                StoryMeta(story: story)
            }
            if let image = API.image(story.image) {
                Picture(url: image, size: 104)
                    .frame(width: 104, height: 78)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
            }
        }
        .multilineTextAlignment(.leading)
        .padding(.vertical, Space.l)
    }
}

/// Rows with a line between them. Lazy when it stands in a lazy stack.
struct StoryRows: View {
    let stories: [Story]

    var body: some View {
        ForEach(stories) { story in
            NavigationLink(value: story) {
                StoryRow(story: story)
                    .overlay(alignment: .top) { if story.id != stories.first?.id { Hairline() } }
                    .padding(.horizontal, gutter)
            }
            .buttonStyle(RowButton())
        }
    }
}

// MARK: Search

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
                    RowsSkeleton()
                case .failed:
                    EmptyNote.offline { attempt += 1 }
                case .loaded(let stories) where stories.isEmpty:
                    EmptyNote(sticker: "lost", title: "Nothing found", text: "Try another word.")
                case .loaded(let stories):
                    StoryRows(stories: stories)
                }
            }
        }
        .paper()
        .scrollDismissesKeyboard(.immediately)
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
