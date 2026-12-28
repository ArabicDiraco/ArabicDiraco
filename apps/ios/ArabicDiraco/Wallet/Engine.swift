#if !APP_STORE
import Foundation
import WalletCore

/// Everything that touches a secret goes through Trust Wallet's open-source Wallet Core. Only this file uses it.
enum Engine {
    /// Twelve new words, from the phone's own random numbers.
    static func newPhrase() -> String? { HDWallet(strength: 128, passphrase: "")?.mnemonic }

    static func isValid(phrase: String) -> Bool { Mnemonic.isValid(mnemonic: phrase) }

    /// The first account, the same as in Trust Wallet, MetaMask and Diraco Pay. One address works on every network here.
    static func address(phrase: String) -> String? {
        HDWallet(mnemonic: phrase, passphrase: "")?.getAddressForCoin(coin: .ethereum)
    }

    /// The address in its usual form, or nil. Capitals are a check: with a wrong one somebody mistyped.
    static func checked(address: String) -> String? {
        let text = address.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.hasPrefix("0x"), text.count == 42, Data(hex: text) != nil, let usual = AnyAddress(string: text.lowercased(), coin: .ethereum)?.description else { return nil }
        let digits = text.dropFirst(2)
        let hasNoCheck = digits == digits.lowercased() || digits == digits.uppercased()
        return hasNoCheck || text == usual ? usual : nil
    }

    static func sign(_ call: Call, fee: Fee, count: Amount, chainID: UInt64, phrase: String) throws -> (bytes: Data, hash: String) {
        guard let wallet = HDWallet(mnemonic: phrase, passphrase: "") else { throw WalletError.noPhrase }
        var input = EthereumSigningInput()
        input.chainID = Amount(chainID).bytes
        input.nonce = count.isZero ? Data([0]) : count.bytes
        input.txMode = .enveloped
        input.gasLimit = Amount(fee.gas).bytes
        input.maxFeePerGas = fee.price.bytes
        input.maxInclusionFeePerGas = fee.tip.bytes
        input.toAddress = call.to
        input.transaction.contractGeneric.amount = call.value.bytes
        input.transaction.contractGeneric.data = call.data
        input.privateKey = wallet.getKeyForCoin(coin: .ethereum).data
        let output: EthereumSigningOutput = AnySigner.sign(input: input, coin: .ethereum)
        guard output.error == .ok, !output.encoded.isEmpty else { throw WalletError.refused }
        return (output.encoded, "0x" + Hash.keccak256(data: output.encoded).hex)
    }
}
#endif
