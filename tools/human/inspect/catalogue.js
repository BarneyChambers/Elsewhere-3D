import {
  decodeAppearance,encodeAppearance,modifiers,normalizeAppearance,populationAt,profileNames,
  relatedAppearance,stateDefaults,styleOptions
} from '../../../Elsewhere/characters/appearance.js'
import {emotions,visemes} from '../../../src/human/face.js'
import {rollCharacter,ageCharacter} from '../../../src/human/creator.js'
import {fittingGear,fromStarter,gearChoices,visibleControls} from '../../../src/human/editor-model.js'
import {garments,presets} from '../../../src/wardrobe/catalogue.js'
import {dress} from '../../../src/wardrobe/wardrobe.js'
import {starterDNA} from '../../../src/wardrobe/identity.js'

export const starters=['hiker','female-mechanic','fisherman']
export const defaultWeights=Object.fromEntries(profileNames.map(name=>[name,name==='Civilian'?10:1]))
export const lights=['Studio','Overcast','Sunset','Moonlight','Side light','Backlight']
export const kits=new Map(presets.filter(p=>p.items.every(id=>garments[id].slot!=='costume'))
  .map(p=>[p.id+' · '+p.name,p.id]))
export const equipment=[...gearChoices.slice(1),...kits.keys()]
export function previewKit(person,kit){
  if(!kit||kit==='Own outfit')return
  const overlay=fittingGear(kit,person.seed,person.state.infection)
  if(overlay)return overlay
  if(!kits.has(kit))throw Error('Unknown equipment preset')
  return dress(kits.get(kit),person.seed,person.state.infection)
}
export const initialView={
  kit:'Own outfit',
  framing:'Face',light:'Studio',angle:-12,zoom:1,clip:'Neutral',phase:.34,mood:'Rest',viseme:'None',
  intensity:1,gazeX:0,gazeY:0,lod:0,shade:'Surface',joint:'head',skeleton:false,grip:false,blink:0,curl:.12
}

const required={top:'shirt',bottom:'pants',feet:'shoes'}
const gated=new Set(modifiers.filter(m=>m.adult).map(m=>m.id))
export const controls=[
  ...visibleControls({mode:'Expert',region:'All'}).filter(m=>m.id!=='underwearColor').map(m=>
    m.id in required?{...m,choices:m.choices.filter(id=>id!=='none')}:m),
  ...Object.keys(stateDefaults).map(id=>({id,label:id.replace(/([A-Z])/g,' $1'),category:'condition',state:true,
    min:id==='weightDelta'||id==='infection'?-1:0,max:id==='infection'?5:1,default:stateDefaults[id]}))
]

// The standalone public build deliberately has neither the optional model
// pack nor a way to inspect its channels. Imports pass the same gate as edits.
export function preset(input){
  const p=typeof input==='string'?decodeAppearance(input.trim()):normalizeAppearance(input)
  for(const id of gated)delete p.morphs[id]
  for(const [id,fallback] of Object.entries(required))if(p.style[id]==='none')p.style[id]=fallback
  return p
}
export function setControl(person,m,value,linked=true){
  if(!controls.includes(m))throw Error('Unknown inspector control')
  if(m.id==='age'&&value>=m.min&&value<=m.max)return preset(ageCharacter(person,value))
  const key=m.style?'style':m.state?'state':'morphs'
  const part={...person[key],[m.id]:value}
  if(linked&&m.mirror)part[m.mirror]=value
  return preset({...person,[key]:part})
}

export const starter=name=>preset(fromStarter(name,starterDNA(name)))
export const newPerson=(seed,profile,options={})=>preset(rollCharacter(seed,profile,options))
export const facePages=8
export const facesPerPage=30
export const sheetLabels={
  faces:'Population',structure:'Face structure',builds:'Body profiles',extremes:'Slider limits',clothing:'Wardrobe',equipment:'Issued equipment',moods:'Expressions',
  speech:'Speech shapes',motion:'Animation',infection:'Deterioration',skin:'Skin tones',ageing:'Age and frame',eyes:'Iris and eyelids',hair:'Haircuts',headwear:'Hat fit',
  details:'Detail levels',lights:'Lighting',family:'Relatives',materials:'Surface layers'
}

function modified(p,{morphs,style,state}){
  return preset({...p,morphs:{...p.morphs,...morphs},style:{...p.style,...style},state:{...p.state,...state}})
}
const shots=[
  ['Neutral',0],['Idle_Loop',.24],['walk',.12],['Sprint_Loop',.18],
  ['Crouch_Fwd_Loop',.35],['Jump_Loop',.62],['PickUp_Table',.43],['Pistol_Aim_Neutral',.3],
  ['Punch_Cross',.36],['Sitting_Idle_Loop',.4],['Driving_Loop',.25],['Death01',.83]
]
const baseAge=person=>person.morphs.age??30
const tag=person=>person.profile+' · '+baseAge(person)+' y'
export const multipage=id=>id==='faces'||id==='structure'
export function clipInputs(clip){
  const grip=/^(Pistol|Driving|Sword|Interact|PickUp)/.test(clip)
  const curl=clip.startsWith('Punch')?1:grip?.74:.12
  return {clip,grip,curl}
}

// Each tile is a reproducible instruction for the same renderer as the live
// view. Only the population and wardrobe sheets roll independent characters.
export function sheetPlan(id,{person,page=0,weights=defaultWeights,options={}}){
  if(!Object.hasOwn(sheetLabels,id))throw Error('Unknown contact sheet')
  if(!Number.isInteger(page)||page<0||page>=(multipage(id)?facePages:1))throw Error('Invalid sheet page')
  const p=preset(person),seed=p.seed,tiles=[]
  const plan={id,page,title:sheetLabels[id],seed,columns:4,width:292,height:286,tiles}
  const add=(person,title,subtitle,view={})=>tiles.push({person,title,subtitle,
    view:{...initialView,angle:0,...view}})
  const body={framing:'Body',clip:'Idle_Loop',angle:-14}
  const plain=modified(p,{style:{hat:'none',beard:'none',stubble:0},state:stateDefaults})
  // Population sheets replay the public atlas stream by address.
  // Keep those H1 codes exact. Playable builds and starter tiles use newPerson.
  const population=(i)=>preset(populationAt(seed,i,{...options,weights}))
  switch(id){
    case 'faces': case 'structure':
      Object.assign(plan,{columns:6,width:232,height:226})
      for(let i=0;i<facesPerPage;i++){
        const q=population(page*facesPerPage+i)
        if(id==='faces')add(q,tag(q),'#'+q.seed,{angle:(i%3-1)*16})
        else add(modified(q,{style:{hair:'none',hat:'none',beard:'none',stubble:0}}),tag(q),'#'+q.seed)
      }
      break
    case 'builds':
      Object.assign(plan,{columns:4,height:382})
      for(const name of profileNames){
        const q=newPerson(seed,name,options)
        add(q,name,'Age '+baseAge(q),{...body,scaleMetres:2.18})
      }
      for(const name of starters){
        const q=starter(name)
        add(q,name,'Starter · '+baseAge(q)+' y',{...body,scaleMetres:2.18})
      }
      break
    case 'extremes':{
      plan.height=360
      const sample=modified(p,{style:{top:'shirt',bottom:'pants',outer:'none',hat:'none'}})
      const limit=(title,morphs)=>add(modified(sample,{morphs}),title,'',{...body,scaleMetres:2.36})
      for(const id of ['height','weight','muscle','proportions']){
        for(const v of [0,1])limit(id+' · '+v,{[id]:v})
      }
      for(const [height,weight] of [[0,0],[0,1],[1,0],[1,1]])
        limit('H '+height+'   /   W '+weight,{height,weight})
      break
    }
    case 'clothing':
      plan.height=360
      for(let i=0;i<12;i++){
        const style={top:styleOptions.top[i%3],bottom:styleOptions.bottom[(i+Math.floor(i/3))%3],
          feet:styleOptions.feet[i%2],hat:styleOptions.hat[(i+1)%3],outer:styleOptions.outer[Math.floor(i/4)]}
        const q=modified(population(4096+i),{style})
        add(q,(style.outer==='none'?style.top:style.outer)+' / '+style.bottom,'#'+q.seed,
          {...body,clip:['Idle_Loop','walk','Crouch_Idle_Loop'][i%3],angle:[-25,35,145,0][i%4]})
      }
      break
    case 'moods':
      plan.columns=3
      for(const mood of ['Rest',...Object.keys(emotions)])add(p,mood,'',{mood})
      break
    case 'speech':
      plan.columns=3
      for(const viseme of ['None',...Object.keys(visemes)])add(plain,viseme,'',{viseme})
      break
    case 'motion':
      Object.assign(plan,{width:340,height:354})
      for(const [clip,phase] of shots)add(p,clip,clip==='Neutral'?'Rest pose':Math.round(phase*100)+'% of clip',
        {...body,...clipInputs(clip),phase,angle:clip==='Death01'?74:clip==='Neutral'?0:35})
      break
    case 'infection':
      for(let i=-1;i<=5;i++){
        const state={infection:i,wear:(i+1)/6,dirt:(i+1)/7,blood:(i+1)/9}
        const q=modified(p,{state:{...stateDefaults,...state}})
        add(q,i<0?'Healthy':'Stage '+i,'Same identity',{framing:'Bust',clip:'Idle_Loop',angle:10})
      }
      break
    case 'skin':
      for(let i=0;i<12;i++){
        const tone=(i%6)/5,undertone=i<6?.15:.85
        add(modified(plain,{style:{tone,undertone,skinTint:0xffffff}}),'Tone '+tone,'Undertone '+undertone)
      }
      plan.columns=6;plan.width=240
      break
    case 'ageing': {
      // The middle pair in each row is one wire step apart. Keep the
      // camera, expression and every unedited control identical.
      Object.assign(plan,{columns:6,width:252,height:256})
      const view={angle:-12,zoom:1.04}
      for(const age of [18,39,58.99,59,72,90])
        add(modified(plain,{morphs:{age}}),'Age '+age,'Same frame',view)
      for(const gender of [0,.25,1499/3000,.5,.75,1])
        add(modified(plain,{morphs:{gender}}),'Frame '+Number((100*gender).toFixed(2))+'%','Age '+baseAge(plain),view)
      break
    }
    case 'eyes': {
      Object.assign(plan,{width:306,height:216})
      const eye=(title,subtitle,changes={},pose={})=>{
        const {iris=0x6d91ae,...values}=changes
        const style={irisLeft:iris,irisRight:iris,irisSize:.5,pupilSize:.5,...values}
        add(modified(plain,{style}),title,subtitle,{framing:'Eye',zoom:1.08,...pose})
      }
      for(const [title,iris] of [['Umber',0x56352b],['Amber',0xb87534],['Green',0x657e56],['Blue',0x6d91ae]])
        eye(title,'#'+iris.toString(16).padStart(6,'0'),{iris})
      for(const [id,label] of [['irisSize','Iris'],['pupilSize','Pupil']])
        for(const v of [0,1])eye(label,v?'Maximum':'Minimum',{[id]:v})
      for(const gazeX of [-1,1])eye('Gaze',gazeX<0?'Across −1':'Across +1',{},{gazeX})
      for(const blink of [.5,1])eye('Blink',Math.round(100*blink)+'%',{},{blink})
      break
    }
    case 'hair':
      for(const hair of styleOptions.hair)add(modified(plain,{style:{hair}}),hair,'',{angle:-25,zoom:.85})
      break
    case 'headwear':
      Object.assign(plan,{columns:6,width:235,height:236})
      for(const hair of styleOptions.hair){
        for(const hat of styleOptions.hat)if(hat!=='none'){
          const q=modified(plain,{style:{hair,hat,hairVolume:1,hairLength:1}})
          add(q,hair,hat,{angle:hat==='cap'?-32:22,zoom:.86})
        }
      }
      break
    case 'details':
      for(const framing of ['Body','Scale','Face'])for(let lod=0;lod<4;lod++){
        const pixels=[320,200,115,60][lod]
        if(framing==='Scale')add(p,'LOD '+lod+'  /  '+pixels+' px','Native canvas',{...body,lod,nativeHeight:pixels})
        else add(p,'LOD '+lod,framing==='Face'?'Magnified face':framing,{...body,framing,lod})
      }
      plan.height=370
      break
    case 'equipment':
      plan.height=396
      for(const [i,id] of [16,33,62,44,4,24,18,76,51,79,9,109].entries()){
        const entry=presets[id-1],kit=id+' · '+entry.name
        const state=i===1?{infection:2,dirt:.26}:i===2?{wetness:.86,dirt:.2}:i===3?{wear:.66}:{}
        const q=modified(population(2048+i),{state})
        const angle=[-26,18,154,-38][i%4]
        const note=['Safety gear','Infected','Wet pack','Field wear'][i]||entry.items.length+' pieces'
        add(q,entry.name,note,{...body,kit,angle,clip:i%2?'walk':'Idle_Loop',phase:.26})
      }
      break
    case 'lights':
      for(const light of lights)add(p,light,'',{light,angle:-16})
      plan.columns=3
      break
    case 'family':
      for(let i=0;i<8;i++){
        const q=i?preset(relatedAppearance(p,(seed+i)>>>0,options)):p
        add(q,i?'Relative '+i:'Reference',tag(q))
      }
      break
    case 'materials':
      Object.assign(plan,{width:414,height:392})
      for(const name of ['Clean','freckles','pores','wrinkles','moles','birthmarks','scars','stubble',
        'sun','sweat','wetness','bruising','dirt','blood','scarring','wear']){
        const style={freckles:0,pores:0,wrinkles:0,scars:0,moles:0,stubble:0,birthmarks:0},state={}
        if(name!=='Clean')(name in stateDefaults?state:style)[name]=1
        add(modified(plain,{style,state}),name,'',{framing:name==='wear'?'Bust':'Face',zoom:1.36})
      }
      break
  }
  return plan
}

export function batchCodes(plan){
  return plan.tiles.map(({title,person,view})=>({title,seed:person.seed,profile:person.profile,
    human:encodeAppearance(person),view}))
}
