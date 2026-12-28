import AVKit
import SwiftUI

/// What is playing, just above the tab bar. Tap it for the whole player.
struct MiniPlayer: ViewModifier {
    @Environment(Player.self) private var player
    @State private var isOpen = false

    func body(content: Content) -> some View {
        content
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if let track = player.track {
                    bar(track)
                        .padding(.horizontal, Space.m)
                        .padding(.bottom, Space.s)
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .animation(.snappy(duration: 0.3), value: player.track?.id)
            .sheet(isPresented: $isOpen) { PlayerView() }
    }

    private func bar(_ track: Track) -> some View {
        HStack(spacing: Space.m) {
            Button { isOpen = true } label: {
                HStack(spacing: Space.m) {
                    Picture(url: API.image(track.image), size: 40, sticker: track.isLive ? "radio" : "podcast")
                        .frame(width: 40, height: 40)
                        .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(track.title).textStyle(.label, arabic: track.title.isArabic).foregroundStyle(Color.ink)
                        Text(player.failed ? "This can't be played right now".translated : track.subtitle)
                            .textStyle(.meta)
                            .foregroundStyle(player.failed ? Color.down : Color.muted)
                    }
                    .lineLimit(1)
                    Spacer(minLength: 0)
                }
            }
            .buttonStyle(RowButton())
            .accessibilityHint("Opens the player")
            Button { player.toggle(track) } label: {
                Image(systemName: player.isPlaying && !player.failed ? "pause.fill" : "play.fill")
                    .contentTransition(.symbolEffect(.replace))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(player.isPlaying && !player.failed ? "Pause" : "Play")
        }
        .foregroundStyle(Color.ink)
        .padding(.leading, 10)
        .padding(.trailing, Space.s)
        .padding(.vertical, Space.s)
        .floatingPanel()
    }
}

struct PlayerView: View {
    @Environment(Player.self) private var player
    @Environment(\.dismiss) private var dismiss
    /// Where the finger holds the slider; the sound jumps there when it lets go.
    @State private var held: Double?

    var body: some View {
        VStack(spacing: Space.xl) {
            if let track = player.track {
                Spacer(minLength: 0)
                Picture(url: API.image(track.image), size: 330, sticker: track.isLive ? "radio" : "podcast")
                    .aspectRatio(1, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
                    .scaleEffect(player.isPlaying ? 1 : 0.9)
                    .animation(.spring(duration: 0.4), value: player.isPlaying)
                VStack(spacing: Space.xs) {
                    Text(track.title).textStyle(.section, arabic: track.title.isArabic).foregroundStyle(Color.ink).lineLimit(3)
                    Text(player.failed ? "This can't be played right now".translated : track.subtitle)
                        .textStyle(.text)
                        .foregroundStyle(player.failed ? Color.down : Color.muted)
                }
                .multilineTextAlignment(.center)
                if track.isLive {
                    Text("Live radio").textStyle(.eyebrow).foregroundStyle(Color.muted)
                } else {
                    position
                }
                controls(track)
                HStack {
                    RouteButton().frame(width: 44, height: 44).accessibilityLabel("Play on another device")
                    Spacer()
                    Button("Stop") {
                        player.stop()
                        dismiss()
                    }
                    .textStyle(.label)
                    .foregroundStyle(Color.muted)
                    .frame(minHeight: 44)
                }
                Spacer(minLength: 0)
            }
        }
        .padding(.horizontal, 28)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .paper()
        .presentationDragIndicator(.visible)
        .sensoryFeedback(.impact(weight: .light), trigger: player.isPlaying)
        .onChange(of: player.track) { _, track in if track == nil { dismiss() } }
    }

    private var position: some View {
        VStack(spacing: Space.xs) {
            Slider(
                value: Binding(get: { held ?? min(player.elapsed, player.length) }, set: { held = $0 }),
                in: 0...max(player.length, 1)
            ) { isHolding in
                if !isHolding, let time = held {
                    player.seek(to: time)
                    held = nil
                }
            }
            .disabled(player.length == 0)
            .accessibilityLabel("Position")
            HStack {
                Text(clock(held ?? player.elapsed))
                Spacer()
                Text(player.length > 0 ? clock(player.length) : "–")
            }
            .font(.caption.monospacedDigit())
            .foregroundStyle(Color.muted)
        }
        .environment(\.layoutDirection, .leftToRight)
    }

    private func controls(_ track: Track) -> some View {
        HStack(spacing: Space.xxl) {
            if !track.isLive {
                Button { player.skip(-15) } label: { Image(systemName: "gobackward.15").font(.title) }.accessibilityLabel("Back 15 seconds")
            }
            Button { player.toggle(track) } label: { PlayMark(isPlaying: player.isPlaying && !player.failed, size: 72) }
                .buttonStyle(RowButton())
                .accessibilityLabel(player.isPlaying && !player.failed ? "Pause" : "Play")
            if !track.isLive {
                Button { player.skip(30) } label: { Image(systemName: "goforward.30").font(.title) }.accessibilityLabel("Forward 30 seconds")
            }
        }
        .foregroundStyle(Color.ink)
        .environment(\.layoutDirection, .leftToRight)
    }

    private func clock(_ seconds: Double) -> String {
        Duration.seconds(seconds.rounded(.down)).formatted(.time(pattern: seconds >= 3600 ? .hourMinuteSecond : .minuteSecond))
    }
}

/// Apple's own button for AirPlay and Bluetooth speakers.
private struct RouteButton: UIViewRepresentable {
    func makeUIView(context: Context) -> AVRoutePickerView {
        let view = AVRoutePickerView()
        view.tintColor = UIColor(Color.muted)
        view.activeTintColor = UIColor(Color.palm)
        return view
    }

    func updateUIView(_ view: AVRoutePickerView, context: Context) {}
}

extension View {
    func miniPlayer() -> some View { modifier(MiniPlayer()) }

    /// Glass on iOS 26, like the tab bar below it; a plain panel with a soft shadow before that.
    @ViewBuilder fileprivate func floatingPanel() -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            glassEffect(.regular, in: .rect(cornerRadius: 22))
        } else {
            plainPanel()
        }
        #else
        plainPanel()
        #endif
    }

    private func plainPanel() -> some View {
        background(.regularMaterial, in: RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Radius.large, style: .continuous).stroke(Color.line))
            .shadow(color: .black.opacity(0.08), radius: 14, y: 6)
    }
}
