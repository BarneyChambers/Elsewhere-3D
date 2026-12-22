import {hash,random,scale} from './geo.js'
import {T} from './mesh.js'

// Keep adjoining fittings in the same finish family. Weather and repairs
// change individual panels, without giving every drawer an unrelated hue.
const houseDye={refuge:'log',keeper:'garden',chalet:'log',cottage:'garden',villa:'zellij',townhouse:'deco'}
const upholstery={
  felt:[0x80352d,0xe69328,0xe9dbc0,0xae542f,0x315c64],
  reed:[0x864236,0xe1ab51,0xdbc29a,0x77492e,0x436454],
  clay:[0x8f4334,0xdaa049,0xe3c097,0x70452c,0x9a5635],
  zellij:[0x205960,0xc6822d,0xe3d3b4,0x77452b,0x124d62],
  carved:[0x9d3842,0xe1ad48,0xe2c799,0x794125,0x4c5269],
  tatami:[0x394d52,0xb4462a,0xe1d5b8,0x8b5a37,0x56665b],
  lattice:[0x713737,0xc28b46,0xd6be99,0x673923,0x605247],
  cane:[0x426662,0xb66632,0xddcba7,0x9f7049,0x236b6f],
  log:[0x5f4940,0xa93f32,0xe3cdab,0x865534,0x354842],
  deco:[0x126064,0xdba541,0xe8dac1,0x583622,0x226966],
  music:[0xa55831,0xb33031,0xb2a298,0x744530,0xb97539],
  records:[0x23364a,0xc86e2d,0x374e64,0x654130,0x27515a],
  gaming:[0x19355e,0xf0ac28,0xedd9c9,0xbb8854,0x214274],
  ceramics:[0xb85439,0xc2a05c,0xe3d7c1,0x985839,0x81845b],
  garden:[0x4c755b,0xcc623b,0xe3dfc7,0x916d46,0x387770],
  textiles:[0x823b58,0xe3a943,0xcfc6b3,0x654834,0x9a5057],
  photography:[0x3c4347,0xb64832,0xa8aba7,0x74422b,0x7e4b39],
  study:[0x3c4c53,0xbc8a48,0xd4c9b6,0x805538,0x6c896d],
  office:[0x424f5a,0xb78947,0xcdcec1,0x73604c,0x476163]
}
const lacquer=[
  [0x293136,0xb67b47,0x494643,0xbe904f],
  [0x23272c,0x986139,0x363b3d,0xb1a28b],
  [0x25484a,0xbc8c5b,0xaeb2a2,0xb69351],
  [0x5f796c,0xd8c3a1,0xd6c8ad,0x5c4737],
  [0x984f38,0xbaa888,0xc49872,0x553825],
  [0xded2b7,0x965632,0xb5bbac,0x41443d],
  [0x70503d,0xb4a89a,0x747568,0x362828]
]

// Keep the materials on the ground floor consistent with the work done
// there. The dairy and grain elevator retain cold, washable service bays.
export const farmFinishes=new Map([
  ['gambrel',T.boards,0xaf7751,T.fir,0xb28960],
  ['oast',T.brick,0xb67555,T.slab,0xb49879],
  ['dairy',T.wallTile,0xd2e3d8,T.terrazzo,0xb0b9af,true],
  ['elevator',T.precast,0xb4b3a4,T.concrete,0xa19d91,true],
  ['stable',T.wood,0xbb9267,T.fir,0x98683f],
  ['press',T.brick,0xb86c48,T.fir,0x9f7249],
  ['mill',T.limewash,0xe5d7b8,T.fir,0xbd9768],
  ['honey',T.boards,0xdcb075,T.fir,0xb9905d],
  ['nursery',T.limewash,0xb8ccac,T.slab,0xb9ab91],
  ['smokehouse',T.ashlar,0x95806d,T.slab,0x927960]
].map(([id,wall,paint,tex,color,cold=false])=>[id,{wall,paint,tex,color,cold}]))

export function roomPalette(room,base){
  const b=room.brief,r=random(hash('dye',b.seed))
  const office=room.office
  const chosen=office?'office':houseDye[room.venue]||(upholstery[b.craft]?b.craft:upholstery[b.activity]?b.activity:
    r.pick(['garden','textiles','ceramics','photography','study','deco']))
  const [ink,spot,wall,wood,fabric]=upholstery[chosen]
  const light=r(.91,1.09)*(room.tier===-1?.91:1)
  const modern=b.fittingsYear>=1996||b.conversion
  const cook=b.activity==='cooking'&&b.wealth>.42
  const scheme=cook||modern&&r()<.53?r.int(0,1):r.int(2,6)
  const [cabinets,counter,tile,hardware]=lacquer[scheme]
  if(room.workplace?.kind==='medical'){
    const t=room.workplace
    const [ink,fabric,wall]=[
      [0x2f6862,0x568b86,0xd8ddd4],[0x365776,0x698297,0xe0e2de],
      [0x266f72,0xab7146,0xe5dbcc],[0x415f58,0x797f5b,0xdddccf]
    ][t.finish]
    return {...base,ink,spot:0xcc8a47,wood:0xa87949,trim:scale(ink,.83),fabric,wall,cabinets:ink,
      counter:0xced2c9,hardware:0xb1b9b8,tile,scheme,stone:true,modern:t.modern,age:b.wear,
      office:true,activity:'office',craft:b.craft}
  }
  if(room.workplace){
    const t=room.workplace
    const civic=['office','bank','school','laboratory','civic','transit'].includes(t.kind)
    const dyes=t.industrial?['photography','study','records','office']:
      civic?['office','study','cane','deco']:t.warm?['ceramics','textiles','log','deco']:
        ['garden','deco','study','ceramics']
    const local=upholstery[b.craft]&&r()<.48?b.craft:dyes[t.finish]
    const [ink,accent,paint,wood,fabric]=upholstery[local]
    const pale=civic||t.kind==='salon'||t.kind==='butcher'
    const farm=farmFinishes.get(room.venue)
    const wall=farm?farm.paint:pale?r.pick([0xd0d2c1,0xdbd9cc,0xd2c7ae,0xa5b7b2]):t.industrial?0x999786:paint
    const trim=farm&&!farm.cold?0x613d27:t.industrial?0x47484a:t.modern?scale(ink,.76):scale(wood,.71)
    return {...base,ink,spot:accent,wood:farm&&!farm.cold?0x805537:wood,trim,fabric,wall:scale(wall,light),age:b.wear,
      cabinets:t.warm&&t.modern?cabinets:ink,counter:t.warm?counter:0xcac8b9,hardware,tile,scheme,
      stone:!t.warm||scheme===4,craft:b.craft,activity:civic?'office':t.kind,
      modern:t.modern,office:civic||t.kind==='electronics'}
  }
  return {...base,ink:scale(ink,r(.87,1.17)),spot,wood,trim:scale(wood,.74),fabric:scale(fabric,r(.88,1.13)),
    wall:scale(wall,light),radial:b.radial,craft:b.craft,activity:b.activity,modern,age:b.wear,
    cabinets,counter,tile,hardware,scheme,stone:scheme===3||scheme===4||scheme===6,
    office:!!office}
}

export function occupiedFinish(room){
  const b=room.brief,f=room.finish
  if(room.subdivision)return {...f,wall:T.limewash,tex:T.terrazzo,color:room.subdivision.warm?0xbba886:0x8d9089}
  if(room.office)return {...f,cold:true,shade:'panel',wall:T.limewash}
  if(room.workplace){
    const t=room.workplace
    const farm=farmFinishes.get(room.venue)
    if(farm)return {...f,wall:farm.wall,tex:farm.tex,color:farm.color,cold:farm.cold,shade:farm.cold?'panel':'drum'}
    const tile=['butcher','salon','pavilion','laboratory'].includes(t.kind)
    const wall=t.industrial?b.renovated?T.concrete:T.brick:tile?T.wallTile:
      t.warm?b.conversion?T.brick:t.modern?T.limewash:T.wainscot:T.limewash
    return {...f,wall,cold:!t.warm,shade:t.warm?'drum':'panel'}
  }
  if(room.venue==='chalet'||room.venue==='refuge')return {...f,tex:T.fir,wall:T.wood,color:0x946440}
  if(room.venue==='cottage'||room.venue==='keeper')return {...f,tex:T.fir,wall:T.limewash,color:0x8f765c}
  if(room.venue==='villa')return {...f,tex:T.ceramic,wall:T.limewash,color:0xaf9e87}
  if(room.venue==='townhouse')return {...f,tex:T.parquet,wall:T.wainscot}
  if(b.radial)return {...f,wall:b.craft==='felt'?T.cloth:T.limewash,
    tex:b.craft==='felt'?T.carpet:T.clay,color:b.craft==='felt'?0x9d6b4a:0xad855c}
  if(b.conversion)return {...f,wall:T.brick,tex:b.renovated?T.fir:T.slab}
  if(b.craft==='tatami'||b.craft==='cane')return {...f,tex:T.fir,wall:T.limewash,color:0xb48851}
  if(b.craft==='zellij')return {...f,tex:T.ceramic,wall:T.limewash,color:0xb09676}
  if(b.craft==='log')return {...f,tex:T.fir,wall:T.wood,color:0x997357}
  if(b.craft==='deco')return {...f,tex:T.parquet,wall:T.wainscot}
  if(b.craft==='modern'||b.activity==='gaming'||b.activity==='records')return {...f,wall:T.limewash}
  return f
}
