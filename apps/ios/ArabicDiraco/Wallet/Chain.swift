#if !APP_STORE
import Foundation

/// What can go wrong, in words for people (`WalletError.text`).
enum WalletError: Error, Equatable {
    /// The server of the network did not answer. Nothing was sent.
    case unreachable
    /// The transaction left the phone, but nobody confirmed that it arrived.
    case unsure
    /// The network looked at it and said no. Nothing was sent.
    case refused
    case tooLittle
    case tooLittleForFee(String)
    case noMarket
    case priceMoved
    case needsPermission
    case failedOnNetwork
    case cancelled
    case noPasscode
    case noPhrase
}

/// The contract calls of the wallet, as bytes. The four bytes in front name the function.
enum ABI {
    static func address(_ text: String) -> Data { Data(count: 12) + (Data(hex: text) ?? Data(count: 20)) }
    static func number(_ value: UInt64) -> Data { Amount(value).word }

    /// Bytes of any length: how many, then the bytes, filled up to whole words.
    static func bytes(_ data: Data) -> Data {
        number(UInt64(data.count)) + data + Data(count: (32 - data.count % 32) % 32)
    }

    static func call(_ function: String, _ words: Data...) -> Data { words.reduce(Data(hex: function)!, +) }

    static func words(_ data: Data) -> [Data] {
        let bytes = Data(data)
        return stride(from: 0, to: bytes.count - bytes.count % 32, by: 32).map { Data(bytes[$0..<$0 + 32]) }
    }

    /// The text of a token's `symbol()`. Old tokens answer with 32 plain bytes.
    static func text(_ data: Data) -> String? {
        let words = words(data)
        var bytes = data
        if words.count >= 3, let length = Amount(bytes: words[1]), length < Amount(65) {
            bytes = Data(data.dropFirst(64).prefix(Int(length.double)))
        }
        let text = String(decoding: bytes.filter { $0 != 0 }, as: UTF8.self)
        return text.isEmpty || !text.unicodeScalars.allSatisfy({ $0.isASCII && $0.value > 32 }) ? nil : text
    }
}

struct Call: Hashable, Sendable {
    let to: String
    var value = Amount.zero
    var data = Data()
}

/// The most a transaction may cost. The person sees this number, and exactly this is signed.
struct Fee: Hashable, Sendable {
    let gas: UInt64
    /// Per unit of gas; `tip` is the part for whoever puts it in a block.
    let price: Amount
    let tip: Amount

    var most: Amount { price.times(UInt32(clamping: gas)) ?? .max }
}

/// Talks to the public server of one network. It only ever receives addresses and signed transactions.
struct Chain: Sendable {
    let network: Network

    // MARK: Reading

    func balance(of coin: Coin, owner: String) async throws -> Amount {
        guard let contract = coin.contract else { return try await number("eth_getBalance", [.text(owner), .text("latest")]) }
        return try await read(contract, ABI.call("70a08231", ABI.address(owner)))
    }

    func allowance(_ token: String, owner: String, spender: String) async throws -> Amount {
        try await read(token, ABI.call("dd62ed3e", ABI.address(owner), ABI.address(spender)))
    }

    /// Name and decimals as the contract itself gives them. Nil when the address isn't a token.
    func token(at contract: String) async throws -> Coin? {
        do {
            guard let decimals = Amount(bytes: try await call(Call(to: contract, data: Data(hex: "313ce567")!)).prefix(32)), decimals <= Amount(36),
                  let symbol = ABI.text(try await call(Call(to: contract, data: Data(hex: "95d89b41")!)))
            else { return nil }
            return Coin(network: network.id, symbol: String(symbol.prefix(12)), name: "Token you added", decimals: Int(decimals.double), contract: contract)
        } catch WalletError.refused {
            return nil
        }
    }

    /// The answer of a contract. `refused` when the contract says no.
    func call(_ call: Call, from: String? = nil) async throws -> Data {
        guard case .text(let hex) = try await ask("eth_call", [fields(call, from: from), .text("latest")]), let data = Data(hex: hex) else { throw WalletError.unreachable }
        return data
    }

    private func read(_ contract: String, _ data: Data) async throws -> Amount {
        let answer = try await call(Call(to: contract, data: data))
        guard answer.count >= 32, let value = Amount(bytes: answer.prefix(32)) else { throw WalletError.unreachable }
        return value
    }

    func now() async throws -> UInt64 {
        guard case .fields(let block) = try await ask("eth_getBlockByNumber", [.text("latest"), .flag(false)]),
              case .text(let hex)? = block["timestamp"], let time = Amount(hex: hex) else { throw WalletError.unreachable }
        return UInt64(time.double)
    }

    // MARK: Fees

    /// `spare`: pools change between now and the block, so a trade gets a quarter more gas than it needs today.
    func fee(_ call: Call, from: String, spare: Bool = false) async throws -> Fee {
        let gas = try await number("eth_estimateGas", [fields(call, from: from)])
        let price = try await gasPrice()
        let needed = UInt64(min(gas.double, 30_000_000))
        return Fee(gas: spare ? needed + needed / 4 : needed, price: price.price, tip: price.tip)
    }

    /// For a transaction that can't be tried yet, because it needs permission first.
    func fee(gas: UInt64) async throws -> Fee {
        let price = try await gasPrice()
        return Fee(gas: gas, price: price.price, tip: price.tip)
    }

    /// Twice the current price, so it still works when the next blocks get dearer. What isn't needed isn't taken.
    private func gasPrice() async throws -> (price: Amount, tip: Amount) {
        guard case .fields(let block) = try await ask("eth_getBlockByNumber", [.text("latest"), .flag(false)]) else { throw WalletError.unreachable }
        let usual = try await number("eth_gasPrice", [])
        guard case .text(let hex)? = block["baseFeePerGas"], let base = Amount(hex: hex) else { return (usual, usual) }
        let tip = (try? await number("eth_maxPriorityFeePerGas", [])) ?? usual.minus(base) ?? .zero
        guard let price = base.times(2)?.plus(tip) else { throw WalletError.unreachable }
        return (price, tip)
    }

    // MARK: Sending

    func count(of owner: String) async throws -> Amount { try await number("eth_getTransactionCount", [.text(owner), .text("pending")]) }

    /// `refused` when the server says no, `unsure` when it doesn't say anything: then it may have arrived.
    func send(_ signed: Data) async throws {
        do {
            _ = try await ask("eth_sendRawTransaction", [.text("0x" + signed.hex)], isSending: true)
        } catch WalletError.unreachable {
            throw WalletError.unsure
        }
    }

    /// Did it work? Nil while it waits.
    func result(of hash: String) async throws -> Bool? {
        guard case .fields(let receipt) = try await ask("eth_getTransactionReceipt", [.text(hash)]), case .text(let status)? = receipt["status"] else { return nil }
        return status == "0x1"
    }

    // MARK: The server

    enum Value: Codable, Sendable {
        case text(String), flag(Bool), fields([String: Value]), other

        init(from decoder: Decoder) throws {
            let box = try decoder.singleValueContainer()
            if let text = try? box.decode(String.self) { self = .text(text) }
            else if let fields = try? box.decode([String: Value].self) { self = .fields(fields) }
            else { self = .other }
        }

        func encode(to encoder: Encoder) throws {
            var box = encoder.singleValueContainer()
            switch self {
            case .text(let text): try box.encode(text)
            case .flag(let flag): try box.encode(flag)
            case .fields(let fields): try box.encode(fields)
            case .other: try box.encodeNil()
            }
        }
    }

    private struct Question: Encodable {
        let jsonrpc = "2.0", id = 1
        let method: String
        let params: [Value]
    }

    private struct Answer: Decodable {
        struct Problem: Decodable {
            let code: Int
            let message: String?
        }
        let result: Value?
        let error: Problem?
    }

    private func fields(_ call: Call, from: String?) -> Value {
        var fields: [String: Value] = ["to": .text(call.to), "data": .text("0x" + call.data.hex), "value": .text(call.value.hex)]
        if let from { fields["from"] = .text(from) }
        return .fields(fields)
    }

    private func number(_ method: String, _ params: [Value]) async throws -> Amount {
        guard case .text(let hex) = try await ask(method, params), let value = Amount(hex: hex) else { throw WalletError.unreachable }
        return value
    }

    private func ask(_ method: String, _ params: [Value], isSending: Bool = false) async throws -> Value {
        var request = URLRequest(url: network.server, timeoutInterval: 15)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(Question(method: method, params: params))
        for attempt in 0... {
            if attempt > 0 { try await Task.sleep(for: .seconds(attempt)) }
            let isLast = isSending || attempt == 2
            guard let (data, _) = try? await Self.session.data(for: request) else {
                try Task.checkCancellation()
                if isLast { break }
                continue
            }
            // Without an answer in the right form the server is busy or broken.
            guard let answer = try? JSONDecoder().decode(Answer.self, from: data) else {
                if isLast { break }
                continue
            }
            guard let problem = answer.error else { return answer.result ?? .other }
            let message = problem.message?.lowercased() ?? ""
            if message.contains("already known") { return .other }
            if message.contains("insufficient funds") { throw WalletError.tooLittleForFee(network.own.symbol) }
            // -32005 and 429: too many questions at once.
            if problem.code == -32005 || problem.code == 429 || message.contains("rate limit") || message.contains("too many") {
                if isLast { break }
                continue
            }
            // A contract that says no is an answer. Any other complaint while reading is trouble at the server, which must
            // not look like "there is no market".
            let isNo = isSending || problem.code == 3 || message.contains("revert") || message.contains("exceeds")
            throw isNo ? WalletError.refused : WalletError.unreachable
        }
        throw WalletError.unreachable
    }

    /// Nothing is kept on the phone: a balance must be the current one.
    private static let session = URLSession(configuration: .ephemeral)
}
#endif
