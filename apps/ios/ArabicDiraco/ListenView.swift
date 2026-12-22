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
                    RowsSkeleton()
                case .failed:
                    EmptyNote.offline { attempt += 1 }
                case .loaded(let listening):
                    VStack(spacing: Space.xxl) {
                        if settings.config.features.radio { radio(listening.stations) }
                        if settings.config.features.podcasts { podcasts(listening.podcasts) }
                    }
                    .padding(.horizontal, gutter)
                    .padding(.vertical, Space.m)
                }
            }
            .paper()
            .navigationTitle(title)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AccountButton() } }
            .navigationDestination(for: Podcast.self) { PodcastView(podcast: $0) }
            .refreshable { await load() }
        }
        .miniPlayer()
        .task(id: attempt) { await load() }
    }

    private func radio(_ stations: [Station]) -> some View {
        VStack(spacing: Space.xs) {
            SectionTitle("Radio")
            if stations.isEmpty {
                EmptyNote(sticker: "radio", title: "No stations yet", text: "Radio stations will show up here.")
            }
            ForEach(stations) { station in
                StationRow(station: station)
                    .overlay(alignment: .bottom) { if station.id != stations.last?.id { Hairline().padding(.leading, 76) } }
            }
        }
    }

    private func podcasts(_ podcasts: [Podcast]) -> some View {
        VStack(spacing: Space.l) {
            SectionTitle("Podcasts")
            if podcasts.isEmpty {
                EmptyNote(sticker: "podcast", title: "No podcasts yet", text: "Shows will show up here.")
            }
            LazyVGrid(columns: [GridItem(.flexible(), spacing: Space.l, alignment: .top), GridItem(.flexible(), alignment: .top)], spacing: Space.xl) {
                ForEach(podcasts) { podcast in
                    NavigationLink(value: podcast) { PodcastCard(podcast: podcast) }.buttonStyle(RowButton())
                }
            }
        }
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

struct PlayMark: View {
    let isPlaying: Bool
    var size: CGFloat = 40

    var body: some View {
        Image(systemName: isPlaying ? "pause.fill" : "play.fill")
            .font(.system(size: size * 0.38))
            .contentTransition(.symbolEffect(.replace))
            .foregroundStyle(isPlaying ? Color.onAccent : Color.ink)
            .frame(width: size, height: size)
            .background(isPlaying ? AnyShapeStyle(.tint) : AnyShapeStyle(Color.fill), in: Circle())
            .animation(.easeOut(duration: 0.2), value: isPlaying)
    }
}

struct StationRow: View {
    let station: Station
    @Environment(Player.self) private var player

    private var track: Track? {
        guard let text = station.streamUrl, let url = URL(string: text) else { return nil }
        return Track(id: station.id, title: station.name, subtitle: station.program ?? station.genre ?? "Radio".translated, image: station.image, url: url, isLive: true)
    }

    var body: some View {
        let playing = player.isCurrent(station.id) && player.isPlaying
        Button {
            if let track { player.toggle(track) }
        } label: {
            HStack(spacing: Space.l) {
                Picture(url: API.image(station.image), size: 60, sticker: "radio")
                    .frame(width: 60, height: 60)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.small, style: .continuous))
                VStack(alignment: .leading, spacing: 3) {
                    Text(station.name).textStyle(.row).foregroundStyle(Color.ink)
                    Text(track == nil ? "Off air".translated : station.program ?? station.genre ?? "Radio".translated)
                        .textStyle(.meta)
                        .foregroundStyle(Color.muted)
                }
                .lineLimit(1)
                Spacer(minLength: 0)
                if track != nil { PlayMark(isPlaying: playing) }
            }
            .padding(.vertical, Space.m)
        }
        .buttonStyle(RowButton())
        .disabled(track == nil)
        .sensoryFeedback(.impact(weight: .light), trigger: playing)
        .accessibilityHint(playing ? "Pauses the station" : "Plays the station")
    }
}

struct PodcastCard: View {
    let podcast: Podcast

    var body: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            Picture(url: API.image(podcast.image), size: 180, sticker: "podcast")
                .aspectRatio(1, contentMode: .fit)
                .clipShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
                .padding(.bottom, Space.xs)
            Text(podcast.title).textStyle(.label, arabic: podcast.title.isArabic).foregroundStyle(Color.ink).lineLimit(2)
            Text(podcast.author).textStyle(.meta).foregroundStyle(Color.muted).lineLimit(1)
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .topLeading)
    }
}

struct PodcastView: View {
    let podcast: Podcast
    @State private var state: LoadState<PodcastDetail> = .loading
    @State private var attempt = 0
    @State private var showsAll = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                VStack(spacing: Space.l) {
                    Picture(url: API.image(podcast.image), size: 200, sticker: "podcast")
                        .frame(width: 200, height: 200)
                        .clipShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
                    VStack(spacing: Space.xs) {
                        Text(podcast.title)
                            .textStyle(.title, arabic: podcast.title.isArabic)
                            .foregroundStyle(Color.ink)
                            .accessibilityAddTraits(.isHeader)
                        Text(podcast.author).textStyle(.text).foregroundStyle(Color.muted)
                    }
                    .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                if let summary = podcast.summary {
                    Text(summary)
                        .textStyle(.text)
                        .foregroundStyle(Color.bodyText)
                        .lineLimit(showsAll ? nil : 4)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .reads(summary.isArabic)
                        .contentShape(Rectangle())
                        .onTapGesture { withAnimation(.snappy) { showsAll.toggle() } }
                }
                VStack(spacing: Space.xs) {
                    SectionTitle("Episodes")
                    episodes
                }
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.m)
        }
        .paper()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { ShareLink(item: API.page("/podcasts/\(podcast.slug)"), subject: Text(podcast.title)) } }
        .task(id: attempt) { await load() }
    }

    @ViewBuilder private var episodes: some View {
        switch state {
        case .loading:
            RowsSkeleton(count: 4).padding(.horizontal, -gutter)
        case .failed:
            EmptyNote.offline { attempt += 1 }
        case .loaded(let detail) where detail.episodes.isEmpty:
            EmptyNote(sticker: "podcast", title: "No episodes yet", text: "New episodes will show up here.")
        case .loaded(let detail):
            LazyVStack(spacing: 0) {
                ForEach(detail.episodes) { episode in
                    EpisodeRow(episode: episode, podcast: podcast)
                        .overlay(alignment: .bottom) { if episode.id != detail.episodes.last?.id { Hairline() } }
                }
            }
        }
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

    var body: some View {
        let playing = player.isCurrent(episode.id) && player.isPlaying
        Button {
            if let track { player.toggle(track) }
        } label: {
            HStack(spacing: Space.l) {
                VStack(alignment: .leading, spacing: 5) {
                    Text(episode.title).textStyle(.row, arabic: episode.title.isArabic).foregroundStyle(Color.ink).lineLimit(3)
                    HStack(spacing: 5) {
                        Text(episode.publishedAt, format: .dateTime.day().month().year())
                        if episode.seconds >= 60 {
                            Text(verbatim: "·")
                            Text("\(episode.seconds / 60) min")
                        }
                    }
                    .textStyle(.meta)
                    .foregroundStyle(Color.muted)
                }
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
                if track != nil { PlayMark(isPlaying: playing) }
            }
            .padding(.vertical, Space.l)
        }
        .buttonStyle(RowButton())
        .disabled(track == nil)
        .sensoryFeedback(.impact(weight: .light), trigger: playing)
        .accessibilityHint(playing ? "Pauses the episode" : "Plays the episode")
    }
}
