import SwiftUI

/// The books that can be read in the app.
struct BooksView: View {
    @State private var state: LoadState<[Book]> = .loading
    @State private var attempt = 0
    @State private var genre: String?
    @State private var query = ""

    var body: some View {
        ScrollView {
            switch state {
            case .loading:
                RowsSkeleton()
            case .failed:
                OfflineNote(path: "/books") { attempt += 1 }
            case .loaded(let books) where books.isEmpty:
                EmptyNote(sticker: "books", title: "No books yet", text: "Books will show up here.")
            case .loaded(let books):
                shelf(books)
            }
        }
        .paper()
        .navigationTitle("Books")
        .searchable(text: $query, prompt: Text("Title or writer"))
        .refreshable { await load() }
        .task(id: attempt) { await load() }
    }

    private func shelf(_ books: [Book]) -> some View {
        let genres = Array(Set(books.compactMap(\.genre))).sorted()
        let wanted = query.trimmingCharacters(in: .whitespaces)
        let shown = books.filter { book in
            (genre == nil || book.genre == genre)
                && (wanted.isEmpty || book.title.localizedCaseInsensitiveContains(wanted) || book.author.localizedCaseInsensitiveContains(wanted))
        }
        return VStack(alignment: .leading, spacing: Space.l) {
            if genres.count > 1 {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: Space.xs) {
                        Pill(title: "All".translated, isOn: genre == nil) { genre = nil }
                        ForEach(genres, id: \.self) { name in
                            Pill(title: name.translated, isOn: genre == name) { genre = name }
                        }
                    }
                    .padding(.horizontal, gutter)
                }
            }
            if shown.isEmpty {
                EmptyNote(sticker: "search", title: "Nothing found", text: "Try another title or writer.")
            }
            LazyVGrid(columns: [GridItem(.flexible(), spacing: Space.l, alignment: .top), GridItem(.flexible(), alignment: .top)], spacing: Space.xl) {
                ForEach(shown) { book in
                    NavigationLink(value: Place.book(book.slug)) {
                        VStack(alignment: .leading, spacing: Space.xs) {
                            BookCover(book: book, size: 180).padding(.bottom, Space.xs)
                            Text(book.title).textStyle(.label, arabic: book.title.isArabic).foregroundStyle(Color.ink).lineLimit(2)
                            Text(book.author).textStyle(.meta).foregroundStyle(Color.muted).lineLimit(1)
                        }
                        .multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, alignment: .topLeading)
                    }
                    .buttonStyle(RowButton())
                }
            }
            .padding(.horizontal, gutter)
        }
        .padding(.vertical, Space.m)
    }

    private func load() async {
        do {
            state = .loaded(try await API.books())
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }
}

/// The picture of a book, or one drawn in the colours of the website's covers.
struct BookCover: View {
    let book: Book
    let size: CGFloat

    /// Ground, band and letters. The same as `covers.ts` on the website.
    private static let palettes: [(ground: UInt32, band: UInt32, ink: UInt32)] = [
        (0xDFE7DC, 0x7F9A72, 0x5A4A1F), (0xE7DFD3, 0xB08D57, 0x3D2F14), (0xDBE5F1, 0x6295D1, 0x121417),
        (0xE9DCDC, 0xB56B62, 0x4A1F1A), (0xD9DEE6, 0x4D74A4, 0x121417)
    ]

    var body: some View {
        // The same title always gets the same colours.
        let number = book.title.utf16.reduce(UInt32(0)) { $0 &* 31 &+ UInt32($1) }
        let palette = Self.palettes[Int(number % UInt32(Self.palettes.count))]
        Color(hex: palette.ground)
            .overlay {
                WebImage(url: API.image(book.image), size: size * 1.4) { _ in
                    VStack(alignment: .leading, spacing: size * 0.05) {
                        Text(book.title)
                            .font(.custom("PlusJakartaSans-ExtraBold", fixedSize: size * 0.115))
                            .minimumScaleFactor(0.6)
                        Text(book.author).font(.system(size: size * 0.07))
                        Spacer(minLength: 0)
                        Rectangle().fill(Color(hex: palette.band)).frame(height: size * 0.18).padding(.horizontal, -size * 0.1)
                    }
                    .foregroundStyle(Color(hex: palette.ink))
                    .multilineTextAlignment(.leading)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .padding(size * 0.1)
                }
            }
            .aspectRatio(2 / 3, contentMode: .fit)
            .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
            .accessibilityHidden(true)
    }
}

/// Where the reader is in each book. Kept on this iPhone.
enum Bookmark {
    private static func key(_ slug: String) -> String { "book-" + slug }
    static func position(_ slug: String) -> Int? {
        let position = UserDefaults.standard.integer(forKey: key(slug))
        return position > 0 ? position : nil
    }
    static func keep(_ position: Int, in slug: String) { UserDefaults.standard.set(position, forKey: key(slug)) }
}

struct BookView: View {
    let slug: String
    @State private var state: LoadState<BookPage> = .loading
    @State private var attempt = 0
    @State private var position: Int?

    var body: some View {
        ScrollView {
            switch state {
            case .loading:
                RowsSkeleton()
            case .failed:
                OfflineNote(path: "/books/\(slug)") { attempt += 1 }
            case .loaded(let page):
                loaded(page)
            }
        }
        .paper()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { ShareLink(item: API.page("/books/\(slug)")) } }
        // Back from reading: the button knows the new place.
        .onAppear { position = Bookmark.position(slug) }
        .task(id: attempt) { await load() }
    }

    private func loaded(_ page: BookPage) -> some View {
        let book = page.book
        let start = page.chapters.first { $0.position == position } ?? page.chapters.first
        return VStack(alignment: .leading, spacing: Space.xl) {
            VStack(spacing: Space.l) {
                BookCover(book: book, size: 160).frame(width: 160)
                VStack(spacing: Space.xs) {
                    Text(book.title).textStyle(.title, arabic: book.title.isArabic).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                    Text(book.author).textStyle(.text).foregroundStyle(Color.muted)
                    if let translator = book.translator {
                        Text("Translated by \(translator)").textStyle(.meta).foregroundStyle(Color.muted)
                    }
                }
                .multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity)
            if let start {
                NavigationLink(value: Place.chapter(book: slug, position: start.position)) {
                    Text(position == nil ? "Start reading" : "Continue reading").frame(maxWidth: .infinity)
                }
                .buttonStyle(PrimaryButton())
            }
            if let summary = book.summary {
                Text(summary)
                    .textStyle(.text)
                    .foregroundStyle(Color.bodyText)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .reads(summary.isArabic)
            }
            if !page.chapters.isEmpty {
                VStack(spacing: Space.xs) {
                    SectionTitle("Chapters")
                    LazyVStack(spacing: 0) {
                        ForEach(page.chapters) { chapter in
                            NavigationLink(value: Place.chapter(book: slug, position: chapter.position)) { row(chapter) }
                                .buttonStyle(RowButton())
                                .overlay(alignment: .bottom) { Hairline() }
                        }
                    }
                }
            }
        }
        .padding(.horizontal, gutter)
        .padding(.vertical, Space.m)
    }

    private func row(_ chapter: Chapter) -> some View {
        HStack(spacing: Space.l) {
            Text(chapter.number.map { $0.formatted() } ?? "").textStyle(.label).foregroundStyle(Color.muted).frame(width: 28, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
                Text(chapter.title)
                    .textStyle(.label, arabic: chapter.title.isArabic)
                    .foregroundStyle(chapter.position == position ? Color.palm : Color.ink)
                if let minutes = chapter.minutes { Text("\(minutes) min").textStyle(.meta).foregroundStyle(Color.muted) }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            Chevron()
        }
        .padding(.vertical, Space.m)
        .frame(minHeight: 52)
    }

    private func load() async {
        do {
            state = .loaded(try await API.book(slug))
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }
}

/// The text of a chapter. The next one opens in the same screen, so Back goes to the book.
struct ChapterView: View {
    let slug: String
    @State private var position: Int
    @State private var state: LoadState<ChapterPage> = .loading
    @State private var last: Int?
    @State private var attempt = 0

    private struct LoadKey: Equatable {
        let position: Int
        let attempt: Int
    }

    init(slug: String, position: Int) {
        self.slug = slug
        _position = State(initialValue: position)
    }

    var body: some View {
        ScrollView {
            switch state {
            case .loading:
                Skeleton {
                    VStack(spacing: Space.m) {
                        Bone(width: 220, height: 28).padding(.bottom, Space.l)
                        ForEach(0..<12, id: \.self) { line in Bone(width: line % 4 == 3 ? 190 : nil, height: 16) }
                    }
                    .padding(gutter)
                }
            case .failed:
                OfflineNote(path: "/books/\(slug)/read/\(position)") { attempt += 1 }
            case .loaded(let page):
                text(page)
            }
        }
        // Another chapter starts at its top.
        .id(position)
        .paper()
        .navigationBarTitleDisplayMode(.inline)
        .task(id: LoadKey(position: position, attempt: attempt)) { await load() }
        .task { last = (try? await API.book(slug))?.chapters.last?.position }
    }

    private func text(_ page: ChapterPage) -> some View {
        LazyVStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: Space.xs) {
                if let part = page.chapter.part { Text(part).textStyle(.eyebrow).foregroundStyle(Color.palm) }
                if let number = page.chapter.number { Text("Chapter \(number)").textStyle(.eyebrow).foregroundStyle(Color.muted) }
                Text(page.chapter.title)
                    .textStyle(.title, arabic: page.chapter.title.isArabic)
                    .foregroundStyle(Color.ink)
                    .accessibilityAddTraits(.isHeader)
            }
            .padding(.bottom, Space.s)
            ForEach(Array(page.blocks.enumerated()), id: \.offset) { _, block in
                if block.kind == "break" {
                    Text(verbatim: "· · ·").textStyle(.section).foregroundStyle(Color.muted).frame(maxWidth: .infinity).accessibilityHidden(true)
                } else {
                    StoryBlockView(block: block)
                }
            }
            HStack(spacing: Space.m) {
                if position > 1 {
                    Button { position -= 1 } label: { Text("Previous").frame(maxWidth: .infinity) }.buttonStyle(SecondaryButton())
                }
                if let last, position < last {
                    Button { position += 1 } label: { Text("Next chapter").frame(maxWidth: .infinity) }.buttonStyle(PrimaryButton())
                }
            }
            .padding(.top, Space.xl)
        }
        .textSelection(.enabled)
        .multilineTextAlignment(.leading)
        .padding(.horizontal, gutter)
        .padding(.vertical, Space.l)
        .reads((page.blocks.first { $0.kind == "text" }?.text ?? page.chapter.title).isArabic)
    }

    private func load() async {
        state = .loading
        do {
            let page = try await API.chapter(position, of: slug)
            guard !Task.isCancelled else { return }
            state = .loaded(page)
            Bookmark.keep(position, in: slug)
        } catch {
            if !isCancelled(error), !Task.isCancelled { state = .failed }
        }
    }
}
