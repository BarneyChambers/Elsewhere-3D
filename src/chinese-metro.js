import {T} from './surfaces.js'
import {foldedDeck,stationSeal} from './chinese-station-roofs.js'
import {lanternGate,tiledStation} from './chinese-metro-gates.js'

const sides=[-1,1],white=0xf7f3e6,red=0xbd3126,silver=0xbac8c9,ink=0x283a43
const brass=0xc49c59,stone=0xd5c9ae,jade=0x295953

function exitLights({box}){
  // Suspend the two strip fittings supplied by the station kit.
  for(const x of [1.05,5.08])box(x,0,2.934,1.676,.213,.079,ink)
}

// Monumental precast frames on the earlier concrete lines. The front
// fanlight sits behind the stepped limestone arch and clears the directory.
function vaultedEntry(b){
  const {m,n,point,y,q,u,box,face,words}=b
  const half=[[0,4.131],[.85,4.018],[1.47,3.716],[1.737,3.262],[2.251,3.14]]
  const profile=half.slice(1).reverse().map(([z,h])=>[-z,h]).concat(half)
  const p=(x,z,h)=>point(x,1+z,h)
  for(const wing of [profile.slice(0,4),profile.slice(5)]){
    foldedDeck(m,p,[-.816,8.172],wing,.237,stone,0x725f4c,red)
  }
  // Sixteen panes, as on the barrel vault. Retain the offsets of
  // breakable windows that the rest of this sector appends afterwards.
  const beams=[-.816,.571,2,3,4,5,6,7.079,8.172]
  for(const s of sides){
    const z=s*.85
    for(const [i,x] of beams.entries()){
      n.beam(p(x,0,4.315),p(x,z,4.202),.043,ink,T.metal,5)
      if(!i)continue
      const a=beams[i-1]
      b.tile.glass?.quad(p(a,0,4.315),p(a,z,4.202),p(x,z,4.202),p(x,0,4.315),
        0x6d9ca6,T.stairGlass,.85,x-a)
    }
    for(const x of [beams[0],beams.at(-1)]){
      m.quad(p(x,0,4.131),p(x,z,4.018),p(x,z,4.212),p(x,0,4.332),stone,T.metal)
    }
  }
  box(3.678,1,4.11,9.029,.091,.239,ink)
  for(const [j,[z,h]] of profile.entries()){
    if(!j)continue
    const [a,k]=profile[j-1]
    m.quad(p(-.36,a,3.014),p(-.36,z,3.014),p(-.36,z,h+.025),p(-.36,a,k+.025),jade,T.frosted)
    for(const x of [-.636,2,4,6,8]){
      m.beam(p(x,a,k-.03),p(x,z,h-.03),x<0?.091:.059,x<0?red:stone,T.metal,5)
    }
    if(j<profile.length-1)n.beam(p(-.393,z,3.012),p(-.393,z,h),.039,brass,T.brass,5)
  }
  for(const s of sides){
    const z=1+s*2
    box(4,z,3.002,8.331,.238,.214,stone,T.dressedStone)
    for(const x of [0,2,4,6,8]){
      box(x,z,1.16,.237,.261,1.652,stone,T.dressedStone)
      box(x,z,2.771,.348,.293,.237,stone,T.dressedStone)
      box(x,z,2.914,.487,.302,.086,red,T.enamel)
      if(x!==8)n.beam(point(x,z,3.06),point(x+.525,z-s*.497,3.66),.048,stone,T.dressedStone,4)
    }
    for(const h of [1.108,2.721])box(.688,z,h,1.278,.106,.115,ink)
    box(.68,z,1.184,.917,.076,1.011,ink,T.enamel)
    stationSeal(m,(dx,h,d=0)=>point(.68+dx,z+s*(.046+d),1.692+h),.41)
    box(.688,z,2.178,.946,.127,.596,jade,T.enamel)
    face(.688,z+s*.072,2.207,.887,.539,words.metro,jade,white,'badge',u,s)
    m.box(q(3.64,1+s*.852),y+4.021,8.873,.154,.097,stone,T.metal,u)
    n.beam(p(-.49,s*.64,3.128),p(-.49,s*1.424,3.691),.038,brass,T.brass,6)
  }
  box(-.394,1,3.006,.362,4.348,.09,red,T.enamel)
  box(-.484,1,3.208,.212,1.633,.611,brass,T.brass)
  face(-.596,1,3.249,1.539,.523,words.metro,red,white,'badge')
  for(const x of [0,2,4,6,8]){
    box(x,1,2.952,.177,4.152,.117,ink)
    for(const s of sides)box(x,1+s,3.019,.079,.084,.914,ink)
  }
  exitLights(b)
}

// The silver eaves rise both across the section and at the street end.
// A short red truss carries each tip over the glazed curtain of the stair.
function wingEntry(b){
  const {point,box,m,n,u,face,words}=b
  const lift=x=>x<2?.214*(2-x):x>6?.132*(x-6):0
  const section=[[-2.3,3.415],[-1.59,3.223],[-.632,3.077],[.632,3.077],[1.59,3.223],[2.3,3.415]]
  const p=(x,z,h)=>point(x,z+1,h+lift(x)*Math.abs(z)/2.3)
  foldedDeck(m,p,[-1.16,2,6,8.195],section,.186,0xe1e5df,0x97acb3,red)
  for(const s of sides){
    const z=1+s*2
    for(const x of [0,2,4,6,8]){
      const top=p(x,s*2.106,3.417)
      m.beam(point(x,z,2.958),top,.083,red,T.enamel,5,.065)
      n.beam(point(x,1+s*1.19,3.012),top,.062,silver,T.metal,5)
      if(x>0)m.beam(point(x,z,2.976),p(x-.91,s*2.129,3.424),.062,red,T.enamel,5)
    }
    m.beam(point(.08,z,2.956),p(-1.072,s*2.183,3.439),.068,red,T.enamel,5,.046)
    box(4,1+s*1.194,2.949,8.201,.115,.206,silver)
    box(.623,z,2.31,1.143,.219,.484,0xf5bf3a,T.enamel)
    face(.623,z+s*.116,2.34,1.041,.428,'A1',0xf5bf3a,ink,'text',u,s)
    // Cantilevered identification blade, readable along either footway.
    const x=.411
    box(x,z,3.738,.172,.107,.412,ink)
    box(x,z,3.964,.937,.183,.937,ink)
    stationSeal(m,(dx,h,d=0)=>point(x+dx,z+s*(.098+d),4.432+h),.449)
    for(const a of [-1.073,2,6]){
      const end=a<0?2:a===2?6:8.12
      n.beam(p(a,s*2.264,3.383),p(end,s*2.264,3.383),.024,white,T.tube,5)
    }
  }
  for(const x of [0,2,4,6,8])box(x,1,2.954,.129,4.076,.137,ink)
  box(-1.063,1,3.283,.203,1.159,.584,red,T.enamel)
  face(-1.172,1,3.323,1.053,.507,words.metro,red,white,'badge')
  exitLights(b)
}

export function chineseMetro(b,bays){
  if(b.type==='lantern')return lanternGate(b)
  if(b.type==='arcade')return tiledStation(b)
  const modern=b.type==='pavilion'
  bays(modern)
  if(modern)wingEntry(b)
  else vaultedEntry(b)
}
