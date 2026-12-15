"""Encode the optional listening tour and check the final stereo signal."""
from pathlib import Path
import argparse
import subprocess

import imageio_ffmpeg
import numpy as np
import pyloudnorm as loudness
import scipy.signal as dsp
import soundfile as sf


def measure(path):
    audio, rate = sf.read(path, always_2d=True)
    if audio.shape != (rate * 36, 2) or not np.isfinite(audio).all():
        raise ValueError(f'Incomplete or invalid render in {path}')
    if np.array_equal(audio[:, 0], audio[:, 1]):
        raise ValueError('No stereo information')
    level = loudness.Meter(rate).integrated_loudness(audio)
    peak = 20 * np.log10(np.max(np.abs(dsp.resample_poly(audio, 4, 1, axis=0))))
    print(f'{path.name}  {level:.1f} LUFS integrated  {peak:.1f} dBTP estimated')
    if peak > -1:
        raise ValueError('Less than 1 dB of headroom')


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('wav', type=Path)
parser.add_argument('mp3', type=Path)
parser.add_argument('--cars',action='store_true')
args = parser.parse_args()
if args.mp3.suffix.lower() != '.mp3':
    parser.error('Output must be an MP3 file')
measure(args.wav)
subprocess.run([
    imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-y', '-i', str(args.wav),
    '-codec:a', 'libmp3lame', '-b:a', '192k',
    '-metadata', 'title=Elsewhere 3D - '+('Road Test' if args.cars else 'Audio Tour'), '-metadata', 'artist=Elsewhere 3D',
    '-metadata', 'comment=Scripted tour rendered by the game audio engine. This is a listening demo.',
    str(args.mp3),
], check=True)
measure(args.mp3)
