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
    /// Seconds into an episode, and how long it is (0 until that is known).
    private(set) var elapsed = 0.0
    private(set) var length = 0.0

    @ObservationIgnored private let player = AVPlayer()
    @ObservationIgnored private var watches: [NSKeyValueObservation] = []
    /// The player wants this kept for as long as it reports the time.
    @ObservationIgnored private var clock: Any?
    @ObservationIgnored private var itemWatch: NSKeyValueObservation?

    init() {
        watches.append(player.observe(\.timeControlStatus) { [weak self] _, _ in
            Task { @MainActor in self?.refresh() }
        })
        clock = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 2), queue: .main) { [weak self] time in
            Task { @MainActor in self?.moved(to: time.seconds) }
        }
        let commands = MPRemoteCommandCenter.shared()
        commands.playCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.resume() }
            return .success
        }
        commands.pauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.pause() }
            return .success
        }
        commands.skipBackwardCommand.preferredIntervals = [15]
        commands.skipBackwardCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.skip(-15) }
            return .success
        }
        commands.skipForwardCommand.preferredIntervals = [30]
        commands.skipForwardCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.skip(30) }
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

    func seek(to seconds: Double) {
        guard let track, !track.isLive else { return }
        let time = max(0, length > 0 ? min(seconds, length) : seconds)
        elapsed = time
        player.seek(to: CMTime(seconds: time, preferredTimescale: 600)) { [weak self] _ in
            Task { @MainActor in self?.refresh() }
        }
    }

    func skip(_ seconds: Double) { seek(to: elapsed + seconds) }

    private func moved(to seconds: Double) {
        guard let track, !track.isLive, seconds.isFinite else { return }
        elapsed = seconds
        if let item = player.currentItem, item.duration.isNumeric, length != item.duration.seconds {
            length = item.duration.seconds
            refresh()
        }
    }

    func stop() {
        player.pause()
        player.replaceCurrentItem(with: nil)
        itemWatch = nil
        track = nil
        failed = false
        elapsed = 0
        length = 0
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func start(_ next: Track) {
        track = next
        failed = false
        elapsed = 0
        length = 0
        MPRemoteCommandCenter.shared().skipBackwardCommand.isEnabled = !next.isLive
        MPRemoteCommandCenter.shared().skipForwardCommand.isEnabled = !next.isLive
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
