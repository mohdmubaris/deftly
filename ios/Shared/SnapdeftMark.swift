import SwiftUI

/// The Snapdeft "S" on the full 1024-unit icon canvas (geometry from BRAND.md).
nonisolated struct SnapdeftSShape: Shape {
    func path(in rect: CGRect) -> Path {
        let scale = min(rect.width, rect.height) / 1024
        let dx = rect.midX - 512 * scale
        let dy = rect.midY - 512 * scale
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * scale + dx, y: y * scale + dy) }

        // `clockwise` follows SwiftUI's flipped axis: true draws counter-clockwise on screen.
        var path = Path()
        path.move(to: p(632, 312))
        path.addLine(to: p(409, 312))
        path.addArc(center: p(409, 459), radius: 147 * scale, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: true)
        path.addLine(to: p(555, 606))
        path.addArc(center: p(555, 645), radius: 39 * scale, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
        path.addLine(to: p(302, 684))
        path.addQuadCurve(to: p(274, 712), control: p(274, 684))
        path.addLine(to: p(274, 764))
        path.addQuadCurve(to: p(302, 792), control: p(274, 792))
        path.addLine(to: p(555, 792))
        path.addArc(center: p(555, 645), radius: 147 * scale, startAngle: .degrees(90), endAngle: .degrees(-90), clockwise: true)
        path.addLine(to: p(409, 498))
        path.addArc(center: p(409, 459), radius: 39 * scale, startAngle: .degrees(90), endAngle: .degrees(-90), clockwise: false)
        path.addLine(to: p(632, 420))
        path.addQuadCurve(to: p(660, 392), control: p(660, 420))
        path.addLine(to: p(660, 340))
        path.addQuadCurve(to: p(632, 312), control: p(660, 312))
        path.closeSubpath()
        return path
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

/// Logo v2 mark: white S with a big sparkle at its top-right and a smaller one beside it.
/// Drawn on the full 1024 canvas proportions so sparkles never clip.
struct SnapdeftMark: View {
    var color: Color = .white
    /// Scale of both sparkles (animated by the splash "twinkle").
    var sparkleScale: CGFloat = 1

    var body: some View {
        GeometryReader { geo in
            let side = min(geo.size.width, geo.size.height)
            let u = side / 1024
            ZStack(alignment: .topLeading) {
                SnapdeftSShape()
                    .fill(color)
                    .frame(width: side, height: side)
                SparkleShape()
                    .fill(color)
                    .frame(width: 284 * u, height: 284 * u)
                    .scaleEffect(sparkleScale)
                    .position(x: 772 * u, y: 246 * u)
                SparkleShape()
                    .fill(color)
                    .frame(width: 112 * u, height: 112 * u)
                    .scaleEffect(sparkleScale)
                    .position(x: 884 * u, y: 420 * u)
            }
            .frame(width: side, height: side)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

/// Logo v2 tile: rounded square with the red → dark-red gradient and the white mark.
struct SnapdeftLogoTile: View {
    var accent: Color
    var deep: Color
    var size: CGFloat = 64
    var sparkleScale: CGFloat = 1

    var body: some View {
        RoundedRectangle(cornerRadius: size * 0.225, style: .continuous)
            .fill(accent) // design v3: flat solid accent tile (`deep` kept for call sites)
            .frame(width: size, height: size)
            .overlay { SnapdeftMark(color: .white, sparkleScale: sparkleScale).padding(size * 0.04) }
            .accessibilityElement()
            .accessibilityLabel(Text("Snapdeft"))
    }
}
