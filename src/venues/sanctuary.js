import {add,at,basis,normal,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {prayerSizes,prayerPiece} from './prayer-fittings.js'

const brass=0xc99943,walnut=0x643c2c,red=0x993d28,cream=0xe9d7ad,jade=0x245951

// Surface, lining and aisle textiles follow the architecture. Keep them
// in the floor plan so distant floors and detailed furniture agree.
const finishes=new Map([
  ['bell-gable',T.fir,0xb08b5f,T.limewash,0xe1d4b8,walnut,0x933f24],
  ['stave',T.fir,0xb5845f,T.wood,0xad7348,0x4c2d20,0x326052],
  ['parish',T.slab,0xb9b09a,T.ashlar,0xd0c3a2,walnut,0x7a2121],
  ['basilica',T.terrazzo,0xd4c6ab,T.plaster,0xe0d2b1,0x796041,0x6b294e],
  ['onion',T.parquet,0xad8457,T.limewash,0xf0dfaf,0x284656,0x294578],
  ['folded',T.concrete,0xaaa99e,T.precast,0xc9c9c1,0x435861,0x28605e],
  ['friday',T.terrazzo,0xd7cbb2,T.limewash,0xe3d7b5,jade],
  ['square-minaret',T.ceramic,0xc0ad8b,T.plaster,0xe4c894,0x69412a],
  ['pagoda',T.fir,0xb48450,T.boards,0xb84e2e,0x6f271b],
  ['carved-temple',T.slab,0xc8a773,T.ashlar,0xd49762,0x75422b]
].map(([id,tex,color,wall,paint,trim,runner])=>[id,{tex,color,wall,paint,trim,runner}]))

export const sanctuarySizes={
  ...prayerSizes,
  organ:[2.38,.83,2.52],prayerNiche:[2.24,.681,2.43],gong:[1.957,.691,2.13],lampStand:[1.61,1.12,1.91]
}

// The shared hall planner checks the entry, landing, other furniture
// and the entire piece footprint before it accepts a position.
export function sanctuary(room,place,shapeOK,q,u,breadth,depth){
  const finish=finishes.get(room.venue)
  if(finish)Object.assign(room.finish,finish)
  // A wayside chapel can be shallower than a pair of pews. Turn the
  // congregation along the long side, away from the stair and doorway.
  if(room.venue==='bell-gable'&&!room.level&&depth<=6.72){
    for(const sign of [1,-1]){
      const across=normal(u).map(c=>sign*c),z=depth*.5
      if(!place('lectern',q(sign*(breadth-.81),z),across))continue
      for(let x=breadth-2.72;x>1.87;x-=1.95)
        place('pew',q(sign*x,z),across.map(c=>-c))
      break
    }
    return true
  }
  const mosque=room.venue==='friday'||room.venue==='square-minaret'
  const temple=room.venue==='pagoda'||room.venue==='carved-temple'
  if(!mosque&&!temple)return false
  const item=mosque?'prayerNiche':room.venue==='pagoda'?'gong':'lampStand'
  if(!room.level){
    for(const x of [0,-2.91,2.91])if(place(item,q(x,depth-1.11),u))break
    if(room.gallery?.worship)return true
    const mats=room.mats=[]
    const rows=mosque?1.66:2.24
    for(let z=3.1;z<depth-2.21;z+=rows)for(let x=1.77;x<Math.min(13.5,breadth-1.11);x+=1.22){
      for(const sign of [-1,1]){
        const p=q(sign*x,z)
        if(shapeOK(p,u,1.01,1.42))mats.push(p)
      }
    }
  }
  return true
}

export function sanctuaryFloor(m,room){
  if(room.level||!room.mats||room.gallery?.worship)return
  const {u,y,venue}=room,mosque=venue==='friday'||venue==='square-minaret'
  const c=mosque?jade:red
  for(const p of room.mats){
    const d=mosque?1.326:.89
    m.flat(p,u,y+.012,.92,d,brass,T.cloth)
    m.flat(p,u,y+.015,.851,d-.083,c,T.rug)
    if(!m.coarse)m.flat(p,u,y+.017,.697,d-.237,c,T.cloth)
  }
}

// Replace the fluorescent battens in a place of worship with a suspended
// lamp. The low edge stays more than 2.27 m above the finished floor.
export function sanctuaryLamp(m,room,p,y,ceiling){
  const {venue}=room
  const square=venue==='pagoda'||venue==='carved-temple',size=square?4:8
  const metal=square?red:brass
  m.pole(p,y+2.71,ceiling-2.71,.021,walnut,T.metal,4)
  m.pole(p,y+2.63,.13,.237,metal,T.brass,size,.046)
  m.pole(p,y+2.36,.27,.193,0xffd98a,T.light,size,.219)
  m.pole(p,y+2.289,.08,.103,metal,T.brass,size,.212)
  if(m.coarse)return
  for(let i=0;i<size;i++){
    const a=i*TAU/size,u=[Math.cos(a),Math.sin(a)]
    m.beam(at(add(p,u,.19),y+2.35),at(add(p,u,.218),y+2.639),.018,metal,T.brass,4)
  }
}

export function sanctuaryPiece(m,f,y){
  if(f.prayer||Object.hasOwn(prayerSizes,f.type))return prayerPiece(m,f,y)
  const {type,p,u}=f,q=basis(p,u)
  const box=(x,z,h,w,d,t,c,skin=T.wood)=>m.box(q(x,z),y+h,w,t,d,c,skin,u,true)
  const point=(x,z,h)=>at(q(x,z),y+h)
  if(type==='organ'){
    box(0,0,0,2.36,.76,.24,walnut)
    box(0,.132,.24,2.34,.53,.76,walnut,T.woodwork)
    box(0,0,1,2.31,.63,.12,brass,T.brass)
    for(const x of [-1.09,1.09])box(x,.018,1.09,.164,.571,1.43,walnut)
    const timber=f.design==='stave',stone=f.design==='basilica'
    if(timber||stone){
      const top=timber?2.393:2.19
      box(0,.189,1.12,2.04,.129,top-1.12,timber?0x32574b:0x443b43)
      box(0,.062,top,2.376,.54,.092,timber?walnut:brass,timber?T.wood:T.brass)
      for(const s of [-1,1]){
        box(s*.477,-.036,1.106,.051,.159,top-1.038,brass,T.brass)
        box(s*1.079,-.328,.223,.046,.043,.702,brass,T.brass)
        if(stone)box(s*.893,.042,2.262,.567,.553,.248,brass,T.brass)
      }
    }
    for(let i=-9;i<=9;i++){
      const h=timber?1.124-Math.abs(i)*.049:stone?.926-Math.abs(i)*.039+(Math.abs(i)>6?.271:0):.63+Math.abs(i)*.076
      m.pole(q(i*.104,.02),y+1.12,h,.049,timber?0xc39e5e:stone?0xc3ccd4:0xb2aca2,T.metal,7)
      if(!m.coarse&&(timber||stone))box(i*.104,-.029,1.206,.057,.023,.045,0x35272c,T.solid)
      if(!m.coarse)m.pole(q(i*.104,.02),y+1.113+h,.06,.052,brass,T.brass,7)
    }
    box(0,-.274,.794,1.56,.238,.078,cream,T.porcelain)
    if(!m.coarse)for(let i=-9;i<=9;i++)if(i%4)
      box(i*.078,-.249,.867,.03,.131,.042,0x2d2927)
  }else if(type==='prayerNiche'){
    box(0,.1,0,2.22,.472,2.423,jade,T.azulejo)
    box(0,-.166,.042,1.71,.143,2.239,cream,T.limewash)
    box(0,-.257,0,1.338,.081,1.427,jade,T.wallTile)
    for(const a of [-1,1]){
      m.pole(q(a*.763,-.207),y,.17,.123,brass,T.brass,8)
      m.pole(q(a*.763,-.207),y+.169,1.355,.094,cream,T.ashlar,8)
      const pt=i=>point(a*.676*(1-i*i),-.287,1.425+.68*i)
      for(let j=0;j<7;j++){
        const l=pt(j/7),r=pt((j+1)/7)
        m.tri(point(0,-.287,1.421),l,r,jade,T.wallTile)
        m.beam(l,r,.044,brass,T.brass,5)
      }
    }
  }else if(type==='gong'){
    for(const side of [-1,1]){
      box(.79*side,0,0,.296,.676,.124,walnut)
      box(.79*side,0,.124,.142,.176,1.871,red)
      m.pole(q(side*.34,0),y+1.46,.53,.021,walnut,T.cloth,4)
    }
    box(0,0,1.937,1.95,.25,.19,walnut)
    m.beam(point(0,-.054,1.09),point(0,.061,1.09),.611,brass,T.brass,24,.578,true)
    m.beam(point(0,-.179,1.09),point(0,-.049,1.09),.137,0x8b5f2d,T.brass,16,.243,true)
  }else if(type==='lampStand'){
    box(0,0,0,1.6,1.11,.23,0xad8261,T.ashlar)
    box(0,0,.23,1.34,.97,.39,red,T.ashlar)
    box(0,0,.62,1.51,1.02,.126,cream,T.ashlar)
    for(const i of [-1,0,1]){
      const a=q(i*.478,0),h=i===0?.786:.456
      m.pole(a,y+.746,.126,.181,brass,T.brass,10,.062)
      m.pole(a,y+.859,h,.053,brass,T.brass,8)
      m.pole(a,y+.859+h,.11,.078,brass,T.brass,10,.212)
      m.pole(a,y+.961+h,.144,.051,0xffb02f,T.light,7,.012)
    }
  }
}
