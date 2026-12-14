# Why the streets still feel generated

**The generator gives nearly every road the same treatment.** A residential lane gets the paving, paint, furniture and parking rhythm of a busier street. The player learns the placement rules after a few houses. The strongest improvement is to make the shape, wear and vegetation at each edge tell us what people did there.

This review compares the supplied DayZ street reference with Elsewhere 3D’s recorded gameplay and [source at 90e75d1](https://github.com/BarneyChambers/Elsewhere-3D/tree/90e75d1). Later changes should be judged against the same views. The reference informs the visual criteria. The game keeps its original painted adventure style and Elsewhere geography.

## What the reference does well

The survivor’s pack is the strongest warm accent. A damaged car sits across the road at an angle. A narrow tower gives the player a place to head towards. A shadow crosses the road in front of the player, and the distant hills lose colour and contrast. Even at thumbnail size, a player can pick out their character, the obstruction and a destination.

Look closer at the fence. Long grass partly obscures its base, the grass thins out at the road, and pale aggregate breaks into darker asphalt. Those small overlaps make the different objects feel as though they have shared the same weather for years.

| Evidence in Elsewhere 3D | What gives the generator away |
| --- | --- |
| [Street beside a pickup](screens/pickup.jpg) | The wet reflection and vehicle contact are convincing. Repeated gold leaf islands continue along the neat paving at regular intervals. |
| [Residential frontage](screens/field-kit.jpg) | Red siding, blue shutters, white trim, yellow paint and the ochre jacket all compete for attention. Most window bays carry the same bright treatment. |
| [Shopfronts](screens/sprint.jpg) and [service court](screens/vault.jpg) | A dark window grid repeats at one scale. A thin path reaches a door across a broad, nearly empty surface. Address lettering sometimes fills the space where a distinct business identity would help. |
| [Horde street](screens/horde.jpg) | Receding haze gives depth. Nearly parallel façades and similar roof heights leave few landmarks after the crowd moves on. |

## Changes in priority order

1. **Give each road a local character.** [Ground paint](../src/ground.js) adds 4.15 m of paving across both shoulders of ordinary lanes. The default 6.6 m residential street also passes both stripe thresholds. Keep mapped footways, crossings, access paths and major routes. On minor unmarked lanes, let asphalt crumble into gravel in patches. Use one road profile for [kerbs](../src/roadside.js), [garden clearance](../src/plots.js), [planting](../src/flora.js) and [distant paint](../src/aerial.js). Keep the source centreline and usable width.
2. **Break the roadside rhythm.** [Street placement](../src/streets.js) stamps a leaf patch every 2.26 m and samples vehicle positions every 22 m. Group wet leaves against drains, wall bases and downwind of trees. Leave stretches bare. Where a wreck already exists, concentrate disturbed grass, tyre marks and scattered cargo around one identifiable incident. Preserve passage for the horde.
3. **Connect buildings to the ground and skyline.** Recess selected windows, carry runoff from gutters down to dark plinths, and vary curtain state and missing slats per household. Let shrubs partly hide fence posts while keeping entrances clear. [Near buildings](../src/buildings.js) already support pitched roofs and towers. The [distant mesh](../src/panorama.js) gives roofs a single elevation, erasing those landmarks. Preserve ridges, gable ends and civic silhouettes first.
4. **Spend colour selectively.** Keep the sky, illustrated items and occasional vivid shop sign. Reduce broad wall and road saturation before the [final colour pass](../src/shaders.js), which already boosts midtone colour by up to 34%. Check the result at noon. Fine asphalt cracks and paint chips should survive smoothing, and the survivor should remain easy to locate against a wall.
5. **Make travel feel personal.** Test a closer walking camera with the backpack and shoulders in the lower frame. Retain room for the feet on stairs and a wider view when surrounded. Fade routine hints after use and preserve urgent prompts, status warnings and noclip coordinates.

## Three repeatable checks

Open these local views in Exploration. All use seed `Hollow-18PWFT0`, clear weather at 11:05 and an eye height of 1.7 m. Measurements use clipped line lengths in 200 m squares from Elsewhere’s zoom-19 query. The flight parser, initial positions and 12 m forward clearance were checked in simulation.

| View | What to check |
| --- | --- |
| [Green Lane](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3720922.7&y=8773095.3&z=17&agl=1.7&yaw=311&pitch=-4&clock=665&sky=Clear&level=1) | 831 m of residential road, zero tagged sidewalk and 343 m of other paved footways. House paths should remain visible across broken verges. |
| [Prince Road](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3721091.5&y=8773036.3&z=17&agl=1.7&yaw=29&pitch=-4&clock=665&sky=Clear&level=1) | 243 m of tagged sidewalk and 244 m of tertiary road. Retain the formal walking route and compare its character with Green Lane. |
| [Wrenworth Lane](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3720933.905&y=8772851.267&z=17&agl=1.7&yaw=166&pitch=1&clock=665&sky=Clear&level=1) | Face St Mary’s. Back away through the detail transition and check whether the church still works as a landmark. |

Capture each view at walking height, in rain and from above. Cross a sector boundary in both directions. Repeat on an unfamiliar seed. Use the same hardware, actual render resolution and quality settings to compare frame times and 1% lows in the [250-infected benchmark](http://127.0.0.1:4173/?benchmark=Ember-Field). Prefer seeded, batched geometry and shared texture masks for any extra detail.
