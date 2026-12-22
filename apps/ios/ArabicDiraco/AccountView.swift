import AuthenticationServices
import SwiftUI

/// The person's picture, or the Diraco messenger for people without one.
struct Avatar: View {
    let person: Person?
    var size: CGFloat = 34

    var body: some View {
        WebImage(url: API.image(person?.image), size: size) { _ in
            Image("Avatar").resizable().scaledToFill()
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
                .accessibilityLabel(account.person.map { Text("Your account, \($0.name)") } ?? Text("Log in"))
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
                    Avatar(person: account.person, size: 104).padding(.bottom, Space.l)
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
            .paper()
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
        .webPage($webPage)
    }

    private var loggedOut: some View {
        VStack(spacing: Space.s) {
            Text("Marhaba!").textStyle(.title).foregroundStyle(Color.ink)
            Text("Log in to keep your saved stories and watchlist on every device.")
                .textStyle(.text)
                .foregroundStyle(Color.muted)
            Button { Task { await logIn() } } label: {
                Group {
                    if isBusy { ProgressView().tint(Color.onAccent) } else { Text("Log in") }
                }
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(PrimaryButton())
            .disabled(isBusy)
            .padding(.top, Space.l)
            if failed {
                Text("The login didn't work. Try again.").textStyle(.meta).foregroundStyle(Color.down)
            }
            Button("Privacy") { webPage = WebPage(url: API.page("/privacy")) }
                .textStyle(.meta)
                .foregroundStyle(Color.muted)
                .frame(minHeight: 44)
        }
        .multilineTextAlignment(.center)
        .sensoryFeedback(.error, trigger: failed) { _, new in new }
    }

    private func loggedIn(_ person: Person) -> some View {
        VStack(spacing: 0) {
            Text(person.name).textStyle(.title).foregroundStyle(Color.ink)
            Text("@\(person.username)").textStyle(.text).foregroundStyle(Color.muted).padding(.top, Space.xs)
            VStack(spacing: 0) {
                row("Saved stories", saved.stories.count.formatted())
                row("Watchlist", watchlist.assets.count.formatted())
                if let email = person.email { row("Email", email) }
            }
            .padding(.vertical, Space.xl)
            Button(role: .destructive) {
                account.logOut()
                saved.forgetAccount()
                watchlist.clear()
            } label: {
                Text("Log out").foregroundStyle(Color.down).frame(maxWidth: .infinity)
            }
            .buttonStyle(SecondaryButton())
        }
        .multilineTextAlignment(.center)
    }

    private func row(_ label: LocalizedStringKey, _ value: String) -> some View {
        HStack(spacing: Space.l) {
            Text(label).textStyle(.text).foregroundStyle(Color.muted)
            Spacer(minLength: 0)
            Text(value).textStyle(.label).foregroundStyle(Color.ink).lineLimit(1)
        }
        .frame(minHeight: 52)
        .overlay(alignment: .top) { Hairline() }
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
