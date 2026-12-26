import {heading} from '../geo.js'
import {doorHeight} from '../interaction.js'
import {nickel} from './hardware.js'
import {viewerFov} from './aperture.js'
import {liveViewer,lowerViewer} from './observe.js'

// Require the actual live door and floor. Do not move through a leaf
// culled from a shoulder shot, a shutter in motion, or an absent room.
function installed(view,state,doorInView){
  const {room,f,lens}=state
  const tile=view.tiles.get(room.owner)
  if(!tile?.group.visible)return false
  if(f.pocket){
    const t=view.interiors.get(room)
    if(!t?.mesh.visible||t.coarse||!t.motion?.some(row=>row.f===f&&row.open===0))return false
  }else if(!tile.doors.some(d=>d.f===f&&d.open===0&&d.mesh?.visible&&d.mesh.parent&&
    d.viewerTrim&&d.viewerTrim===d.mesh.geometry&&!d.sign?.visible))return false
  for(const d of view.openLeaves){
    if(lens.y<d.f.y-.13||lens.y>d.f.y+doorHeight+.13)continue
    if(doorInView(d,lens.inside,lens.beyond))return false
  }
  return true
}

// The normal camera has already computed interaction rays, shoulder
// clearance and light positions. Use a separate optical projection only
// for this frame's render. Never send this view as the player's aim.
export function viewerCamera(view,g,doorInView){
  const state=liveViewer(g)
  if(!state)return
  if(!installed(view,state,doorInView)){lowerViewer(g);return}
  const {lens,pitch,yaw,design}=state
  const actor=view.cam,cam=view.doorCamera??=actor.clone(false)
  cam.aspect=actor.aspect
  cam.fov=viewerFov(cam.aspect)
  view.pos(lens.eye,lens.y,cam.position)
  cam.rotation.set(-pitch,-heading(lens.out)-yaw,0,'YXZ')
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
  view.cam=cam
  view.lensPower=nickel(design)?-2:-1
  const restore=view.doorRestore??={}
  restore.cam=actor
  restore.torch=view.uniforms.lightOn.value
  restore.actor=view.player.root.visible
  // The fixed light cannot shine through an opaque leaf. Keep the
  // player's actual torch setting and restore it after the render.
  view.uniforms.lightOn.value=0
  view.player.root.visible=true
  const hidden=restore.hidden??=[]
  for(const d of view.openLeaves)if(!d.mesh.visible){
    hidden.push(d.mesh)
    d.mesh.visible=true
  }
  return restore
}

export function restoreCamera(view,saved){
  view.cam=saved.cam
  view.lensPower=0
  view.uniforms.lightOn.value=saved.torch
  view.player.root.visible=saved.actor
  for(const mesh of saved.hidden)mesh.visible=false
  saved.hidden.length=0
}
