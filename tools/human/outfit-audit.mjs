import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import sharp from 'sharp'
import {AnimationMixer,Texture} from 'three'
import {generateAppearance} from '../../Elsewhere/characters/appearance.js'
import {createMorph,decodeCore} from '../../src/human/core.js'
import {decodeRig} from '../../src/human/rig.js'
import {AdaptiveSkeleton} from '../../src/human/pose.js'
import {motionClips} from '../../src/stride.js'
import {decodeOutfit,fitOutfit} from '../../src/human/outfit.js'
import {fitGear,gearCover} from '../../src/human/gear.js'
import {dress,equip} from '../../src/wardrobe/wardrobe.js'
import {motionReference} from './benchmark.mjs'

const file=name=>gunzipSync(readFileSync(new URL('../../assets/human/'+name+'.bin',import.meta.url)))

import {inspectCoverage} from '../../src/human/outfit-coverage.js'

const kits=[
  ['combatHelmet','gasMask','vest','daypack','tacticalGloves','kneePads','watch'],
  ['safetyGlasses','surgicalMask','beanie','medicPack','medicalGloves','radio','belt'],
  ['workGloves','hardHat','toolRig','safetyGlasses','dutyBelt','kneePads','radio'],
  ['riotHelmet','plateCarrier','assaultPack','riotShield','pauldrons','elbowPads','shinPads','leatherGloves'],
  ['fedora','spectacles','cross','watch','tie','satchel']
]
export async function auditOutfits({seeds=8,people,output,gear=false,lod=0,bottom='pants',trace=false,
  width=246,height=354,phase=.29,angles=[0,.6,1.6,Math.PI]}={}){
  if(people){
    if(!Array.isArray(people)||!people.every(n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff))
      throw Error('Invalid coverage seeds')
    seeds=people.length
  }
  if(!Number.isInteger(seeds)||seeds<1||!Number.isInteger(lod)||lod<0||lod>3||
    !Array.isArray(angles)||angles.length!==4||!angles.every(Number.isFinite)||
    !Number.isFinite(phase)||phase<0||phase>1||
    ![width,height].every(n=>Number.isInteger(n)&&n>0))throw Error('Invalid coverage view')
  const core=decodeCore(file('core')),rig=decodeRig(file('rig')),morph=createMorph(core)
  const surface={...core,index:core.lods[lod]}
  const pack=await decodeOutfit(file('outfit'),async()=>new Texture())
  const {scene,skeleton,animations}=await motionReference()
  const mixer=new AnimationMixer(scene),{clips}=motionClips(animations,skeleton,'hiker',true)
  const pose=new AdaptiveSkeleton(rig,skeleton)
  const rows=[],images=[]
  const poses=['Standing','Sprint_Loop','Crouch_Idle_Loop','Standing']
  let fit,kit
  try{
    for(let i=0;i<seeds;i++){
      const person=generateAppearance(people?.[i]??41+i),style=person.style
      style.top=['shirt','longshirt','vest','shirt'][i%4]
      style.bottom=bottom
      style.outer=['none','none','none','jacket','coat'][i%5]
      style.feet=i%2?'shoes':'boots'
      Object.assign(style,{topColor:0x83b7b8,bottomColor:0x526589,outerColor:0x71856c})
      const body={...rig,positions:morph.set(person.morphs)}
      const wardrobe=gear?kits[i%kits.length].reduce((s,id)=>equip(s,id),{...dress(1,10+i),items:[]}):undefined
      fit=fitOutfit(pack,body,person,fit,{lod,...gearCover(wardrobe)})
      pose.fit(body.positions)
      if(gear){
        kit=fitGear(pose,wardrobe,kit,{core,rig,outfit:fit,lod})
        fit.gear=kit
        for(let j=0;j<kit.hidden.length;j++)fit.hidden[j]|=kit.hidden[j]
      }
      for(const [col,key] of poses.entries()){
        const action=mixer.clipAction(clips[key]).play()
        mixer.setTime(phase*clips[key].duration)
        pose.follow({ground:true,grip:key==='Crouch_Idle_Loop'})
        pose.root.updateMatrixWorld(true);pose.skeleton.update()
        const angle=angles[col]
        const {pixels,gaps,leaks,area,contacts}=inspectCoverage(surface,rig,pose,fit,{width,height,angle,trace,
          protectedAt:bottom==='pants'?(x,y)=>y>.122&&y<.461&&Math.abs(x)<.125||y>-.618&&y<.093&&Math.abs(x)<.275:undefined})
        rows.push({seed:person.seed,pose:key,angle,gaps,leaks,area,...(trace?{contacts}:{})})
        if(output)images.push({input:pixels,raw:{width,height,channels:3},top:i*height,left:col*width})
        action.stop()
      }
    }
    if(output)await sharp({create:{width:width*poses.length,height:height*seeds,channels:3,background:'#20252b'}})
      .composite(images).png().toFile(output)
    return rows
  }finally{
    kit?.dispose();fit?.dispose();pack.dispose();pose.dispose();mixer.stopAllAction()
  }
}

export const coverageCases=[
  {people:Array.from({length:14},(_,i)=>41+i),angles:[0,.6,1.6,Math.PI],phase:.29,width:246,height:354},
  {people:[4126974204,3209052962,3507807624,1090324395,739030,120032],angles:[.3,-.5,-2.6,2.7],
    phase:.63,width:302,height:454}
]

export async function coverageSweep(){
  const reports=[]
  for(const inputs of coverageCases){
    const rows=[]
    for(const lod of [0,1,2,3])for(const bottom of ['pants','shorts','none','skirt']){
      const views=await auditOutfits({...inputs,lod,bottom,trace:true})
      const sum=key=>views.reduce((n,row)=>n+row[key],0)
      if(views.some(row=>!row.area))throw Error('Empty silhouette')
      rows.push({lod,bottom,views:views.length,area:sum('area'),leaks:sum('leaks'),gaps:sum('gaps'),
        largestGapFraction:Math.max(...views.map(r=>r.gaps/r.area)),cases:views.filter(row=>row.leaks)})
    }
    reports.push({inputs,rows})
  }
  return reports
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]==='--sweep'){
    const reports=await coverageSweep()
    console.log(JSON.stringify(reports,null,2))
    if(reports.some(r=>r.rows.some(row=>row.leaks)))process.exitCode=1
  }else await sheet()
}

async function sheet(){
  const seeds=Number(process.argv[2]||8)
  if(!Number.isInteger(seeds)||seeds<1||seeds>64)throw Error('Select 1–64 seeds per diagnostic sheet')
  const param=(key,value)=>process.argv.find(s=>s.startsWith('--'+key+'='))?.split('=')[1]??value
  const lod=Number(param('lod',0)),bottom=param('bottom','pants')
  if(!Number.isInteger(lod)||lod<0||lod>3)throw Error('LOD must be 0, 1, 2 or 3')
  if(!['pants','shorts','skirt','none'].includes(bottom))throw Error('Unknown legwear')
  const trace=process.argv.includes('--trace')
  const output=process.argv[3]?.startsWith('--')?undefined:process.argv[3]
  const rows=await auditOutfits({seeds,output,gear:process.argv.includes('--gear'),lod,bottom,trace})
  console.table(rows.map(row=>({...row,...(trace?{contacts:row.contacts.length}:{})})))
  if(trace)for(const row of rows)if(row.leaks)console.log(JSON.stringify(row))
}
