#!/usr/bin/env python3
"""Spectral-flux onset times for the reference audio track.

WP08 compares these against the synthesized SFX schedule.

    python tools/analysis/onsets.py VIDEO_OR_WAV.mp4
    python tools/analysis/onsets.py VIDEO.mp4 --out onsets.json --hz 3500:12000

Prints JSON: {"sr": 48000, "duration": 77.78, "onsets": [1.82, 2.01, ...]}
Times are seconds from the start of the media. A band-limited spectral flux
(default 3.5–12 kHz) picks the bright SFX (cash register, upgrade chimes,
blade whir) out of the guitar bed. Peaks closer than --min-gap seconds are
collapsed to the stronger one.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import wave

import numpy as np


def load_wav(path: str) -> tuple[np.ndarray, int]:
    if path.lower().endswith(".wav"):
        with wave.open(path, "rb") as wf:
            sr = wf.getframerate()
            nch = wf.getnchannels()
            raw = wf.readframes(wf.getnframes())
        audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32)
        if nch > 1:
            audio = audio.reshape(-1, nch).mean(axis=1)
        return audio / 32768.0, sr
    # Decode anything ffmpeg can read.
    cmd = [
        "ffmpeg", "-v", "error", "-i", path,
        "-ac", "1", "-ar", "48000", "-f", "s16le", "-",
    ]
    raw = subprocess.check_output(cmd)
    audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    return audio, 48000


def onsets(audio: np.ndarray, sr: int, fmin: float, fmax: float,
           hop_s: float = 0.010, min_gap: float = 0.08,
           percentile: float = 92.0) -> list[float]:
    hop = max(1, int(sr * hop_s))
    nfft = 2048
    if len(audio) < nfft + hop:
        return []
    window = np.hanning(nfft).astype(np.float32)
    freqs = np.fft.rfftfreq(nfft, 1.0 / sr)
    band = (freqs >= fmin) & (freqs <= fmax)
    mags = []
    for i in range(0, len(audio) - nfft, hop):
        spec = np.abs(np.fft.rfft(audio[i:i + nfft] * window))
        mags.append(spec[band])
    mags = np.asarray(mags, dtype=np.float32)
    flux = np.maximum(0.0, np.diff(mags, axis=0)).sum(axis=1)
    # Mild smoothing so a single noisy bin does not become an onset.
    kernel = np.array([0.25, 0.5, 0.25], dtype=np.float32)
    smooth = np.convolve(flux, kernel, mode="same")
    thresh = float(np.percentile(smooth, percentile))
    times = []
    last = -1e9
    for i in range(1, len(smooth) - 1):
        if smooth[i] < thresh:
            continue
        if smooth[i] < smooth[i - 1] or smooth[i] < smooth[i + 1]:
            continue
        t = (i + 1) * hop / sr
        if t - last < min_gap:
            if times and smooth[i] > smooth[int(last * sr / hop) - 1]:
                times[-1] = round(t, 3)
                last = t
            continue
        times.append(round(t, 3))
        last = t
    return times


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("media", help="video or wav")
    ap.add_argument("--out", help="also write this JSON file")
    ap.add_argument("--hz", default="3500:12000", help="band fmin:fmax in Hz")
    ap.add_argument("--min-gap", type=float, default=0.08)
    ap.add_argument("--percentile", type=float, default=92.0)
    args = ap.parse_args()
    fmin, fmax = (float(x) for x in args.hz.split(":"))
    audio, sr = load_wav(args.media)
    times = onsets(audio, sr, fmin, fmax, min_gap=args.min_gap, percentile=args.percentile)
    payload = {
        "sr": sr,
        "duration": round(len(audio) / sr, 3),
        "bandHz": [fmin, fmax],
        "onsets": times,
    }
    text = json.dumps(payload)
    print(text)
    if args.out:
        with open(args.out, "w") as f:
            json.dump(payload, f, indent=2)
            f.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
