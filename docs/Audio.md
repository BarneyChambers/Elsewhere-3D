# Sound in Elsewhere 3D

The world should be recognisable with your eyes closed. An open field has space between calls. A roof brings the rain close and takes the edge off distant voices. The first scrape behind you should be audible before the crowd arrives. Leather, fabric and a recurring metal clasp tie the survivor’s footsteps to the inventory.

## Raiders and passing engines

A short whistle from an occupied entrance precedes a spoken demand to leave. A rifle bolt and a shouted order signal the end of the warning. The visible countdown stays on screen when muted. Each raider's shots have their own timing and position. A double horn follows a getaway as it approaches.

The offline [voice bank](../assets/audio/calls.mp3) contains selected takes from pyro13djt’s [Go Away](https://freesound.org/people/pyro13djt/sounds/331908/) and [Get Out Of Here](https://freesound.org/people/pyro13djt/sounds/331909/) and TyrantTim’s [Soldier Yelling Hit em](https://freesound.org/people/TyrantTim/sounds/814225/), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The [baking script](../tools/audio/calls.py) lists source filenames and hashes. It cuts, filters and levels each take. The mixer adds distance, walls and room reflections during play. If this bank fails to decode, a second whistle still gives the direction.

## Listen

The [wildlife bank](../tools/audio/wildlife.py) contains nine calls. The positions of the actual birds and livestock determine their level, direction and occlusion. The game uses [Oona Räisänen’s crow](https://commons.wikimedia.org/wiki/File:Corvus_cornix.ogg), [mikewest and AntumDeluge’s sheep](https://opengameart.org/content/sheep-baa), [JarredGibb’s cow](https://freesound.org/people/JarredGibb/sounds/233145/) and [NatalieMaynor’s pig](https://commons.wikimedia.org/wiki/File:Domestic_pig_grunting.webm). The pig excerpts are trimmed, filtered, levelled, converted to mono and encoded under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The other recordings are public domain or CC0.

Use a key or a pointer to start audio. Open **Settings → Sound mix** to adjust **Action and voices**, **Weather and wildlife**, **Menus and inventory** and **Music level**. Releasing a slider plays a short example. **Ambient score** switches the music off independently. **Master volume** and **Mute sound** control everything. These preferences are saved locally.

**Elsewhere 3D - Audio Tour.mp3** is a 36-second scripted stereo demonstration rendered through the actual game mixer. The route compresses time, changes the weather and moves the listener between scenes. The player-facing default master volume is 52%. The tour uses 100% master with the standard group levels. Start at a comfortable listening volume.

| Time | Listen for |
| --- | --- |
| 00:00–00:04 | Title strings, selection, birds and the uneven crunch of grass |
| 00:04–00:09 | A latch, hollow floorboards, the satchel zip, a buckle and a drink |
| 00:09–00:13 | Rain on the roof, delayed thunder and a radio signal. Someone strikes the window and the pane shatters |
| 00:13–00:18 | The door shuts behind you. Wet footsteps, a closing crowd, a warning and hand strikes move across the stereo field |
| 00:18–00:25 | Injury, low stamina, steel, quick impacts and a long rumbling tail |
| 00:25–00:31 | Door, ignition, two upshifts, horn, collision, a slide on wet asphalt and a jolt on the gravel shoulder |
| 00:31–00:36 | The quiet after the chase, a fire to the left, a page turning and wind in the leaves |

The 48 kHz render reached 12 active one-shots and 8 loops. The exported 192 kbps stereo MP3 measured −20.2 LUFS integrated and approximately −4.7 dBTP using fourfold oversampling. These readings describe the scripted mix. Hardware, browser, player settings and encounters vary.

## What drives the sound

| Scene | Response |
| --- | --- |
| Movement | Animated foot plants control timing. Six takes per surface cover grass, hard paving and tiles, wet roads, floorboards, snow and metal roofs. Gait, crouch, footwear and a worn bag change the mix. Jump, landing, climbing and swimming have separate responses. |
| Inventory and survival | The item or fixture selects bottles, metal parts, paper, cloth, packets, leaves or wood. Stowing and dropping add weight. Selection, moving stacks, refusal, building, eating, pouring, drinking, bandaging and sleep have distinct timing. |
| Encounters | A knock on glass can trail into a scrape. Timber flexes, hinges rattle and a breached door interrupts its own rattle. Punches, guards, shoves, falls, injuries and breath use separate layers. Infected warnings have priority over idle groans. |
| Place and time | Wind follows direction, altitude and speed. Rain changes in rooms and cars. Thunder follows each visible bolt after the weather simulation’s delay. Wind in trees, answering birds, water calls, insects, loose metal near railways and factories, surf, running water and fire reflect local conditions. |
| Driving | Each car has its own idle, exhaust and intake layers. RPM sets the pitch while the throttle changes the balance. Gear changes, drift, braking, impacts, scraping and suspension movement follow vehicle telemetry. The tyres respond to wetness, asphalt, grass, gravel, mud, sand and snow. Road noise stops while airborne and continues when coasting with a disabled engine. |
| Score | Original bowed intervals, plucked notes and low percussion leave gaps in quiet scenes. Phrases change with darkness and danger. Tension rises quickly and releases slowly. Shelter and pause lower the score. Death ends the sustained music. |

The [cue catalogue](../src/audio-cues.js) lists recording families, levels, priorities, spacing and pitch variation for 101 named events. [The index](../assets/audio/index.json) lists the takes for all 109 families, including loops and supporting layers. Multi-take families avoid immediate repeats. A missing name stays silent and the coverage test checks emitted names.

[Local ambience](../src/audio-field.js) reads the surrounding loaded sectors. A bird’s answer comes from a different direction. An approaching group can flush birds out of cover, then wildlife stays quiet for several seconds after the last threat. This works with **Ambient score** turned off. A distant group builds from 54 metres away. Individual movement and voices become clearer as it closes in.

Open a door in a storm and turn around. The wind and rain follow the opening. Boarding the door closes that path. A broken pane also lets more of the outside world in. Furniture and room acoustics vary by building. A paper draft in a library requires an opening, and a brief wash of tuning static in an electronics shop or a radio-themed home originates at its furnished table. This soft static has no broadcast chime.

[Positioning](../src/audio-space.js) follows camera yaw, distance, height and the listener’s surroundings. Short sight lines through the collision geometry soften sounds behind walls, closed doors and floors. A shared short stereo room response brings out nearby reflections. This is a stereo approximation. It does not simulate every reflection or provide individualised headphone positioning.

[The sound director](../src/audio.js) updates the scene about ten times a second. It scans the nearby crowd roughly five times a second, choosing a representative on each side and one moving contact. A pursuit can involve 250 infected without creating 250 continuous audio sources. Direct warnings and hits still trigger at their simulation events. Sound playback never drives map generation, enemy perception or game timing.

[The mixer](../src/audio-mixer.js) admits 20 concurrent one-shots and 11 persistent loops, with short release tails. Important cues can replace lower-priority voices. Close danger briefly lowers music and ambience. A compressor and soft ceiling protect headroom. Blurring or hiding the page fades and suspends playback. Focus resumes the scene without replaying queued action sounds. A missing bank leaves the other bank available.

## Road test

**Elsewhere 3D - Road Test.mp3** puts four cars through the same throttle, slide and braking inputs. The first two are in chase view. At 18 seconds you switch to the cabin with a different balance of engine, wind and road noise.

| Seconds | Model | Listen for |
| --- | --- | --- |
| 0–9 | Mistral GT | Uneven exhaust pulses, low rumble and a short burble on lift-off |
| 9–18 | Cargo van | Longer cranking, clatter and a much slower climb through the gears |
| 18–27 | Vesper S | Close intake sound and a high sustained note |
| 27–36 | Finch Rally | Three-cylinder beat and a breath of air on gear changes |

The [engine synthesizer](../tools/audio/engines.py) makes 39 original clips without a recording library. It varies cylinder timing, paired exhaust paths, intake noise, resonance and mechanical clatter across ten profiles. Each loop spans a whole number of cycles. The [in-game mix](../src/engine-sound.js) changes with camera, load, damage and road speed. Listen for gear whine when reversing, the rattle of fitted snow chains and wind building around the windscreen.

The separate engine bank adds 0.97 MiB before HTML encoding. It decodes once on the first drive, using about 9 MiB at 32 kHz. The original common engine mix bridges loading or a decoder failure. Playback shares the same 11-loop budget as weather and the crowd.

## Recordings and offline playback

The two main embedded MP3 banks contain 272 finished clips, 226 action clips and 46 environmental and musical clips. They total about 2.73 MiB before HTML encoding. Decoded once at 32 kHz mono they occupy about 38.7 MiB. Playback is mixed in stereo. Comet’s cycle bell uses a pair of struck brass tones and the click of a small lever. The hand generator uses a winding ratchet and a rising mechanical hum. A device-rate decoder serves as a fallback. Guard samples and an inaudible-to-the-player reference marker compensate for encoder delay.

The two main banks use 184 source recordings from 34 collections released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), including [Fantozzi’s footsteps](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone), [Kenney’s RPG sounds](https://opengameart.org/content/50-rpg-sound-effects), [Thimras’s park ambience](https://opengameart.org/content/park-ambiences) and [StarNinjas’s growls](https://opengameart.org/content/16-monster-growls). See [recording credits](../assets/audio/credits.txt) for every collection and [source manifest](../tools/audio/sources.json) for direct links, file paths and SHA-256 digests. The standalone game includes the credits. The recording banks are checked in, so ordinary builds and play need no audio tools, downloads or network access.

## Reproduce the listening tour

Run `node --test tests/audio.test.mjs` in the repository for event coverage, scheduling, spatial, decoding and lifecycle tests. For an optional PCM rendering check, use a separate scratch directory with Node 24 and Python 3.12. The following commands assume a PowerShell session starting in the repository. Choose an empty scratch directory in place of `<scratch>`.

```powershell
$repo = (Get-Location).Path
Set-Location -LiteralPath "<scratch>"
pnpm add node-web-audio-api@2.3.0
python -m venv .audio
./.audio/Scripts/python.exe -m pip install numpy==2.5.5 scipy==1.18.1 soundfile==0.14.0 imageio-ffmpeg==0.8.2 pyloudnorm==0.2.0
node "$repo/tools/audio/listen.mjs" road.wav --cars
./.audio/Scripts/python.exe "$repo/tools/audio/export.py" road.wav "Elsewhere 3D - Road Test.mp3" --cars
node "$repo/tools/audio/listen.mjs" tour.wav
./.audio/Scripts/python.exe "$repo/tools/audio/export.py" tour.wav "Elsewhere 3D - Audio Tour.mp3"
```

The [tour](../tools/audio/listen.mjs) schedules the same cue and weather code as the browser. The [exporter](../tools/audio/export.py) checks stereo, duration, loudness and peak headroom before and after compression. The tour is a listening aid and is excluded from the game bundle.

To rebuild only the engine bank, run `./.audio/Scripts/python.exe "$repo/tools/audio/engines.py" rebuilt`. To reproduce the other banks separately, place the original files under `sources` at the paths in the manifest. Extract ZIP and 7z packs inside a directory named after the archive stem, under the corresponding collection folder. Run `./.audio/Scripts/python.exe "$repo/tools/audio/bake.py" sources rebuilt` from the scratch directory. The [editor](../tools/audio/bake.py) validates every input hash, then renders both banks and the sample index. Compare all three files together before replacing them.

## Listening checks for release

Test the same scene on speakers and headphones. Turn away from a nearby infected, climb one floor, close a door, enter a car and step outside in a storm. Compare warnings with music off and with the master muted. Check visibility, device changes and re-entry from a saved run. A full expedition still needs listening review for repetition, accessibility and cue recognition across devices. Companion dialogue remains text. The reference tour contains no recorded dialogue.
