import {encodeAppearance,stateDefaults} from '../../Elsewhere/characters/appearance.js'
import {validPublicHuman} from '../dna-format.mjs'
import {clamp,hash} from '../geo.js'
import {decodeDNA,encodeDNA,fields,generateDNA} from '../wardrobe/dna.js'
import {identity,starterDNA} from '../wardrobe/identity.js'
import {matchPortrait} from './crowd.js'
import {fromStarter} from './editor-model.js'
import {dropHuman} from './live.js'

// The saved crew ID, trade and world seed survive travel and recovery.
// Generate the two visible detail levels from the same DNA, and retain
// the actual work clothes, tool rig and headwear for each occupation.
export function crewIdentity(seed,{id,outfit}){
  const starter=starterDNA(outfit),source=decodeDNA(starter)
  const person=decodeDNA(generateDNA(hash(id||'crew/'+outfit,seed)))
  for(const key of ['Haircut','Facial hair','Beard length','Clothing']){
    const i=fields.indexOf(key)
    person.values[i]=source.values[i]
  }
  for(const key of ['Age','Muscle']){
    const i=fields.indexOf(key)
    person.values[i]=Math.round((person.values[i]+source.values[i])*.5)
  }
  const dna=encodeDNA(person),wardrobe=identity(starter).state
  const appearance=fromStarter(outfit,dna)
  matchPortrait(appearance.style,wardrobe,outfit==='female-mechanic',person.values)
  return {dna,human:encodeAppearance(appearance),wardrobe}
}

function dress(slot,game,pose){
  const {id,outfit}=pose,seed=game.seedInt
  if(!slot.look||slot.id!==id||slot.seed!==seed||slot.outfit!==outfit){
    slot.id=id;slot.seed=seed;slot.outfit=outfit
    slot.look=crewIdentity(seed,pose)
    slot.condition={...stateDefaults}
  }
  Object.assign(pose,slot.look)
  // Being down is reversible. Reproduce the current condition from
  // existing simulation values without inventing permanent injuries.
  const state=pose.humanState=slot.condition
  const injury=clamp(1-(pose.health??100)/100)
  state.bruising=.88*injury
  state.blood=.62*injury
  state.sweat=pose.swimming||pose.passenger?0:clamp((pose.speed||0)/7)
  // Reuse the previous frame's sheltered rain sample from surfaceWater.
  state.wetness=clamp(Math.max(pose.damp||0,pose.immersion||0,slot.actor.clothWeather?.value.y||0))
}

// These two slots run after remote players and share their public library,
// promotion budget and sole outstanding job. Neither can request hero detail.
export class CompanionHumans{
  friend={}
  team={}
  constructor(queue){this.queue=queue}
  release(slot){
    if(this.queue.pending?.peer===slot)this.queue.cancel()
    if(slot.actor?.humanAvatar)dropHuman(slot.actor)
    slot.actor=slot.pose=slot.failedHuman=null
  }
  reset(){
    this.release(this.friend)
    this.release(this.team)
    this.friend.look=this.friend.condition=null
  }
  pose(view,g,actor,state,dt){
    const slot=actor===view.friend?this.friend:this.team
    if(slot.actor!==actor){
      this.release(slot)
      slot.actor=actor
    }
    slot.frame=this.queue.frame
    if(slot===this.friend)dress(slot,g,state)
    else if(!validPublicHuman(state.human))state.human=state.humanState=undefined
    if(!state.human)return actor.pose(state,g.time,dt)
    slot.pose=state
    const at=state.helm?.p?state.helm:state.passenger?.p?state.passenger:state
    slot.pixels=this.queue.pixels(view,at)
    actor.samplePose(state,g.time,dt)
    this.queue.show(slot)
  }
  finish(view,g){
    const {queue}=this
    for(const slot of [this.friend,this.team]){
      if(!slot.actor||slot.frame===queue.frame)continue
      // The photo camera deliberately freezes the last gameplay pose.
      // Keep the bank alive even while the subject is hidden in the shot.
      if(g.photo&&slot.actor.humanAvatar&&(slot.actor===view.friend||slot.actor===view.teamRig))queue.active++
      else this.release(slot)
    }
    queue.finish()
  }
}
