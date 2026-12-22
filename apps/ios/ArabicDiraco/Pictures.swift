import ImageIO
import SwiftUI

/// Pictures from the web, made as small as they are shown and kept in memory, so lists scroll without flicker.
enum PictureStore {
    private static let kept: NSCache<NSString, UIImage> = {
        let cache = NSCache<NSString, UIImage>()
        cache.totalCostLimit = 80 * 1024 * 1024
        return cache
    }()

    private static func key(_ url: URL, _ pixels: Int) -> NSString { "\(pixels) \(url.absoluteString)" as NSString }

    static func ready(_ url: URL?, pixels: Int) -> UIImage? {
        url.flatMap { kept.object(forKey: key($0, pixels)) }
    }

    static func load(_ url: URL, pixels: Int) async -> UIImage? {
        if let image = ready(url, pixels: pixels) { return image }
        guard let (data, response) = try? await URLSession.shared.data(from: url),
              (response as? HTTPURLResponse)?.statusCode ?? 200 == 200
        else { return nil }
        let image = await Task.detached(priority: .userInitiated) { shrink(data, to: pixels) }.value
        if let image {
            kept.setObject(image, forKey: key(url, pixels), cost: Int(image.size.width * image.scale * image.size.height * image.scale) * 4)
        }
        return image
    }

    private static func shrink(_ data: Data, to pixels: Int) -> UIImage? {
        guard let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: pixels
        ]
        return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary).map { UIImage(cgImage: $0) }
    }
}

/// A picture from the web. `size` is its longest side on the screen, in points.
struct WebImage<Placeholder: View>: View {
    let url: URL?
    let size: CGFloat
    var mode: ContentMode = .fill
    /// Told whether the picture is still on its way.
    @ViewBuilder let placeholder: (_ isLoading: Bool) -> Placeholder

    @Environment(\.displayScale) private var scale
    @State private var image: UIImage?
    @State private var failed = false

    var body: some View {
        // Wide pictures are cropped to their frame, so they need more pixels than its longest side.
        let pixels = Int(size * scale * (mode == .fill ? 1.5 : 1))
        ZStack {
            if let shown = image ?? PictureStore.ready(url, pixels: pixels) {
                Image(uiImage: shown).resizable().aspectRatio(contentMode: mode).transition(.opacity)
            } else {
                placeholder(url != nil && !failed)
            }
        }
        .task(id: url) {
            image = PictureStore.ready(url, pixels: pixels)
            failed = false
            guard image == nil, let url else { return }
            let found = await PictureStore.load(url, pixels: pixels)
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.25)) {
                image = found
                failed = found == nil
            }
        }
    }
}

/// A picture cropped to its frame, with a sticker when there is none.
struct Picture: View {
    let url: URL?
    var size: CGFloat = 400
    var sticker = "news"

    var body: some View {
        Color.fill
            .overlay {
                WebImage(url: url, size: size) { isLoading in
                    if !isLoading { Sticker(name: sticker, size: min(size * 0.55, 64)) }
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }
}

struct Sticker: View {
    let name: String
    var size: CGFloat = 72

    var body: some View {
        Image("Stickers/\(name)")
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}
