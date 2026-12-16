import {hash,random,scale} from './geo.js'
import {T} from './mesh.js'

// Keep adjoining fittings in the same finish family. Weather and repairs
// change individual panels, without giving every drawer an unrelated hue.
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

export function roomPalette(room,base){
  const b=room.brief,r=random(hash('dye',b.seed))
  const office=room.office
  const chosen=office?'office':upholstery[b.craft]?b.craft:upholstery[b.activity]?b.activity:
    r.pick(['garden','textiles','ceramics','photography','study','deco'])
  const [ink,spot,wall,wood,fabric]=upholstery[chosen]
  const light=r(.91,1.09)*(room.tier===-1?.91:1)
  const modern=b.fittingsYear>=1996||b.conversion
  const cook=b.activity==='cooking'&&b.wealth>.42
  const scheme=cook||modern&&r()<.53?r.int(0,1):r.int(2,6)
  const [cabinets,counter,tile,hardware]=lacquer[scheme]
  return {...base,ink:scale(ink,r(.87,1.17)),spot,wood,trim:scale(wood,.74),fabric:scale(fabric,r(.88,1.13)),
    wall:scale(wall,light),radial:b.radial,craft:b.craft,activity:b.activity,modern,age:b.wear,
    cabinets,counter,tile,hardware,scheme,stone:scheme===3||scheme===4||scheme===6,
    office:!!office}
}

export function occupiedFinish(room){
  const b=room.brief,f=room.finish
  if(room.office)return {...f,cold:true,shade:'panel',wall:T.limewash}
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
