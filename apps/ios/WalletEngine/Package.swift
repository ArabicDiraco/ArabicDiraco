// swift-tools-version:5.9
import PackageDescription

// Trust Wallet's open-source engine, Wallet Core (Apache 2.0): makes and checks recovery phrases, derives addresses, signs.
// These are the ready-made files of the official release, with the checksums from the Package.swift of that release.
// 4.6.15 is the last one that Xcode 16.4 can read; from 4.7 on the files need a newer Swift. A package here, and not the
// repository itself, because Xcode would otherwise download its whole history.
let release = "https://github.com/trustwallet/wallet-core/releases/download/4.6.15"

let package = Package(
    name: "WalletEngine",
    platforms: [.iOS(.v17)],
    products: [.library(name: "WalletEngine", targets: ["WalletCore", "WalletCoreSwiftProtobuf"])],
    targets: [
        .binaryTarget(
            name: "WalletCore",
            url: "\(release)/WalletCore.xcframework.zip",
            checksum: "3ea097a45998c2149755b487742d1c9b60b1efe5e145db8084698c1074f82df8"
        ),
        .binaryTarget(
            name: "WalletCoreSwiftProtobuf",
            url: "\(release)/WalletCoreSwiftProtobuf.xcframework.zip",
            checksum: "9594d03f331c449407769bba44ce32da0f42e56146f902c8073639a71d53fb9b"
        )
    ]
)
