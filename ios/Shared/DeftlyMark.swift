import SwiftUI

/// The Deftly "D" (geometry from BRAND.md, 1024-unit canvas, even-odd fill).
/// When `cropped` is true the shape fills its rect with just the mark's bounds
/// (x 282…742, y 272…752); otherwise it uses the full icon canvas.
nonisolated struct DeftlyDShape: Shape {
    var cropped: Bool = true

    static let markBounds = CGRect(x: 282, y: 272, width: 460, height: 480)

    func path(in rect: CGRect) -> Path {
        let source = cropped ? Self.markBounds : CGRect(x: 0, y: 0, width: 1024, height: 1024)
        let scale = min(rect.width / source.width, rect.height / source.height)
        let dx = rect.midX - source.midX * scale
        let dy = rect.midY - source.midY * scale
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * scale + dx, y: y * scale + dy) }

        var path = Path()
        // Outer D
        path.move(to: p(322, 272))
        path.addLine(to: p(502, 272))
        path.addArc(center: p(502, 512), radius: 240 * scale,
                    startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
        path.addLine(to: p(322, 752))
        path.addQuadCurve(to: p(282, 712), control: p(282, 752))
        path.addLine(to: p(282, 312))
        path.addQuadCurve(to: p(322, 272), control: p(282, 272))
        path.closeSubpath()
        // Counter
        path.move(to: p(418, 392))
        path.addLine(to: p(502, 392))
        path.addArc(center: p(502, 512), radius: 120 * scale,
                    startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
        path.addLine(to: p(418, 632))
        path.addQuadCurve(to: p(402, 616), control: p(402, 632))
        path.addLine(to: p(402, 408))
        path.addQuadCurve(to: p(418, 392), control: p(402, 392))
        path.closeSubpath()
        return path
    }

    /// Lens rect (circle cx=508 cy=512 r=64) in the same coordinate space as `path(in:)`.
    func lensRect(in rect: CGRect) -> CGRect {
        let source = cropped ? Self.markBounds : CGRect(x: 0, y: 0, width: 1024, height: 1024)
        let scale = min(rect.width / source.width, rect.height / source.height)
        let dx = rect.midX - source.midX * scale
        let dy = rect.midY - source.midY * scale
        return CGRect(x: (508 - 64) * scale + dx, y: (512 - 64) * scale + dy, width: 128 * scale, height: 128 * scale)
    }
}

/// A 4-point sparkle star (the AI hint in logo v2 and the AI marker).
nonisolated struct SparkleShape: Shape {
    /// 0…1 — how pinched the waist is (smaller = thinner points).
    var waist: CGFloat = 0.22

    func path(in rect: CGRect) -> Path {
        let c = CGPoint(x: rect.midX, y: rect.midY)
        let rx = rect.width / 2, ry = rect.height / 2
        let wx = rx * waist, wy = ry * waist
        var p = Path()
        p.move(to: CGPoint(x: c.x, y: c.y - ry))
        p.addQuadCurve(to: CGPoint(x: c.x + rx, y: c.y), control: CGPoint(x: c.x + wx, y: c.y - wy))
        p.addQuadCurve(to: CGPoint(x: c.x, y: c.y + ry), control: CGPoint(x: c.x + wx, y: c.y + wy))
        p.addQuadCurve(to: CGPoint(x: c.x - rx, y: c.y), control: CGPoint(x: c.x - wx, y: c.y + wy))
        p.addQuadCurve(to: CGPoint(x: c.x, y: c.y - ry), control: CGPoint(x: c.x - wx, y: c.y - wy))
        p.closeSubpath()
        return p
    }
}

/// Logo v2 mark: white D with a big sparkle at its top-right and a smaller one beside it.
/// Drawn on the full 1024 canvas proportions so sparkles never clip.
struct DeftlyMark: View {
    var color: Color = .white
    /// Scale of both sparkles (animated by the splash "twinkle").
    var sparkleScale: CGFloat = 1

    var body: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height)
            let u = side / 1024
            ZStack(alignment: .topLeading) {
                DeftlyDShape(cropped: false)
                    .fill(color, style: FillStyle(eoFill: true))
                    .frame(width: side, height: side)
                SparkleShape()
                    .fill(color)
                    .frame(width: 190 * u, height: 190 * u)
                    .scaleEffect(sparkleScale)
                    .position(x: 742 * u, y: 268 * u)
                SparkleShape()
                    .fill(color)
                    .frame(width: 92 * u, height: 92 * u)
                    .scaleEffect(sparkleScale)
                    .position(x: 862 * u, y: 392 * u)
            }
            .frame(width: side, height: side)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

/// Logo v2 tile: rounded square with the red → dark-red gradient and the white mark.
struct DeftlyLogoTile: View {
    var accent: Color
    var deep: Color
    var size: CGFloat = 64
    var sparkleScale: CGFloat = 1

    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.225, style: .continuous)
            .fill(LinearGradient(colors: [accent, deep], startPoint: .topLeading, endPoint: .bottomTrailing))
            .frame(width: size, height: size)
            .overlay { DeftlyMark(color: .white, sparkleScale: sparkleScale).padding(size * 0.04) }
            .accessibilityElement()
            .accessibilityLabel(Text("Deftly"))
    }
}
