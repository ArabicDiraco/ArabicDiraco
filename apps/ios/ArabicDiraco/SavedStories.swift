import Foundation
import Observation

/// Saved stories. They are kept on the phone and, for people who are logged in, in their account.
@MainActor
@Observable
final class SavedStories {
    private struct Change: Codable, Equatable {
        let story: String
        let saved: Bool
    }

    private(set) var stories: [Story] = []
    /// Goes up with each change, so the app knows to send it.
    private(set) var changes = 0
    /// Not sent to the account yet, oldest first.
    @ObservationIgnored private var waiting: [Change] = []
    /// Stories the website no longer knows: they stay on this phone only.
    @ObservationIgnored private var phoneOnly: Set<String> = []

    private let key = "savedStories"
    private let waitingKey = "savedStoriesWaiting"
    private let phoneOnlyKey = "savedStoriesPhoneOnly"

    init() {
        let store = UserDefaults.standard
        if let data = store.data(forKey: key), let kept = try? API.decoder.decode([Story].self, from: data) { stories = kept }
        if let data = store.data(forKey: waitingKey), let kept = try? JSONDecoder().decode([Change].self, from: data) { waiting = kept }
        phoneOnly = Set(store.stringArray(forKey: phoneOnlyKey) ?? [])
    }

    func contains(_ story: Story) -> Bool {
        stories.contains { $0.id == story.id }
    }

    func toggle(_ story: Story) {
        let saving = !contains(story)
        if saving { stories.insert(story, at: 0) } else { stories.removeAll { $0.id == story.id } }
        phoneOnly.remove(story.id)
        waiting.removeAll { $0.story == story.id }
        waiting.append(Change(story: story.id, saved: saving))
        changes += 1
        keep()
    }

    /// After logging in: what was saved on this phone goes to the account too.
    func uploadAll() {
        waiting = stories.reversed().map { Change(story: $0.id, saved: true) }
        changes += 1
        keep()
    }

    /// After logging out: what the account holds leaves the phone.
    func forgetAccount() {
        let unsent = Set(waiting.filter(\.saved).map(\.story))
        stories.removeAll { !unsent.contains($0.id) && !phoneOnly.contains($0.id) }
        keep()
    }

    /// Sends what changed, then takes over the account's list. Safe to stop halfway and to run again.
    func sync(_ token: String) async {
        do {
            while let change = waiting.first {
                do {
                    try await API.setSaved(change.story, change.saved, token)
                } catch is API.NotFound {
                    if change.saved { phoneOnly.insert(change.story) }
                }
                waiting.removeAll { $0 == change }
                keep()
            }
            let account = try await API.saved(token)
            guard waiting.isEmpty, !Task.isCancelled else { return }
            stories = account + stories.filter { story in phoneOnly.contains(story.id) && !account.contains { $0.id == story.id } }
            keep()
        } catch {
            // Offline or stopped: the changes wait for the next time.
        }
    }

    private func keep() {
        let store = UserDefaults.standard
        if let data = try? API.encoder.encode(stories) { store.set(data, forKey: key) }
        if let data = try? JSONEncoder().encode(waiting) { store.set(data, forKey: waitingKey) }
        store.set(Array(phoneOnly), forKey: phoneOnlyKey)
    }
}

/// Stocks and coins the person follows, the same as on the website.
@MainActor
@Observable
final class Watchlist {
    private(set) var assets: [Asset] = []

    func contains(_ asset: Asset) -> Bool {
        assets.contains { $0.id == asset.id }
    }

    func load(_ token: String) async {
        if let fresh = try? await API.watchlist(token), !Task.isCancelled { assets = fresh }
    }

    func toggle(_ asset: Asset, _ token: String) async {
        let watching = !contains(asset)
        let before = assets
        if watching { assets.append(asset) } else { assets.removeAll { $0.id == asset.id } }
        do {
            try await API.setWatched(asset, watching, token)
        } catch {
            assets = before
        }
    }

    func clear() { assets = [] }
}
