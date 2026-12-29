import SwiftUI

// Design v3 motion: one curve (cubic-bezier 0.22, 1, 0.36, 1), 120–180 ms feedback,
// 300–500 ms entrances that rise 8 pt. Loops only where they show something real (processing,
// scan line, recording level, progress). Everything is still under Reduce Motion.

nonisolated enum Motion {
    static let curve = UnitCurve.bezier(startControlPoint: UnitPoint(x: 0.22, y: 1), endControlPoint: UnitPoint(x: 0.36, y: 1))
    static let feedback = Animation.timingCurve(0.22, 1, 0.36, 1, duration: 0.15)
    static let entrance = Animation.timingCurve(0.22, 1, 0.36, 1, duration: 0.4)
}

/// Rise-and-fade entrance (8 pt), once, when the view appears. Off with Reduce Motion.
struct AppearRise: ViewModifier {
    var delay: Double = 0
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .opacity(shown || reduceMotion ? 1 : 0)
            .offset(y: shown || reduceMotion ? 0 : 8)
            .onAppear {
                guard !shown else { return }
                withAnimation(Motion.entrance.delay(delay)) { shown = true }
            }
    }
}

extension View {
    func appearRise(delay: Double = 0) -> some View { modifier(AppearRise(delay: delay)) }

    /// Scroll reveal for grid/list items.
    func scrollReveal() -> some View {
        scrollTransition(.animated(Motion.entrance)) { content, phase in
            content.opacity(phase.isIdentity ? 1 : 0.4).offset(y: phase.isIdentity ? 0 : 8)
        }
    }
}

/// Seconds since a fixed reference, for time-driven loops.
private func loopTime(_ date: Date) -> Double { date.timeIntervalSinceReferenceDate }

/// Design v3: flat fill (the old panning gradient is retired; kept as a type for call sites).
struct PanningGradient: View {
    var accent: Color
    var period: Double = 8
    var body: some View { accent }
}

/// Design v3: plain page colour (no blobs). Kept so screens don't need restructuring.
struct AuroraBackground: View {
    var accent: Color
    var intensity: Double = 1
    var body: some View {
        Palette.paper.ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true)
    }
}

/// Design v3: a hairline border (no rotating gradient).
struct RotatingGradientRing: View {
    var accent: Color
    var cornerRadius: CGFloat = Radius.card
    var lineWidth: CGFloat = 1
    var body: some View {
        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
            .strokeBorder(Palette.line, lineWidth: 1)
            .allowsHitTesting(false)
    }
}

/// Red "live" dot with ripple rings.
struct RippleDot: View {
    var color: Color
    var size: CGFloat = 10
    var active: Bool = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion || !active)) { context in
            let t = (reduceMotion || !active) ? 0 : loopTime(context.date)
            ZStack {
                ForEach(0..<2, id: \.self) { i in
                    let p = ((t / 1.6) + Double(i) * 0.5).truncatingRemainder(dividingBy: 1)
                    Circle()
                        .stroke(color, lineWidth: 1.5)
                        .frame(width: size, height: size)
                        .scaleEffect(1 + p * 1.6)
                        .opacity(active && !reduceMotion ? (1 - p) * 0.7 : 0)
                }
                Circle().fill(color).frame(width: size, height: size)
            }
            .frame(width: size * 2.8, height: size * 2.8)
        }
        .accessibilityHidden(true)
    }
}

/// Design v3: no glows or idle pulsing. `breathing` is a no-op kept for call sites.
extension View {
    func breathing(color: Color, active: Bool = true) -> some View { self }

    /// Small neutral shadow (design v3: no coloured shadows).
    func tintedShadow(_ color: Color, opacity: Double = 0.14, radius: CGFloat = 16, y: CGFloat = 6) -> some View {
        shadow(color: .black.opacity(0.06), radius: 6, x: 0, y: 2)
    }
}

/// A beam sweeping a camera frame.
struct ScanBeam: View {
    var accent: Color
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { context in
                let t = reduceMotion ? 0.5 : loopTime(context.date)
                let p = reduceMotion ? 0.5 : (sin(t / 2.2 * 2 * .pi) + 1) / 2
                LinearGradient(colors: [accent.opacity(0), Color.white.opacity(0.9), accent.opacity(0)],
                               startPoint: .leading, endPoint: .trailing)
                    .frame(height: 3)
                    .shadow(color: accent.opacity(0.8), radius: 8)
                    .position(x: geo.size.width / 2, y: 8 + p * max(0, geo.size.height - 16))
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Soft shimmer for skeletons.
struct ShimmerModifier: ViewModifier {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .overlay {
                GeometryReader { geo in
                    TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { context in
                        let t = reduceMotion ? 0 : loopTime(context.date)
                        let p = (t / 1.4).truncatingRemainder(dividingBy: 1)
                        LinearGradient(colors: [.white.opacity(0), .white.opacity(0.35), .white.opacity(0)],
                                       startPoint: .leading, endPoint: .trailing)
                            .frame(width: geo.size.width * 0.6)
                            .offset(x: -geo.size.width * 0.6 + p * geo.size.width * 1.6)
                    }
                }
                .mask(content)
                .allowsHitTesting(false)
            }
    }
}

extension View {
    func shimmer() -> some View { modifier(ShimmerModifier()) }
}

/// Placeholder rows while lists load.
struct SkeletonRow: View {
    var body: some View {
        HStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Palette.line).frame(width: 44, height: 44)
            VStack(alignment: .leading, spacing: 8) {
                RoundedRectangle(cornerRadius: 4).fill(Palette.line).frame(height: 12)
                RoundedRectangle(cornerRadius: 4).fill(Palette.line).frame(width: 120, height: 10)
            }
        }
        .shimmer()
        .accessibilityHidden(true)
    }
}

/// Processing indicator: a thin accent arc turning around the flat logo tile (a real "working"
/// loop). Static under Reduce Motion.
struct LensLoader: View {
    var accent: Color
    var size: CGFloat = 56
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { context in
            let t = reduceMotion ? 0 : loopTime(context.date)
            let rotation = Angle.degrees((t.truncatingRemainder(dividingBy: 1.2)) / 1.2 * 360)
            ZStack {
                Circle().stroke(Palette.line, lineWidth: size * 0.05)
                Circle()
                    .trim(from: 0, to: 0.28)
                    .stroke(accent, style: StrokeStyle(lineWidth: size * 0.05, lineCap: .round))
                    .rotationEffect(rotation)
                SnapdeftLogoTile(accent: accent, deep: accent, size: size * 0.5)
            }
            .frame(width: size, height: size)
        }
        .accessibilityElement()
        .accessibilityLabel(Text("Loading"))
    }
}

/// Design v3: decorative floating/wiggling loops are retired; these are no-ops for call sites.
extension View {
    func floating(amplitude: CGFloat = 4, period: Double = 4, phase: Double = 0) -> some View { self }
    func wiggling(period: Double = 2.6) -> some View { self }
}

/// Full-area loading overlay with an optional message.
struct LoadingOverlay: View {
    var accent: Color
    var message: LocalizedStringKey = "Working…"

    var body: some View {
        VStack(spacing: 14) {
            LensLoader(accent: accent)
            Text(message).font(.subheadline.weight(.medium)).foregroundStyle(Palette.ink2)
        }
        .padding(28)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: Radius.card, style: .continuous))
    }
}

/// Waveform bars from 0…1 levels (recorder, Live Activity-like accessory).
struct WaveformBars: View {
    var levels: [Double]
    var color: Color
    var barWidth: CGFloat = 3
    var spacing: CGFloat = 3

    var body: some View {
        GeometryReader { geo in
            HStack(alignment: .center, spacing: spacing) {
                ForEach(Array(levels.enumerated()), id: \.offset) { _, level in
                    Capsule()
                        .fill(color)
                        .frame(width: barWidth, height: max(barWidth, geo.size.height * CGFloat(min(max(level, 0.04), 1))))
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
            .animation(.smooth(duration: 0.12), value: levels)
        }
        .accessibilityHidden(true)
    }
}

/// Success check that draws on, with a one-time burst of 8 light dots.
struct SuccessBurst: View {
    var accent: Color
    @State private var drawn = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            ForEach(0..<8, id: \.self) { i in
                Circle()
                    .fill(accent)
                    .frame(width: 6, height: 6)
                    .offset(x: drawn ? 34 : 0)
                    .rotationEffect(.degrees(Double(i) * 45))
                    .opacity(drawn ? 0 : 1)
            }
            Circle().fill(accent).frame(width: 48, height: 48)
            CheckShape()
                .trim(from: 0, to: drawn ? 1 : 0)
                .stroke(.white, style: StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round))
                .frame(width: 22, height: 16)
        }
        .onAppear {
            if reduceMotion {
                drawn = true
            } else {
                withAnimation(.smooth(duration: 0.5)) { drawn = true }
            }
        }
        .accessibilityHidden(true)
    }
}

nonisolated struct CheckShape: Shape {
    func path(in rect: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: rect.minX, y: rect.midY))
        p.addLine(to: CGPoint(x: rect.minX + rect.width * 0.36, y: rect.maxY))
        p.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        return p
    }
}
