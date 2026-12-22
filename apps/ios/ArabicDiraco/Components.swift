import SafariServices
import SwiftUI

struct Sticker: View {
    let name: String
    var size: CGFloat = 72

    var body: some View {
        Image("Stickers/\(name)")
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// A picture cropped to its frame, on grey while it loads or when there is none.
struct Picture: View {
    let url: URL?
    var sticker = "news"

    var body: some View {
        Color.fill
            .overlay {
                AsyncImage(url: url) { phase in
                    if let image = phase.image {
                        image.resizable().scaledToFill()
                    } else if url == nil || phase.error != nil {
                        Sticker(name: sticker, size: 48)
                    }
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }
}

struct EmptyNote: View {
    let sticker: String
    let title: String
    let text: String
    var retry: (() -> Void)?

    var body: some View {
        VStack(spacing: 10) {
            Sticker(name: sticker, size: 112)
            Text(title).font(.heading(20)).foregroundStyle(Color.ink)
            Text(text).font(.subheadline).foregroundStyle(Color.muted)
            if let retry {
                Button("Try again", action: retry)
                    .buttonStyle(InkButton())
                    .padding(.top, 8)
            }
        }
        .multilineTextAlignment(.center)
        .padding(.horizontal, 40)
        .padding(.vertical, 64)
        .frame(maxWidth: .infinity)
    }

    static func offline(_ retry: @escaping () -> Void) -> EmptyNote {
        EmptyNote(sticker: "unplugged", title: "Couldn't load this", text: "Check your connection and try again.", retry: retry)
    }
}

struct InkButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheading(15))
            .foregroundStyle(.white)
            .padding(.horizontal, 20)
            .padding(.vertical, 13)
            .background(.tint, in: RoundedRectangle(cornerRadius: 12))
            .opacity(configuration.isPressed ? 0.8 : 1)
    }
}

struct SectionTitle: View {
    let text: String

    var body: some View {
        Text(text)
            .font(.heading(21))
            .foregroundStyle(Color.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

struct Chip: View {
    let title: String
    let isOn: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.subheading(14, relativeTo: .subheadline))
                .foregroundStyle(isOn ? Color.white : Color.ink)
                .padding(.horizontal, 15)
                .padding(.vertical, 9)
                .background(isOn ? AnyShapeStyle(.tint) : AnyShapeStyle(Color.fill), in: Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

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

/// What is playing, just above the tab bar.
struct MiniPlayer: ViewModifier {
    @Environment(Player.self) private var player

    func body(content: Content) -> some View {
        content.safeAreaInset(edge: .bottom, spacing: 0) {
            if let track = player.track {
                HStack(spacing: 12) {
                    Picture(url: API.image(track.image), sticker: track.isLive ? "radio" : "podcast")
                        .frame(width: 42, height: 42)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(track.title).font(.subheading(14, relativeTo: .subheadline)).foregroundStyle(Color.ink)
                        Text(player.failed ? "This can't be played right now" : track.subtitle)
                            .font(.caption)
                            .foregroundStyle(player.failed ? Color.down : Color.muted)
                    }
                    .lineLimit(1)
                    Spacer(minLength: 0)
                    Button { player.toggle(track) } label: {
                        Image(systemName: player.isPlaying && !player.failed ? "pause.fill" : "play.fill")
                            .frame(width: 44, height: 44)
                    }
                    .accessibilityLabel(player.isPlaying && !player.failed ? "Pause" : "Play")
                    Button { player.stop() } label: {
                        Image(systemName: "xmark").font(.footnote.weight(.semibold)).frame(width: 36, height: 44)
                    }
                    .accessibilityLabel("Stop")
                }
                .foregroundStyle(Color.ink)
                .padding(.leading, 10)
                .padding(.trailing, 6)
                .padding(.vertical, 8)
                .floatingPanel()
                .padding(.horizontal, 12)
                .padding(.bottom, 8)
            }
        }
    }
}

extension View {
    func miniPlayer() -> some View { modifier(MiniPlayer()) }

    /// Glass on iOS 26, like the tab bar below it; a white card with a soft shadow before that.
    @ViewBuilder fileprivate func floatingPanel() -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            glassEffect(.regular, in: .rect(cornerRadius: 22))
        } else {
            whitePanel()
        }
        #else
        whitePanel()
        #endif
    }

    private func whitePanel() -> some View {
        background(.white, in: RoundedRectangle(cornerRadius: 16))
            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.line))
            .shadow(color: .black.opacity(0.08), radius: 14, y: 6)
    }
}
