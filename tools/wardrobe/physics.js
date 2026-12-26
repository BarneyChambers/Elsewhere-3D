import {Matrix4} from 'three'
import {lowPosture} from '../../src/injured-motion.js'
import {Ragdoll} from '../../src/ragdoll.js'
import {RagdollAtlas} from '../../src/ragdoll-pose.js'

// The studio has no streamed tiles. Its launch floor and every
// neighbouring sample of the contact plane are at the same elevation.
const studio={space:{each:()=>{},get:()=>false,height:()=>0}}
const seconds=2,ticks=72

// RagdollAtlas reads bind-relative skin matrices and writes the very
// same format as preview's clip bank. Row zero starts in the bind pose.
// Capture copies it, so the finished sampler needs no extra texture rows.
export function physicsFrames(action,sk,frames,matrices,model=0){
  if(action!=='crawl'&&action!=='ragdoll')throw Error('Unknown physical motion '+action)
  const stride=sk.bones.length*16
  if(![12,36].includes(frames)||matrices.length!==(frames+1)*stride)throw Error('Invalid studio pose bank')
  const identity=new Matrix4()
  for(let i=0;i<stride;i+=16)identity.toArray(matrices,i)
  // The crowd has four measured skull and palm offsets. Player rigs
  // share the same joint names and use the first fitting for those tips.
  const z={id:'studio',model:model>=0&&model<4?model+1:1,p:[0,0],yaw:Math.PI,scale:1,hp:0}
  const rigs=Array(z.model).fill({mesh:{skeleton:sk}})
  const atlas=new RagdollAtlas({image:{data:matrices}},rigs,0,new Map())
  const source=atlas.capture(z,true)
  if(action==='crawl'){
    // The live contact cycle starts with the left palm planted. The
    // studio scrubber starts with the left arm recovering. Keep those
    // poses half a turn apart and sample the same physical stroke.
    for(let i=0;i<frames;i++){
      const phase=(i+frames/2)%frames/frames*2*Math.PI
      atlas.storePose(source,lowPosture(source.points,phase),i)
    }
    matrices.copyWithin(frames*stride,0,stride)
    return 1.65
  }
  // Use the game's radial impulse, contact constraints and gravity.
  // Sample one deterministic trajectory at either display cadence. Each
  // row follows the hips horizontally, as it would in the live atlas.
  const body=z.ragdoll=new Ragdoll(z,0,source,null,{wave:[.6,-.8],speed:3.7,side:1})
  atlas.write(z)
  for(let i=1;i<=frames;i++){
    for(let j=0;j<ticks/frames&&!body.sleeping;j++)body.step(studio,z,null,seconds/ticks,false)
    atlas.write(z)
  }
  return seconds
}
