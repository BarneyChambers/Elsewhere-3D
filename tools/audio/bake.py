"""Offline sound editor. The game ships the two finished banks, no Python runtime.

Input is a directory of the original CC0 recordings listed in sources.json.
Output is mono MP3 with guard spaces and an index in samples.
The browser can play the result without a network connection.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess

import imageio_ffmpeg
import numpy as np
import scipy.signal as dsp
import soundfile as sf

HZ = 32_000
rng = np.random.default_rng(77103)
ROOT = Path(__file__).resolve().parent
manifest = json.loads((ROOT / 'sources.json').read_text(encoding='utf-8'))
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('source', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()
args.output.mkdir(exist_ok=True, parents=True)
files = {}
for origin in manifest:
    for item in origin['files']:
        path = args.source / item['path']
        if hashlib.sha256(path.read_bytes()).hexdigest() != item['sha256']:
            raise ValueError(f'Unexpected input {path}')
        files[item['id']] = path


def n(seconds):
    return int(round(HZ * seconds))


def time(seconds):
    return np.arange(n(seconds), dtype=np.float64) / HZ


def db(level):
    return 10 ** (level / 20)


def pin(x):
    return x / max(.000001, np.max(np.abs(x)))


def rms(x):
    return np.sqrt(np.mean(x*x))


def loud(x):
    # Give transients a little more room before the final ceiling.
    x = pin(x)
    return x / max(.15, np.sqrt(rms(x)))


def fade(x, attack=.001, release=.024):
    x = x.copy()
    a, b = min(len(x), n(attack)), min(len(x), n(release))
    if a:
        x[:a] *= np.linspace(0, 1, a, endpoint=False)
    if b:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def band(x, hp=30, lp=14600, order=2):
    if hp:
        x = dsp.sosfilt(dsp.butter(order, hp, 'highpass', fs=HZ, output='sos'), x)
    if lp:
        x = dsp.sosfilt(dsp.butter(order, lp, 'lowpass', fs=HZ, output='sos'), x)
    return x


def rate(x, factor):
    if factor == 1:
        return x
    return dsp.resample(x, round(len(x) / factor))


def take(pack, index=0, start=0, length=None, pitch=1, hp=47, lp=14000, trim=True, side=None):
    with sf.SoundFile(files[f'{pack}.{index}']) as f:
        f.seek(n(start) if f.samplerate == HZ else round(start * f.samplerate))
        raw = f.read(round(length * f.samplerate) if length else -1, always_2d=True)
        x = raw[:, side] if side is not None else raw.mean(axis=1)
        x = dsp.resample(x, round(len(x) * HZ / f.samplerate / pitch))
    x = band(x, hp, lp)
    if trim:
        hits = np.flatnonzero(np.abs(pin(x)) > .049)
        x = x[max(0, hits[0] - n(.004)):hits[-1]+n(.055)]
    return fade(x, .0004, .015)


def mix(*layers):
    # Each layer is a tuple of samples, relative dB and timeline offset.
    result = np.zeros(max(len(x)+n(at) for x, level, at in layers))
    for x, level, at in layers:
        result[n(at):n(at)+len(x)] += loud(x)*db(level)
    return result


def noise(duration, hp, lp):
    return band(rng.normal(0, 1, n(duration)), hp, lp)


def wash(duration, hp, lp, attack=.012, decay=.055):
    t = time(duration)
    return fade(noise(duration, hp, lp) * np.exp(-t/decay), attack)


def bump(hz=109, end=48, length=.174, fall=.033, bend=.026):
    t = time(length)
    phase = end*t + (hz-end)*bend*(1-np.exp(-t/bend))
    x = np.sin(2*np.pi*phase) + .21*np.sin(2*np.pi*phase*2.06)
    return fade(x*np.exp(-t/fall), .0028, .021)


def circular(x, join=.076):
    # Fold the intro over the end with an equal-power crossfade.
    count = n(join)
    if not 8 < count < len(x) // 2:
        raise ValueError(f'loop {len(x)/HZ}, join {join}')
    ramp = np.linspace(0, np.pi/2, count)
    tail = x[-count:]*np.cos(ramp)+x[:count]*np.sin(ramp)
    return np.concatenate([x[count:-count], tail])


def reflected(x, amount=-15, rt=.34, lead=.02):
    t = time(rt)
    ir = noise(rt, 110, 3700) * np.exp(-6*t/rt)
    ir /= np.sqrt(np.sum(ir*ir))
    wet = dsp.fftconvolve(x, ir)
    return mix((x, 0, 0), (wet, amount, lead))


def soften(x, amount=.7):
    return np.tanh(amount * pin(x))


banks = {'action': [], 'place': []}
regions = {}
key = 'action'


def put(name, x, loop=False, gain=0):
    # Standardise perceptual level against the loudest 75 ms of the cue.
    # A mild soft knee shortens exceptional peaks. No hard clipping.
    size = min(len(x), n(.075))
    energy = np.cumsum(np.r_[0., x*x])
    rms_peak = np.sqrt(np.max(energy[size:]-energy[:-size])/size)
    x = x * (.232 * db(gain) / max(rms_peak, 1e-8))
    x = .87*np.tanh(x/.87)
    if not loop:
        x = fade(x, .00045, .018)
    if np.any(~np.isfinite(x)) or np.count_nonzero(x)==0:
        raise ValueError(name)
    banks[key].append((name, x, loop))


# Small pieces of cloth and leather thread through the entire mix.
# The player hears the same satchel hardware when handling and walking.
for i in range(4):
    put('cloth', mix((take(5, 12+i%2, pitch=1.17+i*.073, lp=3100), -11, 0),
        (take(36, 0, [3.75, 6.54, 13.68, 16.61][i], .235, hp=610), -2, .014)))
    put('gear', mix((take(5, 15+i%2, pitch=.91+i*.05), 0, .01),
        (take(17, 4+i, hp=185), -4, 0)))
for i in (0, 1):
    put('unzip', mix((take(27, 0, i*.27, .475, 1.3-i*.2, hp=155), 0, .026),
        (take(5, i, hp=370), -6, 0), (take(5, 42+i), -3, .24)))
    put('paper', mix((take(5, 3+i, pitch=.97), 0, 0),
        (take(5, 7+i, pitch=.88), -5, .092)))
    put('take', mix((take(5, 42+i), 0, .015), (take(5, i, hp=450), -9, .038),
        (bump(243, 112, .098), -9, 0)))
    put('drop', mix((take(5, 29, pitch=.91+.08*i), 0, 0), (take(5, 15+i), -5, .035),
        (bump(185, 50), -6, .008)))
    put('buckle', mix((take(5, 46+i, hp=150), 0, 0),
        (take(20, 1+i), -4, .031)))
    put('switch', take(18, 86+2*i, pitch=.74))
    put('ui', mix((take(18, 6+i, pitch=.77, lp=8100), 0, 0),
        (take(20, 8, pitch=1.08, hp=530), -9, .014)))
    put('back', mix((take(18, 5+i, pitch=.59), 0, .018),
        (take(5, 7+i, pitch=1.1), -5, 0)))
put('deny', mix((take(20, 8, pitch=.74), 0, 0), (take(20, 8, pitch=.62), -4, .074)))
put('stow', mix((take(5, 42), 0, 0), (take(5, 29, pitch=1.09), -1, .085)))
put('shutter', mix((take(20, 4, pitch=1.48), 0, 0), (take(20, 8), -5, .084)))

# Contacts are selected by the game at the foot-plant, not by a repeating clock.
# Each surface has a sole, a material-specific transient and a heel-off sound.
for i in range(6):
    stone = take(15, 6+i, hp=120, lp=7150)
    heel = take(5, 30+i, pitch=.88+i*.023, hp=77, lp=4000)
    soil = take(17, 4+i%4, pitch=.925, hp=97, lp=3700)
    body = bump(137+8*(i%3), 58+i, .15, .037)
    dust = take(15, i, hp=420, lp=7800, pitch=.89)
    wood = take(23, 0, [.11,.60,1.13,1.62,2.15,2.65][i], .36, 1.39, hp=42, lp=530)
    put('pave', mix((heel, 0, 0), (stone, -13, .012+i*.002),
        (body, -5, 0), (dust, -22, .087), (take(1, 78+i, pitch=.79, lp=2880), -9, .004)))
    put('grass', mix((soil, -4, 0), (dust, -9, .008),
        (body, -4, .003), (take(40, 1, i*.163, .236, .98, hp=500, lp=6110), -5, .022)))
    put('floor', mix((wood, -1, 0), (heel, -3, 0), (soil, -10, .042),
        (take(1, 76+i, pitch=.73, lp=4500), -9, .008)))
    put('snow', mix((take(3, i%4, hp=72, lp=6400), -3, .011),
        (take(6, i, pitch=.91, hp=367, lp=9900), -4, 0), (soil, -9, .012)))
    water = take(4, [27, 28, 35, 37, 38, 39][i], length=.34, pitch=1.09, hp=368)
    put('wet', mix((heel, -2, 0), (water, -5, .006), (body, -8, 0),
        (wash(.22, 650, 7200, .038), -8, .02)))
    put('roof', mix((stone, -7, .014), (heel, -1, 0), (body, -6, .002),
        (take(1, 22+i, length=.45, pitch=.93, hp=160, lp=4300), -1, .014)))

for i in range(3):
    put('swim', mix((take(41, i%2, i*.154, .69, .98), -2, .03),
        (take(4, [25, 31, 37][i]), 0, 0), (wash(.59, 193, 2640, .11, .18), -6, .014)))
    put('climb', mix((take(5, 12+i%2), -6, 0), (take(5, 29, pitch=.81+.06*i), -3, .037),
        (take(1, 82+i, pitch=.85, lp=2800), -5, .037), (take(17, i), -6, .118)))

# Hand interaction, doors, repair and everyday survival.
for i in range(2):
    put('open', mix((take(5, 24+i, pitch=1.06), 0, 0),
        (take(5, 17+i, pitch=.83+.12*i), -5, .107)))
    put('close', mix((take(1, 62+i, pitch=.88), -6, 0), (take(5, 20+i), 0, .078),
        (bump(126, 47, .22, .066), -4, .078)))
    put('boards', mix((take(1, 94+i), 0, 0), (take(1, 64+i, pitch=.82), -5, .038),
        (bump(131, 50, .21, .061), -2, .012)))
    put('drink', mix((take(19, 5+i), -5, 0), (take(19, 10+i, length=.54), -7, .209),
        (take(19, 23+i, pitch=.947+i*.08), 0, .389), (take(19, i), -7, 1.015)))
    put('eat', mix((take(8, pitch=.82+.215*i), 0, .04),
        (take(5, 3+i), -7, 0), (take(8, start=.21, length=.26, pitch=.83), -6, .54)))
    put('bandage', mix((take(36, 0, 4.23+i*2.34, .34, hp=426), 0, 0),
        (take(5, 12+i, hp=490), -6, .243), (take(5, 3+i, pitch=.76), -4, .55),
        (take(5, 42+i), -2, .715)))
    put('craft', mix((take(1, 48+2*i, length=.283), -4, 0),
        (take(1, 74+i), -1, .169), (take(1, 75-i, pitch=1.035), -2, .363),
        (take(20, 1+i), -7, .48)))
    put('build', mix((take(1, 68+i), -3, 0), (take(1, 74+i, pitch=.79), -2, .171),
        (take(1, 1+i, pitch=.72), -7, .327), (take(1, 94+i), 0, .56)))

# A mechanical portfolio for the fictional props. Layered stage foley and
# festival sounds keep the three game cues distinct, including in a crowd.
for i in range(3):
    put('draw', mix((take(5, 42+i%2), -2, 0),
        (take(5, 15+i%2, length=.33), -5, .05), (take(5, 46+i%2), -9, .136)))
    put('rack', mix((take(20, 1+i%2, pitch=.93+i*.04), 0, 0),
        (take(20, 8), -9, .01), (take(5, 42+i%2), -6, .069)))
    put('snap', mix((take(5, 46+i%2, pitch=.918+i*.067), -3, 0),
        (take(20, 3, length=.38, pitch=1.2), -4, .052)))
    stage = take(33, [0, 3, 4][i], pitch=.92+.05*i)
    far = take(33, [1, 5, 8][i], pitch=.79, lp=3250)
    field = wash(.193, 589, 10200, .0006, .021)
    put('courier', mix((rate(stage, 1.235), -1, 0), (field, -3, 0), (bump(238, 58, .22, .045, .015), -3, .002),
        (far, -17, .122)))
    put('warden', mix((take(33, [5, 9, 8][i], pitch=.83), 0, 0),
        (stage, -9, .016), (field, -4, 0), (bump(164, 41, .314, .056, .034), -3, 0),
        (far, -14, .197), (band(stage, 100, 1970), -19, .347)))
    put('grouse', mix((rate(stage, .805), -1, 0), (far, -5, .011),
        (wash(.367, 116, 4250, .012, .091), -5, .006), (field, -6, 0),
        (bump(136, 37, .373, .073), -2, 0), (band(far, 95, 2400), -15, .249)))

# Close movement. The body tone covers laptop speakers as well as the low end.
for i in range(4):
    sleeve = mix((take(5, 12+i%2, pitch=1.07+i*.053), -6, 0),
        (take(36, 0, [3.75, 6.54, 13.68, 16.61][i], .258, hp=615), -2, .016))
    air = take(32, 2+i%3, pitch=.774+.059*i)
    slap = take(17, i+4, pitch=1.07, hp=130, lp=6780)
    hard = take(1, 79+i, pitch=.88, hp=97, lp=4870)
    low = bump(202+i*13, 51, .25, .055, .023)
    contact = wash(.169, 343, 4850, .001, .026)
    put('swing', mix((sleeve, -3, 0), (wash(.173, 217, 2120, .069, .06), -1, .01),
        (air, -6, .04)))
    put('strike', mix((slap, 0, 0), (sleeve, -6, .038), (low, -1, 0),
        (hard, -7, .002), (contact, -6, .007)))
    put('heavy', mix((slap, -3, 0), (rate(sleeve, .75), -4, .052),
        (bump(196, 40, .281, .071), -1, .003), (hard, -5, .001),
        (rate(contact, .79), -5, .006), (take(5, 29, pitch=.77), -7, .086)))
    put('guard', mix((slap, -2, 0), (low, -4, .003), (sleeve, -3, .024),
        (hard, -4, .011), (take(5, 15+i%2, length=.22), -8, .043)))
    put('fall', mix((take(5, 29, pitch=.71+.06*i), -3, .067),
        (take(5, 31+i, pitch=.67), -8, .02), (sleeve, -4, 0),
        (take(17, i), -8, .18), (bump(122, 40, .31, .057), -2, .06)))
    put('hit', mix((slap, -3, 0), (low, -4, .006), (take(4, 9+i, pitch=1.22, length=.23), -6, .017),
        (contact, -6, .005)))
    put('shove', mix((sleeve, -2, 0), (slap, -7, .044), (rate(low, .71), -3, .033),
        (take(36, 0, 4.3+i*.19, .31, .83, hp=420), -8, .032)))

# Human voices. Remove the stationary room noise under the tired breathing
# with a gentle spectral floor. Do not pitch-shift all survivors in lockstep.
breath = take(10, hp=328, lp=6830, trim=False)
freqs, frames, Z = dsp.stft(breath, HZ, nperseg=768, noverlap=576)
floor = np.quantile(abs(Z), .11, axis=1)
masked = Z * np.maximum(.13, 1-1.6*floor[:, None]/(abs(Z)+1e-10))
breath = dsp.istft(masked, HZ, nperseg=768, noverlap=576)[1]
for start in (.074,1.221,2.362):
    put('breath', fade(breath[n(start):n(start+.707)], .038, .12))
for i, (start, length) in enumerate([(6.92,.52), (29.81,.58), (38.79,.39)]):
    put('hurt', take(29, 0, start, length, pitch=.925+.03*i, hp=94))
for i, (start, length) in enumerate([(.4,.79), (3.6,.61), (7.23,.94)]):
    put('hurtF', take(16, 0, start, length, pitch=.94+.035*i, hp=117))
for i, (idx, start, length) in enumerate([(11,.176,.64), (9,.02,.64), (13,.276,.56),
                                          (4,.14,.51), (14,.231,.98), (1,.016,.65)]):
    # Two actor performances with different frequency bands and a breathy
    # undertone. The split keeps the warning consonant legible at low volume.
    teeth = take(2, idx, start, length, pitch=.805+.031*i, hp=170, lp=8880)
    throat = take(28, [0, 3, 2, 5, 4, 1][i], pitch=.84+.10*(i%3), hp=68)
    lower = rate(band(teeth, 145, 3700), .755)
    voice = mix((teeth, -2, .005), (lower, -3, .017), (throat, -2, 0),
        (rate(band(throat, 76, 1070), .93), -5, .033))
    put('groan', reflected(soften(voice, 1.86), -18, .32))
    attack = mix((teeth, 0, 0), (lower, -3, .013),
        (throat[:n(.506)], -5, .004), (wash(.294, 188, 1305, .034, .086), -12, 0))
    put('warning', fade(soften(attack[:n(.585)], 1.47), .002, .125))

# A lock, the hinge, the weight of a door, its softer second latch. Nothing
# electronic is used to represent putting a boot down or starting the car.
for i in range(2):
    put('carOpen', mix((take(20, 3, pitch=.83+i*.102), -3, 0),
        (take(1, 12, pitch=.71+i*.05), -6, .072),
        (take(1, 21, length=.454, pitch=.88), -8, .122)))
    put('carClose', mix((take(1, 28, pitch=.81+i*.1), 0, 0), (take(1, 13), -8, .054),
        (bump(118, 44, .289, .052), -3, .002)))
    put('crash', mix((take(1, 28, pitch=.69+i*.06), 0, .011),
        (take(1, 22+i, pitch=.78), -1, .039), (take(37, pitch=.86+.19*i), -6, .085),
        (bump(147, 41, .36, .082), -1, 0), (take(1, 14+i), -12, .116)))
    put('body', mix((take(1, 25+i, pitch=.78), -4, .017), (take(17, 4+i, pitch=.59), -4, .009),
        (bump(138, 38, .286, .056), -3, 0), (take(5, 29, pitch=.70), -6, .119)))
put('engineStart', mix((take(11, 0, .202, 1.403, .855, hp=66, lp=3700), -3, 0),
    (take(20, 1), -4, 0), (bump(131, 60, .46, .126), -4, 1.195)))
put('engineStop', mix((take(20, 2), -1, 0), (take(1, 31, length=.21), -10, .18),
    (bump(88, 30, .45, .107), -3, .01)))
chord = time(.594)
horn = np.zeros_like(chord)
for hz in (349.4, 438.7):
    tau = 2*np.pi*(chord*hz - .057*np.exp(-chord/.019))
    for k, level in enumerate([.89, .51, .74, .34, .26, .28, .14, .11, .09], start=1):
        horn += np.sin(tau*k + rng.uniform(-1,1))*level
horn = fade(soften(horn, 1.44), .021, .044)
put('horn', reflected(mix((horn, 0, 0), (take(12, 0, .55,.4,hp=179), -7, 0)), -12, .336))
put('skid', mix((wash(.435, 310, 3120, .063, .234), -3, 0),
    (take(15, 3, pitch=.64), -8, .031),
    (wash(.515, 827, 919, .08,.215), -5, .011)))

def whistle(f0, f1, length):
    t = time(length)
    pressure = np.clip(1-np.exp(-t/.037), 0, 1)
    pitch = np.cumsum(f1+(f0-f1)*np.exp(-t/.09)+6*np.sin(t*51))/HZ
    return fade(pressure * (np.sin(2*np.pi*pitch)+.11*np.sin(4*np.pi*pitch)), .036,.087)

put('call', reflected(mix((whistle(911,1463,.27), 0, 0), (whistle(1526,1061,.52), 0, .32),
    (wash(.79, 854, 3730, .042, .54), -17, 0)), -9,.48))
put('lure', mix(*[(take(20, 5, pitch=1.11), -8, t) for t in (.0,.111,.231)],
    (take(1, 19, pitch=1.37), -3, .091), (take(5, 46), -1, .0)))
put('radio', mix((take(20, 8, pitch=.875), -4, 0), (wash(.37, 363, 3664, .009,.119), -8,.013),
    (wash(.68, 271, 3130, .164,.172), -9,.386), (whistle(611,613,.177), -5,.168),
    (whistle(812,815,.232), -7,.399), (take(5, 47), -9, .834)))
put('pulse', mix((bump(93, 46, .251, .063), -3, 0), (bump(106, 49,.202,.042), -6, .182),
    (wash(.191,80,245,.021,.063), -13, .022)))


# The close pulse, arcing whoosh, toss, resonant steel and distant rumble
# use different envelopes so the cues remain legible together in a chase.
for i in range(3):
    snap = take(20, [8,1,2][i], length=.154, pitch=1.21)
    crack = take(33, [7,4,2][i], length=.36, pitch=1.22)
    put('burst', mix((crack,-2,0), (bump(213,79,.152,.025), -4,0),
        (wash(.123,812,7570,.001,.017),-3,0), (snap,-7,.023)))
    put('falcon', mix((take(33,[8,4,1][i],pitch=.92),0,.003),
        (crack,-4,0), (snap,-7,.039), (bump(177,63,.195,.037),-2,.003),
        (wash(.334,310,3310,.006,.048),-6,.027)))
    angle = time(.844)
    envelope = (.153+.847*np.minimum(1, angle/.13))*np.exp(-angle/.248)
    put('comet', mix((wash(.317,110,1670,.015,.075),-2,.01),
        (noise(.844, 1400, 10960)*envelope,-8,.024),
        (wash(.716, 111, 512, .137,.204),-6,.011),
        (bump(182,46,.257,.044),-4,0), (snap,-8,0)))
    put('throw', mix((take(36,0,4.05+i*.381,.276,hp=508),-4,0),
        (wash(.32,244,2081,.112,.091),-4,.035),(take(32,2+i,pitch=.892),-6,.108)))
    put('sword', mix((wash(.256,2620,6520,.036,.061),-7,.03),
        (take(32, 2+i, pitch=.76),-2,.013), (wash(.28,620,2603,.096,.05),-5,0),
        (take(32,30+i,pitch=1.18),-15,.12)))
    put('clang', reflected(mix((take(1,17+i,pitch=.818),-3,0),
        (take(32,30+i,pitch=.817),-6,.016), (bump(233,79,.19,.047),-1,0),
        (wash(.215,390,6047,.002,.02),-9,0)), -16,.398))
    put('boom', reflected(mix((take(33,[5,8,1][i],pitch=.721),0,.001),
        (take(1, 60+i%2, pitch=.69),-11,.192),
        (bump(135, 36, .547,.118,.028),-2,.004),
        (take(31,0,[33.26,51.48,89.83][i],2.87,.87,hp=29,lp=865,trim=False),-11,.118),
        (wash(1.44,45,561,.061,.379),-6,.074),(wash(.494,530,3080,.011,.097),-5,.007),
        (take(1,68+i,pitch=.722),-17,.374)), -11,.842))
for i in range(2):
    put('pour', mix((take(19,18+i,length=.516),-5,0),
        (take(4,2-i,pitch=.924),-6,.071), (take(41,i,length=.761,hp=213),-9,.042),
        (take(19,i),-9,.736)))
put('kindle', mix((take(1,60,pitch=1.287),-5,0), (wash(.39,127,2173,.043,.134),-5,.081),
    (fade(take(30,0,7.6,1.07,hp=161), .06,.33),-6,.149)))

# Glass and a wooden frame. A closed pane flexes with the low knock.
# A broken one leaves tiny, irregular, decaying high notes after the crash.
for i in range(3):
    frame = take(1, [76,83,78][i], pitch=.744+.054*i, lp=1040)
    tap = mix((frame, -11, .004), (take(1, 74+i%2, pitch=.714, lp=722), -6, 0),
              (bump(236, 106, .164, .043, .029), -4, .001),
              (bump(569+31*i, 461+33*i, .118, .023, .047), -13, .009))
    put('knock', tap)
    layers = [(take(37, pitch=.874+.104*i, hp=253, lp=11900), -2, .014),
              (tap, -3, 0), (take(1,64+i%2,pitch=.884), -6, .011),
              (bump(146, 51, .184, .049), -3, .001)]
    for k in range(31):
        t = time(.146)
        hz = 1248 + ((1373*k + i*503) % 4397)
        ring = sum(np.sin(2*np.pi*t*hz*f) / f for f in (1, 1.051, 1.533, 2.351))
        shard = fade(ring*np.exp(-t/(.013 + .003*(k%4))), .0006, .014)
        when = .029+.008*k+.00089*k*k+.008*((k*5+i)%7)
        layers.append((shard, -16-.55*k, when))
        layers.append((rate(shard,.912), -21-.55*k, when+.014+.003*(k%7)))
    put('glass', mix(*layers))

key = 'place'

# Richer room tone than a four-second white-noise loop. The two halves of
# the outdoor field are offset at playback to keep low-level movement alive.
for i in range(2):
    t = time(7.927+i*1.46)
    slow = .75 + .14*np.cos(1.27*t+i) + .106*np.sin(2.14*t+3)
    air = band(rng.normal(size=len(t)), 56, 310)
    leaves = band(rng.normal(size=len(t)), 370, 4350)
    whistle = band(rng.normal(size=len(t)), 390+i*60, 531+i*70, 3)
    wind = mix((air*slow, 0, 0), (leaves*np.maximum(.24,slow-.51), -15, 0),
        (whistle*(1.35-slow), -22, 0))
    put('wind', circular(wind, .675), loop=True)
    put('rain', circular(take(31, 0, 1.257+7.91*i, 8.81, hp=249, trim=False), .736), loop=True)
    put('thunder', fade(mix(
        (take(31, 0, [33.213, 89.803][i], 4.79, hp=32, lp=1710, trim=False), 0, 0),
        (wash(1.82, 36, 137, .104, .548), -8, .107),
        (wash(2.32, 46, 255, .25, .561), -11, 1.67)), .018, .68))
put('roofRain', circular(take(22, 0, 1.15, 7.335, hp=117, lp=5280, trim=False), .604), loop=True)
put('fire', circular(take(30, 0, 5.75, 7.971, hp=104, trim=False), .565), loop=True)
put('shore', circular(mix((take(34, 0, hp=92, trim=False), 0, 0),
    (take(34, 1, hp=146, trim=False), -3, 3.235), (take(41, 1, hp=151), -10, 1.65)), .625), loop=True)
put('crickets', circular(take(40, 0, 2.169, 9.638, hp=527, lp=8910, trim=False), .717), loop=True)
for s, length in [(1.273, 1.744), (8.285, 1.094), (14.646, 2.14), (17.657, 1.592)]:
    put('bird', fade(take(7, 0, s,length, hp=1081,lp=8740,trim=False), .146,.265))
for s, length in [(.13,1.48), (3.55,1.358)]:
    put('bird', fade(take(42, 0, s,length, hp=1510,lp=9100,trim=False), .163,.264))
put('wood', take(24, 0, .813,2.161,.81, hp=113))

# Engine under load is driven by speed and acceleration rather than a
# single oscillator. Enrich the field loop where small speakers roll off.
t = time(2.56)
phase = 2*np.pi*43*(t + .000153*np.cos(8.21*t)+.000146*np.sin(19.71*t))
exhaust = sum(c*np.sin(phase*k + rng.uniform(0,2*np.pi)) for k, c in
              [(1, .5),(2,.76),(3,.71),(4,.57),(6,.35),(7,.233),(9,.153),(12,.051),(17,.038)])
motor = circular(take(21, 0, hp=31, lp=1470, trim=False), .071)
induction = noise(2.56, 143, 1520) * (.34 + .64*np.cos(phase)**2)
put('motor', circular(mix((np.resize(motor, len(t)), -1, 0),
    (soften(exhaust, 1.28), -5, 0), (induction, -15, 0)), .117), loop=True)
put('tyre', circular(mix((noise(3.661, 108, 1412), -4, 0),
    (noise(3.661, 446, 4317), -12,0)), .261), loop=True)

# The score is a palette of original bowed, plucked and struck notes.
# Runtime chooses pitches, duration and silence according to game pressure.
def bow(hz, seconds):
    t = time(seconds)
    p = 2*np.pi*hz*(t+.000113*np.sin(27.3*t)+.000131*np.sin(7.7*t))
    x = np.zeros_like(t)
    for j in range(1, 18):
        grow = .79+.21*np.sin(t*3+rng.uniform(0,np.pi))
        x += grow*np.sin(p*(j+.0006*j*j)+rng.uniform(-1,1))/j**1.38
    return mix((x, 0, 0), (band(rng.normal(size=len(t)), 620,1565), -30,0))


def pluck(hz, seconds):
    t = time(seconds)
    x = np.zeros_like(t)
    for i in range(1, 18):
        u = hz*i*np.sqrt(1+.00022*i*i)
        x += np.exp(-(.831+.295*i)*t)*np.sin(2*np.pi*u*t+.23*i)/i**1.23
    return mix((fade(x,.003), 0, 0), (wash(.121, 373,1510,.009,.006), -22, 0))

put('bow', circular(mix((bow(73.416,5.16),0,0), (bow(109.87,5.16),-6,0),
    (bow(73.731,5.16),-7,0)), 1.224), loop=True)
put('strings', fade(reflected(bow(146.83, 4.34),-6,.78), .708, 1.781))
put('felt', reflected(mix((pluck(293.66,2.561), 0, 0), (pluck(294.24,2.42), -4, .007),
    (pluck(146.8,1.73), -11, .031), (take(5, 29, hp=341, lp=1766), -17, .002)), -9, .68))
put('drum', reflected(mix((bump(107,54,.608,.151,.057),0,0),
    (wash(.301,66,491,.004,.055),-6,0)), -11,.753))
put('loss', fade(reflected(mix((bow(72.71,2.813),-4,.051), (bow(68.85,2.813),-5,.212),
    (bump(92,35,1.19,.236,.15),0,0), (noise(.604,83,628)*np.exp(-time(.604)/.098),-4, .007)),
    -7, .81), .016, 1.96))


# Window pressure, slipping timber, failing hinges. Keep the front of
# these transients dry so they can follow the exact animation contact.
rng = np.random.default_rng(598101)
key = 'action'
for i in range(3):
    put('panel', mix((take(1, 74+i%2, pitch=.75+.09*i, lp=1540), -2, .005),
        (take(1, 79+i, pitch=.764+.051*i, lp=2980), -4, .012),
        (take(1, 64+i%2, pitch=.784, lp=3810), -8, .062+i*.023),
        (bump(171+26*i, 64, .236, .074), -2, 0)))
    # Uneven friction pulses follow the movement of fingertips. A short
    # scrape is physically distinct from the brittle impact of a pane.
    t = time(.428+i*.111)
    drag = .292 + .708 * np.sin(np.cumsum(108-121*t+27*np.sin(26*t))/HZ)**2
    bend = np.exp(-np.square((t-.13)/.154))
    grain = noise(t[-1]+1/HZ, 362, 6030) * drag * bend
    ring = np.sin(np.cumsum(2*np.pi*(1280+197*i-418*t+39*np.cos(196*t)))/HZ)
    put('scratch', mix((fade(grain, .039, .092), -5, .013),
        (take(36,0, 4.35+i*.391, .316, .814, hp=428, lp=6540), -4, .046),
        (fade(ring*drag**4*bend, .063, .225), -16, 0),
        (take(1,64+i%2, pitch=1.18,lp=3030), -12, .274)))
for i in range(2):
    put('breach', mix((take(1, 60+i, pitch=.876-.08*i), -1, 0),
        (take(1, 94+i, pitch=.642, lp=2160), -4, .02),
        (bump(126, 39, .52, .105), -3, .02),
        (take(1, 12, pitch=1.29), -9, .123),
        (take(1, 68+i, pitch=.728), -4, .198),
        (take(1, 70-i, pitch=1.104), -8, .344),
        (take(1, 14+i, pitch=1.17, lp=5190, length=.642), -13, .42)))
    put('fastener', mix((take(20, 1+i), -3, .015), (take(1,12, pitch=1.33-.12*i), -4, .087),
        (take(1, 13, length=.243, pitch=1.47, lp=3830), -8, .185)))
    # Close, dry container handling. Distinguish a drink from hardware.
    put('bottle', mix((take(19, 5+i, length=.234, hp=256), -3, 0),
        (take(19, 18+i, length=.27, hp=248), -7, .059), (take(5, 29, pitch=1.48), -9, .061)))
    put('parts', mix((take(1, 17+i, pitch=1.53, length=.25), -6, .007),
        (take(20, 1+i, pitch=1.219), -4, .034), (take(5, 15+i, pitch=1.51, length=.26), -7, .068)))
    put('wrapper', mix((take(5, 3+i, pitch=.94, length=.286), -3, .044),
        (take(36, 0, 6.2+.13*i, .306, pitch=1.205, hp=369), -6, .013),
        (take(5, 7+i, pitch=1.216, length=.251), -7, 0)))

key = 'place'
# Several birds leaving cover together. Successive wingbeats move more
# air, with separate envelopes for the powerful stroke and feather noise.
for i in range(2):
    flock = []
    for j in range(4):
        for k in range(6):
            first = .083*j + .018*rng.uniform() + (.111+.008*j)*k
            touch = take(40, 1, .89*rng.uniform(), .117, 1.21, hp=847)
            lift = wash(.143, 227+70*j, 2840, .039, .041)
            level = -1.6*j - 1.3*k
            flock.extend([(lift, level, first), (touch, level-6, first+.017),
                          (wash(.089,545,5318,.021,.023), level-8, first+.071)])
    put('wings', reflected(mix(*flock), -16, .342))
    put('leaves', fade(mix((take(40, 1, .054+.232*i, .882, .884, hp=430, lp=4650), -3, .094),
        (wash(1.713, 417, 4800, .361,.537), -7, 0),
        (take(40, 1, .192, .61, .719, hp=573, lp=4350), -6, .684)), .218, .482))
    put('wood', fade(mix((take(24,0,[1.03,3.47][i],1.21,.958,hp=131,lp=3730), -2, .031),
        (take(1,64+i,pitch=.656,lp=2131), -7,.201)), .051, .252))
    put('answer', fade(take(7,0,[4.67,19.27][i],1.31,1.03,hp=1250,lp=8420,trim=False), .097,.228))

# Calls carried over water. Pressure, rasp and pitch are independent to
# keep the long note from sounding like a steady electronic tone.
def waterbird(i):
    t = time(1.45+.219*i)
    a = np.interp(t, [0,.11,.35,.41,.63,.78,.862,1.4,1.68],
                  [408, 488, 497, 663, 711, 698, 527, 452, 422])
    phase = 2*np.pi*np.cumsum((1+.194*i)*a+3*np.sin(42*t)+1.45*np.sin(119*t))/HZ
    breath = band(rng.normal(size=len(t)), 290, 2110)
    voice = np.sin(phase) + .239*np.sin(2*phase) + .09*np.sin(3*phase)
    stress = .82+.15*np.sin(11*t) + .09*np.sin(51*t)
    call = fade((voice+.153*breath)*stress, .185,.584)
    return reflected(call, -4, .923, .076)


for i in range(2):
    put('waterbird', waterbird(i))
    # Two replies in the reeds, built from a fluttering throat resonator.
    t = time(.512)
    pitch = 274+45*i+27*np.sin(11*t)+5*np.sin(61*t)
    glottis = dsp.sawtooth(2*np.pi*np.cumsum(pitch)/HZ, .123)
    voice = band(glottis+.96*noise(.512, 440,2150), 817+254*i, 1257+308*i, 4)
    croak = fade(voice*(.07+.93*np.sin(101*t+.9*np.sin(19*t))**4), .034,.224)
    put('reeds', reflected(mix((croak,-2,0),(rate(croak,1.049),-6,.443+i*.102),
        (take(40, 0,2.16+i,.943,hp=1231), -9,.037)), -6,.511))
    # A loose corrugated sheet or a long rail, carried across a district.
    t = time(2.273)
    modes = [(87,.38), (141,.54), (211,.75), (317,.32), (358,.22), (840,.117)]
    steel = sum(k*np.sin(t*2*np.pi*(1+i*.407)*hz)*np.exp(-t*(.916+hz*.0031)) for hz,k in modes)
    clank = take(1,22+i,pitch=.582,lp=2390)
    yard = mix((fade(steel,.023,.495),-6,0), (clank,-2,0),
               (take(1,14+i,pitch=.689,lp=2070),-11,.213),
               (rate(clank,.813),-12,.746+.314*i))
    put('yard', reflected(yard,-2,1.09,.115))
    put('drip', reflected(mix(*[(bump(1964+851*k,2146+782*k,.064,.009), -14-2*k, at)
                     for k,at in enumerate([.02,.137+i*.093,.55])],
        (take(4, 35+i*2, pitch=1.47, length=.145, hp=712), -5,.019),
        (take(4, 27+i, pitch=1.243, length=.168, hp=709), -9,.553),
        (wash(.16,535,3550,.001,.028), -7,.017)), -8,.341))

# A little running water for channels and wells, separate from surf.
brook = mix((take(41,1,pitch=1.172,hp=346,lp=8100),-3,0),
            (take(41,0,pitch=.941,hp=342),-5,2.115),
            (take(41,1,pitch=1.29,hp=418),-3,3.275), (noise(5.81,391,7470),-7,0))
put('brook',circular(brook,.593),loop=True)

# The distant group has a constant rendering cost. The nearest individual
# actors still have their own position, warning sounds and foot contacts.
choir = []
for k in range(23):
    onset = k*.283 + rng.uniform(0,.16)
    throat = take(28, k%6, pitch=rng.uniform(.728,1.19), hp=110, lp=1940)
    choir.append((throat, rng.uniform(-11,0), onset))
    if k%3==1:
        shuffling = take(17,k%4,pitch=.786,lp=1900)
        choir.extend([(shuffling,-8,onset+.276),(rate(shuffling,1.06),-9,onset+.572)])
put('mob',circular(reflected(mix(*choir),-2,.757),1.48),loop=True)

# A second running engine recorded at a fixed virtual 2400 RPM. A firing
# order, intake resonance and exhaust pulses stay phase-locked as the mixer
# changes pitch, without imprinting one acceleration curve on every car.
t = time(2.753)
phase = 2*np.pi*80*(t + .000092*np.cos(12.28*t) + .000044*np.sin(52.62*t))
rotation = sum(k*np.cos(freq*phase+rng.uniform(0,2*np.pi)) for freq,k in
               [(.5,.184),(1,.93),(1.5,.12),(2,.77),(3,.631),(4,.35),(5,.219),(7,.124),(9,.119)])
intake = noise(2.753, 190, 1450)*(.122+.878*np.cos(phase*.5)**8)
pulses = ((1+np.cos(phase))*.5)**14 * (1+.151*np.cos(.25*phase))
rumble = band(pulses, 111, 1754)
pipe = np.tanh(.84*(rotation+.68*rumble+.29*intake))
put('drive', circular(mix((pipe, -2,0),(rumble,-8,0),
    (intake,-8,0),(noise(2.753,583,2704),-20,0)),.253), loop=True)

# Long continuous tyre textures are speed-controlled in the game. A slide
# excites a few moving rubber resonances above the road and tread noise.
t = time(2.387)
scrub = np.zeros_like(t)
for j,hz in enumerate([634,687,821,982,1274,1731]):
    roughness = noise(2.387,5,102)*296
    wave = hz+12*np.sin(t*(5+j*3)+2*j)+19*np.sin(t*45+j)+roughness
    scrub += np.sin(2*np.pi*np.cumsum(wave)/HZ)*(.56+.18*np.sin((6+4.8*j)*t+j))/(1+.34*j)
put('rubber', circular(mix((scrub,-4,0),(noise(2.387,438,4406),-4,0),
    (noise(2.387,755,1050),-3,0),
    (noise(2.387, 117,1052),-9,0)), .217), loop=True)
stones = []
for k in range(51):
    grit = take(15,k%6, length=.194,pitch=rng.uniform(.68,1.24),hp=187,lp=6570)
    stones.append((grit,rng.uniform(-16,-6), rng.uniform(0,2.68)))
put('gravel',circular(mix(*stones,(noise(2.96,72,996),-2,0),(noise(2.96,663,4721),-7,0)),.237),loop=True)

# An isolated receiver in a few addresses. Filtered interference fades in
# and out around a wavering carrier. Avoid the two-note mission signal.
t = time(1.477)
field = np.interp(t, [0,.061,.148,.283,.35,.546,.607,.92,1.083,1.201,1.477],
                  [0,.57,.114,.893,.33,.49,.104,.51,.997,.076,0])
carrier = np.sin(2*np.pi*np.cumsum(921+326*np.sin(t*5)+29*np.sin(t*14))/HZ)
static = noise(1.477,461,4290)
put('dial', fade(field*(static+.067*carrier+.042*np.sin(2*np.pi*72*t)), .042,.123))

key = 'action'
for i in range(2):
    put('shift', mix((take(20,1+i,pitch=.813,lp=2710,length=.259),-4,.033),
        (bump(136,68,.144,.027),-5,.015),
        (wash(.26,153,1684,.044,.059),-6,.036)))
    put('jolt', mix((take(1,28,pitch=.813+.082*i,lp=1520,length=.331),-5,.02),
        (bump(134,52,.376,.081),-2,0), (take(1,25+i,pitch=.941,lp=2370,length=.33),-8,.097),
        (take(5,15+i,length=.243,lp=2901),-9,.21)))
    put('scrape', mix((take(1,23+i,pitch=.69,lp=2510),-5,0),
        (take(1,14+i,pitch=1.161,length=.527,hp=127,lp=5130),-9,.046),
        (wash(.612,268,3056,.048,.262),-4,.014)))


# Comet's pressed brass dome. Slight splits in the strongest modes give
# each strike a wobble as it decays. The thumb lever strikes again on return.
def bicycle(chamber, dull):
    t = time(.908)
    x = np.zeros_like(t)
    for ratio, decay, amount in [(1, .232, .78), (1.0032, .291, .52),
                                  (2.554, .147, .27), (4.592, .089, .172),
                                  (6.07, .044, .13)]:
        x += amount*np.sin(2*np.pi*chamber*ratio*t)*np.exp(-t/(decay*dull))
    return fade(x, .0018, .028)


for i in range(3):
    hz = 1391+i*6
    release = [.143, .166, .194][i]
    put('cycleBell', mix((take(20, i+1, pitch=1.35, length=.119), -11, 0),
        (bicycle(hz, .916), -4, .022),
        (take(1, 17+i, pitch=1.61, length=.071), -14, release),
        (bicycle(hz+3.5, 1.17), -2, release+.019)), gain=-4)
    # Spin up, a few turns of the ratchet, whirr down, snap the handle home.
    t = time(1.309)
    rpm = 136+(141+7*i)*(1-np.exp(-t/.19))*np.minimum(1, np.exp(-(t-1.027)/.143))
    phase = np.cumsum(rpm)*(2*np.pi/HZ)
    wind = fade((.5*np.sin(3*phase)+.22*np.sin(6*phase)+noise(1.309, 911, 2708))*(.55+.261*np.cos(.093*phase)), .147, .26)
    turns = [(take(20, 1+(i+j)%3, pitch=1.18+.046*j, length=.091, lp=4531),
              -6, (j/12)**.736) for j in range(13)]
    put('winder', mix((wind, -11, .041), (wash(1.272, 324, 2576, .248, .335), -8, .015),
        (take(1, 17+i, pitch=.93, length=.191), -4, 1.254), *turns))


def encode(name, clips):
    # The leading sync pip absorbs encoder priming differences across
    # decoders. Audio behind loop boundaries matches the opposite side,
    # so interpolation and codec windows at the cut stay continuous.
    marker = .58*np.sin(2*np.pi*1987*time(.024))*np.hanning(n(.024))
    result = [np.zeros(n(.064)), marker, np.zeros(n(.104))]
    cursor = sum(len(x) for x in result)
    # One 1024-sample guard on each side of a short action clip. Leave
    # longer ambience loops their original wrap padding.
    pad = 1024 if name == 'action' else n(.044)
    for family, x, loop in clips:
        lead = x[-pad:] if loop else np.zeros(pad)
        tail = x[:pad] if loop else np.zeros(pad)
        result.extend([lead,x,tail])
        regions.setdefault(family, []).append([name, cursor+len(lead), len(x)])
        cursor += len(lead) + len(x) + len(tail)
    raw = np.concatenate(result+[np.zeros(n(.065))])
    target = args.output/(name+'.mp3')
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-y','-f','f32le','-ar',str(HZ),
                    '-ac','1','-i','pipe:0','-map_metadata','-1','-c:a','libmp3lame','-q:a','3',
                    '-cutoff','14300',str(target)], input=raw.astype('<f4').tobytes(),check=True)
    print(name, len(clips), 'cues', round(len(raw)/HZ,2), 's', target.stat().st_size, 'bytes')


for name, clips in banks.items():
    encode(name, clips)
index = {'rate': HZ, 'marker': n(.076), 'cues': regions}
(args.output/'index.json').write_text(json.dumps(index, separators=(',',':'))+'\n', encoding='utf-8')
