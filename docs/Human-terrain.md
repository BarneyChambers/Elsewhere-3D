# Fitted foot contact

Live H1 actors use the existing survivor gait at detail levels 0 and 1. The gait owns the step phase, target ankle, grade, lift and footfall sound. The character adapter reads those values after the motion rig has finished posing. It leaves the original feet, movement, collision and networking unchanged.

## From world targets to skin

1. `terrainTarget` checks both source legs before accepting a frame. It subtracts the moving scene origin and rotates each ankle and grade normal into the actor's local space. A stale target more than two metres away or an invalid contact falls back to ordinary pose grounding.
2. The source boot's skinned contact points distinguish heel roll from true swing. Its vertical clearance transfers to the fitted foot. A planted tread supplies its own support height. On a flight the adapter reads the planner's reserved toe or heel distance and adds only the extra space needed for the fitted footwear.
3. `fittedSoles` collects vertices near each foot from visible, indexed body and clothing triangles. For each support plane it projects the same four weighted skin transforms used to draw the shoe. This accounts for ankle rotation, bent toes, calf influence and changed footwear.
4. `plantFeet` preserves the retargeted pelvis path while keeping both ankle goals reachable. A two-link solve uses the source knee plane and the fitted thigh and shin lengths. Once the source foot releases on a long running stride, an unusually short leg can shorten its swing. A second measurement compensates for calf flexion. On a loaded straight tread it excludes unsupported shoe vertices over the downhill edge.
5. Seats use their own fitting pass. Airborne, swimming, evading, climbing and mounted states bypass terrain planting. Poses without live targets, including the equipment inspector's wide idle, keep the existing flat-floor path.

## Verification

Run `pnpm test tests/human-terrain.test.mjs tests/grounding.test.mjs`. The fitted tests sample actual skinned vertices through Three.js on the body and clothes. They shift the origin by 128 metres during contact and check bone lengths in each frame. The fixtures exercise a sloped heightfield, crouching, turning, a return staircase in both directions, a barefoot jump, a short sprint at detail level 1 and the equipment preview.

A local 30 Hz sweep of the three motion rigs at minimum and maximum stature measured less than 0.5 mm of horizontal ankle drift during each loaded interval. The closest visible sole vertex on each loaded foot was 3–11 mm above the grade and 4–13 mm above the tread, rounded to millimetres. The tests allow 1 mm of planted drift and a 14 mm upper gap on their two fixed builds.

The grade uses the gameplay solver's local plane. Highly curved ground and winding or pivoting stairs remain approximations. Restricting the supported vertices to one tread applies only to a full plant on a straight flight. Unreachable goals are limited to the available limb length. This system does not change the gameplay capsule or simulate friction.
