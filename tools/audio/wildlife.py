"""Cut and level the field recordings in assets/audio/credits.txt.
Pass a source directory containing crow.ogg, sheep.flac, cow.mp3, pig.webm.
Requires the same environment as engines.py. No synthesis or network access.
"""
from pathlib import Path
import sys
import json
import subprocess
import imageio_ffmpeg
import numpy as np
from scipy import signal

ff = imageio_ffmpeg.get_ffmpeg_exe()
root = Path(sys.argv[1])
dst = Path(__file__).resolve().parents[2] / 'assets/audio'
rate = 32000
clips = [
    ('crow', 'crow.ogg', 420, 10020, [(.818, 1.596), (1.81, 2.583), (2.81, 3.61)]),
    ('bleat', 'sheep.flac', 105, 9720, [(0, .872)]),
    ('low', 'cow.mp3', 65, 5900, [(.864, 2.234), (3.132, 5.084)]),
    # The farm recording has bystanders and a vehicle. Keep only the
    # isolated grunts. A short cosine taper closes before the next voice.
    ('oink', 'pig.webm', 104, 7988, [(0, .315), (3.122, 3.347), (5.412, 5.832)])
]
cue = {}
pieces = [np.zeros(2048), .58*np.sin(2*np.pi*1987*np.arange(768)/rate)*np.hanning(768), np.zeros(3328)]
for family, source, hp, lp, takes in clips:
    data = subprocess.check_output([ff, '-v', 'error', '-i', str(root/source), '-vn',
                                    '-f', 'f32le', '-ar', str(rate), '-ac', '1', 'pipe:1'])
    x = np.frombuffer(data, dtype='<f4').astype(float)
    x = signal.sosfiltfilt(signal.butter(3, [hp, lp], 'bandpass', fs=rate, output='sos'), x)
    for start, end in takes:
        sound = x[round(start*rate):round(end*rate)].copy()
        assert len(sound) >= (end-start)*rate-2
        sound *= signal.windows.tukey(len(sound), .21 if family != 'oink' else .28)
        level = np.sqrt(np.mean(sound**2))
        sound *= min(.89/np.max(abs(sound)), .132/level)
        pieces.append(np.zeros(2048))
        cue.setdefault(family, []).append(['wildlife', sum(map(len, pieces)), len(sound)])
        pieces.append(sound)
raw = np.concatenate(pieces+[np.zeros(3072)])
subprocess.run([ff, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(rate),
                '-ac', '1', '-i', 'pipe:0', '-map_metadata', '-1', '-c:a', 'libmp3lame',
                '-q:a', '2', str(dst/'wildlife.mp3')], input=raw.astype('<f4').tobytes(), check=True)
(dst/'wildlife.json').write_text(json.dumps(cue, separators=(',', ':'))+'\n', encoding='utf-8')
print(len(raw)/rate, 'seconds', (dst/'wildlife.mp3').stat().st_size, 'bytes')
