# Sound in Elsewhere 3D

The world should be recognisable with your eyes closed. An open field has space between calls. A roof brings the rain close and takes the edge off distant voices. The first scrape behind you should be audible before the crowd arrives. Leather, fabric and a recurring metal clasp tie the survivor’s footsteps to the inventory.

## Listen

Use a key or a pointer to start audio. Open **Settings → Sound mix** to adjust **Action and voices**, **Weather and wildlife**, **Menus and inventory** and **Music level**. Releasing a slider plays a short example. **Ambient score** switches the music off independently. **Master volume** and **Mute sound** control everything. These preferences are saved locally.

**Elsewhere 3D - Audio Tour.mp3** is a 36-second scripted stereo demonstration rendered through the actual game mixer. The route compresses time, changes the weather and moves the listener between scenes. The player-facing default master volume is 52%. The tour uses 100% master with the standard group levels. Start at a comfortable listening volume.

| Time | Listen for |
| --- | --- |
| 00:00–00:04 | Title strings, selection, birds and the uneven crunch of grass |
| 00:04–00:09 | A latch, hollow floorboards, the satchel zip, a buckle and a drink |
| 00:09–00:13 | Rain on the roof, delayed thunder, a radio signal and a voice outside |
| 00:13–00:18 | The door shuts behind you. Wet footsteps, a closing crowd, a warning and hand strikes move across the stereo field |
| 00:18–00:25 | Injury, low stamina, steel, quick impacts and a long rumbling tail |
| 00:25–00:31 | Door, ignition, load changes, wet tyres, horn, collision and braking |
| 00:31–00:36 | Night insects, a fire to the left and a page turning as the score settles |

The 48 kHz render reached 11 active one-shots and 8 loops. The exported 192 kbps stereo MP3 measured −20.1 LUFS integrated and approximately −3.9 dBTP using fourfold oversampling. These readings describe the scripted mix. Hardware, browser, player settings and encounters vary.

## What drives the sound

| Scene | Response |
| --- | --- |
| Movement | Animated foot plants control timing. Six takes per surface cover grass, paving, wet roads, floorboards, snow and metal roofs. Gait, crouch, footwear and a loaded bag change the mix. Jump, landing, climbing and swimming have separate responses. |
| Inventory and survival | Selection, opening, taking, stowing, wearing, moving stacks, refusal, crafting, building, eating, pouring, drinking, bandaging and sleep have distinct timing. The journal and atlas use paper. The camera has a shutter. |
| Encounters | Cloth movement leads contact. Guard, shove, parry, strike, body fall, splintering wood, glass and vehicle hits use separate layers. Injury, breath and pulse follow the survivor. Infected warnings have priority over idle groans. |
| Place and time | Wind follows direction, altitude and speed. Rain changes in rooms and cars. Thunder follows each visible bolt after the weather simulation’s delay. Nearby shorelines, active campfires, warm nights and quiet mornings add local detail. |
| Driving | Starting, idle, acceleration, simulated gear shifts, road noise, braking, skids, impacts and stopping respond to the car. The cabin filters outside sound. |
| Score | Original bowed intervals, plucked notes and low percussion leave gaps in quiet scenes. Phrases change with darkness and danger. Tension rises quickly and releases slowly. Shelter and pause lower the score. Death ends the sustained music. |

The [cue catalogue](../src/audio-cues.js) lists the recording family, level, priority, spacing and pitch variation for each event. [The index](../assets/audio/index.json) lists every take. Multi-take families avoid immediate repeats. A missing name stays silent and the coverage test checks emitted names.

[Positioning](../src/audio-space.js) follows camera yaw, distance, height and the listener’s surroundings. Short sight lines through the collision geometry soften sounds behind walls, closed doors and floors. A shared short stereo room response brings out nearby reflections. This is a stereo approximation. It does not simulate every reflection or provide individualised headphone positioning.

[The sound director](../src/audio.js) updates the scene about ten times a second. It scans the nearby crowd roughly five times a second, choosing a representative on each side and one moving contact. A pursuit can involve 250 infected without creating 250 continuous audio sources. Direct warnings and hits still trigger at their simulation events. Sound playback never drives map generation, enemy perception or game timing.

[The mixer](../src/audio-mixer.js) admits 20 concurrent one-shots and 11 persistent loops, with short release tails. Important cues can replace lower-priority voices. Close danger briefly lowers music and ambience. A compressor and soft ceiling protect headroom. Blurring or hiding the page fades and suspends playback. Focus resumes the scene without replaying queued action sounds. A missing bank leaves the other bank available.

## Recordings and offline playback

The two embedded MP3 banks contain 222 finished clips, 198 action clips and 24 environmental and musical clips. They total about 2.15 MiB before HTML encoding. Decoded once at 32 kHz mono they occupy about 30.6 MiB. Playback is mixed in stereo. A device-rate decoder serves as a fallback. Guard samples and an inaudible-to-the-player reference marker compensate for encoder delay.

The edit uses 184 source recordings from 34 collections released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), including [Fantozzi’s footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone), [Kenney’s RPG sounds](https://opengameart.org/content/50-rpg-sound-effects), [Thimras’s park ambience](https://opengameart.org/content/park-ambiences) and [StarNinjas’s growls](https://opengameart.org/content/16-monster-growls). See [recording credits](../assets/audio/credits.txt) for every collection and [source manifest](../tools/audio/sources.json) for direct links, file paths and SHA-256 digests. The standalone game includes the credits. The recording banks are checked in, so ordinary builds and play need no audio tools, downloads or network access.

## Reproduce the listening tour

Run `node --test tests/audio.test.mjs` in the repository for event coverage, scheduling, spatial, decoding and lifecycle tests. For an optional PCM rendering check, use a separate scratch directory with Node 24 and Python 3.12. The following commands assume a PowerShell session starting in the repository. Choose an empty scratch directory in place of `<scratch>`.

```powershell
$repo = (Get-Location).Path
Set-Location -LiteralPath "<scratch>"
pnpm add node-web-audio-api@2.3.0
python -m venv .audio
./.audio/Scripts/python.exe -m pip install numpy==2.5.5 scipy==1.18.1 soundfile==0.14.0 imageio-ffmpeg==0.8.2 pyloudnorm==0.2.0
node "$repo/tools/audio/listen.mjs" tour.wav
./.audio/Scripts/python.exe "$repo/tools/audio/export.py" tour.wav "Elsewhere 3D - Audio Tour.mp3"
```

The [tour](../tools/audio/listen.mjs) schedules the same cue and weather code as the browser. The [exporter](../tools/audio/export.py) checks stereo, duration, loudness and peak headroom before and after compression. The tour is a listening aid and is excluded from the game bundle.

To reproduce the banks separately, place the original files under `sources` at the paths in the manifest. Extract ZIP and 7z packs inside a directory named after the archive stem, under the corresponding collection folder. Run `./.audio/Scripts/python.exe "$repo/tools/audio/bake.py" sources rebuilt` from the scratch directory. The [editor](../tools/audio/bake.py) validates every input hash, then renders both banks and the sample index. Compare all three files together before replacing them.

## Listening checks for release

Test the same scene on speakers and headphones. Turn away from a nearby infected, climb one floor, close a door, enter a car and step outside in a storm. Compare warnings with music off and with the master muted. Check visibility, device changes and re-entry from a saved run. A full expedition still needs listening review for repetition, accessibility and cue recognition across devices. Companion dialogue remains text. The reference tour contains no recorded dialogue.
