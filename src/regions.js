import {isShire} from '../Elsewhere/src/shires.js'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {languages} from '../Elsewhere/src/languages.js'
import {site} from '../Elsewhere/src/network.js'
import {riverProximity} from '../Elsewhere/src/drainage.js'
import {hash,clamp,centroid,clip,dist2,middle,pad,scale} from './geo.js'
import {districtFor,maxTowerStoreys} from '../Elsewhere/src/districts.js'
import {districtPalette} from './district-palette.js'
import {buildingHeight} from '../Elsewhere/src/grade.js'
import {T} from './mesh.js'

// The place at the root of an Elsewhere parcel owns its addresses and language.
// Resolve the climate at that same point. Tile centres can straddle a border
// and different zooms return different subsets of streets and businesses.
const towns=new WeakMap()
const root=/^(p([012])\/(-?\d+)\/(-?\d+)|cape\/\d+|bay)(?:\/|$)/
const traditions={
  ru:'panel',sv:'timber',de:'stone',fr:'stone',en:'brick',es:'tile',pt:'tile',it:'tile',
  ja:'lantern',zh:'lantern',bn:'gallery',hi:'gallery',ur:'gallery',ar:'court',tr:'court',id:'veranda'
}
export const districts={
  panel:'Concrete avenues',stone:'Stone arcades',lantern:'Lantern streets',gallery:'Painted galleries',
  glass:'Glass towers',tile:'Tiled terraces',court:'Walled courtyards',veranda:'Garden verandas',
  timber:'Timber gables',brick:'Brick rows'
}
export const pavingTypes={tile:1,stone:2,panel:3,brick:4,veranda:4,lantern:5,gallery:6,glass:7,court:8,timber:9}
export function climate(t){
  const {biome:b,temperature:temp,moisture:m,elevation:h}=t
  const mountain=b==='alpine'||h>1650
  const frozen=mountain||temp<.27||['taiga','tundra','ice','glacier'].includes(b)
  const arid=b==='desert'||b==='dunes'||(b==='steppe'&&m<.27&&!frozen)
  const humid=b==='rainforest'||(m>.64&&temp>.64)
  const hot=temp>.62||b==='savanna'||humid
  return {mountain,frozen,arid,humid,hot}
}
export function cityPlan(lang,terrain,town,key,river=false){
  const {mountain,frozen,arid,humid,hot}=climate(terrain)
  const port=!!town?.port||!!town?.coast
  const large=town?.t===0,metro=!!town?.metro
  const native=traditions[lang]||'brick'
  // Choose exactly once per city. Neighbourhoods share the architecture,
  // writing system and climate adaptations even across a biome boundary.
  let family=native
  if(mountain&&lang!=='zh'&&lang!=='ar')family='timber'
  else if(native==='lantern'||native==='gallery')family=native
  else if(arid||lang==='ar')family=large?'glass':'court'
  else if(frozen)family=large&&native!=='timber'?'panel':'timber'
  else if(native==='tile'||native==='court')family=native
  else if(humid)family='veranda'
  else if(terrain.biome==='savanna')family=port?'veranda':'court'
  else if(terrain.biome==='upland'||terrain.biome==='forest'&&town?.t===2)family='timber'
  else if(metro&&port&&hot)family='glass'
  else if(large&&native==='brick'&&key%3===0)family='stone'
  // The two East Asian regions share a paving atlas. Chinese towns have
  // their own roof, joinery and shopfront vocabulary, including in snow.
  const chinese=lang==='zh'?(large||metro?'avenue':(port||river)&&!mountain?'wharf':'lane'):undefined
  return {key,lang,family,large,metro,port,hot,humid,arid,frozen,mountain,chinese,
    name:town?.name,biome:terrain.biome,center:town?.p,radius:town?.r,...(isShire(town)&&{shire:true})}
}
export function cityAt(w,id,p){
  if(!w?.languageAt)return null
  let cache=towns.get(w)
  if(!cache)towns.set(w,cache=new Map())
  const m=root.exec(id)
  // Detached rural parcels share a valley palette. Look up the cell at a
  // fixed point to keep the result independent of which parcel loads first.
  const i=Math.floor(p[0]/1024),j=Math.floor(p[1]/1024)
  const key=m?.[1]||'country/'+i+'/'+j
  let plan=cache.get(key)
  if(!plan){
    const town=m&&w.places&&(m[2]?site(w,+m[2],+m[3],+m[4]):coastalPlaces(w).find(a=>a.id===key))
    const q=town?.p||[(i+.5)*1024,(j+.5)*1024]
    const lang=(languages[town?.l]||w.languageAt(...q))?.code||'en'
    // Sample drainage once at the market town, never at each doorway.
    const river=lang==='zh'&&town?.t===1&&!town.port&&!town.coast&&riverProximity(w,q,'river')<=Math.min(300,town.r*.4)
    plan=cityPlan(lang,w.terrainAt(...q),town,hash(key,w.s),river)
    if(cache.size>=1024)cache.delete(cache.keys().next().value)
    cache.set(key,plan)
  }
  return plan
}

// Masonry, trim, joinery, and roof pitch colour. A neighbourhood shares a
// small run of colours, with accent colours allowed on individual lots.
const books={
  panel:[T.precast,[0x888d91,0xa4a299,0x9d9a8f,0x8b8784,0xb0b2ac,0x78888e,0x9a8f82],[0xc2c3bc,0xc6c4b8,0xa6a399],[0x41677b,0x753f32,0x45605a,0xbd8242],[0x4c5055,0x565e60,0x665857]],
  stone:[T.ashlar,[0xc7b097,0xbfa98e,0xd7c5a9,0xcab697,0x9b9185,0xb3a696,0xa88571],[0xe4d3b2,0xd2bea6,0xf1dcbd],[0x214040,0x723b32,0x373439,0x314253],[0x484f57,0x5a6060,0x547674]],
  lantern:[T.slab,[0x70777b,0x526471,0xa47862,0x928776,0x8f9898,0xbab3a3,0x85463c],[0x41515b,0xc5b598,0x666261],[0xcc4733,0x144e65,0x824564,0x154f51],[0x343e4b,0x595456,0x316264]],
  gallery:[T.plaster,[0xecad27,0xb55331,0xe3b876,0x89a995,0xdca55d,0xc17c69,0x8ab8ac,0xf4c440,0xa07a53],[0xede2c1,0xf7d897,0xefd0a2],[0x15644c,0x21646c,0x24534d,0x673227,0x2c466b],[0x944632,0x637775,0x674d40]],
  glass:[T.curtain,[0x276678,0x26505e,0x29606a,0x406b79,0x366879,0x55747a,0x425761],[0xe2c28e,0xc0c6c4,0xd3a564],[0x22434d,0x20282f,0x48423c,0x193439],[0x3b4649,0x424951,0x586c72]],
  tile:[T.plaster,[0xcb4328,0xf1b332,0xe5d4b0,0xe6ad80,0xe7ca86,0xca6842,0x74a2af,0xc98478,0xe9c039],[0xffedc6,0xf1e4c5,0xeee8d9],[0x204f76,0x176767,0x2c4950,0x873d29],[0xb5542e,0xbd603b,0x9c492b]],
  court:[T.plaster,[0xd4ab77,0xe0c79e,0xb78055,0xd69865,0xdfb681,0xc6906b,0xcb9a76],[0xefdaba,0xe6c893,0xac7754],[0x245e5b,0x1d5157,0x714229,0x424251],[0xa36b49,0x9e775f,0xa27f63]],
  veranda:[T.siding,[0xaea763,0xb67346,0x97af88,0xb4795b,0xe4c795,0x65a799,0xd0b266],[0xeddcb0,0xe4d5b3,0xd6af7c],[0x2a584e,0x663f32,0x275862,0x475036],[0x87432c,0x81412a,0x40605b]],
  timber:[T.siding,[0x954132,0x6c4233,0xb08750,0x495c56,0x84352a,0x47677a,0x90613c],[0xe7d9ba,0xf0e5ce,0xc6b88f],[0x442d25,0x304443,0x48382b,0x353c4a],[0x414953,0x5e514a,0x6c3731]],
  brick:[T.brick,[0x9d553f,0xae7753,0x8f4d3e,0xb68659,0x865244,0x84655a,0xa76c5c],[0xd5c6a8,0xe7d5b4,0xbdab93],[0x20433c,0x653126,0x354553,0x393731],[0x504b49,0x4d5259,0x863927]]
}
const streetscapes={
  // Lime render between exposed posts, riverfront timber and municipal tile.
  lane:[[0xf3efe4,0xece7db,0xece4d3,0xe9e9e3,0xf9f3e3,0xdcd5c7],[0x64534c,0x4c4544,0x413a33],[0x442923,0x48322a,0x382b28,0x4e2c24]],
  wharf:[[0x713c30,0x7a4936,0x683c30,0x553c34,0x924431,0x754132],[0x442923,0x5c3022,0x54312c],[0x38221e,0x46251b,0x692a22,0x2e2321]],
  avenue:[[0xb6b9ba,0xd6d3c8,0xcec1b3,0xdedaca,0x9b9b90,0xbbaba0],[0x344453,0x373c41,0x423f3c],[0x26353d,0x253449,0x37424c,0x2e4042]]
}
const sandstone=[0xeccda4,0xd4b28a,0xe4c6a3,0xdab397,0xdeb586,0xcfa787,0xead6b0]
const whitewash=[0xe6ddc6,0xd2c3ae,0xe6d8c3,0xf0e8d1,0xe2d5c2,0xe4ccad]
const ochres=[0xc39872,0xcfaf90,0xcb9573,0xd0a57c,0xdbb48a,0xb79276]
const walnut=[0x614332,0x523726,0x483128,0x543328,0x683c26]
// Prefer the local address to a tile centre climate sample, including for
// street furniture which has no address of its own.
export function streetDistrict(w,features,p){
  let id,d=Infinity
  for(const f of features){
    if(!f.tags.building||!root.test(f.id)||!f.p.length)continue
    const distance=dist2(f.p[0],p)
    if(distance<d){id=f.id;d=distance}
  }
  return id?cityAt(w,id,p):null
}

// A bridge cut can retain only the source ID. The two ends are still
// present before the section, grade and speed suffixes. A parcel split
// such as p0/.../b...~ab/s is a local street, not a settlement pair.
export const settlementLink=/^(p[012]\/-?\d+\/-?\d+|cape\/\d+|bay)~(p[012]\/-?\d+\/-?\d+|cape\/\d+|bay)(?=[:/]|$)/

// The last public sidewalk can outlive both the houses and the signed
// speed limit. Match Atlas pavedSegment on the original, uncut segment.
// Consult only the cached endpoints of ways that actually cross this
// sector. Keep conflicting claims neutral regardless of query order.
function approachDistrict({world,paths,box,isles}){
  if(isles||!world?.places)return
  let owner
  for(const f of paths){
    const t=f.tags
    if(t.footway!=='sidewalk'||t.highway!=='footway'||t.bridge||t.tunnel||
      t.foot==='no'||['no','private','customers'].includes(t.access)||!f.id.includes('/pavement'))continue
    const link=settlementLink.exec(f.id)
    if(!link&&!root.test(f.id))continue
    const ids=link?[link[1],link[2]]:[f.id],edge=pad(box,2)
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i]
      if(!clip(a,b,edge))continue
      const p=middle(a,b)
      for(const id of ids){
        if(id.startsWith('p2/'))continue
        const town=cityAt(world,id,p)
        if(!town?.center||dist2(town.center,p)>=(town.metro?25400:.9*town.radius)**2)continue
        if(owner&&owner.key!==town.key)return
        owner=town
      }
    }
  }
  return owner
}

// Hot Russian towns keep their climate adaptations and use the same
// concrete slabs as the avenues. A walk alone never creates a census.
export function streetPaving(tile){
  const city=tile.district||approachDistrict(tile)
  if(city?.shire||tile.fs?.some(f=>isShire(f)&&f.tags.surface==='paving_stones'))return pavingTypes.stone
  if(city?.lang==='ru'&&city.hot&&!city.frozen)return pavingTypes.panel
  return pavingTypes[tile.district?.family]||0
}

const finishes={
  adobe:T.limewash,cob:T.plaster,bamboo:T.wood,felt:T.cloth,
  brick:T.brick,stone:T.ashlar,wood:T.siding,concrete:T.slab,plaster:T.plaster,metal:T.rust,glass:T.curtain
}
export function wallSkin(material,fallback){
  if(material==='concrete'&&fallback===T.precast)return fallback
  return finishes[material]??fallback
}

const excluded=new Set(['barn','shed','hangar','ruins','garage','garages','roof','greenhouse','hut','church','cathedral','mosque','synagogue','temple','chapel'])
// A capital keeps its glass centre. Place a surviving low-rise quarter
// towards one edge, with the same orientation for homes and market squares.
export function medinaAt(city,p){
  if(city?.lang!=='ar')return false
  if(!city.large)return true
  if(!city.center||!city.radius)return false
  const axis=city.key&1
  return (p[axis]-city.center[axis])*(city.key&2?1:-1)>city.radius*.54
}
export function architecture(w,f,p=centroid(f.p)){
  const t=f.tags,b=t.building
  // Only factories surveyed as part of a local manufacturing district
  // get its street treatment. Keep airport, isolated and port sheds separate.
  const works=b==='industrial'||b==='warehouse'
  const quarter=districtFor(t)
  if(t['elsewhere:village']==='english'||t.aeroway||(works?quarter?.form!=='works':excluded.has(b)))return null
  const city=cityAt(w,f.id,p)
  if(!city)return null
  const seed=hash(f.id+'/facade',w.s)
  const block=hash(f.id.split('/lot')[0],city.key)
  const street=hash(t['addr:street']||t.name||block,city.key)
  const office=b==='commercial'||b==='office',retail=b==='retail'
  const publicHall=t.historic||t.office==='government'||['museum','theatre','school','hospital'].includes(b)
  const centre=city.center&&dist2(p,city.center)<(city.radius*.92)**2
  const {family}=city
  const [finish,paint,trim,join,roofs]=books[family]
  const tex=wallSkin(t['building:material'],finish)
  const variant=(seed>>>6)%4
  const design=hash(f.id+'/structure',city.key)
  const pattern={
    crown:design%8,columns:(design>>>3)%6,balcony:(design>>>7)%8,
    windows:(design>>>10)%6,entrance:(design>>>14)%4,
    tier:(hash(block,city.key)>>>4)%4
  }
  const pigment=(street%paint.length+((seed>>>11)%(seed%4?4:paint.length)))%paint.length
  const shade=.933+((seed>>>15)%14)*.01
  const ink=join[(seed>>>9)%join.length]
  const style={city,family,seed,block,variant,pattern,centre,office,retail,publicHall,tex,ink,
    c:scale(paint[pigment],shade),trim:trim[(seed>>>4)%trim.length],roof:roofs[(seed>>>7)%roofs.length]}
  if(works&&quarter.region!==city.lang)return null
  if(quarter)return districtPalette(style,quarter,t['building:material'])
  if(medinaAt(city,p)&&!(+t['building:levels']>=7)){
    const fields=city.port?whitewash:city.mountain?ochres:sandstone
    const tone=(street%fields.length+(seed>>>12)%3)%fields.length
    style.medina=true
    style.c=scale(fields[tone],shade)
    style.trim=scale(fields[tone],1.092)
    style.ink=walnut[(seed>>>9)%walnut.length]
    style.roof=scale(fields[(tone+2)%fields.length],.78)
  }
  if(city.chinese){
    // A continuous block of older houses can survive on a city's edge.
    // Do not roll the period or climate separately for each address.
    const older=city.chinese==='avenue'&&!centre&&block%4===0
    const type=+t['building:levels']>=8?'avenue':older?(city.port?'wharf':'lane'):city.chinese
    const [fields,edges,posts]=streetscapes[type]
    style.chinese=type
    // Many timber galleries have plaster infill between exposed oak posts.
    style.infill=type==='wharf'&&pattern.windows%3===1
    const finishes=style.infill?[0xdcd0b8,0xbbb199,0xaba293,0xe3d9c4]:fields
    style.c=scale(finishes[(street%finishes.length+(seed>>>14)%3)%finishes.length],shade)
    style.trim=edges[(seed>>>5)%edges.length]
    style.ink=posts[(seed>>>9)%posts.length]
    style.roof=[0x333336,0x414343,0x414447,0x484745,0x504d4a][seed%5]
  }
  return style
}

// One envelope for the walkable building and the horizon. Elsewhere owns
// the floor count, including short buildings in the heart of a metropolis.
export function massing(f){
  const t=f.tags
  const height=buildingHeight(t)
  const count=+t['building:levels']||Math.floor(height/3.1)
  const tower=count>34&&districtFor(t)?.form==='tower'
  const levels=clamp(count,1,tower?maxTowerStoreys:34)
  return {levels,dy:height/levels,height}
}
