import SwiftUI

struct ListenView: View {
    let title: String
    @Environment(AppSettings.self) private var settings
    @State private var state: LoadState<Listening> = .loading
    @State private var attempt = 0

    var body: some View {
        NavigationStack {
            ScrollView {
                switch state {
                case .loading:
                    ProgressView().frame(maxWidth: .infinity).padding(.vertical, 120)
                case .failed:
                    EmptyNote.offline { attempt += 1 }
                case .loaded(let listening):
                    VStack(spacing: 14) {
                        if settings.config.features.radio {
                            SectionTitle(text: "Radio")
                            if listening.stations.isEmpty {
                                EmptyNote(sticker: "radio", title: "No stations yet", text: "Radio stations will show up here.")
                            }
                            ForEach(listening.stations) { StationRow(station: $0) }
                        }
                        if settings.config.features.podcasts {
                            SectionTitle(text: "Podcasts").padding(.top, 20)
                            if listening.podcasts.isEmpty {
                                EmptyNote(sticker: "podcast", title: "No podcasts yet", text: "Shows will show up here.")
                            }
                            LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible())], spacing: 22) {
                                ForEach(listening.podcasts) { podcast in
                                    NavigationLink(value: podcast) { PodcastCard(podcast: podcast) }
                                        .buttonStyle(.plain)
                                }
                            }
                        }
                    }
                    .padding(.horizontal, gutter)
                    .padding(.vertical, 12)
                }
            }
            .background(.white)
            .navigationTitle(title)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AccountButton() } }
            .navigationDestination(for: Podcast.self) { PodcastView(podcast: $0) }
            .refreshable { await load() }
        }
        .miniPlayer()
        .task(id: attempt) { await load() }
    }

    private func load() async {
        do {
            state = .loaded(try await API.listening())
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }
}

struct PlayCircle: View {
    let isPlaying: Bool

    var body: some View {
        Image(systemName: isPlaying ? "pause.fill" : "play.fill")
            .font(.subheadline)
            .foregroundStyle(.white)
            .frame(width: 42, height: 42)
            .background(.tint, in: Circle())
    }
}

struct StationRow: View {
    let station: Station
    @Environment(Player.self) private var player

    private var track: Track? {
        guard let text = station.streamUrl, let url = URL(string: text) else { return nil }
        return Track(id: station.id, title: station.name, subtitle: station.program ?? station.genre ?? "Radio", image: station.image, url: url, isLive: true)
    }

    var body: some View {
        let playing = player.isCurrent(station.id) && player.isPlaying
        Button {
            if let track { player.toggle(track) }
        } label: {
            HStack(spacing: 14) {
                Picture(url: API.image(station.image), sticker: "radio")
                    .frame(width: 58, height: 58)
                    .clipShape(RoundedRectangle(cornerRadius: 14))
                VStack(alignment: .leading, spacing: 3) {
                    Text(station.name).font(.subheading(16)).foregroundStyle(Color.ink)
                    Text(track == nil ? "Off air" : station.program ?? station.genre ?? "Radio")
                        .font(.footnote)
                        .foregroundStyle(Color.muted)
                }
                .lineLimit(1)
                Spacer(minLength: 0)
                if track != nil { PlayCircle(isPlaying: playing) }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(track == nil)
        .accessibilityHint(playing ? "Pauses the station" : "Plays the station")
    }
}

struct PodcastCard: View {
    let podcast: Podcast

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Picture(url: API.image(podcast.image), sticker: "podcast")
                .aspectRatio(1, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: 16))
                .padding(.bottom, 5)
            Text(podcast.title).font(.subheading(15)).foregroundStyle(Color.ink).lineLimit(2)
            Text(podcast.author).font(.caption).foregroundStyle(Color.muted).lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .contentShape(Rectangle())
    }
}

struct PodcastView: View {
    let podcast: Podcast
    @State private var state: LoadState<PodcastDetail> = .loading
    @State private var attempt = 0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 16) {
                    Picture(url: API.image(podcast.image), sticker: "podcast")
                        .frame(width: 112, height: 112)
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                    VStack(alignment: .leading, spacing: 5) {
                        Text(podcast.title).font(.heading(23)).foregroundStyle(Color.ink)
                        Text(podcast.author).font(.subheadline).foregroundStyle(Color.muted)
                    }
                }
                if let summary = podcast.summary {
                    Text(summary).font(.subheadline).foregroundStyle(Color.bodyText).lineSpacing(3)
                }
                SectionTitle(text: "Episodes").padding(.top, 8)
                switch state {
                case .loading:
                    ProgressView().frame(maxWidth: .infinity).padding(40)
                case .failed:
                    EmptyNote.offline { attempt += 1 }
                case .loaded(let detail) where detail.episodes.isEmpty:
                    EmptyNote(sticker: "podcast", title: "No episodes yet", text: "New episodes will show up here.")
                case .loaded(let detail):
                    LazyVStack(spacing: 18) {
                        ForEach(detail.episodes) { EpisodeRow(episode: $0, podcast: podcast) }
                    }
                }
            }
            .padding(gutter)
        }
        .background(.white)
        .navigationBarTitleDisplayMode(.inline)
        .task(id: attempt) { await load() }
    }

    private func load() async {
        state = .loading
        do {
            state = .loaded(try await API.podcast(podcast.slug))
        } catch {
            if !isCancelled(error) { state = .failed }
        }
    }
}

struct EpisodeRow: View {
    let episode: Episode
    let podcast: Podcast
    @Environment(Player.self) private var player

    private var track: Track? {
        guard let text = episode.streamUrl, let url = URL(string: text) else { return nil }
        return Track(id: episode.id, title: episode.title, subtitle: podcast.title, image: episode.image ?? podcast.image, url: url, isLive: false)
    }

    private var details: String {
        let day = episode.publishedAt.formatted(.dateTime.day().month().year())
        return episode.seconds >= 60 ? "\(day) · \(episode.seconds / 60) min" : day
    }

    var body: some View {
        let playing = player.isCurrent(episode.id) && player.isPlaying
        Button {
            if let track { player.toggle(track) }
        } label: {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(episode.title).font(.subheading(16)).foregroundStyle(Color.ink).lineLimit(3)
                    Text(details).font(.footnote).foregroundStyle(Color.muted)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if track != nil { PlayCircle(isPlaying: playing) }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(track == nil)
        .accessibilityHint(playing ? "Pauses the episode" : "Plays the episode")
    }
}
