# Motion-driven skin and clothing

Only hero LOD 0 allocates tissue fields. Each refit builds sparse offsets in the individual's fitted bind space. A jab contracts the front of the upper arm, a crouch changes the thigh and calf, and radial support around the elbow and knee offsets some of the compression from four-weight skinning. The drive comes from the fitted joint positions after grounding and grip correction. Muscle and weight change the strength of the response.

The same profiles drive the body, foundation garments and visible clothing. Rigid equipment retains its joint attachment. Rib expansion follows breathing and exertion. A critically damped filter on the vertical pelvis movement produces small secondary offsets. Each animation frame starts from immutable local rest samples. Seeking, teleporting, pausing, death and a neutral pose have explicit handling. The system approximates muscle response and joint shape. It does not solve material stresses, guarantee constant volume or simulate fabric collision.

A full-strength sample supplies normal deltas computed with the matching body or clothing topology. Intermediate frames blend and normalize those directions. Position and normal updates share the same bounded upload ranges, so depth and shadow passes see the corrected vertices. The saved appearance, source rig, body targets and facial expressions remain independent.

Keep the call to `fitTissue(avatar)` after the body and clothing have both been fitted. The function reuses fields on face-only and pigment changes. It checks the actual garment rest coordinates because the outfit may reuse a buffer while changing its shape. A refit also resets the active driver history so the same paused frame can be reproduced. Call `avatar.tissue?.update(time,input)` after following the pose, with time in seconds.

## Measurement

Run `node tools/human/tissue-audit.mjs` to inspect the fitted long shirt and trousers on Athlete seed 3221. The local section measurement tracks an identical ring of body vertices 23 mm either side of each joint. It calculates the RMS radius in the bisector plane after four-weight skinning using the real motion clips, sampled 80 ms after their start.

| Joint | Rest mm | Posed mm | Posed with tissue mm |
| --- | ---: | ---: | ---: |
| Left elbow, jab | 35.91 | 29.72 | 33.58 |
| Right elbow, jab | 35.91 | 31.18 | 35.30 |
| Left knee, crouch | 53.58 | 47.05 | 51.16 |
| Right knee, crouch | 53.58 | 42.51 | 48.03 |

On Node 24.24.0 on the Ryzen 9 5950X, nine fresh field builds took 3.29 ms median. A reuse check on an unchanged rest fit took 0.011 ms median. For 120 sprint samples the tissue-only update took 0.043 ms median and 0.056 ms p95. This excludes rendering, pose sampling, actual GPU transfers and the rest of the fitting pipeline. The example touched 2,734 body and 1,357 cloth vertices. The retained sparse arrays used 225,005 bytes and the position and normal ranges described 139,104 bytes per changing frame.

Run `pnpm test tests/human-tissue.test.mjs tests/human-avatar.test.mjs tests/human-live.test.mjs` for the integration checks.
