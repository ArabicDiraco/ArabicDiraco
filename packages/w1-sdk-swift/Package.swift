// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "W1Sdk",
    platforms: [
        .iOS(.v15),
        .macOS(.v12),
        .tvOS(.v15),
        .watchOS(.v8)
    ],
    products: [
        .library(name: "W1Sdk", targets: ["W1Sdk"]),
    ],
    targets: [
        .target(name: "W1Sdk", dependencies: []),
        .testTarget(name: "W1SdkTests", dependencies: ["W1Sdk"]),
    ]
)
