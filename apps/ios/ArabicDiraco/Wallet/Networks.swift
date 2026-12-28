#if !APP_STORE
import Foundation

/// A coin or token on one network. Without a contract it is the network's own coin, which also pays the fees.
struct Coin: Codable, Hashable, Identifiable, Sendable {
    let network: String
    let symbol: String
    let name: String
    let decimals: Int
    var contract: String?

    var id: String { "\(network):\(contract?.lowercased() ?? "own")" }
}

struct Network: Identifiable, Sendable {
    struct Uniswap: Sendable { let quoter, router, wrapped: String }
    struct Aave: Sendable {
        let pool: String
        let tokens: [Coin]
    }

    let id: String
    let name: String
    let chainID: UInt64
    let server: URL
    let explorer: String
    let own: Coin
    let tokens: [Coin]
    var uniswap: Uniswap?
    var aave: Aave?

    var coins: [Coin] { [own] + tokens }
    func page(transaction hash: String) -> URL? { URL(string: "\(explorer)/tx/\(hash)") }
    func page(address: String) -> URL? { URL(string: "\(explorer)/address/\(address)") }
}

/// The networks of the wallet. The contracts are the same as on the website (`apps/pay/src/lib/wallet/networks.ts`), where
/// `tools/wallet-defi/check-addresses.mjs` compares them with the lists of Uniswap and Aave. Change both together.
enum Networks {
    /// The wallet's coins by the name they have in the market list. Not by ticker: many coins share one.
    static let marketNames = ["ethereum": "ETH", "usd-coin": "USDC", "tether": "USDT", "binancecoin": "BNB", "polygon-ecosystem-token": "POL"]

    /// The coin of a market page on the first network that can swap it. Nil: the wallet can't trade it. Stocks never can.
    static func tradable(marketName: String) -> Coin? {
        guard let symbol = marketNames[marketName] else { return nil }
        return all.filter { $0.uniswap != nil }.flatMap(\.coins).first { $0.symbol == symbol }
    }

    /// Real money stays locked until the wallet has passed an independent security review and the legal work is done:
    /// see "Wallet" in `apps/ios/README.md`. Until then every coin is a test coin without value.
    static let isRealMoney = Bundle.main.object(forInfoDictionaryKey: "WalletRealMoney") as? Bool ?? false
    static let all = isRealMoney ? real : test

    static func find(_ id: String) -> Network? { all.first { $0.id == id } }

    static let test = [
        make("ethereum", "Ethereum Sepolia", 11_155_111, "https://ethereum-sepolia-rpc.publicnode.com", "https://sepolia.etherscan.io", ("ETH", "Ether"),
             usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
             uniswap: .init(quoter: "0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3", router: "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E", wrapped: "0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14")),
        make("base", "Base Sepolia", 84_532, "https://sepolia.base.org", "https://sepolia.basescan.org", ("ETH", "Ether"),
             usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
             uniswap: .init(quoter: "0xC5290058841028F1614F3A6F0F5816cAd0df5E27", router: "0x94cC0AaC535CCDB3C01d6787D6413C739ae12bc4", wrapped: "0x4200000000000000000000000000000000000006")),
        make("arbitrum", "Arbitrum Sepolia", 421_614, "https://sepolia-rollup.arbitrum.io/rpc", "https://sepolia.arbiscan.io", ("ETH", "Ether"),
             usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
             uniswap: .init(quoter: "0x2779a0CC1c3e0E44D2542EC3e79e3864Ae93Ef0B", router: "0x101F443B4d1b059569D643917553c771E1b9663E", wrapped: "0x980B62Da83eFf3D4576C647993b0c1D7faf17c73"),
             aave: "0xBfC91D59fdAA134A4ED45f7B584cAf96D7792Eff"),
        make("polygon", "Polygon Amoy", 80_002, "https://rpc-amoy.polygon.technology", "https://amoy.polygonscan.com", ("POL", "Polygon"),
             usdc: "0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582"),
        make("bnb", "BNB Chain Testnet", 97, "https://bsc-testnet-rpc.publicnode.com", "https://testnet.bscscan.com", ("BNB", "BNB"))
    ]

    static let real = [
        make("ethereum", "Ethereum", 1, "https://ethereum-rpc.publicnode.com", "https://etherscan.io", ("ETH", "Ether"),
             usdt: "0xdAC17F958D2ee523a2206206994597C13D831ec7", usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
             uniswap: .init(quoter: "0x61fFE014bA17989E743c5F6cB21bF9697530B21e", router: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45", wrapped: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2"),
             aave: "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2"),
        make("base", "Base", 8453, "https://mainnet.base.org", "https://basescan.org", ("ETH", "Ether"),
             usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
             uniswap: .init(quoter: "0x3d4e44Eb1374240CE5F1B871ab261CD16335B76a", router: "0x2626664c2603336E57B271c5C0b26F421741e481", wrapped: "0x4200000000000000000000000000000000000006"),
             aave: "0xA238Dd80C259a72e81d7e4664a9801593F98d1c5"),
        make("arbitrum", "Arbitrum", 42_161, "https://arb1.arbitrum.io/rpc", "https://arbiscan.io", ("ETH", "Ether"),
             usdt: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
             uniswap: .init(quoter: "0x61fFE014bA17989E743c5F6cB21bF9697530B21e", router: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45", wrapped: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1"),
             aave: "0x794a61358D6845594F94dc1DB02A252b5b4814aD"),
        make("polygon", "Polygon", 137, "https://polygon-bor-rpc.publicnode.com", "https://polygonscan.com", ("POL", "Polygon"),
             usdt: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
             uniswap: .init(quoter: "0x61fFE014bA17989E743c5F6cB21bF9697530B21e", router: "0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45", wrapped: "0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270"),
             aave: "0x794a61358D6845594F94dc1DB02A252b5b4814aD", lends: ["USDC"]),
        make("bnb", "BNB Chain", 56, "https://bsc-rpc.publicnode.com", "https://bscscan.com", ("BNB", "BNB"),
             usdt: "0x55d398326f99059fF775485246999027B3197955", usdc: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", decimals: 18,
             uniswap: .init(quoter: "0x78D78E420Da98ad378D7799bE8f4AF69033EB077", router: "0xB971eF87ede563556b2ED4b1C0b0019111Dd85d2", wrapped: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c"),
             aave: "0x6807dc923806fE8Fd134338EABCA509979a7e0cB")
    ]

    static func make(
        _ id: String, _ name: String, _ chainID: UInt64, _ server: String, _ explorer: String, _ own: (symbol: String, name: String),
        usdt: String? = nil, usdc: String? = nil, decimals: Int = 6,
        uniswap: Network.Uniswap? = nil, aave: String? = nil, lends: [String] = ["USDT", "USDC"]
    ) -> Network {
        let tokens = [
            usdt.map { Coin(network: id, symbol: "USDT", name: "Tether USD", decimals: decimals, contract: $0) },
            usdc.map { Coin(network: id, symbol: "USDC", name: "USD Coin", decimals: decimals, contract: $0) }
        ].compactMap { $0 }
        return Network(
            id: id, name: name, chainID: chainID, server: URL(string: server)!, explorer: explorer,
            own: Coin(network: id, symbol: own.symbol, name: own.name, decimals: 18), tokens: tokens, uniswap: uniswap,
            aave: aave.map { Network.Aave(pool: $0, tokens: tokens.filter { lends.contains($0.symbol) }) }
        )
    }
}
#endif
