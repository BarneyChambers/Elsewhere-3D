import {Vector3} from 'three'
import {decodeAppearance} from '../../Elsewhere/characters/appearance.js'
import {availableHumans,humanLibrary,publicLibrary,retainLibrary,releaseLibrary} from './library.js'
import {graspFrame} from './grasp.js'
import {seatTarget} from './seat-fit.js'
import {vehicleTarget} from './vehicle-fit.js'
import {terrainTarget} from './terrain.js'
import {anchorHelmet} from './anchors.js'
import {HumanAvatar} from './avatar.js'
import {wornHuman} from './wardrobe.js'
import {garments} from '../wardrobe/catalogue.js'

export function dropHuman(actor){
  anchorHelmet(actor)
  actor.view?.eyeView?.detach?.(actor)
  actor.humanAvatar?.dispose()
  actor.humanPropOffset=null
  if(actor.clothes)actor.clothes.visible=true
  if(actor.humanTicket)releaseLibrary()
  actor.humanTicket=actor.humanAssets=actor.humanAvatar=actor.humanFit=null
  actor.humanFailed=false
}

// A remote player's descriptor cannot select this client's private extension.
// No asynchronous continuation touches a mesh, a scene or a retired actor.
export function prepareHuman(actor,signal){
  if(signal?.aborted||actor.humanAssets||actor.humanFailed||!availableHumans())return
  if(actor.humanTicket)return actor.humanTicket
  retainLibrary()
  const local=actor.inventoryPreview||actor.view.player===actor
  const ticket=actor.humanTicket=(local?humanLibrary():publicLibrary()).then(pack=>{
    if(ticket===actor.humanTicket)actor.humanAssets=pack
  }).catch(()=>{
    if(ticket===actor.humanTicket){dropHuman(actor);actor.humanFailed=true}
  })
  // Only a new request belongs to this start. An earlier load may
  // already have released the actor and a later one reused its rig.
  signal?.addEventListener('abort',()=>{
    if(actor.humanTicket===ticket)dropHuman(actor)
  },{once:true})
  return ticket
}

function fit(actor,g,lib,lod){
  let previous=actor.humanFit
  if(previous?.lod!==lod||previous.core!==lib.core){
    anchorHelmet(actor)
    actor.humanAvatar?.dispose()
    actor.humanAvatar=new HumanAvatar(lib,actor.mesh.skeleton,lod)
    actor.root.add(actor.humanAvatar.root)
    previous=actor.humanFit={core:lib.core,lod}
  }
  const avatar=actor.humanAvatar,code=g.human
  const person=previous.code===code?previous.person:decodeAppearance(code)
  const state=g.humanState??person.state
  const beard=Math.floor(state.beardGrowth*20),weight=Math.round(state.weightDelta*100)
  const {infection}=state,helmet=actor.fittedHelmet,blood=actor.fittedBlood
  const layers=actor.mesh.layers.mask,clothing=actor.fitted
  if(previous.code!==code||previous.clothing!==clothing||previous.layers!==layers||previous.blood!==blood||
    previous.helmet!==helmet||previous.infection!==infection||previous.beard!==beard||previous.weight!==weight){
    const wardrobe=wornHuman(g,clothing)
    // Mascot shells include their own sculpted face and limbs.
    previous.costume=wardrobe?.items.some(item=>garments[item.id]?.slot==='costume')
    if(!previous.costume)avatar.fit(person,{state,helmet,blood,layers,wardrobe,
      world:actor.view.uniforms,sight:actor.outfitMaterial.uniforms?.sightFade})
    Object.assign(previous,{code,person,clothing,layers,blood,helmet,infection,beard,weight})
  }else if(!previous.costume)avatar.weather(state,blood)
  actor.clothes.visible=!!previous.costume
  avatar.root.visible=!previous.costume
  return avatar
}

export function syncHuman(actor,g){
  if(!g.human){if(actor.humanAvatar||actor.humanTicket||actor.humanFailed)dropHuman(actor);return}
  if(actor.humanFailed)return
  const lib=actor.humanAssets
  if(!lib){prepareHuman(actor);return}
  const lod=actor.fittedHero?0:1
  let avatar
  try{avatar=fit(actor,g,lib,lod)}catch(error){
    dropHuman(actor)
    actor.humanFailed=true
    console.warn('Character fit failed, using original rig',error)
    return
  }
  followHuman(actor,g,avatar)
}

export function followHuman(actor,g,avatar){
  anchorHelmet(actor,avatar.root.visible?avatar:null)
  if(!avatar.root.visible){actor.humanPropOffset=null;return}
  const input=actor.humanPose??={}
  input.state=actor.face.state
  input.seat=seatTarget(avatar,actor,g)??vehicleTarget(avatar,actor,g)
  input.grip=!!(g.equip?.gun||actor.blade||g.interaction||g.board||g.driving||g.helm||g.vault||actor.grip.enabled)
  input.ground=!(g.air||g.vault||g.swimming||actor.swim>.03||g.evading||g.seat||g.board||g.driving||g.helm||g.dead)
  input.terrain=input.ground?terrainTarget(actor,avatar,g):null
  input.carry=!!(actor.blade||g.equip?.gun&&actor.fieldPose.show)
  input.grasp=graspFrame(actor,g)
  input.curl=actor.bend.x
  input.rightCurl=actor.bend.y
  if(input.seat?.boat){
    input.curl=input.seat.hands?.28:.9
    input.rightCurl=input.seat.tiller?.28:input.curl
  }
  input.pain=Math.min(1,(g.stagger||0)*2+(g.damage||0)*.4)
  input.intent=actor.face.intent
  input.talking=!!g.talking
  input.alert=!!(g.focus||g.melee?.active)
  input.exertion=Math.max(actor.sprint||0,actor.exertion||0)
  input.dead=!!g.dead
  avatar.update(actor.time,input)
  const propOffset=actor.humanPropOffset??=new Vector3()
  propOffset.copy(avatar.pose.propOffset).applyQuaternion(actor.root.quaternion)
}
