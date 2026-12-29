import AVFoundation
import MediaPlayer
import Network
import Observation
import UIKit

struct Track: Equatable {
    let id: String
    let title: String
    let subtitle: String
    let image: String?
    let url: URL
    let isLive: Bool
}

/// One player for radio and podcasts. Keeps playing with the phone locked, and connects again by itself when a station
/// drops out, the network changes or a phone call ends.
@MainActor
@Observable
final class Player {
    private(set) var track: Track?
    private(set) var isPlaying = false
    private(set) var failed = false
    /// The sound fell away and the player is getting it back.
    private(set) var isReconnecting = false
    /// Seconds into an episode, and how long it is (0 until that is known).
    private(set) var elapsed = 0.0
    private(set) var length = 0.0

    @ObservationIgnored private let player = AVPlayer()
    @ObservationIgnored private var watches: [NSKeyValueObservation] = []
    /// The player wants this kept for as long as it reports the time.
    @ObservationIgnored private var clock: Any?
    @ObservationIgnored private var itemWatch: NSKeyValueObservation?

    /// What the person asked for. The player itself also stops when the connection is gone.
    @ObservationIgnored private var wantsSound = false
    /// Somebody calls, or another app plays.
    @ObservationIgnored private var isInterrupted = false
    @ObservationIgnored private var tries = 0
    @ObservationIgnored private var retry: Task<Void, Never>?
    @ObservationIgnored private var guardTask: Task<Void, Never>?
    @ObservationIgnored private var lastTime = -1.0
    @ObservationIgnored private var lastMove = Date.now
    @ObservationIgnored private var soundSince: Date?
    /// Where an episode goes on after connecting again.
    @ObservationIgnored private var continueAt: Double?
    @ObservationIgnored private let network = NWPathMonitor()
    @ObservationIgnored private var isOnline = true
    @ObservationIgnored private var background = UIBackgroundTaskIdentifier.invalid

    /// This station or episode has made sound since it was chosen.
    @ObservationIgnored private var hasPlayed = false

    /// Without any sound for this long, the connection counts as lost.
    private static let patience: TimeInterval = 10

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
        listenToThePhone()
    }

    func isCurrent(_ id: String) -> Bool { track?.id == id }

    /// The small line under the name: what is wrong, or what it is.
    func line(_ track: Track) -> String {
        if failed { return "This can't be played right now".translated }
        return isReconnecting ? "Connecting again…".translated : track.subtitle
    }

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
        if track.isLive {
            start(track)
        } else if failed || player.currentItem?.status == .failed {
            start(track, at: elapsed)
        } else {
            wantsSound = true
            isInterrupted = false
            openSession()
            startGuard()
            player.play()
        }
    }

    func pause() {
        wantsSound = false
        stopTrying()
        player.pause()
        refresh()
    }

    func seek(to seconds: Double) {
        guard let track, !track.isLive else { return }
        let time = max(0, length > 0 ? min(seconds, length) : seconds)
        elapsed = time
        // Not connected yet: it starts there.
        guard player.currentItem?.status == .readyToPlay else {
            continueAt = time
            return
        }
        player.seek(to: CMTime(seconds: time, preferredTimescale: 600)) { [weak self] _ in
            Task { @MainActor in self?.refresh() }
        }
    }

    func skip(_ seconds: Double) { seek(to: elapsed + seconds) }

    private func moved(to seconds: Double) {
        guard let track, !track.isLive, seconds.isFinite, continueAt == nil, player.currentItem?.status == .readyToPlay else { return }
        elapsed = seconds
        if let item = player.currentItem, item.duration.isNumeric, length != item.duration.seconds {
            length = item.duration.seconds
            refresh()
        }
    }

    func stop() {
        wantsSound = false
        stopTrying()
        player.pause()
        player.replaceCurrentItem(with: nil)
        itemWatch = nil
        track = nil
        failed = false
        elapsed = 0
        length = 0
        continueAt = nil
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func start(_ next: Track, at seconds: Double = 0) {
        if track?.id != next.id { length = 0 }
        track = next
        failed = false
        elapsed = seconds
        continueAt = seconds > 0 ? seconds : nil
        wantsSound = true
        isInterrupted = false
        hasPlayed = false
        stopTrying()
        MPRemoteCommandCenter.shared().skipBackwardCommand.isEnabled = !next.isLive
        MPRemoteCommandCenter.shared().skipForwardCommand.isEnabled = !next.isLive
        connect(next)
        startGuard()
    }

    private func openSession() {
        try? AVAudioSession.sharedInstance().setCategory(.playback)
        try? AVAudioSession.sharedInstance().setActive(true)
    }

    private func connect(_ track: Track) {
        openSession()
        let item = AVPlayerItem(url: track.url)
        itemWatch = item.observe(\.status) { [weak self] item, _ in
            let status = item.status
            let id = ObjectIdentifier(item)
            Task { @MainActor in self?.changed(id, to: status) }
        }
        lastTime = -1
        lastMove = .now
        soundSince = nil
        player.replaceCurrentItem(with: item)
        player.play()
        refresh()
    }

    private func isCurrentItem(_ id: ObjectIdentifier?) -> Bool {
        guard let id, let item = player.currentItem else { return false }
        return ObjectIdentifier(item) == id
    }

    private func changed(_ id: ObjectIdentifier, to status: AVPlayerItem.Status) {
        guard isCurrentItem(id) else { return }
        if status == .failed {
            lost()
        } else if status == .readyToPlay, let seconds = continueAt {
            continueAt = nil
            seek(to: seconds)
        }
    }

    // MARK: Connecting again

    /// The sound is gone while the person still wants it. Tries again, each time a little later.
    private func lost() {
        guard wantsSound, !isInterrupted, retry == nil, let track else { return }
        if !track.isLive, continueAt == nil, elapsed > 0 { continueAt = elapsed }
        isReconnecting = true
        keepAwake()
        // Without a network there is nothing to try; it goes on as soon as there is one.
        guard isOnline else { return refresh() }
        // One that never played is probably off the air: say so sooner.
        guard tries < (hasPlayed ? 8 : 3) else { return giveUp() }
        let wait = min(0.5 * pow(2, Double(tries)), 15)
        tries += 1
        retry = Task { [weak self] in
            try? await Task.sleep(for: .seconds(wait))
            guard !Task.isCancelled, let self else { return }
            self.retry = nil
            if self.wantsSound, let track = self.track { self.connect(track) }
        }
        refresh()
    }

    private func giveUp() {
        wantsSound = false
        stopTrying()
        player.pause()
        failed = true
        refresh()
    }

    private func stopTrying() {
        retry?.cancel()
        retry = nil
        guardTask?.cancel()
        guardTask = nil
        tries = 0
        isReconnecting = false
        letSleep()
    }

    /// Looks every two seconds whether the sound still moves on. A stream can go silent without any message.
    private func startGuard() {
        guardTask?.cancel()
        lastMove = .now
        guardTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(2))
                guard !Task.isCancelled, let self else { return }
                self.check()
            }
        }
    }

    private func check() {
        guard wantsSound, !isInterrupted, retry == nil else {
            lastMove = .now
            return
        }
        let time = player.currentTime().seconds
        if player.timeControlStatus == .playing, time.isFinite, time != lastTime {
            lastTime = time
            lastMove = .now
            let since = soundSince ?? .now
            soundSince = since
            hasPlayed = true
            if isReconnecting {
                isReconnecting = false
                letSleep()
                refresh()
            }
            // Only a connection that holds counts as a good one.
            if Date.now.timeIntervalSince(since) > 15 { tries = 0 }
        } else if Date.now.timeIntervalSince(lastMove) > Self.patience {
            lastMove = .now
            soundSince = nil
            lost()
        }
    }

    /// With the phone locked iOS stops an app that makes no sound; this asks for the time to connect again.
    private func keepAwake() {
        guard background == .invalid else { return }
        background = UIApplication.shared.beginBackgroundTask(withName: "radio") { [weak self] in
            // iOS calls this on the main thread and wants the task ended before it returns.
            MainActor.assumeIsolated { self?.letSleep() }
        }
    }

    private func letSleep() {
        guard background != .invalid else { return }
        UIApplication.shared.endBackgroundTask(background)
        background = .invalid
    }

    // MARK: What happens on the phone

    private func listenToThePhone() {
        let center = NotificationCenter.default
        center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            let type = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap { AVAudioSession.InterruptionType(rawValue: $0) }
            let options = AVAudioSession.InterruptionOptions(rawValue: note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
            Task { @MainActor in self?.interrupted(type, resumes: options.contains(.shouldResume)) }
        }
        center.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] note in
            let reason = (note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt).flatMap { AVAudioSession.RouteChangeReason(rawValue: $0) }
            // The headphones came off: stay quiet, as every app does.
            guard reason == .oldDeviceUnavailable else { return }
            Task { @MainActor in self?.pause() }
        }
        center.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in
                guard let self, self.wantsSound, let track = self.track else { return }
                self.start(track, at: track.isLive ? 0 : self.elapsed)
            }
        }
        for name in [Notification.Name.AVPlayerItemDidPlayToEndTime, .AVPlayerItemFailedToPlayToEndTime] {
            let isEnd = name == .AVPlayerItemDidPlayToEndTime
            center.addObserver(forName: name, object: nil, queue: .main) { [weak self] note in
                let id = (note.object as? AVPlayerItem).map { ObjectIdentifier($0) }
                Task { @MainActor in self?.ended(id, isEnd: isEnd) }
            }
        }
        network.pathUpdateHandler = { [weak self] path in
            let isOnline = path.status == .satisfied
            Task { @MainActor in self?.networkChanged(isOnline) }
        }
        network.start(queue: DispatchQueue(label: "com.diraco.app.network"))
    }

    private func interrupted(_ type: AVAudioSession.InterruptionType?, resumes: Bool) {
        if type == .began {
            isInterrupted = true
            retry?.cancel()
            retry = nil
            refresh()
        } else if type == .ended, isInterrupted {
            isInterrupted = false
            if wantsSound, resumes { resume() } else { pause() }
        }
    }

    /// Live radio has no end: then the station closed the connection.
    private func ended(_ id: ObjectIdentifier?, isEnd: Bool) {
        guard isCurrentItem(id), let track else { return }
        if isEnd && !track.isLive { pause() } else { lost() }
    }

    private func networkChanged(_ nowOnline: Bool) {
        let cameBack = nowOnline && !isOnline
        isOnline = nowOnline
        guard cameBack, wantsSound, isReconnecting else { return }
        retry?.cancel()
        retry = nil
        tries = 0
        lost()
    }

    private func refresh() {
        isPlaying = wantsSound && !isInterrupted && (isReconnecting || player.timeControlStatus != .paused)
        guard let track else { return }
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: track.title,
            MPMediaItemPropertyArtist: track.subtitle,
            MPNowPlayingInfoPropertyIsLiveStream: track.isLive,
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? 1.0 : 0.0
        ]
        if !track.isLive, let item = player.currentItem {
            info[MPNowPlayingInfoPropertyElapsedPlaybackTime] = elapsed
            if item.duration.isNumeric { info[MPMediaItemPropertyPlaybackDuration] = item.duration.seconds }
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
    }
}
