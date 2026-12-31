// Local, read-only transfer of Humanoit v3 control values. Neither the
// attachment store nor embedded project code is part of the game format.
import {unzipSync} from 'three/addons/libs/fflate.module.js'
import {controls,defaults} from './parameters.js'
import {faceControls} from './face.js'

const maxArchive=256000000,maxManifest=2700000
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const clamp=x=>Math.round(Math.max(-100,Math.min(100,x)))

function manifest(bytes){
  if(bytes[0]!==80||bytes[1]!==75)return bytes
  let count=0,found=false
  const files=unzipSync(bytes,{filter:f=>{
    if(++count>4096)throw Error()
    if(f.name!=='project.json')return false
    if(found||!f.originalSize||f.originalSize>maxManifest||f.size>maxManifest+4096)throw Error()
    found=true
    return true
  }})
  return files['project.json']
}

function number(value,min,max){
  if(!Number.isFinite(value)||value<min||value>max)throw Error('A Humanoit control is outside its supported range.')
  return value
}
function extract(input,fields,out){
  for(const {id,min,max} of fields)if(Object.hasOwn(input,id)){
    const v=number(input[id],min,max)
    out[id]=id==='height'?Math.round(v*10)/10:Math.round(v)
  }
}

// Numeric IDs in Humanoit's src/epic/ranges.js name tape measurements
// rather than Momentum sliders. Estimate signed proportions against a
// 173 cm reference. Unpinned measurements leave the existing build alone.
// Each row lists the control, neutral circumference/length and half range.
const tape={
  1:['chest',94,32],2:['bust',19,8],3:['depth',82,31],4:['waist',81,38],
  6:['legLength',80,16],7:['hips',96,26],8:['seat',85,26],10:['neckWidth',36,13],
  11:['thighs',54,22],12:['knees',36,12],13:['calves',36,14],17:['upperArms',29,15],
  19:['wrists',17,6],20:['torsoLength',38,11],21:['shoulders',37,14],
  24:['neckLength',10,6],25:['forearms',25,11],26:['handSize',20,7]
}
function measurements(input,height){
  const out={}
  if(Object.hasOwn(input,0))out.height=Math.round(number(input[0],145,210)*10)/10
  const scale=(out.height??height)/173
  const delta=(id,centre,span)=>(number(input[id],.01,350)/scale-centre)/span
  for(const [id,[key,centre,span]] of Object.entries(tape)){
    if(Object.hasOwn(input,id))out[key]=clamp(100*delta(id,centre,span))
  }
  const arms=[]
  if(Object.hasOwn(input,15))arms.push(delta(15,29,11))
  if(Object.hasOwn(input,16))arms.push(delta(16,24,10))
  if(arms.length)out.armLength=clamp(100*arms.reduce((a,b)=>a+b)/arms.length)
  for(const [id,key,gain] of [[27,'fullness',65],[28,'frame',-50],[29,'muscle',65]]){
    if(Object.hasOwn(input,id))out[key]=clamp(gain*number(input[id],-20,20))
  }
  return out
}

export function projectSettings(doc,height=173){
  if(!object(doc)||doc.version!==3||!['momentum','epic'].includes(doc.engine))
    throw Error('Choose a Humanoit v3 project with Momentum or MetaHuman controls.')
  const targets=doc.targets??{},face=doc.head?.values??{}
  if(!object(targets)||!object(face))throw Error('Invalid Humanoit controls.')
  const named=doc.engine==='momentum'
  const values=named?{}:measurements(targets,height)
  if(named){
    extract(targets,controls,values)
    // Momentum stores the edited fields only. An explicitly neutral
    // project can be applied even if it has no nonzero targets.
    if(Object.keys(values).length||(doc.preset==='neutral'&&object(doc.targets)&&!Object.keys(targets).length)){
      for(const [id,value] of Object.entries(defaults))values[id]??=value
    }
  }
  const bodyCount=Object.keys(values).length
  extract(face,faceControls,values)
  const faceCount=Object.keys(values).length-bodyCount
  if(Object.hasOwn(doc.detail??{},'age'))values.age=Math.round(number(doc.detail.age,20,80))
  if(!Object.keys(values).length)
    throw Error('No transferable controls. Pin body measurements or edit facial sliders in Humanoit first.')
  return {values,bodyCount,faceCount,engine:named?'Momentum':'MetaHuman · approximate fit'}
}

export async function readProject(file,height){
  if(!file?.size||file.size>maxArchive)throw Error('Choose a Humanoit file up to 256 MB.')
  let doc
  try{
    const bytes=manifest(new Uint8Array(await file.arrayBuffer()))
    if(!bytes?.length||bytes.length>maxManifest)throw Error()
    doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
  }catch{
    throw Error('Could not read this file. Choose a .humanoit project or its project.json.')
  }
  return projectSettings(doc,height)
}
