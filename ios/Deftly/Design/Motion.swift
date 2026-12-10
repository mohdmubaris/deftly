import SwiftUI

// Calm looping animations from BRAND.md. Every loop pauses (and shows a still frame)
// when Reduce Motion is on.

/// Seconds since a fixed reference, for time-driven loops.
private func loopTime(_ date: Date) -> Double { date.timeIntervalSinceReferenceDate }

/// The signature gradient slowly panning (8 s loop) — primary buttons, headline highlights.
struct PanningGradient: View {
    var accent: Color
    var period: Double = 8
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { context in
            let t = reduceMotion ? 0 : loopTime(context.date)
            let phase = (sin(t / period * 2 * .pi) + 1) / 2
            let shift = phase * 0.7 - 0.35
            SignatureGradient.linear(accent,
                                     startPoint: UnitPoint(x: -0.15 + shift, y: 0),
                                     endPoint: UnitPoint(x: 1.15 + shift, y: 1))
        }
    }
}

/// Drifting dark-red / red / light-red aurora blobs (20 s) behind Home.
struct AuroraBackground: View {
    var accent: Color
    var intensity: Double = 1
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 24.0, paused: reduceMotion)) { context in
            let t = reduceMotion ? 0 : loopTime(context.date)
            let w = 2 * Double.pi / 20
            GeometryReader { geo in
                let width = geo.size.width
                let height = geo.size.height
                ZStack {
                    Circle()
                        .fill(SignatureGradient.deep(accent))
                        .frame(width: width * 0.95, height: width * 0.95)
                        .position(x: width * (0.25 + 0.12 * sin(t * w)),
                                  y: height * (0.18 + 0.06 * cos(t * w * 0.8)))
                    Circle()
                        .fill(accent)
                        .frame(width: width * 0.75, height: width * 0.75)
                        .position(x: width * (0.78 + 0.10 * cos(t * w * 1.1)),
                                  y: height * (0.12 + 0.07 * sin(t * w * 0.9)))
                    Circle()
                        .fill(accent.mix(with: .black, by: 0.25))
                        .frame(width: width * 0.6, height: width * 0.6)
                        .position(x: width * (0.55 + 0.16 * sin(t * w * 0.7 + 1.3)),
                                  y: height * (0.32 + 0.05 * cos(t * w * 1.2 + 0.4)))
                }
                .blur(radius: 70)
                .opacity((colorScheme == .dark ? 0.55 : 0.32) * intensity)
            }
        }
        .drawingGroup()
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// A conic gradient ring rotating around a card (14 s).
struct RotatingGradientRing: View {
    var accent: Color
    var cornerRadius: CGFloat = Radius.card
    var lineWidth: CGFloat = 2
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { context in
            let t = reduceMotion ? 0 : loopTime(context.date)
            let angle = Angle.degrees((t.truncatingRemainder(dividingBy: 14)) / 14 * 360)
            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                .strokeBorder(SignatureGradient.angular(accent, angle: angle), lineWidth: lineWidth)
        }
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

/// Slow "breathing" scale + glow (record button, main CTA).
struct BreathingModifier: ViewModifier {
    var color: Color
    var active: Bool = true
    var period: Double = 2.4
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion || !active)) { context in
            let t = (reduceMotion || !active) ? 0 : loopTime(context.date)
            let p = (sin(t / period * 2 * .pi) + 1) / 2
            content
                .scaleEffect(1 + 0.04 * p)
                .shadow(color: color.opacity(active ? 0.25 + 0.3 * p : 0.15), radius: 10 + 14 * p)
        }
    }
}

extension View {
    func breathing(color: Color, active: Bool = true) -> some View {
        modifier(BreathingModifier(color: color, active: active))
    }

    /// Soft accent-tinted shadow (never pure black).
    func tintedShadow(_ color: Color, opacity: Double = 0.14, radius: CGFloat = 16, y: CGFloat = 6) -> some View {
        shadow(color: color.opacity(opacity), radius: radius, x: 0, y: y)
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

/// The Deftly loader (logo v2): the sparkles twinkle (0.82↔1.0) while a 270° arc painted with
/// the red → dark-red gradient orbits the D.
struct LensLoader: View {
    var accent: Color
    var size: CGFloat = 56
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { context in
            let t = reduceMotion ? 0 : loopTime(context.date)
            let pulse = 0.82 + 0.18 * ((sin(t / 1.2 * 2 * .pi) + 1) / 2)
            let rotation = Angle.degrees((t.truncatingRemainder(dividingBy: 1.4)) / 1.4 * 360)
            ZStack {
                Circle()
                    .trim(from: 0, to: 0.75)
                    .stroke(SignatureGradient.angular(accent), style: StrokeStyle(lineWidth: size * 0.07, lineCap: .round))
                    .rotationEffect(rotation)
                DeftlyMark(color: accent, sparkleScale: pulse)
                    .frame(width: size * 0.62, height: size * 0.62)
            }
            .frame(width: size, height: size)
        }
        .accessibilityElement()
        .accessibilityLabel(Text("Loading"))
    }
}

/// Gentle float loop (tool-card emoji, promo emoji).
struct FloatingModifier: ViewModifier {
    var amplitude: CGFloat = 4
    var period: Double = 4
    var phase: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { context in
            let t = reduceMotion ? 0 : loopTime(context.date)
            let y = sin(t / period * 2 * .pi + phase) * amplitude
            content
                .offset(y: y)
                .rotationEffect(.degrees(sin(t / period * 2 * .pi + phase) * 2))
        }
    }
}

extension View {
    func floating(amplitude: CGFloat = 4, period: Double = 4, phase: Double = 0) -> some View {
        modifier(FloatingModifier(amplitude: amplitude, period: period, phase: phase))
    }
}

/// Playful wiggle loop (alternate promo emoji): small rotation + scale pulse.
struct WiggleModifier: ViewModifier {
    var period: Double = 2.6
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { context in
            let t = reduceMotion ? 0 : loopTime(context.date)
            let p = (t.truncatingRemainder(dividingBy: period)) / period
            // Wiggle during the first 30 % of each period, rest otherwise.
            let wiggle = p < 0.3 ? sin(p / 0.3 * 4 * .pi) * 7 * (1 - p / 0.3) : 0
            content
                .rotationEffect(.degrees(wiggle))
                .scaleEffect(1 + (p < 0.3 ? 0.04 * sin(p / 0.3 * .pi) : 0))
        }
    }
}

extension View {
    func wiggling(period: Double = 2.6) -> some View { modifier(WiggleModifier(period: period)) }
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
