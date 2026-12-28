import CryptoKit
import Foundation
import Observation
import Security

struct Person: Codable, Equatable {
    let id: String
    let name: String
    let username: String
    let email: String?
    let image: String?
}

struct LoginAnswer: Codable {
    let token: String
    let user: Person
}

/// One try to log in. The website gets only the hash of `verifier`; the code it sends back works only with the real one.
struct LoginAttempt {
    static let scheme = "arabicdiraco"

    let verifier = LoginAttempt.random()
    let state = LoginAttempt.random()

    var url: URL {
        let challenge = Data(SHA256.hash(data: Data(verifier.utf8))).base64URL
        return API.page("/app-login").appending(queryItems: [
            URLQueryItem(name: "challenge", value: challenge),
            URLQueryItem(name: "state", value: state)
        ])
    }

    /// The code in the address the website sent back, if it answers this try.
    func code(in callback: URL) -> String? {
        let items = URLComponents(url: callback, resolvingAgainstBaseURL: false)?.queryItems ?? []
        guard items.first(where: { $0.name == "state" })?.value == state else { return nil }
        return items.first { $0.name == "code" }?.value
    }

    private static func random() -> String {
        Data((0..<32).map { _ in UInt8.random(in: .min ... .max) }).base64URL
    }
}

private extension Data {
    var base64URL: String {
        base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}

/// Who is logged in. The token is in the phone's keychain and works only for this app's part of the website.
@MainActor
@Observable
final class Account {
    private(set) var person: Person?
    private(set) var token: String?
    private let key = "person"

    init() {
        guard let token = Keychain.read(), let data = UserDefaults.standard.data(forKey: key),
              let person = try? JSONDecoder().decode(Person.self, from: data)
        else { return }
        self.token = token
        self.person = person
    }

    func finish(_ attempt: LoginAttempt, callback: URL) async throws {
        guard let code = attempt.code(in: callback) else { throw API.Failure() }
        let answer = try await API.logIn(code: code, verifier: attempt.verifier)
        Keychain.write(answer.token)
        keep(answer.user)
        token = answer.token
    }

    /// Picks up a new name or picture, and notices when the login has ended.
    func refresh() async {
        guard let token else { return }
        do {
            keep(try await API.me(token))
        } catch is API.LoggedOut {
            logOut()
        } catch {}
    }

    /// Deletes the account on the website and logs out. When the login had already ended, the person has to log in again first.
    func delete() async throws {
        guard let token else { return }
        try await API.deleteAccount(token)
        logOut()
    }

    func logOut() {
        Keychain.delete()
        UserDefaults.standard.removeObject(forKey: key)
        token = nil
        person = nil
    }

    private func keep(_ person: Person) {
        self.person = person
        if let data = try? JSONEncoder().encode(person) { UserDefaults.standard.set(data, forKey: key) }
    }
}

private enum Keychain {
    private static let item: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.diraco.app.login",
        kSecAttrAccount as String: "token"
    ]

    static func read() -> String? {
        var query = item
        query[kSecReturnData as String] = true
        var found: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func write(_ token: String) {
        delete()
        var query = item
        query[kSecValueData as String] = Data(token.utf8)
        query[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(query as CFDictionary, nil)
    }

    static func delete() { SecItemDelete(item as CFDictionary) }
}
