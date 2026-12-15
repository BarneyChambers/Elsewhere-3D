"""Small offline scoring desk used only for Elsewhere 3D's cassette recordings.

Levels are relative to a 60 ms window at the strongest part of a take.
Pitch is measured in semitones above MIDI 0. Song positions are in beats.
"""
from __future__ import annotations

from functools import lru_cache
import json
from pathlib import Path
import math
import subprocess

import imageio_ffmpeg
import numpy as np
import scipy.signal as dsp
import soundfile as sf

RATE = 32000
HERE = Path(__file__).resolve().parent
TWO_PI = math.tau
instruments = json.loads((HERE / 'instruments.json').read_text())['samples']
pitched = {k for k in instruments if max(map(int, instruments[k])) > 12}
# Source collections differ by an octave in a few banks. Avoid takes
# with unstable tuning in the first 200 ms of a pizzicato attack.
octaves = {'keys': -12, 'harp': -12, 'solo': -12}
skip = {'harp': [50], 'steel': [50, 54, 57], 'bass': [28], 'pluck': [79, 83]}
wind = {'reed', 'sax', 'clarinet', 'brass', 'mute', 'horn', 'flute', 'recorder'}
bows = {'solo', 'violin', 'cello'}


def eq(x, frequency, kind='lowpass', order=2):
    return dsp.sosfilt(dsp.butter(order, frequency, fs=RATE, btype=kind, output='sos'), x, axis=0)


def reference(x):
    return (.00000001+np.max((np.pad(x**2, (0, -len(x) % 1920))).reshape(-1, 1920).mean(axis=1)))**.5


def hz(note):
    return 440*2**((note-69)/12)


def seconds(t):
    return int(round(t*RATE))


@lru_cache(maxsize=72)
def take(folder, voice, key):
    sha = instruments[voice][str(key)][2]
    data, fs = sf.read(folder/(sha+'.wav'), frames=48000*9, always_2d=True)
    data = data.mean(axis=1)
    common = math.gcd(RATE, fs)
    if RATE != fs:
        data = dsp.resample_poly(data, RATE//common, fs//common)
    h = 31 if voice in ['bass', 'kick', 'keys', 'piano', 'box'] else 76
    data = eq(data, h, 'highpass')
    p = np.argmax(abs(data) > np.max(abs(data))*.058)
    data = data[max(0, p-seconds(.009)):]
    ramp = min(len(data), seconds(.007 if voice in wind | bows else .002))
    data[:ramp] *= np.linspace(0, 1, ramp)
    if voice == 'bass':
        data = eq(data, 1120)
    if voice in ['hat', 'ride', 'shake', 'open', 'clang']:
        data = eq(data, 1050, 'highpass')
    if voice in ['steel', 'mute', 'reed']:
        data = eq(data, 4550)
    return (data/reference(data)).astype(np.float32)


def oscillator(voice, midi, length, portamento):
    t = np.arange(seconds(length))/RATE
    phase = TWO_PI*hz(midi)*(t-portamento*.0018*(1-np.exp(-t/.044)))
    if voice == 'round':
        x = (np.sin(phase)+.38*np.sin(phase*2+.17)+.15*np.sin(phase*3+.17)+.09*np.sin(phase*4))
        x = np.tanh(x*1.28)*np.exp(-t*.91)
        x += .19*np.exp(-45*t)*np.sin(7*phase)
        x *= 1-np.exp(-t*640)
    elif voice == 'thump':
        x = np.sin(TWO_PI*(49*t+4.95*(1-np.exp(-t/.024))))*np.exp(-t*11.3)
        x += .39*np.sin(TWO_PI*1250*t)*np.exp(-t*390)
    else:
        x = 0
        # Smooth band-limited chorused sawtooth. Extra voices avoid
        # aliasing high notes on the 32 kHz portable encode.
        for k in range(1, min(12, math.floor(13100/hz(midi)))):
            s = np.sin(k*phase)+.59*np.sin(k*phase*1.0037+.786*k)+.31*np.sin(k*phase*.994)
            x += s/k**(1.82 if voice == 'cloud' else 1.25)
        x = np.tanh(x*.81)
        x *= (1-np.exp(-t*(6.3 if voice == 'cloud' else 138)))*np.exp(-t*(.66 if voice == 'pulse' else .19))
    return x/reference(x)


def transient(x, level):
    # Smooth out attack differences on the percussion bus without losing
    # the low end or flattening the natural slurs on reeds and brass.
    power = np.max(x*x, axis=1)
    n = 640
    env = np.sqrt(np.pad(power, (0, -len(x) % n)).reshape(-1, n).mean(axis=1))
    target = np.minimum(1, (level/np.maximum(.0001, env))**.54)
    for i in range(len(target)-2, -1, -1):
        target[i] = min(target[i], target[i+1]+.088)
    for i in range(1, len(target)):
        target[i] = min(target[i], target[i-1]+.061)
    return x*np.interp(np.arange(len(x)), n*(np.arange(len(target))+.5), target)[:, None]


class Studio:
    def __init__(self, folder, track, tempo, bars, meter=4, room=1.4, slap=0, swing=0):
        self.track, self.tempo, self.folder = track, tempo, folder
        self.beat, self.meter = 60/tempo, meter
        self.room, self.slap, self.swing = room, slap, swing
        self.seconds = round(self.beat*meter*bars+3, 3)
        self.rng = np.random.default_rng(74033+37*int(track))
        self.dry = np.zeros((seconds(self.seconds), 2), dtype=np.float32)
        self.drums = np.zeros_like(self.dry)
        self.wet = np.zeros_like(self.dry)
        self.echo = np.zeros_like(self.dry)
        self.count = {}

    def note(self, voice, when, midi, beats, vol, pan=0, space=.22, echo=0, bend=0, transpose=0):
        if midi is None or vol <= 0:
            return
        volume = vol*self.rng.uniform(.925, 1.042)
        start = .212 + (when+self.swing*math.sin(math.pi*when)**2)*self.beat
        lead = .042 if voice in wind else .068 if voice in bows else .008
        start += self.rng.normal(0, .0068)-lead
        release = .183 if voice in bows else .081 if voice in wind else .101
        if voice in {'pulse', 'round', 'thump'}:
            release = .043
        length = max(beats*self.beat+release, .058)
        percussive = voice in instruments and voice not in pitched or voice == 'thump'
        if voice in instruments:
            if percussive:
                key = self.count.get(voice, 0) % len(instruments[voice])
                self.count[voice] = key+1
                detune = transpose+self.rng.normal(0, .114)
                release = min(length*.53, .18)
            else:
                offset = octaves.get(voice, 0)
                pool = [int(k) for k in instruments[voice] if int(k) not in skip.get(voice, [])]
                key = min(pool, key=lambda k: abs(k+offset-midi))
                detune = midi-key-offset+transpose+self.rng.normal(0, .024)
            data = take(self.folder, voice, key)
            pitch = 2**(detune/12)
            n = min(seconds(length), int(len(data)/pitch))
            sample = np.arange(n)*pitch
            if bend:
                sample -= RATE*.00287*bend*(1-np.exp(-sample/(.052*RATE)))
            x = np.interp(sample, np.arange(min(len(data), math.ceil(sample[-1])+2)),
                          data[:math.ceil(sample[-1])+2])
        else:
            x = oscillator(voice, midi+transpose, length, bend)
        k = min(seconds(release), int(len(x)*.687))
        if k:
            x[-k:] *= .5+.5*np.cos(np.linspace(0, np.pi, k))
        x *= volume
        left = seconds(start)
        end = min(len(self.dry), left+len(x))
        if left < 0 or left >= end:
            return
        pos = slice(left, end)
        ang = (1+pan)*np.pi/4
        stereo = (x[:end-left, None]*np.array([np.cos(ang), np.sin(ang)])).astype(np.float32)
        (self.drums if percussive else self.dry)[pos] += stereo
        if space:
            self.wet[pos] += space*stereo
        if echo:
            self.echo[pos] += echo*stereo

    def chord(self, voice, when, notes, beats, vol, pan=0, space=.21, roll=.012, echo=0):
        mid = (len(notes)-1)/2
        for k, note in enumerate(notes):
            spread = (k-mid)*.042
            self.note(voice, when+k*roll, note, beats, vol, pan+spread, space, echo)

    def melody(self, voice, when, line, gain, pan=.12, space=.36, echo=0, transpose=0):
        # Each token gives the written pitch and duration in eighths.
        # A dash is a rest. A dot after the pitch gives a short accent.
        beat = when
        for token in line.split():
            p, _, span = token.partition(':')
            dur = float(span or 1)*.5
            if p != '-':
                short = p.endswith('.')
                scoop = p.endswith('~')
                accented = p.endswith('!')
                height = int(p.strip('.~!'))+transpose
                gate = .48 if short else .947 if dur >= .8 else .838
                dynamic = 1.196 if accented else 1 if dur >= 1 or beat % 2 == 0 else .912
                self.note(voice, beat, height, dur*gate, gain*dynamic, pan, space, echo, int(scoop))
            beat += dur
        return beat

    def hit(self, voice, when, gain, length=.44, pan=0, pitch=0, fx=.14):
        self.note(voice, when, 40, length/self.beat, gain, pan, fx, transpose=pitch)

    def render(self):
        x = self.dry + transient(self.drums, .671)
        if self.slap:
            for k in range(1, 5):
                i = seconds(self.slap*self.beat*k)
                x[i:] += self.echo[:-i, ::-1 if k % 2 else 1]*.58**(k-1)
        # Independent diffuse tails with a few early reflections.
        for ch in range(2):
            length = seconds(self.room)
            raw = self.rng.normal(size=length)*np.exp(-np.arange(length)*5.07/length)
            raw[:seconds(.021)] = 0
            raw = eq(eq(raw, 226, 'highpass'), 6150)
            ir = raw/np.linalg.norm(raw)
            for t, v in [(.014, .26), (.029, .18), (.042, -.205), (.066, .152), (.093, -.104)]:
                ir[seconds(t+.0027*ch)] += v
            send = self.wet[:, ch]+.37*self.wet[:, 1-ch]
            x[:, ch] += dsp.fftconvolve(send, ir, mode='full')[:len(x)]
        x = eq(eq(x, 30, 'highpass'), 13350)
        # A tiny amount of shared slow pitch wander and tape saturation.
        t = np.arange(len(x))/RATE
        wow = t+.00024*np.sin(t*5.077)+.000026*np.sin(t*35.61)
        x = np.stack([np.interp(wow, t, col) for col in x.T], axis=1)
        x = transient(x, 1.07*np.sqrt(np.mean(x**2)))
        x *= .189/np.sqrt(np.mean(x**2))
        x = np.tanh(x*1.052)
        x[-seconds(2):] *= np.linspace(1., 0., seconds(2))[:, None]**1.35
        return x*(.899/abs(x).max())

    def write(self, folder):
        audio = self.render()
        folder.mkdir(exist_ok=True, parents=True)
        dst = folder/(self.track+'.mp3')
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-y', '-f', 'f32le',
                        '-ar', str(RATE), '-ac', '2', '-i', 'pipe:0', '-map_metadata', '-1',
                        '-c:a', 'libmp3lame', '-b:a', '96k', '-cutoff', '13900', str(dst)],
                       input=audio.astype('<f4').tobytes(), check=True)
        print(self.track, round(len(audio)/RATE, 2), 's', round(20*np.log10(np.mean(audio**2)**.5), 2),
              'dBFS', dst.stat().st_size, flush=True)
