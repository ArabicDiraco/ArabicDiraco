import SwiftUI

struct StickersView: View {
    fileprivate enum Collection: String, CaseIterable, Identifiable {
        case all = "All", messenger = "The messenger", life = "Life here", diraco = "Diraco", claude = "Made with Claude"
        var id: String { rawValue }
    }

    fileprivate struct Info: Identifiable {
        let id: String
        let label: String
        let arabic: String
        let collection: Collection
    }

    /// The same names and groups as `stickers.ts` on the website. "Made with Claude" is only in the app: `apps/ios/stickers`.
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
        Info(id: "unplugged", label: "Unplugged", arabic: "مقطوع", collection: .diraco),
        Info(id: "wallet", label: "Wallet", arabic: "محفظة", collection: .diraco),
        Info(id: "made-with-claude", label: "Made with Claude", arabic: "صُنع مع كلود", collection: .claude),
        Info(id: "claude-inside", label: "Claude inside", arabic: "كلود بالداخل", collection: .claude),
        Info(id: "human-x-ai", label: "Human × AI", arabic: "الإنسان × الذكاء", collection: .claude),
        Info(id: "think-differently", label: "Think differently", arabic: "فكّر باختلاف", collection: .claude),
        Info(id: "the-claude-effect", label: "The Claude effect", arabic: "تأثير كلود", collection: .claude),
        Info(id: "built-with-intelligence", label: "Built with intelligence", arabic: "بُني بذكاء", collection: .claude),
        Info(id: "compiled-by-claude", label: "Compiled by Claude", arabic: "جمّعه كلود", collection: .claude),
        Info(id: "zero-bugs-big-ideas", label: "Zero bugs. Big ideas.", arabic: "صفر أخطاء. أفكار كبيرة.", collection: .claude),
        Info(id: "trust-the-process", label: "Trust the process", arabic: "ثق بالعملية", collection: .claude),
        Info(id: "shipped-before-sunrise", label: "Shipped before sunrise", arabic: "أُطلق قبل الشروق", collection: .claude),
        Info(id: "code-is-just-the-beginning", label: "Code is just the beginning", arabic: "الكود مجرد البداية", collection: .claude),
        Info(id: "too-many-ideas", label: "Too many ideas", arabic: "أفكار كثيرة جداً", collection: .claude),
        Info(id: "one-more-prompt", label: "One more prompt", arabic: "طلب واحد بعد", collection: .claude),
        Info(id: "ctrl-create", label: "Ctrl + create", arabic: "كنترول + إبداع", collection: .claude),
        Info(id: "beautifully-unpredictable", label: "Beautifully unpredictable", arabic: "غير متوقع بشكل جميل", collection: .claude),
        Info(id: "thinking-in-tokens", label: "Thinking in tokens", arabic: "أفكر بالرموز", collection: .claude),
        Info(id: "claude-creative-department", label: "Claude Creative Department", arabic: "قسم كلود الإبداعي", collection: .claude),
        Info(id: "intelligence-reimagined", label: "Intelligence, reimagined", arabic: "الذكاء بتصوّر جديد", collection: .claude),
        Info(id: "made-by-humans", label: "Made by humans. Powered by Claude.", arabic: "صنعه البشر. بدعم من كلود.", collection: .claude),
        Info(id: "the-future-is-collaborative", label: "The future is collaborative", arabic: "المستقبل تعاوني", collection: .claude),
        Info(id: "another-good-idea", label: "Another good idea", arabic: "فكرة جيدة أخرى", collection: .claude),
        Info(id: "it-worked-on-the-first-try", label: "It worked on the first try", arabic: "اشتغل من أول محاولة", collection: .claude),
        Info(id: "prompt-refine-repeat", label: "Prompt. Refine. Repeat.", arabic: "اطلب. حسّن. كرّر.", collection: .claude),
        Info(id: "currently-overthinking", label: "Currently overthinking", arabic: "أبالغ في التفكير حالياً", collection: .claude),
        Info(id: "just-one-last-change", label: "Just one last change", arabic: "آخر تعديل فقط", collection: .claude),
        Info(id: "human-supervision-required", label: "Human supervision required", arabic: "مطلوب إشراف بشري", collection: .claude),
        Info(id: "the-seal", label: "Made with Claude, the seal", arabic: "ختم صُنع مع كلود", collection: .claude),
        Info(id: "the-intelligence-stamp", label: "The intelligence stamp", arabic: "طابع الذكاء", collection: .claude),
        Info(id: "claude-originals", label: "Claude Originals", arabic: "كلود الأصلية", collection: .claude),
        Info(id: "human-tested", label: "Human tested", arabic: "مُختبر من إنسان", collection: .claude)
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
                                    Text(isArabicApp ? sticker.arabic : sticker.label).textStyle(.meta).foregroundStyle(Color.muted).multilineTextAlignment(.center).lineLimit(2, reservesSpace: true)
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
