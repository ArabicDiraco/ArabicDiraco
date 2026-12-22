import SwiftUI

/// Diraco Pay is its own app. This screen only sends people to it in the App Store.
struct PayView: View {
    @Environment(AppSettings.self) private var settings
    @Environment(\.openURL) private var openURL

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                Sticker(name: "bank", size: 120)
                Text("Diraco Pay").font(.heading(32, relativeTo: .largeTitle)).foregroundStyle(Color.ink)
                Text("Accounts, cards and transfers have their own app.")
                    .foregroundStyle(Color.muted)
                if let text = settings.config.payAppUrl, let url = URL(string: text) {
                    Button { openURL(url) } label: {
                        Text("Install from the App Store").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(InkButton())
                    .padding(.top, 14)
                } else {
                    Text("Coming soon to the App Store")
                        .font(.subheading(15))
                        .foregroundStyle(Color.muted)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .background(Color.fill, in: RoundedRectangle(cornerRadius: 12))
                        .padding(.top, 14)
                }
                AsyncImage(url: API.page("/banking/app/home.webp")) { image in
                    image.resizable().scaledToFit()
                } placeholder: {
                    Color.fill.aspectRatio(786 / 1704, contentMode: .fit)
                }
                .clipShape(RoundedRectangle(cornerRadius: 30))
                .overlay(RoundedRectangle(cornerRadius: 30).stroke(Color.ink, lineWidth: 5))
                .padding(.horizontal, 48)
                .padding(.top, 28)
                .accessibilityHidden(true)
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, gutter)
            .padding(.vertical, 24)
        }
        .background(.white)
        .navigationBarTitleDisplayMode(.inline)
    }
}
