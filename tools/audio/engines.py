"""Render the optional powertrain bank. No sample library required.

Run with the same Python environment as bake.py. The banks meet on integer
720-degree boundaries. Wrapped pre-roll lets the MP3 decoder reconstruct
the pressure on either side of a loop, including through a gear change.
"""
import json
from pathlib import Path
import subprocess
import sys

import imageio_ffmpeg
import numpy as np
from scipy import signal

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2]/'assets/audio'
OUT.mkdir(parents=True, exist_ok=True)
HZ = 32000
rng = np.random.default_rng(19660913)
tau = 2*np.pi
# Bank arrival order, first & second pipe modes, wall loss, header difference
# in ms, uneven idle, mechanical noise, intake formant, exhaust drive.
motors = [
    ('LRLR',      153, 324, .73, .25, .33, .25, 641, 1.23),  # Sedan
    ('LLRLR',     127, 407, .81, .61, .46, .29, 564, 1.17),  # Estate
    ('LRLR',       87, 226, .92, .87, .73, .76, 411, 1.57),  # Cargo
    ('LRLRLR',    113, 288, .79, 1.27, .53, .54, 477, 1.42), # Pickup
    ('LRRLRLLR',   91, 256, .96, 2.21, .93, .34, 523, 2.18), # Mistral
    ('LRLRLRLR',  214, 468, .61, .33, .17, .16, 959, 1.97),  # Vesper
    ('LRRLLR',    134, 237, .89, 1.91, .48, .39, 521, 1.32), # Wildland
    ('LRLR',      117, 344, .86, .85, .83, .63, 694, 1.51),  # Karoo
    ('RLLRLRRL',   79, 189, .97, 1.29, .66, .31, 394, 1.18), # Crown
    ('LRL',       159, 430, .69, .71, .62, .26, 911, 1.85),  # Finch
]


def unit(x):
    return x / max(.000001, np.std(x))


def colour(x, lo, hi):
    sos = signal.butter(2, [lo, hi], btype='bandpass', fs=HZ, output='sos')
    return unit(signal.sosfilt(sos, np.r_[x[-3200:], x])[3200:])


def mode(x, centre, q):
    b, a = signal.iirpeak(centre, q, fs=HZ)
    return unit(signal.lfilter(b, a, np.r_[x[-4000:], x])[4000:])


def noise(n, lo, hi):
    return colour(rng.normal(size=n), lo, hi)


def wrap(x, ms):
    return np.roll(x, int(HZ*ms/1000))


def render(m, rpm, cycles):
    order, f, g, loss, bankdelay, uneven, clank, inlet, drive = m
    per = HZ*120/rpm
    n = round(per*cycles)
    idle = rpm < 1200
    # A single uneven flywheel phase drives the bank pulses, tappet
    # noise and intake. Individual cylinders have a fixed idiosyncrasy.
    strengths = rng.uniform(.85, 1.15, len(order))
    wander = colour(rng.normal(size=n), 1.6, 8.3)
    wander[-4608:] = wander[-4608:] * np.linspace(1, 0, 4608) + wander[0]*np.linspace(0,1,4608)
    left, right, inlet_pulses, ticks = np.zeros((4, n))
    t = np.arange(round(.026*HZ))/HZ
    for k in range(cycles):
        for j, head in enumerate(order):
            when = (k+j/len(order))*per
            jitter = wander[round(when) % n]*uneven*(.016 if idle else .0063)
            index = round(when + per*jitter + HZ*.00014*rng.normal())
            amp = strengths[j] * (1 + rng.normal()*(.097 if idle else .056))
            delay = round(HZ*bankdelay*.001) if head=='R' else 0
            x = (index + delay + np.arange(len(t))) % n
            # Short positive front, lower negative return, noisy closing
            # tail. Decay and wall return differ between manifold branches.
            width = loss * (.00268 if idle else .00181) * rng.uniform(.88, 1.12)
            fall = np.exp(-t/width)
            pulse = fall*(1-1.1*np.exp(-t/.00018)-.81*t/width)
            pulse += rng.normal(size=len(t)) * fall * .043
            side = left if head == 'L' else right
            side[x] += pulse * amp
            inlet_pulses[(x+round(per*.38)-delay)%n] += np.sqrt(fall)*amp
            ticks[(x+round(per*.062)-delay)%n] += fall*amp*rng.normal(size=len(t))
    # Reflections and cross-pipe mixing keep V layouts audibly different
    # from the same number of pulses through a shared manifold.
    raw = left + (.91-.14*bankdelay)*right
    pipe = raw - wrap(left,.65*bankdelay+1.68)*.51 - wrap(right,1.28)*.46
    pipe += .29*wrap(raw,6.46*loss) - .137*wrap(raw,12.76*loss)
    rumble = colour(raw, 36, 146)
    body = mode(raw, f, 2.19) + .74*mode(pipe, g, 3.32)
    edge = colour(pipe, 153, 1468/loss) + .52*mode(pipe, g*2.71, 3.63)
    rasp = colour(ticks, 836, 3860)
    exhaust = (.58*rumble + .76*body + (.50 if idle else .71)*edge + clank*rasp*.65)
    exhaust = np.tanh(unit(exhaust)*drive*.76)
    exhaust = colour(exhaust, 29, (2590 if idle else 3340)/loss)
    exhaust += .156*noise(n, 182, 914) + clank*.34*mode(ticks, 1161, 1.6)
    intake = unit(inlet_pulses)*.36 + .92
    roar = intake*(noise(n, 85, 918)+.53*noise(n, 554, 3110))
    growl = mode(inlet_pulses, inlet*.5, 3.81) + .88*mode(inlet_pulses, inlet, 4.72)
    growl += .73*mode(inlet_pulses, inlet*1.49, 3.6) + .42*mode(roar,inlet*1.13, 2.8)
    throat = np.tanh(.53*drive*(.64*growl+.57*roar+.16*edge))
    induction = colour(throat, 91, 3270) + .18*rasp + .31*colour(pipe, 168, 978)
    return exhaust, induction


def put(k, x, loop=True):
    rms = np.sqrt(np.mean(x*x))
    wave = .88*np.tanh(.213*x/rms/.88)
    if not loop:
        wave[:21] *= np.linspace(0,1,21)
        wave[-512:] *= np.linspace(1,0,512)
    assert np.all(np.isfinite(wave))
    clips.append((k,wave,loop))


clips = []
for profile in motors:
    low, _ = render(profile, 960, 16)
    high, power = render(profile, 3600, 60)
    put('idle',low)
    put('exhaust',high)
    put('intake',power)

n = 3*HZ
t = np.arange(n)/HZ
rush = .41*noise(n, 52, 172) + .59*noise(n, 91, 951) + .19*noise(n, 1541, 5115)
put('slipstream', rush*(.8+.088*noise(n, 2, 14)))
gear = tau*(442*t+.049*np.sin(tau*10*t)+.074*np.sin(tau*16*t))
put('whine',(.86*np.sin(gear)+.28*np.sin(2*gear)+.105*np.sin(gear*3))*(1+.24*noise(n,9,33))+.46*noise(n,318,1436))
t = np.arange(HZ)/HZ
links = np.zeros(len(t))
for k in range(68):
    d = (t-k/68-.00061*rng.normal())%1
    links += rng.uniform(.57,1)*np.exp(-d/.0028)*np.sin(d*tau*rng.uniform(1370,3130))
put('chainRoll', colour(links, 252, 5200)+noise(len(t),297,2608)*.7)
for _ in range(3):
    t = np.arange(int(HZ*.48))/HZ
    boom = np.sin(tau*(65*t+2.11*(1-np.exp(-t/.027))))
    grit = noise(len(t), 236,1544)*np.exp(-t*31) + .41*noise(len(t),459,2585)*np.exp(-t*26)
    bark = (boom+.84*noise(len(t),144,332))*np.exp(-t*16.5)+.77*grit
    put('overrun',bark+wrap(bark,rng.uniform(78,128))*rng.uniform(.19,.55),False)
    fall = np.exp(-t*5.6)
    hiss = noise(len(t), 1751,5922)+.47*noise(len(t), 428,3254)
    put('bypass', hiss*fall*(1+.49*np.sin(2.24*(1-fall)*tau)), False)

pip = .58*np.sin(tau*1987*np.arange(768)/HZ)*np.hanning(768)
parts = [np.zeros(2048), pip, np.zeros(3328)]
cue = {}
cursor = sum(map(len, parts))
pad = 1600
for family, x, loop in clips:
    parts.extend([x[-pad:] if loop else np.zeros(pad),x,x[:pad] if loop else np.zeros(pad)])
    cue.setdefault(family, []).append(['engines',cursor+pad,len(x)])
    cursor += len(x)+2*pad
raw = np.concatenate(parts+[np.zeros(2560)])
target = OUT/'engines.mp3'
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v','error','-y','-f','f32le','-ar',str(HZ),
                '-ac','1','-i','pipe:0','-map_metadata','-1','-c:a','libmp3lame','-q:a','2',
                '-cutoff','13400',str(target)], input=raw.astype('<f4').tobytes(),check=True)
(OUT/'engines.json').write_text(json.dumps(cue,separators=(',',':'))+'\n',encoding='utf-8')
print(len(clips),'cues',len(raw)/HZ,'seconds',target.stat().st_size,'bytes')
