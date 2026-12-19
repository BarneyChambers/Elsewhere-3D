"""Bake the CC0 warning takes listed in assets/audio/credits.txt.

Pass the directory of the three published MP3s. As with engines.py, use
NumPy and imageio-ffmpeg. No download or audio tools are needed for play.
"""
from pathlib import Path
import hashlib
import json
import subprocess
import sys

import imageio_ffmpeg
import numpy as np


ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
root = Path(sys.argv[1])
dst = Path(__file__).resolve().parents[2] / 'assets/audio'
rate = 32000
files = {
    '331908_4316284-hq.mp3': ('d8e2bd338cc430ae7d588874bd80fe2e9a4f8341128518d6cf5057754c13b04b', [
        ('goAway', .24, 1.14), ('goAway', 3.08, 4.28), ('goAway', 20.08, 21.16)
    ]),
    '331909_4316284-hq.mp3': ('1ca1c14f1ada96b36d93239117ed452b0a2bb3223d82feb872d81a634d87c1a6', [
        ('getOut', .16, 1.18), ('getOut', 21.78, 22.82), ('getOut', 25.18, 26.34),
        ('goGetOut', 7.52, 9.34)
    ]),
    '814225_16297603-hq.mp3': ('1b8b3da0e20162b4a6880c4577dc74f5b5cec0d23c3988dbce2b6ed5245572e4', [
        ('hitEm', .038, .821)
    ])
}

# Same timing reference as the action bank, including encoder guard bands.
parts = [np.zeros(2048), .58*np.sin(2*np.pi*1987*np.arange(768)/rate)*np.hanning(768), np.zeros(3328)]
cues = {}
for filename, (expected, takes) in files.items():
    path = root / filename
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f'Unexpected recording for {filename}')
    pcm = subprocess.check_output([ffmpeg, '-v', 'error', '-i', str(path), '-vn',
                                   '-af', 'highpass=f=115,lowpass=f=11400',
                                   '-f', 'f32le', '-ar', str(rate), '-ac', '1', 'pipe:1'])
    samples = np.frombuffer(pcm, dtype='<f4').astype(float)
    for family, start, stop in takes:
        clip = samples[round(start*rate):round(stop*rate)].copy()
        assert len(clip) >= (stop-start)*rate-2
        # Keep the first consonant, roll off the room tail. Moderate the
        # loudest syllables before spatialisation at the actual entrance.
        clip[:480] *= np.hanning(960)[:480]
        clip[-1232:] *= np.hanning(2464)[-1232:]
        clip = .93*np.tanh(clip * (.19 / np.sqrt(np.mean(clip**2))))
        parts.append(np.zeros(2048))
        cues.setdefault(family, []).append(['calls', sum(map(len, parts)), len(clip)])
        parts.append(clip)

raw = np.concatenate(parts + [np.zeros(3072)])
subprocess.run([ffmpeg, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate), '-ac', '1',
                '-i', 'pipe:0', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '2',
                str(dst/'calls.mp3')], input=raw.astype('<f4').tobytes(), check=True)
(dst/'calls.json').write_text(json.dumps(cues, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
