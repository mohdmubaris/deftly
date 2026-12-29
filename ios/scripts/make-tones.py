#!/usr/bin/env python3
"""Generates Snapdeft's notification tones (original sine chimes, no third-party audio).

Writes 16-bit mono 44.1 kHz linear-PCM CAF files to Snapdeft/Resources/Sounds/.
Run from ios/:  python3 scripts/make-tones.py
"""
import math
import os
import struct

RATE = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "Snapdeft", "Resources", "Sounds")


def tone(freqs, length, decay=6.0, harmonics=(1.0, 0.3, 0.12), start=0.0):
    """A plucked/bell-like note: summed harmonics with exponential decay."""
    n = int(length * RATE)
    out = [0.0] * n
    for f in freqs:
        for i in range(n):
            t = i / RATE
            env = math.exp(-decay * t) * min(1.0, t * 400)  # 2.5 ms attack
            s = sum(a * math.sin(2 * math.pi * f * (k + 1) * t) for k, a in enumerate(harmonics))
            out[i] += s * env
    return start, out


def mix(parts, total):
    n = int(total * RATE)
    buf = [0.0] * n
    for start, samples in parts:
        off = int(start * RATE)
        for i, s in enumerate(samples):
            if off + i < n:
                buf[off + i] += s
    peak = max(1e-9, max(abs(x) for x in buf))
    return [x / peak * 0.8 for x in buf]


def write_caf(path, samples):
    data = b"".join(struct.pack(">h", int(max(-1, min(1, s)) * 32767)) for s in samples)
    desc = struct.pack(">dIIIIII", float(RATE), int.from_bytes(b"lpcm", "big"), 0, 2, 1, 1, 16)
    with open(path, "wb") as f:
        f.write(b"caff" + struct.pack(">HH", 1, 0))
        f.write(b"desc" + struct.pack(">q", len(desc)) + desc)
        f.write(b"data" + struct.pack(">q", len(data) + 4) + struct.pack(">I", 0) + data)


def note(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


TONES = {
    "chime": mix([tone([note(76)], 1.2, 4, start=0), tone([note(83)], 1.2, 4)], 1.2),
    "bell": mix([tone([note(79), note(91) * 1.01], 1.6, 3, (1.0, 0.5, 0.25))], 1.6),
    "pop": mix([tone([note(84)], 0.25, 25, (1.0,))], 0.3),
    "rise": mix([(0.0, tone([note(72)], 0.5, 6)[1]), (0.15, tone([note(76)], 0.5, 6)[1]), (0.3, tone([note(79)], 0.8, 5)[1])], 1.1),
    "ping": mix([tone([note(88)], 0.8, 8, (1.0, 0.1))], 0.8),
    "marimba": mix([(0.0, tone([note(67)], 0.4, 12, (1.0, 0.0, 0.4))[1]), (0.18, tone([note(74)], 0.6, 10, (1.0, 0.0, 0.4))[1])], 0.9),
    "soft": mix([tone([note(64), note(71)], 1.4, 3, (1.0,))], 1.4),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name, samples in TONES.items():
        write_caf(os.path.join(OUT, f"{name}.caf"), samples)
        print("wrote", name)
