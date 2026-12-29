import { bindChooseRoutine } from '../world-depth/life/client/bind.js'

// The LIFE adapter supplies the validated placement. Sampling terrain and
// moving the fitted avatar are local to this renderer and never enter a save.
export function animateRoutine(human, state, result, context) {
  const bound = bindChooseRoutine(human, state, result, context)
  if (!bound.ok) return bound
  const { placement, ...decision } = bound
  const { x, z, heading, clip: clipName } = placement
  const { world, entry } = human
  const { receipt, pose } = decision
  const { revision, activity } = receipt
  const previous = entry.routine
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  const {mount, avatar, clips, mixer} = entry
  if (!mount || !avatar?.person || avatar.root?.parent !== mount || !avatar.pose?.skeleton ||
      typeof avatar.update !== 'function' || typeof mixer?.clipAction !== 'function' ||
      typeof mixer.stopAllAction !== 'function' || typeof mixer.setTime !== 'function' ||
      !mount.rotation || typeof avatar.pose.skeleton.update !== 'function' ||
      typeof mount.position?.set !== 'function' || typeof mount.updateMatrix !== 'function' ||
      typeof mount.updateMatrixWorld !== 'function')
    return refuse('missing_rig', 'context.human.entry')
  const clip = clips?.[clipName]
  if (!clip || !Number.isFinite(clip.duration) || clip.duration <= 0)
    return refuse('missing_motion', 'context.human.entry.clips')
  if (typeof world.groundAt !== 'function') return refuse('invalid_position', 'receipt.edge')
  const y = world.groundAt(x, z)
  if (!Number.isFinite(y)) return refuse('invalid_position', 'context.human.world')
  // Exploration admits 100 game ms per 1/60 second. Sample by absolute
  // time so restoring a routine never advances the same animation twice.
  const sleep = activity === 'rest'
  const seconds = receipt.gameMs / 6000
  const sample = sleep ? 0 : seconds % clip.duration
  pose.at = [x, y, z]
  pose.heading = heading
  pose.clip = clipName
  pose.sample = sample
  if (previous && previous.revision === revision) return { ...decision, pose }
  if (pose.visible) {
    mixer.stopAllAction()
    mixer.clipAction(clip).reset().play()
    mixer.setTime(sample)
    avatar.update(seconds, {ground: !sleep, talking: activity === 'visit', blink: sleep ? 1 : undefined})
    mount.position.set(x, y, z)
    mount.rotation.y = pose.heading
    mount.updateMatrix()
    mount.updateMatrixWorld(true)
    avatar.pose.skeleton.update()
  }
  mount.visible = pose.visible
  entry.routine = JSON.parse(JSON.stringify(receipt))
  return { ...decision, pose }
}
