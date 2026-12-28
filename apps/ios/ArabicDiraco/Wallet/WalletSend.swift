#if !APP_STORE
import CoreImage.CIFilterBuiltins
import SwiftUI

struct SendView: View {
    @Environment(Wallet.self) private var wallet
    @State private var coin = Networks.all[0].own
    @State private var receiver = ""
    @State private var typed = ""
    @State private var problem: LocalizedStringKey?
    @State private var plan: Plan?
    @State private var isBusy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                TestNote()
                CoinPicker(label: "Coin", coins: Networks.all.flatMap { wallet.coins(on: $0) }, coin: $coin)
                Field(label: "To") {
                    HStack(spacing: Space.s) {
                        TextField("0x…", text: $receiver, axis: .vertical)
                            .textStyle(.text, arabic: false)
                            .foregroundStyle(Color.ink)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .keyboardType(.asciiCapable)
                            .environment(\.layoutDirection, .leftToRight)
                            .padding(.vertical, Space.m)
                            .accessibilityLabel("Address")
                        PasteButton(payloadType: String.self) { texts in
                            let text = texts.first ?? ""
                            Task { @MainActor in receiver = text.trimmingCharacters(in: .whitespacesAndNewlines) }
                        }
                        .labelStyle(.iconOnly)
                    }
                }
                AmountField(coin: coin, most: wallet.balances[coin.id], typed: $typed)
                Text("The receiver must use \(networkName(coin.network)) too. What you send can't be taken back.").textStyle(.meta).foregroundStyle(Color.muted)
                Problem(text: problem)
                Button { Task { await prepare() } } label: { Waiting(title: "Continue", isBusy: isBusy) }
                    .buttonStyle(PrimaryButton())
                    .disabled(isBusy || receiver.isEmpty || typed.isEmpty)
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
        .scrollDismissesKeyboard(.immediately)
        .paper()
        .navigationTitle("Send")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(item: $plan) { plan in ConfirmView(plan: plan) { (typed, receiver) = ("", "") } }
    }

    private func prepare() async {
        guard let address = Engine.checked(address: receiver) else {
            problem = "This address isn't right. Copy it again."
            return
        }
        // Coins sent to the contract of a token, or to nobody, are lost.
        let contracts = Networks.all.flatMap { wallet.coins(on: $0) }.compactMap { $0.contract?.lowercased() }
        guard !contracts.contains(address.lowercased()), address != wallet.address, Data(hex: address)?.contains(where: { $0 != 0 }) == true else {
            problem = "You can't send to this address."
            return
        }
        guard let amount = Amount(typed: typed, decimals: coin.decimals), !amount.isZero else {
            problem = "This amount isn't right."
            return
        }
        isBusy = true
        defer { isBusy = false }
        problem = nil
        do {
            plan = try await wallet.plan(.sent, coin, amount, call: Exchange.transfer(coin, to: address, amount), receiver: address)
        } catch {
            problem = error.walletText
        }
    }
}

struct ReceiveView: View {
    let address: String
    @State private var hasCopied = false

    var body: some View {
        ScrollView {
            VStack(spacing: Space.xl) {
                TestNote()
                if let code = Self.code(address) {
                    Image(uiImage: code)
                        .interpolation(.none)
                        .resizable()
                        .scaledToFit()
                        .frame(width: 232, height: 232)
                        .padding(Space.l)
                        // White in the dark too, or cameras can't read it.
                        .background(.white, in: RoundedRectangle(cornerRadius: Radius.large, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: Radius.large, style: .continuous).stroke(Color.line))
                        .accessibilityLabel("QR code of your address")
                }
                Text(verbatim: address).textStyle(.label, arabic: false).monospacedDigit().foregroundStyle(Color.ink).multilineTextAlignment(.center).textSelection(.enabled)
                Text("The same address works on \(Networks.all.map(\.name).formatted(.list(type: .and))). Coins sent on any other network are lost.")
                    .textStyle(.text)
                    .foregroundStyle(Color.muted)
                    .multilineTextAlignment(.center)
                Button {
                    UIPasteboard.general.string = address
                    hasCopied = true
                } label: { Text(hasCopied ? "Copied" : "Copy the address").frame(maxWidth: .infinity) }
                    .buttonStyle(PrimaryButton())
                    .sensoryFeedback(.success, trigger: hasCopied)
            }
            .padding(.horizontal, gutter)
            .padding(.vertical, Space.l)
        }
        .paper()
        .navigationTitle("Receive")
        .navigationBarTitleDisplayMode(.inline)
    }

    private static func code(_ text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let image = filter.outputImage, let drawn = CIContext().createCGImage(image, from: image.extent) else { return nil }
        return UIImage(cgImage: drawn)
    }
}
#endif
