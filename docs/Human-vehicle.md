# Fitted drivers, passengers and boat crews

A live H1 survivor uses the vehicle's existing driver, rider or boat animation first. The visible character then fits to the occupied seat, the foot supports and the controls. This applies to detail levels 0 and 1.

## Coordinates and contacts

The motion rig moves the actor root with the suspension or hull. The adapter reads the posed hip anchor and the source driver's calibration in that local frame. A world-space wheel or selector target is translated by the rebased actor position and rotated by its inverse orientation. Boat grips use the same wheel, tiller and passenger layout as the vessel. Changing the floating origin, pitching, banking and rolling therefore move the character and vehicle together.

The seat solver samples drawn clothing and skin. It supports the pelvis on the cushion, solves both legs and measures the soles again after the knees move. A long shin retracts behind the fascia without losing relative brake or clutch travel. The floor of a generated coach includes its raised carpet. When a short passenger cannot reach a deep footwell, their feet hang below supported thighs. In the deepest tested legacy van this left about 100 mm of clearance at minimum stature.

The grip socket uses the middle knuckle and the bend direction of the fingers. The shoulder can rotate toward a distant grip before the elbow solve. Passengers rest their hands on their actual fitted thighs. A temporary vehicle grip takes precedence over the carried-object correction. Worn layers continue to use the same fitted skeleton.

## Space inside a closed cabin

The pose first bends the upper spine or settles the passenger toward the backrest. The largest fitted bodies can still exceed available headroom. Only a closed cabin with insufficient space and a standing height above 1.85 m can apply a temporary uniform visual scale. The estimate uses the fitted crown including hair or headwear, the available headroom and a seated allowance. It is independent of steering, head turns and braking. The scale is limited to 0.76–1 and fades with boarding. In the legacy cabin sweep a 2.43 m build used roughly 0.76–0.83. The 1.35 m and 1.71 m controls remained at 1. The actor root, gameplay capsule, saved appearance, fitted body and bone lengths are unchanged. The standing visual scale returns to 1 on exit.

This is a contact approximation. It does not simulate cushion compression or check every surface of a custom vehicle. The cockpit lip, curved windscreens, unusual trim and the door opening during entry can still intersect extreme builds.

## Bicycles, motorcycles and sidecars

The cycle adapter recovers the banked frame from the steered grip and uses `footPoint` from the model builder. The two platforms follow opposite sides of the crank circle and stay level relative to the frame. The rider can point a toe to extend the leg. A second pass measures the drawn shoe against the pedal or peg after the pelvis has settled. The hips rest on a narrow strip of the saddle so a descending thigh cannot lift the whole body.

At a stop the left boot supports the bike. A short rider slides toward that foot when the saddle is too high. If bottom dead centre is beyond the rider's reach even with toe extension, the rider stands forward over the crank. The 1.35 m build used this stance on 26 of the 90 sampled cycle plans. It remained seated on the lower BMX. The 1.71 m and 2.43 m builds remained seated throughout the moving cycle sweep. No rider or cycle changes scale. A sidecar passenger uses the tub cushion, footwell and hand supports instead of the saddle.

The saddle is a tapered support approximation. The solver does not check every frame tube, pannier or engine cover for contact. The approach, lift and initial step across the bike remain under the existing mount animation.

## Verification

Run `pnpm test tests/human-vehicle.test.mjs tests/boat-view.test.mjs tests/animation.test.mjs`. The H1 tests move the scene origin, suspension and hull frame. They check the drawn seat, shoes, hands, hair and head against representative legacy and generated cabins, plus representative boat passengers. They sample both steering locks and centre on all 53 boat plans with three different physiques. The fitted grip tolerance is 2 mm. A full reversible boarding cycle verifies that the fit restores the original scale and leaves the body revision untouched.

For cycles the tests interpolate the skinned shoe triangles at the narrow cleats and the rounded peg surface. A local sweep on city, mountain, cargo and BMX bicycles plus a superbike and chopper measured 1–5 mm of clearance at those support points. The complete 90-plan steering sweep covered three builds and three angles per plan. All 810 poses kept both grip sockets within 2 mm of the moving handles.
