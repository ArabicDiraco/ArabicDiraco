import SafariServices
import SwiftUI

// MARK: Parts of a screen

struct SectionTitle: View {
    let text: LocalizedStringKey

    init(_ text: LocalizedStringKey) { self.text = text }

    var body: some View {
        Text(text)
            .textStyle(.section)
            .foregroundStyle(Color.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

struct Hairline: View {
    var body: some View {
        Color.line.frame(height: 1).accessibilityHidden(true)
    }
}

/// An arrow at the end of a row; it turns around in Arabic by itself.
struct Chevron: View {
    var body: some View {
        Image(systemName: "chevron.forward")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Color.muted.opacity(0.7))
            .accessibilityHidden(true)
    }
}

struct EmptyNote: View {
    let sticker: String
    let title: LocalizedStringKey
    let text: LocalizedStringKey
    var button: LocalizedStringKey = "Try again"
    var action: (() -> Void)?

    var body: some View {
        VStack(spacing: Space.s) {
            Sticker(name: sticker, size: 112).padding(.bottom, Space.s)
            Text(title).textStyle(.section).foregroundStyle(Color.ink)
            Text(text).textStyle(.text).foregroundStyle(Color.muted)
            if let action {
                Button(button, action: action)
                    .buttonStyle(SecondaryButton())
                    .padding(.top, Space.m)
            }
        }
        .multilineTextAlignment(.center)
        .padding(.horizontal, Space.xxl)
        .padding(.vertical, 72)
        .frame(maxWidth: .infinity)
    }

    /// `retry` loads it again.
    static func offline(_ retry: @escaping () -> Void) -> EmptyNote {
        EmptyNote(sticker: "unplugged", title: "Couldn't load this", text: "Check your connection and try again.", action: retry)
    }
}

/// A page of the website that has its own screen here, when it couldn't be loaded.
struct OfflineNote: View {
    let path: String
    let retry: () -> Void
    @State private var webPage: WebPage?

    var body: some View {
        VStack(spacing: 0) {
            EmptyNote.offline(retry).padding(.bottom, -Space.xxl)
            Button("Open on the website") { webPage = WebPage(url: API.page(path)) }
                .textStyle(.label)
                .foregroundStyle(Color.palm)
                .frame(minHeight: 44)
        }
        .frame(maxWidth: .infinity)
        .webPage($webPage)
    }
}

// MARK: Choosing

/// Names in a row with a line under the chosen one: sections of the news, sticker groups.
struct TextTabs<ID: Hashable>: View {
    let items: [(id: ID, title: String)]
    @Binding var selection: ID
    @Namespace private var marks

    var body: some View {
        ScrollViewReader { scroller in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 22) {
                    ForEach(items, id: \.id) { item in
                        tab(item.id, item.title)
                    }
                }
                .padding(.horizontal, gutter)
            }
            .onChange(of: selection) { _, chosen in
                withAnimation(.snappy(duration: 0.3)) { scroller.scrollTo(chosen, anchor: .center) }
            }
        }
        .overlay(alignment: .bottom) { Hairline() }
        .sensoryFeedback(.selection, trigger: selection)
    }

    private func tab(_ id: ID, _ title: String) -> some View {
        let isOn = id == selection
        return Button {
            withAnimation(.snappy(duration: 0.25)) { selection = id }
        } label: {
            Text(title)
                .textStyle(.label)
                .foregroundStyle(isOn ? Color.ink : Color.muted)
                .frame(minHeight: 44)
                .overlay(alignment: .bottom) {
                    if isOn {
                        Capsule().fill(.tint).frame(height: 2.5).matchedGeometryEffect(id: "mark", in: marks)
                    }
                }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .id(id)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// Small choices next to each other: chart periods, market sectors.
struct Pill: View {
    let title: String
    let isOn: Bool
    var fillsWidth = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .textStyle(.eyebrow)
                .foregroundStyle(isOn ? Color.ink : Color.muted)
                .padding(.horizontal, fillsWidth ? 0 : Space.m)
                .frame(maxWidth: fillsWidth ? .infinity : nil, minHeight: 34)
                .background(isOn ? Color.fill : Color.clear, in: Capsule())
                .frame(minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

// MARK: Loading

/// Grey shapes where the content will be. They breathe slowly, or stand still for people who asked for less motion.
struct Skeleton<Content: View>: View {
    @ViewBuilder let content: Content
    @Environment(\.accessibilityReduceMotion) private var isStill
    @State private var isDim = false

    var body: some View {
        content
            .opacity(isDim ? 0.5 : 1)
            .animation(isStill ? nil : .easeInOut(duration: 0.9).repeatForever(autoreverses: true), value: isDim)
            .onAppear { if !isStill { isDim = true } }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Loading")
    }
}

struct Bone: View {
    var width: CGFloat?
    var height: CGFloat = 14
    var radius: CGFloat = 5

    var body: some View {
        RoundedRectangle(cornerRadius: radius)
            .fill(Color.fill)
            .frame(maxWidth: width ?? .infinity)
            .frame(height: height)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Rows with a round logo: markets, stations, services.
struct RowsSkeleton: View {
    var count = 8

    var body: some View {
        Skeleton {
            VStack(spacing: Space.xl) {
                ForEach(0..<count, id: \.self) { _ in
                    HStack(spacing: Space.m) {
                        Circle().fill(Color.fill).frame(width: 40, height: 40)
                        VStack(spacing: Space.s) {
                            Bone(width: 150)
                            Bone(width: 60, height: 10)
                        }
                        Bone(width: 64).frame(width: 64)
                    }
                }
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
    }
}

// MARK: Logo

/// The logo at the top of the news. iOS 26 puts what stands there in a round glass button, which squeezed the logo into a
/// dot; it isn't a button, so it stands on the page itself.
struct LogoItem: ToolbarContent {
    var body: some ToolbarContent {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            ToolbarItem(placement: .topBarLeading) { logo }.sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: .topBarLeading) { logo }
        }
        #else
        ToolbarItem(placement: .topBarLeading) { logo }
        #endif
    }

    /// The picture is 609 by 160.
    private var logo: some View {
        Image("Logo")
            .resizable()
            .scaledToFit()
            .frame(width: 137, height: 36)
            .fixedSize()
            .accessibilityLabel("Arabic Diraco")
    }
}

// MARK: Web pages

struct SafariView: UIViewControllerRepresentable {
    let url: URL

    func makeUIViewController(context: Context) -> SFSafariViewController {
        let controller = SFSafariViewController(url: url)
        controller.preferredControlTintColor = UIColor(Color.ink)
        return controller
    }

    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}

struct WebPage: Identifiable {
    let url: URL
    var id: String { url.absoluteString }
}

extension View {
    func webPage(_ page: Binding<WebPage?>) -> some View {
        sheet(item: page) { SafariView(url: $0.url).ignoresSafeArea() }
    }
}
