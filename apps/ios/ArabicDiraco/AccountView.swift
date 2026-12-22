import AuthenticationServices
import SwiftUI

/// The person's picture, or the Diraco messenger for people without one.
struct Avatar: View {
    let person: Person?
    var size: CGFloat = 34

    var body: some View {
        AsyncImage(url: API.image(person?.image)) { phase in
            if let image = phase.image {
                image.resizable().scaledToFill()
            } else {
                Image("Avatar").resizable().scaledToFill()
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .overlay(Circle().stroke(Color.line))
        .accessibilityHidden(true)
    }
}

/// The picture at the top of a tab. Opens the account.
struct AccountButton: View {
    @Environment(Account.self) private var account
    @Environment(AppSettings.self) private var settings
    @State private var isOpen = false

    var body: some View {
        if settings.config.features.login {
            Button { isOpen = true } label: { Avatar(person: account.person) }
                .buttonStyle(.plain)
                .accessibilityLabel(account.person.map { "Your account, \($0.name)" } ?? "Log in")
                .sheet(isPresented: $isOpen) { AccountView() }
        }
    }
}

struct AccountView: View {
    @Environment(Account.self) private var account
    @Environment(SavedStories.self) private var saved
    @Environment(Watchlist.self) private var watchlist
    @Environment(\.webAuthenticationSession) private var webLogin
    @Environment(\.dismiss) private var dismiss
    @State private var isBusy = false
    @State private var failed = false
    @State private var webPage: WebPage?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 0) {
                    Avatar(person: account.person, size: 112).padding(.bottom, 18)
                    if let person = account.person {
                        loggedIn(person)
                    } else {
                        loggedOut
                    }
                }
                .frame(maxWidth: .infinity)
                .padding(.horizontal, gutter)
                .padding(.vertical, 28)
            }
            .background(.white)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
        .sheet(item: $webPage) { SafariView(url: $0.url).ignoresSafeArea() }
    }

    private var loggedOut: some View {
        VStack(spacing: 10) {
            Text("Marhaba!").font(.heading(27, relativeTo: .title)).foregroundStyle(Color.ink)
            Text("Log in to keep your saved stories and watchlist on every device.")
                .font(.subheadline)
                .foregroundStyle(Color.muted)
            Button { Task { await logIn() } } label: {
                Group {
                    if isBusy { ProgressView().tint(.white) } else { Text("Log in") }
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(InkButton())
            .disabled(isBusy)
            .padding(.top, 16)
            if failed {
                Text("The login didn't work. Try again.").font(.footnote).foregroundStyle(Color.down)
            }
            Button("Privacy") { webPage = WebPage(url: API.page("/privacy")) }
                .font(.footnote)
                .foregroundStyle(Color.muted)
                .padding(.top, 8)
        }
        .multilineTextAlignment(.center)
    }

    private func loggedIn(_ person: Person) -> some View {
        VStack(spacing: 4) {
            Text(person.name).font(.heading(27, relativeTo: .title)).foregroundStyle(Color.ink)
            Text("@\(person.username)").font(.subheadline).foregroundStyle(Color.muted)
            HStack(spacing: 12) {
                count(saved.stories.count, "Saved stories", sticker: "saved")
                count(watchlist.assets.count, "Watchlist", sticker: "markets")
            }
            .padding(.vertical, 24)
            if let email = person.email {
                Text(email).font(.footnote).foregroundStyle(Color.muted)
            }
            Button("Log out", role: .destructive) {
                account.logOut()
                saved.forgetAccount()
                watchlist.clear()
            }
            .font(.subheading(15))
            .foregroundStyle(Color.down)
            .padding(16)
        }
        .multilineTextAlignment(.center)
    }

    private func count(_ number: Int, _ label: String, sticker: String) -> some View {
        VStack(spacing: 3) {
            Sticker(name: sticker, size: 56).padding(.bottom, 4)
            Text(number, format: .number).font(.heading(21)).foregroundStyle(Color.ink)
            Text(label).font(.caption).foregroundStyle(Color.muted)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 16)
        .background(Color.fill, in: RoundedRectangle(cornerRadius: 18))
        .accessibilityElement(children: .combine)
    }

    private func logIn() async {
        isBusy = true
        failed = false
        defer { isBusy = false }
        let attempt = LoginAttempt()
        do {
            let callback = try await webLogin.authenticate(using: attempt.url, callbackURLScheme: LoginAttempt.scheme)
            try await account.finish(attempt, callback: callback)
            saved.uploadAll()
        } catch ASWebAuthenticationSessionError.canceledLogin {
            // Closed by the person.
        } catch {
            failed = true
        }
    }
}
