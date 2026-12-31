// Adapted from Humanoit src/body/parameters.js at 959065747c8c8a414a30b73dd648870ffa357086.
// Copyright (c) 2026 Avetis Zakharyan and Humanoit contributors. MIT, see LICENSE.
// Keep the identity and length solve. Elsewhere supplies animation and pose.
const rows = {
  Body: [
    ['height', 'Height'],
    ['frame', 'Frame'],
    ['fullness', 'Fullness'],
    ['muscle', 'Muscle'],
  ],
  Torso: [
    ['shoulders', 'Shoulder width'],
    ['chest', 'Chest width'],
    ['bust', 'Bust'],
    ['waist', 'Waist'],
    ['hips', 'Hip width'],
    ['seat', 'Seat'],
    ['depth', 'Torso depth'],
    ['torsoLength', 'Torso length'],
  ],
  Legs: [
    ['legLength', 'Leg length'],
    ['thighLength', 'Thigh length'],
    ['thighs', 'Thighs'],
    ['knees', 'Knees'],
    ['calves', 'Calves'],
    ['ankles', 'Ankles'],
    ['footLength', 'Foot length'],
    ['footWidth', 'Foot width'],
    ['arch', 'Arch'],
  ],
  Arms: [
    ['armLength', 'Arm length'],
    ['upperArms', 'Upper arms'],
    ['forearms', 'Forearms'],
    ['wrists', 'Wrists'],
    ['handSize', 'Hand size'],
  ],
  Head: [
    ['neckLength', 'Neck length'],
    ['neckWidth', 'Neck width'],
    ['headSize', 'Head size'],
  ],
}
const neutral = Object.fromEntries(
  Object.values(rows)
    .flat()
    .map(([id]) => [id, id === 'height' ? 173 : 0])
)
// Momentum is a blank parametric rig. Its controls start at zero offsets.
export const defaults = Object.freeze(neutral)
export const controls = Object.freeze(
  Object.entries(rows).flatMap(([group, list]) =>
    list.map(([id, label]) =>
      Object.freeze({
        id,
        measure: id,
        metric: id === 'height',
        ...(id === 'frame' ? { frameScale: 0.01 } : {}),
        label,
        group,
        min: id === 'height' ? 145 : -100,
        max: id === 'height' ? 210 : 100,
        step: 1,
        default: defaults[id],
      })
    )
  )
)
export function normalized(values) {
  const u = {}
  for (const { id, min, max, default: reset } of controls) {
    const value = values?.[id]
    u[id] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : reset
    if (id !== 'height') u[id] *= 0.01
  }
  return u
}

export function configure(u, p, id) {
  p.fill(0)
  id.fill(0)
  const F = u.frame,
    W = u.fullness,
    M = u.muscle
  // Statistical body, face and hand identity coefficients in the MHR basis.
  id[0] = W * (W < 0 ? 2.48 : 1.87) - 0.2 * M - 0.1
  id[1] = -1.74 * F - 0.39 * M + 0.27 * u.hips
  id[2] = -0.64 * M + 0.39 * u.depth + 0.27 * u.bust
  id[3] = -0.46 * u.seat - 0.32 * M
  id[4] = 0.68 * F - 0.46 * u.bust + 0.36 * u.waist
  id[5] = 0.49 * M - 0.28 * u.depth
  id[6] = -0.71 * M - 0.48 * u.upperArms
  id[7] = 0.29 * u.calves - 0.19 * W
  id[8] = 0.39 * u.knees + 0.28 * u.thighs
  id[9] = 0.55 * u.calves + 0.19 * M
  id[10] = 0.41 * u.thighs
  id[11] = 0.36 * M
  id[12] = 0.21 * u.seat
  id[20] = 0.8 * F + 0.25 * W + 0.16 * M
  id[21] = -0.25 * F - 0.14 * W
  id[22] = -0.21 * F
  id[23] = 0.3 * F
  id[24] = 0.31 * W
  id[40] = u.handSize
  // The rig exposes actual bone-length parameters. Symmetric values keep
  // bilateral end points aligned while independent regions remain editable.
  p[139] = 0.74 * u.torsoLength - 0.12 * u.legLength + 0.06 * F
  p[140] = 0.225 * u.neckLength - 0.033 * M
  // On a very broad rib cage, compressing the clavicle without bound would
  // put the shoulder socket inside the rib cage. Ease the negative range.
  const ribs = Math.max(0, Math.min(1, W + 0.24 + 0.54 * u.chest + 0.25 * M + 0.21 * u.upperArms))
  p[141] = 0.275 * u.shoulders + 0.151 * F + 0.032 * M + 0.162 * ribs * Math.max(0, -u.shoulders - 0.29)
  p[142] = 0.392 * u.armLength + 0.025 * F
  p[143] = 0.356 * u.armLength + 0.016 * F
  p[144] = p[145] = 0.18 * u.handSize + 0.022 * F
  p[146] = 0.14 * u.hips - 0.041 * F
  p[149] = 0.52 * u.legLength + 0.317 * u.thighLength
  p[150] = 0.588 * u.legLength - 0.369 * u.thighLength
  // The native foot-length channel moves the ankle vertically. Counter that
  // component so the metatarsals advance without lifting the heel.
  p[153] = -0.147 * u.footLength
  p[152] = 0.931 * p[153] - 0.049 * u.legLength
}
