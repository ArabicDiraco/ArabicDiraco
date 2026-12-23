import Foundation

// Runs the app's own wallet code against a local chain with the real Uniswap and Aave contracts.

nonisolated(unsafe) var wrong = 0
func check(_ ok: Bool, _ what: String) {
    print(ok ? "ok  " : "BAD ", what)
    if !ok { wrong += 1 }
}
@MainActor func fails(_ error: WalletError, _ what: String, _ body: () async throws -> Void) async {
    do { try await body(); check(false, what + ": nothing went wrong") } catch let found as WalletError { check(found == error, "\(what) (\(found))") } catch { check(false, "\(what): \(error)") }
}
/// The local chain answers slowly to the test helper, never to the wallet.
func helper(_ words: String...) {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/env")
    process.arguments = ["node", ProcessInfo.processInfo.environment["HELPER"]!] + words
    try! process.run()
    process.waitUntilExit()
}

// Sums
check(Amount(typed: "12.5", decimals: 6)! == Amount(12_500_000), "12.5")
check(Amount(typed: "١٢٫٥", decimals: 6)! == Amount(12_500_000), "Arabic digits")
check(Amount(typed: "0.0000001", decimals: 6) == nil && Amount(typed: "1.2.3", decimals: 6) == nil && Amount(typed: "", decimals: 6) == nil && Amount(typed: ".", decimals: 6) == nil && Amount(typed: "-1", decimals: 6) == nil && Amount(typed: "1e5", decimals: 6) == nil, "what isn't an amount")
check(Amount(typed: "0", decimals: 6)!.isZero && Amount(typed: "1.50", decimals: 1)! == Amount(15), "zeros")
let large = Amount(typed: "115792089237316195423570985008687907853269984665640564039457.584007913129639935", decimals: 18)!
check(large == .max && large.plus(Amount(1)) == nil && large.times(2) == nil && Amount.zero.minus(Amount(1)) == nil, "the largest amount, and past it")
check(large.text(18) == "115,792,089,237,316,195,423,570,985,008,687,907,853,269,984,665,640,564,039,457.584007913129639935", "all digits back")
check(Amount(1_234_567_890).text(6) == "1,234.56789" && Amount(1_239_999).text(6, atMost: 2) == "1.23" && Amount(1).text(18, atMost: 6) == "<0.000001" && Amount.zero.text(18) == "0", "as text")
check(Amount(hex: "0x100000000")!.divided(by: 3) == Amount(1_431_655_765) && Amount(hex: "0x100000000")!.minus(Amount(1)) == Amount(4_294_967_295), "divide and take away over the edge")
check(Amount(256).hex == "0x100" && Amount.zero.hex == "0x0" && Amount(bytes: Amount(256).word) == Amount(256) && Amount(256).bytes == Data([1, 0]), "bytes")

// Keys
let phrase = "test test test test test test test test test test test junk"
check(Engine.address(phrase: phrase) == "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266", "the address other wallets make of the same words")
check(!Engine.isValid(phrase: "test test test test test test test test test test test test"), "words with a mistake")
let fresh = Engine.newPhrase()!
check(fresh.split(separator: " ").count == 12 && Engine.isValid(phrase: fresh) && fresh != Engine.newPhrase(), "new words")
let friend = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
check(Engine.checked(address: " " + friend.lowercased() + "\n") == friend && Engine.checked(address: friend) == friend, "address")
check(Engine.checked(address: friend.replacingOccurrences(of: "0xC", with: "0xc").replacingOccurrences(of: "C8", with: "c8")) == nil && Engine.checked(address: "0x1234") == nil && Engine.checked(address: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh") == nil, "mistyped address, too short, Bitcoin")

check(Networks.tradable(marketName: "ethereum") == Networks.all[0].own && Networks.tradable(marketName: "bitcoin") == nil && Networks.tradable(marketName: "AAPL") == nil, "Markets: ETH can be swapped, Bitcoin and stocks can't")
let network = Networks.all[0], chain = Chain(network: network)
let eth = network.own, usdc = network.tokens.first { $0.symbol == "USDC" }!, usdt = network.tokens.first { $0.symbol == "USDT" }!
let wallet = Wallet()
try wallet.open(phrase: fresh)
await fails(.refused, "a wallet is never overwritten") { try wallet.open(phrase: phrase) }
let me = wallet.address!
let market = Exchange(chain: chain, owner: me)
func usd(_ n: UInt64) -> Amount { Amount(n * 1_000_000) }
func has(_ coin: Coin) async throws -> Amount { try await chain.balance(of: coin, owner: me) }

await fails(.tooLittle, "send without money") { _ = try await wallet.plan(.sent, usdc, usd(1), call: Exchange.transfer(usdc, to: friend, usd(1))) }
helper("fund", me)
await wallet.refresh()
let ten = Amount(typed: "10", decimals: 18)!
check(wallet.balances[eth.id] == ten && wallet.balances[usdc.id] == usd(1000) && wallet.silent.isEmpty, "balances")

wallet.prices = ["ETH": 2000, "USDC": 1]
check(wallet.total.dollars == 21_000 && !wallet.total.isWhole, "total, and it says that a price is missing: \(wallet.total)")
wallet.prices["USDT"] = 1
check(wallet.total.dollars == 22_000 && wallet.total.isWhole, "total: \(wallet.total)")

// Send
@MainActor func pay(_ coin: Coin, _ amount: Amount) async throws -> Entry {
    let entry = try await wallet.send(try await wallet.plan(.sent, coin, amount, call: Exchange.transfer(coin, to: friend, amount), receiver: friend))
    try await wallet.follow(entry)
    return entry
}
let had = try await chain.balance(of: eth, owner: friend), hadUSDC = try await chain.balance(of: usdc, owner: friend)
let paid = try await pay(eth, Amount(typed: "0.25", decimals: 18)!)
check(try await chain.balance(of: eth, owner: friend).minus(had) == Amount(typed: "0.25", decimals: 18), "send ETH, first transaction of the wallet \(paid.hash.prefix(10))")
_ = try await pay(usdc, usd(40))
let got = try await chain.balance(of: usdc, owner: friend).minus(hadUSDC), rest = try await has(usdc)
check(got == usd(40) && rest == usd(960), "send USDC")
await fails(.tooLittleForFee("ETH"), "everything, without room for the fee") { let all = try await has(eth); _ = try await wallet.plan(.sent, eth, all, call: Exchange.transfer(eth, to: friend, all)) }
Vault.saysNo = true
let before = wallet.history.count
await fails(.cancelled, "Face ID says no") { _ = try await pay(usdc, usd(1)) }
Vault.saysNo = false
let kept = try await has(usdc)
check(wallet.history.count == before && kept == usd(960), "and nothing was sent")

// Trade
@MainActor func trade(_ quote: Exchange.Quote) async throws {
    if quote.needsPermission { try await wallet.allow(quote.from, quote.amount, for: .trade, exchange: market) }
    var plan = try await wallet.plan(.traded, quote.from, quote.amount, call: try await market.trade(quote), other: quote.to, otherAmount: quote.least)
    plan.call = try await market.trade(quote)
    try await wallet.follow(try await wallet.send(plan))
}
let first = try await market.quote(from: eth, to: usdc, amount: Amount(typed: "1", decimals: 18)!, slippage: 50)
print("     1 ETH =", first.out.text(6), "USDC, at least", first.least.text(6), "effect", first.effect ?? -1, "fee", first.poolFee)
let usdcBefore = try await has(usdc)
try await trade(first)
let bought = try await has(usdc)
check(!first.needsPermission && bought.minus(usdcBefore)! >= first.least, "ETH to USDC")
let second = try await market.quote(from: usdc, to: eth, amount: usd(500), slippage: 50)
let ethBefore = try await has(eth)
check(second.needsPermission, "USDC needs permission first")
await fails(.refused, "without permission the network refuses") { _ = try await wallet.plan(.traded, usdc, usd(500), call: try await market.trade(second)) }
try await trade(second)
let ethAfter = try await has(eth), allowed = try await chain.allowance(usdc.contract!, owner: me, spender: network.uniswap!.router)
check(ethAfter > ethBefore && allowed.isZero, "USDC to ETH, and the permission is used up")
let third = try await market.quote(from: usdt, to: usdc, amount: usd(100), slippage: 100)
let between = try await has(usdc)
try await trade(third)
check(try await has(usdc).minus(between)! >= third.least, "USDT to USDC through ETH, fee \(third.poolFee)")
let old = try await market.quote(from: eth, to: usdc, amount: Amount(typed: "0.5", decimals: 18)!, slippage: 10)
helper("move")
let moved = try await market.quote(from: eth, to: usdc, amount: old.amount, slippage: 10)
print("     price before", old.out.text(6), "after", moved.out.text(6))
if moved.out < old.least { await fails(.priceMoved, "the price moved against us") { _ = try await market.trade(old) } } else { await fails(.priceMoved, "the agreed least is far under the market") { _ = try await market.trade(old) } }
let made = Coin(network: network.id, symbol: "XXX", name: "", decimals: 18, contract: friend)
await fails(.noMarket, "no market for it") { _ = try await market.quote(from: eth, to: made, amount: Amount(1_000_000), slippage: 50) }

// Lend
var place = try await market.markets()[0]
check(place.canDeposit && place.canWithdraw && place.rate > 0 && place.rate < 1 && place.saved.isZero, "Aave: \(place.coin.symbol) at \(place.rate)")
try await wallet.allow(usdc, usd(300), for: .deposit, exchange: market)
try await wallet.follow(try await wallet.send(try await wallet.plan(.deposited, usdc, usd(300), call: try market.deposit(usdc, usd(300)))))
place = try await market.markets()[0]
check(place.saved >= Amount(299_999_999) && place.saved < usd(301), "deposit: \(place.saved.text(6))")
await wallet.refresh()
check(wallet.saved[usdc.id]! >= Amount(299_999_999) && wallet.total.dollars > wallet.prices["ETH"]! * wallet.balances[eth.id]!.double / 1e18 + 299, "the total counts what is lent out")
helper("year")
place = try await market.markets()[0]
check(place.saved > usd(300), "after a year: \(place.saved.text(6))")
try await wallet.follow(try await wallet.send(try await wallet.plan(.withdrew, usdc, usd(100), call: try market.withdraw(usdc, usd(100)))))
let left = try await market.markets()[0].saved
check(left > usd(200) && left < usd(300), "a part back, left \(left.text(6))")
try await wallet.follow(try await wallet.send(try await wallet.plan(.withdrew, usdc, nil, call: try market.withdraw(usdc, nil))))
check(try await market.markets()[0].saved.isZero, "everything back")

// Tokens, history, removing
let found = try await chain.token(at: usdt.contract!)
check(found?.symbol == "USDT" && found?.decimals == 6, "reads a token")
check(try await chain.token(at: friend) == nil, "an address that is no token")
let kinds = wallet.history.map(\.kind)
check(wallet.history.allSatisfy { $0.state == .done } && kinds.first == .withdrew && kinds.last == .sent, "history: \(kinds.count) entries")
let again = Wallet()
check(again.history == wallet.history && again.address == me, "kept after a restart")
wallet.remove()
let empty = Wallet()
check(empty.address == nil && empty.history.isEmpty, "removed")

// Trouble
let dead = Chain(network: Networks.make("dead", "Dead", 1, ProcessInfo.processInfo.environment["BUSY"]!, "", ("ETH", "Ether")))
let start = Date()
await fails(.unreachable, "a server that is busy") { _ = try await dead.balance(of: eth, owner: friend) }
await fails(.unsure, "a server that is busy while sending") { try await dead.send(Data([1])) }
check(Date().timeIntervalSince(start) < 10, "and it says so quickly")
print(wrong == 0 ? "All good" : "\(wrong) wrong")
exit(wrong == 0 ? 0 : 1)
