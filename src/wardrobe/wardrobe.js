import {clamp,hash,pick,roll,scale} from '../geo.js'
import {conditions,detail,garments,materials,paired,patterns,presets,slots,zones} from './catalogue.js'
export {stats,properties} from './ratings.js'

// One coordinated palette per outfit. Uniforms, hazard colours and
// ceremonial items keep their own dyes, with modest variations between lots.
const palettes=[
  [0x516759,0x26384b,0xbd8140],[0x8a3942,0x333446,0xd6c096],
  [0xe4dfce,0x415779,0x985238],[0x25475f,0xa18b72,0xdfbb63],
  [0x5d5674,0x33333d,0xb89780],[0x393938,0x55524d,0x805739],
  [0xb7957f,0x2e3941,0xe9dbcc],[0xc17454,0x3a3946,0x3f8681]
]
const eccentric=[0xbc4294,0x405178,0xdcae32]
const civilianDyes=['tee graphicTee polo hoodie cardigan stringer flannel jumper hawaiian satinShirt blouse',
  'jeans cargos gymShorts skinnyJeans cords swimShorts tightPants leggings',
  'beanie snapback daypack runners tie scarf']
const dye=new Map(civilianDyes.flatMap((list,i)=>list.split(' ').map(id=>[id,i])))
const textiles={
  tee:['cotton','polyester'],polo:['cotton','polyester'],hoodie:['cotton','wool'],
  cardigan:['cotton','wool'],jumper:['cotton','wool'],blouse:['cotton','silk'],
  chinos:['cotton','canvas'],cargos:['canvas','nylon'],satinShirt:['silk','polyester']
}
const casualPrints=['plain','plain','plain','stripe','check','graphic']
const fatigue=[
  {worn:.12,blood:.13},
  {worn:.21,blood:.66,dirty:.18},
  {worn:.38,blood:.86,dirty:.32,torn:.46,punctured:.48},
  {worn:.65,blood:.76,dirty:.56,muddy:.44,torn:.65,faded:.4},
  {worn:.82,blood:.62,dirty:.76,muddy:.62,torn:.91,faded:.59,deteriorated:.66,cracked:.5},
  {worn:.99,blood:.4,dirty:.89,torn:1,faded:.86,deteriorated:1,cracked:.86,rusted:.8}
]
const validStage=n=>Number.isInteger(n)&&n>=-1&&n<fatigue.length
const validColor=n=>Number.isInteger(n)&&n>=0&&n<=0xffffff
const amount=n=>Number.isFinite(n)&&n>=0&&n<=1
const record=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
const validCondition=c=>record(c)&&Object.entries(c).every(([k,v])=>conditions.includes(k)&&amount(v))
const check=(ok,message)=>{if(!ok)throw Error('Wardrobe · '+message)}
const known=id=>typeof id==='string'&&Object.hasOwn(garments,id)
const definition=id=>{check(known(id),'unknown garment '+id);return garments[id]}
const template=id=>{
  check(Number.isSafeInteger(id)&&id>0&&presets[id-1]?.id===id,'unknown preset')
  return presets[id-1]
}
const opposite=s=>s==='left'?'right':'left'
const overlap=(s,t)=>s==='both'||t==='both'||s===t
const keyFor=(seed,id)=>hash(id,seed)
function zoneFor(slot,key){
  const side=roll(key,21)<.5?'left':'right'
  if(['footwear','socks'].includes(slot))return side+'Foot'
  if(['kneeProtection','shinProtection','trousers','shorts'].includes(slot))return side+'Knee'
  if(['helmet','headwear','eyewear'].includes(slot))return 'helmet'
  if(['gloves','elbowProtection','forearmProtection'].includes(slot))return side+'Elbow'
  if(slot==='shoulderArmour')return side+'Shoulder'
  if(['coat','jacket','shirt','midlayer','suit'].includes(slot))
    return pick(['torso',side+'Shoulder',side+'Sleeve',side+'Elbow'],key,22)
  return 'torso'
}

// Retain the original condition for reversible preview. An item can pass
// through all stages without accumulating preview damage or losing repairs.
const exposure={headwear:.32,helmet:.38,eyewear:.23,footwear:.37,socks:.25,watch:.31,
  trousers:.62,shorts:.6,skirt:.6,backpack:.51,shoulderBag:.48,gloves:1,faceCovering:.92}
function aged(item,stage,key){
  const {healthy, ...clean}=item
  if(stage===-1)return healthy?{...clean,condition:healthy}:item
  const base=healthy??item.condition,condition={...base}
  const hard=['steel','aluminium','plastic','composite'].includes(item.material)
  for(const [kind,severity] of Object.entries(fatigue[stage])){
    if((kind==='cracked'&&!hard)||(kind==='rusted'&&item.material!=='steel')||(kind==='torn'&&hard))continue
    const fraction=(.57+.62*roll(keyFor(key,kind)))*(1.08-item.quality*.12)
    // Independent spatter leaves some panels readable even at peak damage.
    // Preserve deliberate stains on a preset or an already injured survivor.
    const coverage=kind==='blood'?(exposure[garments[item.id].slot]??.86)*(.58+.55*roll(key,181)):1
    condition[kind]=Math.max(base[kind]||0,clamp(severity*fraction*coverage))
  }
  return {...clean,condition,healthy:base}
}

// Older saves and shop stock have no recorded fabric. Use the very
// same recipe as equip for their icons and any subsequent drops.
export function garmentFabric(state,id){
  const {color,pattern}=makeItem(id,state.seed,template(state.preset))
  return {color,pattern}
}

function makeItem(id,seed,preset){
  const g=definition(id),key=keyFor(seed,id)
  const mix=!!seed&&(preset.id<=15||preset.id===114)
  const palette=roll(seed,83)<.035?eccentric:pick(palettes,seed,84)
  // A dark trouser dye keeps the edges of close-cut leggings legible
  // against a bare ankle or midriff in warm and cool light.
  const fitted=id==='tightPants'||id==='leggings'
  const dyeLot=fitted&&palette[1]===0xa18b72?0x282a35:palette[dye.get(id)]
  const color=preset.colors[id]??(mix&&dye.has(id)?dyeLot:g.color)
  const material=seed&&textiles[id]?pick(textiles[id],key,5):g.material
  const variable=['shirt','midlayer','jacket','coat','dress','trousers','shorts','skirt'].includes(g.slot)
  const pattern=preset.prints[id]??(mix&&['tee','polo','jumper','blouse'].includes(id)?pick(casualPrints,key,6):g.pattern)
  const sleeve=g.sleeve??1
  const fit=(g.fit??1)*(seed&&variable?pick([.97,1,1.032],key,7):1)
  const length=seed&&variable?pick([.95,1,1,1.02],key,8):1
  const quality=seed?.52+.48*roll(key,9):1
  const condition={...preset.condition,...g.condition}
  if(seed&&roll(key,10)<.32)condition.worn??=.08+.28*roll(key,11)
  return {id,color:seed?scale(color,.918+.154*roll(key,1)):color,material,pattern,
    side:g.side??'both',zone:g.stagewear&&sleeve===0?'torso':zoneFor(g.slot,key),condition,quality,fit,length,
    sleeve:seed&&['workShirt','flannel','dressShirt'].includes(id)&&roll(key,12)<.23?.63:sleeve}
}

export function dress(id,seed=0,stage=-1){
  check(Number.isSafeInteger(seed)&&validStage(stage),'invalid seed or stage')
  const preset=template(id)
  return {preset:id,seed,stage,items:preset.items.map(key=>aged(makeItem(key,seed,preset),stage,keyFor(seed,key)))}
}
export function infect(state,stage){
  check(validStage(stage),'invalid stage')
  if(stage===state.stage)return state
  return {...state,stage,items:state.items.map(item=>aged(item,stage,keyFor(state.seed,item.id)))}
}

const fields=['id','color','material','pattern','side','zone','condition','quality','fit','length','sleeve','healthy']
function validItem(i){
  return record(i)&&Object.keys(i).every(k=>fields.includes(k))&&known(i.id)&&
    validColor(i.color)&&typeof i.material==='string'&&Object.hasOwn(materials,i.material)&&
    patterns.includes(i.pattern)&&zones.includes(i.zone)&&amount(i.quality)&&amount(i.sleeve)&&
    Number.isFinite(i.fit)&&i.fit>=.8&&i.fit<=1.25&&Number.isFinite(i.length)&&i.length>=.3&&i.length<=1.1&&
    validCondition(i.condition)&&(i.healthy===undefined||validCondition(i.healthy))&&
    (i.side==='both'||paired.includes(garments[i.id].slot)&&['left','right'].includes(i.side))
}

function incompatible(a,b){
  const left=garments[a.id],right=garments[b.id]
  return (left.occupies.includes(right.slot)||right.occupies.includes(left.slot)||
    left.mates?.[right.slot]?.includes(right.id)===false||right.mates?.[left.slot]?.includes(left.id)===false)&&
    (left.slot!==right.slot||overlap(a.side,b.side))
}
export function conflicts(state,id,overrides={}){
  const g=definition(id)
  const candidate={id,side:overrides.side??g.side??'both'}
  return state.items.filter(i=>incompatible(candidate,i)).map(i=>i.id)
}
export function validate(state){
  check(record(state)&&Number.isSafeInteger(state.seed)&&validStage(state.stage)&&
    Object.keys(state).every(k=>['preset','seed','stage','items'].includes(k))&&
    Array.isArray(state.items)&&state.items.length<=slots.length+paired.length,'invalid state')
  template(state.preset)
  const seen=[]
  for(const i of state.items){
    check(validItem(i),'invalid garment')
    const conflict=seen.find(j=>incompatible(i,j))
    check(!conflict,'incompatible '+i.id+' and '+conflict?.id)
    seen.push(i)
  }
  return state
}
export function remove(state,slot,side='both'){
  check(slots.includes(slot)&&['left','right','both'].includes(side)&&
    (side==='both'||paired.includes(slot)),'invalid removal')
  const items=[]
  for(const i of state.items){
    if(garments[i.id].slot!==slot||!overlap(i.side,side))items.push(i)
    else if(side!=='both'&&i.side==='both')items.push({...i,side:opposite(side)})
  }
  return {...state,items}
}
export function equip(state,id,overrides={}){
  const g=definition(id)
  const item={...aged(makeItem(id,state.seed,template(state.preset)),state.stage,keyFor(state.seed,id)),...overrides,id}
  const next=remove(state,g.slot,item.side)
  next.items.push(item)
  return validate(next)
}
export function edit(state,slot,patch,side='both'){
  check(slots.includes(slot)&&!Object.hasOwn(patch,'id')&&
    (side==='both'||paired.includes(slot)&&['left','right'].includes(side)),'invalid edit')
  let found=false
  const items=state.items.flatMap(i=>{
    if(garments[i.id].slot!==slot||!overlap(side,i.side))return [i]
    found=true
    if(side!=='both'&&i.side==='both')return [{...i,side:opposite(side)},{...i,...patch,side}]
    return [{...i,...patch}]
  })
  check(found,'empty slot '+slot)
  return validate({...state,items})
}
export function transfer(from,to,slot,side='both'){
  const moved=from.items.filter(i=>garments[i.id].slot===slot&&overlap(side,i.side))
  check(moved.length&&from!==to,'empty slot or same recipient')
  const source=remove(from,slot,side)
  // Never silently discard the recipient's inventory on transfer.
  const additions=moved.map(i=>({...i,side:side==='both'?i.side:side,condition:{...i.condition}}))
  return [source,validate({...to,items:[...to.items,...additions]})]
}
export function damage(state,slot,kind,delta,zone){
  check(slots.includes(slot)&&conditions.includes(kind)&&Number.isFinite(delta)&&(zone===undefined||zones.includes(zone)),'invalid damage')
  const side=zone?.startsWith('left')?'left':zone?.startsWith('right')?'right':'both'
  return {...state,items:state.items.flatMap(i=>{
    if(garments[i.id].slot!==slot||!overlap(i.side,side))return [i]
    const changed={...i,zone:zone??i.zone,condition:{...i.condition,[kind]:clamp((i.condition[kind]||0)+delta)}}
    return paired.includes(slot)&&side!=='both'&&i.side==='both'?
      [{...i,side:opposite(side)},{...changed,side}]:[changed]
  })}
}

// A versioned local save is self-contained. IDs stay stable when a new
// mesh is inserted or the procedural defaults change in a later release.
export function serialize(state){
  return JSON.stringify([1,validate(state)])
}
export function deserialize(text){
  check(typeof text==='string'&&text.length<=65536,'invalid save length')
  const row=JSON.parse(text)
  check(Array.isArray(row)&&row.length===2&&row[0]===1,'unsupported save version')
  return validate(row[1])
}

// Accept a renderer-supplied mesh registry for asset checks. Data/relay
// tests can run the structural checks without importing three or WebGL.
export function validateCatalogue(hasAsset=()=>true,stock=garments,looks=presets){
  check(detail.budgets.length===3&&[...detail.budgets,detail.assemblies,detail.retention,detail.demotion]
    .every(n=>Number.isInteger(n)&&n>0),'invalid detail budget')
  for(const name of detail.culled)check(slots.includes(name),'invalid distant slot '+name)
  for(const id of detail.silhouettes)check(presets[id-1]?.id===id,'invalid distant silhouette '+id)
  for(const [id,g] of Object.entries(stock)){
    check(g.id===id&&g.name&&slots.includes(g.slot)&&Array.isArray(g.occupies)&&
      g.occupies.includes(g.slot)&&g.occupies.every(slot=>slots.includes(slot)),'invalid slot '+id)
    check(Object.hasOwn(materials,g.material)&&validColor(g.color)&&patterns.includes(g.pattern),'invalid material '+id)
    check(g.coverage===undefined||amount(g.coverage),'invalid coverage '+id)
    for(const [slot,choices] of Object.entries(g.mates||{})){
      check(slots.includes(slot)&&Array.isArray(choices)&&choices.length&&choices.every(key=>stock[key]?.slot===slot),
        'invalid equipment pairing '+id)
    }
    check(hasAsset(g.style,g.slot),'missing asset '+id)
  }
  for(const [index,p] of looks.entries()){
    check(p.id===index+1&&p.name&&p.items.length>=2&&p.items.every(id=>Object.hasOwn(stock,id)),'incomplete preset '+p.id)
    check(!!p.stagewear===p.items.some(id=>stock[id].stagewear),'invalid costume access '+p.id)
    const covers=new Set(p.items.map(id=>stock[id].slot))
    check(['trousers','shorts','skirt','dress','suit','costume','underwear'].some(s=>covers.has(s))&&
      (['shirt','midlayer','jacket','coat','dress','suit','costume','undershirt'].some(s=>covers.has(s))||p.coverage?.bareChest)&&
      (covers.has('footwear')||p.coverage?.barefoot),'missing clothing '+p.id)
    check(Object.keys({...p.colors,...p.prints}).every(id=>p.items.includes(id)),'unknown dye target '+p.id)
    const items=p.items.map(id=>makeItem(id,0,p))
    validate({preset:p.id,seed:0,stage:-1,items})
  }
  return true
}
