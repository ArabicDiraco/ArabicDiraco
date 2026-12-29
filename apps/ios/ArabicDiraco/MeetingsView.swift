import SwiftUI

/// Events in and around Dubai that are still to come.
struct MeetingsView: View {
    @State private var state: LoadState<[Meeting]> = .loading
    @State private var attempt = 0

    var body: some View {
        ScrollView {
            switch state {
            case .loading:
                RowsSkeleton()
            case .failed:
                OfflineNote(path: "/meetings") { attempt += 1 }
            case .loaded(let meetings) where meetings.isEmpty:
                EmptyNote(sticker: "meetings", title: "No meetings yet", text: "New meetings in and around Dubai will show up here.")
            case .loaded(let meetings):
                LazyVStack(spacing: Space.xl) {
                    ForEach(meetings) { meeting in
                        NavigationLink(value: Place.meeting(meeting.id)) { card(meeting) }.buttonStyle(RowButton())
                    }
                }
                .padding(.horizontal, gutter)
                .padding(.vertical, Space.m)
            }
        }
        .paper()
        .navigationTitle("Meetings")
        .refreshable { await load() }
        .task(id: attempt) { await load() }
    }

    private func card(_ meeting: Meeting) -> some View {
        HStack(alignment: .top, spacing: Space.l) {
            Picture(url: API.image(meeting.image), size: 104, sticker: "meetings")
                .frame(width: 104, height: 104)
                .clipShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
            VStack(alignment: .leading, spacing: Space.xs) {
                MeetingTime(meeting: meeting, isShort: true).textStyle(.eyebrow).foregroundStyle(Color.palm)
                Text(meeting.name).textStyle(.row, arabic: meeting.name.isArabic).foregroundStyle(Color.ink).lineLimit(2)
                Text(meeting.place).textStyle(.meta).foregroundStyle(Color.muted).lineLimit(2)
                if let price = meeting.price { Text(price.translated).textStyle(.meta).foregroundStyle(Color.muted) }
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 0)
        }
    }

    private func load() async {
        do {
            state = .loaded(try await API.meetings())
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }
}

/// When it is, in the time of the place itself.
private struct MeetingTime: View {
    let meeting: Meeting
    var isShort = false

    var body: some View {
        Text(verbatim: isShort ? write(meeting.startAt, short) : write(meeting.startAt, long))
    }

    private var short: Date.FormatStyle { .dateTime.weekday(.abbreviated).day().month(.abbreviated).hour().minute() }
    private var long: Date.FormatStyle { .dateTime.weekday(.wide).day().month(.wide).year() }

    private func write(_ date: Date, _ style: Date.FormatStyle) -> String {
        var style = style
        style.timeZone = meeting.zone
        return date.formatted(style)
    }
}

struct MeetingView: View {
    let id: String
    @Environment(\.openURL) private var openURL
    @State private var state: LoadState<Meeting> = .loading
    @State private var attempt = 0
    @State private var webPage: WebPage?

    var body: some View {
        ScrollView {
            switch state {
            case .loading:
                Skeleton {
                    VStack(spacing: Space.l) {
                        Color.fill.aspectRatio(1, contentMode: .fit)
                        Bone(height: 26)
                        Bone(width: 200)
                    }
                    .padding(gutter)
                }
            case .failed:
                OfflineNote(path: "/meetings/\(id)") { attempt += 1 }
            case .loaded(let meeting):
                loaded(meeting)
            }
        }
        .paper()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { ShareLink(item: API.page("/meetings/\(id)")) } }
        .webPage($webPage)
        .task(id: attempt) { await load() }
    }

    private func loaded(_ meeting: Meeting) -> some View {
        VStack(alignment: .leading, spacing: Space.xl) {
            if let image = API.image(meeting.image) {
                Picture(url: image, size: 390, sticker: "meetings")
                    .aspectRatio(1, contentMode: .fit)
                    .clipShape(RoundedRectangle(cornerRadius: Radius.medium, style: .continuous))
            }
            VStack(alignment: .leading, spacing: Space.xs) {
                Text(meeting.name).textStyle(.title, arabic: meeting.name.isArabic).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                if let organizer = meeting.organizer { Text("Hosted by \(organizer)").textStyle(.text).foregroundStyle(Color.muted) }
            }
            VStack(spacing: 0) {
                fact("calendar") {
                    MeetingTime(meeting: meeting).textStyle(.label).foregroundStyle(Color.ink)
                    Text(hours(meeting)).textStyle(.meta).foregroundStyle(Color.muted)
                }
                if let map = map(meeting) {
                    Button { openURL(map) } label: {
                        fact("mappin.and.ellipse", opens: true) {
                            Text(meeting.place).textStyle(.label).foregroundStyle(Color.ink)
                            Text("Open in Maps").textStyle(.meta).foregroundStyle(Color.palm)
                        }
                    }
                    .buttonStyle(RowButton())
                } else {
                    fact("mappin.and.ellipse") { Text(meeting.place).textStyle(.label).foregroundStyle(Color.ink) }
                }
                if let price = meeting.price {
                    fact("ticket") { Text(price.translated).textStyle(.label).foregroundStyle(Color.ink) }
                }
            }
            if let url = meeting.url.flatMap({ URL(string: $0) }) {
                VStack(spacing: Space.s) {
                    Button { webPage = WebPage(url: url) } label: { Text("Sign up").frame(maxWidth: .infinity) }.buttonStyle(PrimaryButton())
                    Text("Signing up is on Luma, where the organizer lists the event.").textStyle(.meta).foregroundStyle(Color.muted)
                }
            }
            if let summary = meeting.summary {
                Text(summary)
                    .textStyle(.text, arabic: summary.isArabic)
                    .foregroundStyle(Color.bodyText)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .reads(summary.isArabic)
                    .textSelection(.enabled)
            }
        }
        .padding(.horizontal, gutter)
        .padding(.vertical, Space.m)
    }

    private func fact<Lines: View>(_ icon: String, opens: Bool = false, @ViewBuilder lines: () -> Lines) -> some View {
        HStack(spacing: Space.l) {
            Image(systemName: icon).foregroundStyle(Color.muted).frame(width: 28).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) { lines() }.multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            if opens { Chevron() }
        }
        .padding(.vertical, Space.m)
        .frame(minHeight: 52)
        .overlay(alignment: .top) { Hairline() }
    }

    /// "8:00 PM – 1:00 AM, GMT+4": the time where it happens.
    private func hours(_ meeting: Meeting) -> String {
        var style = Date.FormatStyle.dateTime.hour().minute()
        style.timeZone = meeting.zone
        let times = [meeting.startAt, meeting.endAt].compactMap { $0?.formatted(style) }.joined(separator: " – ")
        return [times, meeting.zone.abbreviation(for: meeting.startAt)].compactMap { $0 }.joined(separator: ", ")
    }

    private func map(_ meeting: Meeting) -> URL? {
        guard !meeting.online, let latitude = meeting.latitude, let longitude = meeting.longitude else { return nil }
        return URL(string: "https://maps.apple.com/")?.appending(queryItems: [
            URLQueryItem(name: "ll", value: "\(latitude),\(longitude)"),
            URLQueryItem(name: "q", value: meeting.place)
        ])
    }

    private func load() async {
        do {
            state = .loaded(try await API.meeting(id))
        } catch {
            if case .loaded = state { return }
            if !isCancelled(error) { state = .failed }
        }
    }
}
