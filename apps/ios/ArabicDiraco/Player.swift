import AVFoundation
import MediaPlayer
import Observation

struct Track: Equatable {
    let id: String
    let title: String
    let subtitle: String
    let image: String?
    let url: URL
    let isLive: Bool
}

/// One player for radio and podcasts. Keeps playing with the phone locked.
@MainActor
@Observable
final class Player {
    private(set) var track: Track?
    private(set) var isPlaying = false
    private(set) var failed = false

    @ObservationIgnored private let player = AVPlayer()
    @ObservationIgnored private var watches: [NSKeyValueObservation] = []
    @ObservationIgnored private var itemWatch: NSKeyValueObservation?

    init() {
        watches.append(player.observe(\.timeControlStatus) { [weak self] _, _ in
            Task { @MainActor in self?.refresh() }
        })
        let commands = MPRemoteCommandCenter.shared()
        commands.playCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.resume() }
            return .success
        }
        commands.pauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.pause() }
            return .success
        }
    }

    func isCurrent(_ id: String) -> Bool { track?.id == id }

    func toggle(_ next: Track) {
        if track?.id == next.id && !failed {
            isPlaying ? pause() : resume()
        } else {
            start(next)
        }
    }

    func resume() {
        guard let track else { return }
        // A live stream picks up at the present, not where it was paused.
        if track.isLive || failed { start(track) } else { player.play() }
    }

    func pause() { player.pause() }

    func stop() {
        player.pause()
        player.replaceCurrentItem(with: nil)
        itemWatch = nil
        track = nil
        failed = false
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func start(_ next: Track) {
        track = next
        failed = false
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        try? AVAudioSession.sharedInstance().setActive(true)
        let item = AVPlayerItem(url: next.url)
        itemWatch = item.observe(\.status) { [weak self] item, _ in
            let broken = item.status == .failed
            let id = next.id
            Task { @MainActor in
                if broken, self?.track?.id == id { self?.failed = true }
            }
        }
        player.replaceCurrentItem(with: item)
        player.play()
        refresh()
    }

    private func refresh() {
        isPlaying = player.timeControlStatus != .paused
        guard let track else { return }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: track.title,
            MPMediaItemPropertyArtist: track.subtitle,
            MPNowPlayingInfoPropertyIsLiveStream: track.isLive,
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? 1.0 : 0.0
        ]
        if !track.isLive, let item = player.currentItem {
            info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = player.currentTime().seconds
            if item.duration.isNumeric { info[MPMediaItemPropertyPlaybackDuration] = item.duration.seconds }
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }
}
