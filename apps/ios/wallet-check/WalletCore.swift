import Foundation

// The part of Wallet Core for iPhone that `Engine.swift` uses, with the same names and types as in its interface, answered
// by Wallet Core for Node (`engine.mjs`).

private func ask(_ words: String...) -> String? {
    let process = Process(), pipe = Pipe()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
    process.arguments = ["node", ProcessInfo.processInfo.environment["ENGINE"]!] + words
    process.standardOutput = pipe
    try! process.run()
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    return process.terminationStatus == 0 ? String(decoding: data, as: UTF8.self) : nil
}

private func hex(_ data: Data) -> String { data.map { String(format: "%02x", $0) }.joined() }
private func bytes(_ hex: String) -> Data {
    let letters = Array(hex)
    return Data(stride(from: 0, to: letters.count, by: 2).map { UInt8(String(letters[$0...$0 + 1]), radix: 16)! })
}

public enum CoinType { case ethereum }

public struct Mnemonic {
    public static func isValid(mnemonic: String) -> Bool { ask("valid", mnemonic) == "true" }
}

public final class PrivateKey {
    public let data: Data
    init(_ data: Data) { self.data = data }
}

public final class HDWallet {
    public let mnemonic: String
    public init?(strength: Int32, passphrase: String) {
        guard strength == 128, let phrase = ask("new") else { return nil }
        mnemonic = phrase
    }
    public init?(mnemonic: String, passphrase: String) {
        guard Mnemonic.isValid(mnemonic: mnemonic) else { return nil }
        self.mnemonic = mnemonic
    }
    public func getAddressForCoin(coin: CoinType) -> String { ask("address", mnemonic)! }
    public func getKeyForCoin(coin: CoinType) -> PrivateKey { PrivateKey(bytes(ask("key", mnemonic)!)) }
}

public final class AnyAddress {
    public let description: String
    public init?(string: String, coin: CoinType) {
        guard let usual = ask("usual", string), !usual.isEmpty else { return nil }
        description = usual
    }
}

public struct Hash {
    public static func keccak256(data: Data) -> Data { bytes(ask("keccak", hex(data))!) }
}

public enum EthereumTransactionMode { case legacy, enveloped }
public enum CommonSigningError { case ok, errorGeneral }

public struct EthereumTransaction {
    public struct ContractGeneric {
        public var amount = Data(), data = Data()
    }
    public var contractGeneric = ContractGeneric()
}

public struct EthereumSigningInput {
    public var chainID = Data(), nonce = Data(), gasLimit = Data(), maxFeePerGas = Data(), maxInclusionFeePerGas = Data(), privateKey = Data()
    public var txMode = EthereumTransactionMode.legacy
    public var toAddress = ""
    public var transaction = EthereumTransaction()
    public init() {}
}

public struct EthereumSigningOutput {
    public var encoded = Data()
    public var error = CommonSigningError.ok
}

public final class AnySigner {
    public static func sign(input: EthereumSigningInput, coin: CoinType) -> EthereumSigningOutput {
        let fields = [
            "chainID": hex(input.chainID), "nonce": hex(input.nonce), "gasLimit": hex(input.gasLimit), "maxFeePerGas": hex(input.maxFeePerGas),
            "tip": hex(input.maxInclusionFeePerGas), "key": hex(input.privateKey), "to": input.toAddress,
            "amount": hex(input.transaction.contractGeneric.amount), "data": hex(input.transaction.contractGeneric.data)
        ]
        guard let signed = ask("sign", String(decoding: try! JSONEncoder().encode(fields), as: UTF8.self)) else { return EthereumSigningOutput(error: .errorGeneral) }
        return EthereumSigningOutput(encoded: bytes(signed))
    }
}
