import Foundation

// The keychain and Face ID only exist on an iPhone. This keeps the phrase in memory instead.
enum Vault {
    nonisolated(unsafe) static var kept: (phrase: String, address: String)?
    nonisolated(unsafe) static var saysNo = false
    static var address: String? { kept?.address }
    static func save(phrase: String, address: String) throws {
        guard kept == nil else { throw WalletError.refused }
        kept = (phrase, address)
    }
    static func phrase(reason: String) async throws -> String {
        if saysNo { throw WalletError.cancelled }
        guard let kept else { throw WalletError.noPhrase }
        return kept.phrase
    }
    static func delete() { kept = nil }
}

extension String { var translated: String { self } }
