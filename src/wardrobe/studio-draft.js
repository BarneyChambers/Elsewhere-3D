import {encodeAppearance} from '../../Elsewhere/characters/appearance.js'
import {encodeDNA,decodeDNA,varyDNA,changeBuild} from './dna.js'
import {underwearField} from './physique.js'
import {identity,parseSurvivor,starterDNA,survivorCode} from './identity.js'
import {publicHuman} from '../dna-format.mjs'
import {garments} from './catalogue.js'

const headgear=new Set(['headwear','helmet','eyewear','faceCovering','respirator'])
// Inspection is local to the camera. Never write hidden pieces into a profile.
export function studioIdentity(code,stage,hide){
  const {state,traits}=identity(code,stage)
  const visible=state.items.filter(item=>!headgear.has(garments[item.id].slot))
  const hasHeadgear=state.items.length!==visible.length
  return {state:hide&&hasHeadgear?{...state,items:visible}:state,traits,hasHeadgear}
}

const same=(a,b)=>a.dna===b.dna&&a.outfit===b.outfit&&a.human===b.human

// The 3D preview reads the draft. Only Done commits a profile to New game.
// Keep one history entry per gesture, including a switch between rigs.
export class SurvivorDraft{
  constructor({dna,outfit,human}){
    this.initial=this.profile={dna,outfit,...human&&{human}}
    this.locks=new Set()
    this.past=[]
    this.future=[]
  }
  // Resolve a starter for editing without committing it as a custom look.
  // Switching people before the first edit should switch the whole profile.
  get code(){return this.profile.dna??starterDNA(this.profile.outfit)}
  get values(){return this.read().values}
  get edited(){return !same(this.profile,this.initial)}
  get canUndo(){return !!this.past.length}
  get canRedo(){return !!this.future.length}
  read(){return decodeDNA(this.code)}
  end(){this.gesture=undefined}
  replace(dna,outfit=this.profile.outfit,gesture,human){
    const next={dna,outfit,...human&&{human}}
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
  sculpt(person,gesture,outfit=this.profile.outfit){
    this.replace(this.profile.dna,outfit,gesture,person&&encodeAppearance(person))
  }
  restoreDetailed(starter){
    const {outfit,dna,human}=this.initial
    this.replace(dna,outfit,undefined,human??starter)
  }
  shareCode(includeLocal=false){
    const {human}=this.profile
    if(!human)return survivorCode({...this.profile,dna:this.code})
    return survivorCode({...this.profile,human:includeLocal?human:publicHuman(human)})
  }
  loadFavourite(code,rigs){
    const value=parseSurvivor(code,this.profile.outfit,rigs)
    if(!value?.human)return false
    // First-generation portraits held only the H1 string. Keep the
    // current animation reference and classic fallback for those entries.
    this.replace(code===value.human?this.profile.dna:value.dna,value.outfit,undefined,value.human)
    return true
  }
  choose(outfit){this.replace(this.profile.dna,outfit,undefined,this.profile.human)}
  resetLook(){this.replace(undefined)}
  import(text,rigs){
    const value=parseSurvivor(text,this.profile.outfit,rigs)
    if(!value)return false
    this.replace(value.dna,value.outfit,undefined,value.human)
    return true
  }
  edit(dna,gesture){
    // A no-op or a section reset must not pin the current starter's code
    // to a different rig when the player next changes their selection.
    const {outfit}=this.profile
    this.replace(!this.initial.dna&&dna===starterDNA(outfit)?undefined:dna,outfit,gesture)
  }
  trait(index,value){
    const data=this.read()
    data.values[index]=value
    if(index===37)data.values[underwearField]=0
    this.edit(encodeDNA(data),index)
  }
  layer(underwear){
    this.trait(underwearField,Number(underwear))
    this.end()
  }
  physique(name){
    this.edit(changeBuild(this.code,name,this.locks))
  }
  lock(index){
    if(this.locks.has(index))this.locks.delete(index)
    else this.locks.add(index)
  }
  random(seed,profile,indices,strength){
    this.edit(varyDNA(this.code,seed,profile,indices,this.locks,strength))
  }
  reset(indices){
    const data=this.read(),base=decodeDNA(this.initial.dna??starterDNA(this.profile.outfit))
    for(const i of indices){
      if(this.locks.has(i))continue
      data.values[i]=base.values[i]
      if(i===37)data.seed=base.seed
    }
    this.edit(encodeDNA(data))
  }
}
