import {sourceCount} from './outfit-pack.js'

// Each compiled piece references a small fraction of the body. Include
// landmarks used by writeFit, including the eyes and jaw moving the hair.
// Items are immutable and shared by all fitted actors on this detail level.
const dependencies=new WeakMap()
function affected(item,morph){
  let ids=dependencies.get(item)
  if(!ids){
    ids=new Uint8Array(sourceCount)
    for(const i of item.ref)ids[i]=1
    if(item.id==='shorts'||item.id==='briefs')ids[4374]=1
    for(let j=0;j<9;j+=3)ids[item.scale[j]]=ids[item.scale[j+1]]=1
    if(['hair','lashes','mouth','hat','top','outer'].includes(item.slot)){
      for(const i of [881,791,5399,11998,962,5320,17916,17921])ids[i]=1
    }
    if(item.slot==='mouth')for(const i of [474,493,520,540])ids[i]=1
    // lidTravel can change a lash's excursion without moving its root.
    if(item.slot==='lashes'||item.slot==='brows'){
      for(const i of [1,44,0,41,54,47,57,50])ids[i]=ids[i+6784]=1
    }
    dependencies.set(item,ids)
  }
  for(let j=0;j<morph.changedCount;j++)if(ids[morph.changes[j]])return true
  return false
}

export function cutChanged(batch,morph){
  if(!morph||batch.morph!==morph)return true
  if(batch.revision===morph.version)return false
  if(batch.revision+1!==morph.version||!morph.changes||!morph.changedCount||morph.changedCount>4096)return true
  return batch.spans.some(({item})=>affected(item,morph))
}

// Compare primitive values. The editor and the game can mutate a style or
// a condition record between samples, so comparing references loses edits.
export function dimensions(name,style,state,cut){
  if(name==='hair')return [style.hairLength,style.hairVolume,style.beardLength,state.beardGrowth,cut.hat].join('/')
  if(name==='cloth')return style.bottom
}

export function palette(name,s){
  if(name==='hair')return [s.hairColor,s.browColor,s.beardColor].join('/')
  if(name==='eyes')return [s.irisLeft,s.irisRight].join('/')
  if(name==='cloth')return [s.topColor,s.outerColor,s.bottomColor,s.feetColor,s.hatColor,s.underwearColor,
    s.topPattern,s.outerPattern,s.bottomPattern,s.feetPattern,s.hatPattern,s.pattern,!!s.fabric].join('/')
  return s.mouthColor
}
