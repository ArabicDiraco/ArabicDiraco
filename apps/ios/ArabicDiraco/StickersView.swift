import SwiftUI

struct StickersView: View {
    fileprivate enum Collection: String, CaseIterable, Identifiable {
        case all = "All", messenger = "The messenger", life = "Life here", diraco = "Diraco"
        var id: String { rawValue }
    }

    fileprivate struct Info: Identifiable {
        let id: String
        let label: String
        let arabic: String
        let collection: Collection
    }

    /// The same names and groups as `stickers.ts` on the website.
    private static let pack: [Info] = [
        Info(id: "hello", label: "Hello", arabic: "مرحبا", collection: .messenger),
        Info(id: "yalla", label: "Let's go", arabic: "يلا", collection: .messenger),
        Info(id: "shukran", label: "Thank you", arabic: "شكراً", collection: .messenger),
        Info(id: "sleepy", label: "Sleepy", arabic: "نعسان", collection: .messenger),
        Info(id: "lost", label: "Lost", arabic: "ضايع", collection: .messenger),
        Info(id: "like", label: "Thumbs up", arabic: "لايك", collection: .life),
        Info(id: "tamam", label: "All good", arabic: "تمام", collection: .life),
        Info(id: "mabrook", label: "Congratulations", arabic: "مبروك", collection: .life),
        Info(id: "meetings", label: "Coffee pot", arabic: "دلّة", collection: .life),
        Info(id: "oud", label: "Oud", arabic: "عود", collection: .life),
        Info(id: "discover", label: "Dhow", arabic: "داو", collection: .life),
        Info(id: "home", label: "Wind tower", arabic: "برجيل", collection: .life),
        Info(id: "saved", label: "Date palm", arabic: "نخلة", collection: .life),
        Info(id: "science", label: "Astrolabe", arabic: "أسطرلاب", collection: .life),
        Info(id: "news", label: "Newspaper", arabic: "جريدة", collection: .diraco),
        Info(id: "radio", label: "Radio", arabic: "راديو", collection: .diraco),
        Info(id: "podcast", label: "Microphone", arabic: "ميكروفون", collection: .diraco),
        Info(id: "tv", label: "Television", arabic: "تلفزيون", collection: .diraco),
        Info(id: "books", label: "Books", arabic: "كتب", collection: .diraco),
        Info(id: "creators", label: "Reed pen", arabic: "قلم", collection: .diraco),
        Info(id: "markets", label: "Chart", arabic: "أسواق", collection: .diraco),
        Info(id: "bank", label: "Bank cards", arabic: "بطاقات", collection: .diraco),
        Info(id: "technology", label: "Phone", arabic: "هاتف", collection: .diraco),
        Info(id: "search", label: "Magnifier", arabic: "عدسة", collection: .diraco),
        Info(id: "unplugged", label: "Unplugged", arabic: "مقطوع", collection: .diraco)
    ]

    @State private var collection = Collection.all
    @State private var opened: Info?

    var body: some View {
        ScrollView {
            LazyVStack(spacing: Space.xl, pinnedViews: .sectionHeaders) {
                Section {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Space.m), count: 3), spacing: Space.xl) {
                        ForEach(Self.pack.filter { collection == .all || $0.collection == collection }) { sticker in
                            Button { opened = sticker } label: {
                                VStack(spacing: Space.s) {
                                    Sticker(name: sticker.id, size: 96)
                                    Text(isArabicApp ? sticker.arabic : sticker.label).textStyle(.meta).foregroundStyle(Color.muted).lineLimit(1)
                                }
                                .frame(maxWidth: .infinity)
                            }
                            .buttonStyle(RowButton())
                            .transition(.scale(scale: 0.9).combined(with: .opacity))
                        }
                    }
                    .padding(.horizontal, gutter)
                    .padding(.bottom, Space.xl)
                    .animation(.snappy(duration: 0.3), value: collection)
                } header: {
                    TextTabs(items: Collection.allCases.map { ($0, $0.rawValue.translated) }, selection: $collection).paper()
                }
            }
        }
        .paper()
        .navigationTitle("Stickers")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $opened) { StickerSheet(sticker: $0) }
    }
}

/// One sticker, large, to share or copy.
private struct StickerSheet: View {
    let sticker: StickersView.Info
    @State private var copied = false

    var body: some View {
        let image = Image("Stickers/\(sticker.id)")
        VStack(spacing: Space.l) {
            Sticker(name: sticker.id, size: 220).padding(.top, Space.xl)
            VStack(spacing: Space.xs) {
                Text(isArabicApp ? sticker.arabic : sticker.label).textStyle(.section).foregroundStyle(Color.ink)
                Text(isArabicApp ? sticker.label : sticker.arabic).textStyle(.text, arabic: !isArabicApp).foregroundStyle(Color.muted)
            }
            HStack(spacing: Space.m) {
                Button {
                    UIPasteboard.general.image = UIImage(named: "Stickers/\(sticker.id)")
                    copied = true
                } label: {
                    Label(copied ? "Copied" : "Copy", systemImage: copied ? "checkmark" : "doc.on.doc").frame(maxWidth: .infinity)
                }
                .buttonStyle(SecondaryButton())
                ShareLink(item: image, preview: SharePreview(sticker.label, image: image)) {
                    Label("Share", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity)
                }
                .buttonStyle(PrimaryButton())
            }
            .padding(.top, Space.s)
        }
        .padding(gutter)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .paper()
        .presentationDetents([.height(460)])
        .presentationDragIndicator(.visible)
        .sensoryFeedback(.success, trigger: copied) { _, new in new }
    }
}
