import {generateDNA,encodeDNA,decodeDNA,varyDNA,changeBuild} from './dna.js'
import {underwearField} from './physique.js'
import {identity,parseSurvivor} from './identity.js'
import {garments} from './catalogue.js'

const headgear=new Set(['headwear','helmet','eyewear','faceCovering','respirator'])
// Inspection is local to the camera. Never write hidden pieces into a profile.
export function studioIdentity(code,stage,hide){
  const {state,traits}=identity(code,stage)
  const visible=state.items.filter(item=>!headgear.has(garments[item.id].slot))
  const hasHeadgear=state.items.length!==visible.length
  return {state:hide&&hasHeadgear?{...state,items:visible}:state,traits,hasHeadgear}
}

const same=(a,b)=>a.dna===b.dna&&a.outfit===b.outfit

// The 3D preview reads the draft. Only Done commits a profile to New game.
// Keep one history entry per gesture, including a switch between rigs.
export class SurvivorDraft{
  constructor({dna,outfit},seed){
    this.initial=this.profile={dna:dna||generateDNA(seed),outfit}
    this.locks=new Set()
    this.past=[]
    this.future=[]
  }
  get values(){return this.read().values}
  get edited(){return !same(this.profile,this.initial)}
  get canUndo(){return !!this.past.length}
  get canRedo(){return !!this.future.length}
  read(){return decodeDNA(this.profile.dna||this.initial.dna)}
  end(){this.gesture=undefined}
  replace(dna,outfit=this.profile.outfit,gesture){
    const next={dna,outfit}
    if(same(next,this.profile))return
    if(gesture===undefined||this.gesture!==gesture){
      this.past.push(this.profile)
      if(this.past.length>64)this.past.shift()
    }
    this.gesture=gesture
    this.future.length=0
    this.profile=next
  }
  undo(){
    this.end()
    if(!this.canUndo)return
    this.future.push(this.profile)
    this.profile=this.past.pop()
  }
  redo(){
    this.end()
    if(!this.canRedo)return
    this.past.push(this.profile)
    this.profile=this.future.pop()
  }
  choose(outfit){this.replace(this.profile.dna,outfit)}
  original(){this.replace(undefined)}
  custom(){this.replace(this.past.findLast(row=>row.dna)?.dna||this.initial.dna)}
  import(text,rigs){
    const value=parseSurvivor(text,this.profile.outfit,rigs)
    if(!value)return false
    this.replace(value.dna,value.outfit)
    return true
  }
  trait(index,value){
    const data=this.read()
    data.values[index]=value
    if(index===37)data.values[underwearField]=0
    this.replace(encodeDNA(data),this.profile.outfit,index)
  }
  layer(underwear){
    this.trait(underwearField,Number(underwear))
    this.end()
  }
  physique(name){
    this.replace(changeBuild(this.profile.dna||this.initial.dna,name,this.locks))
  }
  lock(index){
    if(this.locks.has(index))this.locks.delete(index)
    else this.locks.add(index)
  }
  random(seed,profile,indices,strength){
    this.replace(varyDNA(this.profile.dna||this.initial.dna,seed,profile,indices,this.locks,strength))
  }
  reset(indices){
    const data=this.read(),base=decodeDNA(this.initial.dna)
    for(const i of indices){
      if(this.locks.has(i))continue
      data.values[i]=base.values[i]
      if(i===37)data.seed=base.seed
    }
    this.replace(encodeDNA(data))
  }
}
