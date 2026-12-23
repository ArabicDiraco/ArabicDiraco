#if !APP_STORE
import Foundation

/// A whole number of a coin's smallest unit, as large as the blockchain allows (256 bits). Money is never a `Double`:
/// that would lose digits.
struct Amount: Hashable, Comparable, Codable, Sendable {
    /// 32 bits each, the smallest first, without zeros at the end.
    private var parts: [UInt32]

    static let zero = Amount(0)
    static let max = Amount(parts: Array(repeating: .max, count: 8))

    init(_ value: UInt64) { self.init(parts: [UInt32(truncatingIfNeeded: value), UInt32(value >> 32)]) }

    private init(parts: [UInt32]) {
        self.parts = parts
        while self.parts.last == 0 { self.parts.removeLast() }
    }

    /// Bytes with the largest first. More than 32 bytes is not an amount.
    init?(bytes: Data) {
        guard bytes.count <= 32 else { return nil }
        var parts = [UInt32](repeating: 0, count: 8)
        for (index, byte) in bytes.reversed().enumerated() { parts[index / 4] |= UInt32(byte) << UInt32(index % 4 * 8) }
        self.init(parts: parts)
    }

    init?(hex: String) {
        let digits = hex.hasPrefix("0x") ? String(hex.dropFirst(2)) : hex
        guard let data = Data(hex: digits.count % 2 == 0 ? digits : "0" + digits) else { return nil }
        self.init(bytes: data)
    }

    /// What a person typed, such as 12.5 or ١٢٫٥. Nil when it isn't a number or has more decimals than the coin.
    init?(typed: String, decimals: Int) {
        var whole = "", fraction = "", isFraction = false
        for letter in typed.trimmingCharacters(in: .whitespaces) {
            if letter == "." || letter == "," || letter == "٫" {
                if isFraction { return nil }
                isFraction = true
            } else if let digit = letter.wholeNumberValue, (0...9).contains(digit) {
                if isFraction { fraction.append(String(digit)) } else { whole.append(String(digit)) }
            } else {
                return nil
            }
        }
        while fraction.last == "0" { fraction.removeLast() }
        guard !(whole + fraction).isEmpty || typed.contains("0"), fraction.count <= decimals else { return nil }
        var sum = Amount.zero
        for digit in whole + fraction + String(repeating: "0", count: decimals - fraction.count) {
            guard let next = sum.times(10)?.plus(Amount(UInt64(digit.wholeNumberValue ?? 0))) else { return nil }
            sum = next
        }
        self = sum
    }

    init(from decoder: Decoder) throws {
        let text = try decoder.singleValueContainer().decode(String.self)
        guard let value = Amount(hex: text) else { throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: text)) }
        self = value
    }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(hex)
    }

    var isZero: Bool { parts.isEmpty }

    static func < (left: Amount, right: Amount) -> Bool {
        if left.parts.count != right.parts.count { return left.parts.count < right.parts.count }
        for (a, b) in zip(left.parts.reversed(), right.parts.reversed()) where a != b { return a < b }
        return false
    }

    // MARK: Sums. Nil when the answer isn't an amount: below zero or over 256 bits.

    func plus(_ other: Amount) -> Amount? {
        var sum: [UInt32] = [], carry: UInt64 = 0
        for index in 0..<Swift.max(parts.count, other.parts.count) {
            carry += UInt64(index < parts.count ? parts[index] : 0) + UInt64(index < other.parts.count ? other.parts[index] : 0)
            sum.append(UInt32(truncatingIfNeeded: carry))
            carry >>= 32
        }
        if carry > 0 { sum.append(UInt32(carry)) }
        return sum.count > 8 ? nil : Amount(parts: sum)
    }

    func minus(_ other: Amount) -> Amount? {
        guard self >= other else { return nil }
        var rest = parts, borrow: Int64 = 0
        for index in rest.indices {
            var step = Int64(rest[index]) - (index < other.parts.count ? Int64(other.parts[index]) : 0) - borrow
            borrow = step < 0 ? 1 : 0
            if step < 0 { step += 1 << 32 }
            rest[index] = UInt32(step)
        }
        return Amount(parts: rest)
    }

    func times(_ factor: UInt32) -> Amount? {
        var product: [UInt32] = [], carry: UInt64 = 0
        for part in parts {
            carry += UInt64(part) * UInt64(factor)
            product.append(UInt32(truncatingIfNeeded: carry))
            carry >>= 32
        }
        if carry > 0 { product.append(UInt32(carry)) }
        return product.count > 8 ? nil : Amount(parts: product)
    }

    /// Rounded down.
    func divided(by divisor: UInt32) -> Amount {
        var answer = parts, rest: UInt64 = 0
        for index in parts.indices.reversed() {
            rest = rest << 32 | UInt64(parts[index])
            answer[index] = UInt32(rest / UInt64(divisor))
            rest %= UInt64(divisor)
        }
        return Amount(parts: answer)
    }

    // MARK: As text and bytes

    /// The largest byte first, without zeros in front.
    var bytes: Data { Data(word.drop { $0 == 0 }) }

    /// 32 bytes, as contracts read it.
    var word: Data {
        var bytes = Data()
        for index in (0..<8).reversed() {
            let part = index < parts.count ? parts[index] : 0
            bytes.append(contentsOf: [UInt8(part >> 24), UInt8(part >> 16 & 0xFF), UInt8(part >> 8 & 0xFF), UInt8(part & 0xFF)])
        }
        return bytes
    }

    /// 0x1f, without zeros in front, as blockchain servers want it.
    var hex: String {
        let digits = bytes.hex.drop { $0 == "0" }
        return "0x" + (digits.isEmpty ? "0" : digits)
    }

    /// All digits, such as 1,234.5. `atMost` cuts decimals off and never rounds up, so nobody sees more than there is.
    func text(_ decimals: Int, atMost: Int = .max) -> String {
        var digits: [Character] = [], rest = self
        while !rest.isZero {
            let next = rest.divided(by: 10)
            digits.append(Character(String((rest.parts[0] &- (next.times(10)?.parts.first ?? 0)))))
            rest = next
        }
        while digits.count <= decimals { digits.append("0") }
        var fraction = String(digits.prefix(decimals).reversed().prefix(atMost))
        while fraction.last == "0" { fraction.removeLast() }
        var whole = ""
        for (index, digit) in digits.dropFirst(decimals).enumerated() {
            if index > 0, index % 3 == 0 { whole.append(",") }
            whole.append(digit)
        }
        let number = String(whole.reversed()) + (fraction.isEmpty ? "" : "." + fraction)
        // A speck that the shown decimals can't show isn't nothing.
        return number == "0" && !isZero ? "<0." + String(repeating: "0", count: atMost - 1) + "1" : number
    }

    /// Only for comparing prices, never for an amount to send.
    var double: Double { parts.reversed().reduce(0) { $0 * 4_294_967_296 + Double($1) } }
}

extension Data {
    init?(hex: String) {
        let digits = Array((hex.hasPrefix("0x") ? String(hex.dropFirst(2)) : hex).utf8)
        guard digits.count % 2 == 0 else { return nil }
        self.init()
        for index in stride(from: 0, to: digits.count, by: 2) {
            guard let high = Data.digit(digits[index]), let low = Data.digit(digits[index + 1]) else { return nil }
            append(high << 4 | low)
        }
    }

    private static func digit(_ letter: UInt8) -> UInt8? {
        switch letter {
        case 48...57: letter - 48
        case 65...70: letter - 55
        case 97...102: letter - 87
        default: nil
        }
    }

    var hex: String { map { ($0 < 16 ? "0" : "") + String($0, radix: 16) }.joined() }
}
#endif
