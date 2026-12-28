#if !APP_STORE
import Foundation
import LocalAuthentication
import Security

/// Keeps the recovery phrase in the keychain of this phone. Reading it always asks for Face ID, Touch ID or the passcode;
/// iOS checks that, not the app. It never goes to iCloud, a backup or another phone.
enum Vault {
    /// Test coins and real money never share a wallet.
    private static let service = "com.diraco.app.wallet." + (Networks.isRealMoney ? "real" : "test")

    private static func item(_ account: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
    }

    /// The address is public, so it is readable without asking. It also shows that there is a wallet: keychain items stay when
    /// somebody deletes the app, and a phrase from before must never be overwritten.
    static var address: String? {
        var query = item("address")
        query[kSecReturnData as String] = true
        var found: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess, let data = found as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static var hasPasscode: Bool { LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) }

    static func save(phrase: String, address: String) throws {
        guard self.address == nil else { throw WalletError.refused }
        guard hasPasscode, let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenUnlockedThisDeviceOnly, .userPresence, nil) else { throw WalletError.noPasscode }
        // Without an address this can only be the rest of an attempt that stopped halfway.
        SecItemDelete(item("phrase") as CFDictionary)
        var secret = item("phrase")
        secret[kSecValueData as String] = Data(phrase.utf8)
        secret[kSecAttrAccessControl as String] = access
        guard SecItemAdd(secret as CFDictionary, nil) == errSecSuccess else { throw WalletError.noPasscode }
        var open = item("address")
        open[kSecValueData as String] = Data(address.utf8)
        open[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        guard SecItemAdd(open as CFDictionary, nil) == errSecSuccess else {
            SecItemDelete(item("phrase") as CFDictionary)
            throw WalletError.refused
        }
    }

    /// Asks the person first. `reason` is shown by iOS.
    static func phrase(reason: String) async throws -> String {
        // The keychain waits for the person, so not on the main thread.
        try await Task.detached {
            let context = LAContext()
            context.localizedReason = reason
            var query = item("phrase")
            query[kSecReturnData as String] = true
            query[kSecUseAuthenticationContext as String] = context
            var found: CFTypeRef?
            switch SecItemCopyMatching(query as CFDictionary, &found) {
            case errSecSuccess:
                guard let data = found as? Data, let phrase = String(data: data, encoding: .utf8) else { throw WalletError.noPhrase }
                return phrase
            case errSecItemNotFound: throw WalletError.noPhrase
            default: throw WalletError.cancelled
            }
        }.value
    }

    static func delete() {
        SecItemDelete(item("phrase") as CFDictionary)
        SecItemDelete(item("address") as CFDictionary)
    }
}
#endif
