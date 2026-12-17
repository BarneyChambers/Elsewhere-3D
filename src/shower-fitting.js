import {T} from './mesh.js'
import {hash,random,scale,TAU} from './geo.js'
import {fittingFrame} from './fitting-tools.js'
import {showerDimensions,nozzles} from './shower.js'

const enamel=0xf1eadc,black=0x282e30,slot=0x212827,steel=0xa8b2b0

// A single-ended pressed vessel. The outer lip stays rectangular while
// the backrest rolls inward at the foot and the waste end remains steep.
// The service plinth and apron are outside the measured enamel shell.
export function tub(g,p,style,finish){
  const {m,pt,box,disc,rod}=g
  box(0,0,.009,.632,.105,1.143,scale(style.ink,.59),T.wallTile)
  box(0,.557,.041,.673,.459,.028,style.ink,T.wallTile)
  box(0,.574,.077,.576,.348,.016,scale(style.ink,.8),T.wallTile)
  for(const s of [-1,1]){
    box(s*.322,-.004,.04,.021,.461,1.104,style.ink,T.wallTile)
    box(s*.374,-.021,.019,.097,.487,1.144,scale(style.ink,.89),T.wallTile)
    box(s*.383,-.021,.499,.088,.029,1.155,enamel,T.porcelain)
  }
  const start=m.n,steps=m.lightDetail?2:4
  // Half width, limits along the bath, corner radius and rim height.
  const profiles=[
    [.289,-.498,.417,.116,.114],
    [.325,-.571,.528,.106,.483],
    [.35,-.60,.60,.028,.506],
    [.35,-.60,.60,.028,.525],
    [.341,-.59,.59,.028,.529],
    [.294,-.526,.536,.118,.529],
    [.281,-.512,.515,.118,.512],
    [.263,-.497,.473,.139,.426],
    [.235,-.453,.35,.166,.164],
    [.202,-.437,.3,.151,.116]
  ]
  let previous
  for(const [half,low,high,r,h] of profiles){
    const ring=[]
    for(let side=0;side<4;side++)for(let t=0;t<steps;t++){
      const a=(side+t/(steps-1))*Math.PI*.5
      const x=(half-r)*(side===0||side===3?1:-1)+r*Math.cos(a)
      const z=(side<2?high-r:low+r)+r*Math.sin(a)
      ring.push(pt(x,z,h))
    }
    if(previous)for(let i=0;i<ring.length;i++){
      const j=(i+1)%ring.length
      m.quad(previous[i],ring[i],ring[j],previous[j],enamel,T.porcelain)
    }
    previous=ring
  }
  const base=pt(0,0,.116)
  for(let i=0;i<previous.length;i++){
    m.tri(previous[i],base,previous[(i+1)%previous.length],enamel,T.porcelain)
  }
  m.observe?.(start,'bathtub')
  // Overflow at the steep end and a short filler under the mixer.
  rod(0,-.51,.415,0,-.485,.415,.036,finish,T.metal,10,.036,true)
  disc(0,-.482,.411,.024,slot,T.metal)
  rod(0,p.wall,.694,0,-.341,.694,.021,finish,T.metal,9,.025,true)
  rod(0,-.345,.694,0,-.345,.638,.024,finish,T.metal,9,.018,true)
  rod(0,p.wall,.694,0,p.wall+.031,.694,.048,finish,T.metal,10,.034,true)
}

export function drain(g,f,p,tone){
  const {flat,box,inset,m}=g,{x,arm,drain}=p
  const bath=f.fit?.kind==='bath'
  if(f.levelEntry){
    flat(0,.437,drain-.002,.837,.916,tone,T.wallTile,0,.66,.71)
  }else if(!bath){
    box(0,0,.011,f.w,.084,f.d,enamel,T.porcelain)
    flat(0,0,drain-.002,f.w-.058,f.d-.058,tone,T.wallTile)
    for(const s of [-1,1]){
      box(s*(f.w/2-.022),0,.091,.044,.045,f.d,enamel,T.porcelain)
      box(0,s*(f.d/2-.023),.091,f.w-.088,.045,.046,enamel,T.porcelain)
    }
  }
  const first=m.n,z=bath?-.343:arm-.19
  if(bath||f.fit?.linear===false){
    const n=m.dense?6:14
    inset(x,z,drain,.052,steel,T.metal,n)
    inset(x,z,drain+.002,.043,slot,T.metal,n)
    if(!m.dense){
      inset(x,z,drain+.004,.034,steel,T.metal,n)
      for(let i=0;i<8;i++){
        const a=TAU*i/8
        flat(x+.023*Math.cos(a),z+.023*Math.sin(a),drain+.005,.014,.007,slot,T.metal,a)
      }
    }
  }else{
    flat(x,z,drain,.541,.087,steel,T.metal)
    flat(x,z,drain+.002,.509,.06,slot)
    if(!m.dense){
      flat(x,z,drain+.004,.496,.035,steel,T.metal)
      for(let j=-3;j<=3;j++)flat(x+.071*j,z,drain+.005,.008,.064,steel,T.metal)
    }
  }
  m.observe?.(first,'drainCover')
}

export function curtain(g,f,style,finish){
  const {m,box,rod,pole,face,pt}=g,bath=f.fit?.kind==='bath'
  const rail=bath?.333:f.w/2-.021,sill=bath?.529:.109
  for(const z of [-.45,.46])pole(rail,z,sill,2.099-sill,.016,finish,T.metal,8)
  box(rail,0,sill+.018,.014,2.065-sill,.915,0x779294,T.frosted)
  for(const h of [sill+.025,2.083])rod(rail,-.45,h,rail,.46,h,.014,finish)
  rod(-.427,.457,2.092,rail,.457,2.092,.013,finish,T.metal,8,.013,true)
  const first=m.n,n=m.lightDetail?8:12,left=bath?-.275:-.428
  const width=-.177-left,hem=bath?.438:.155
  for(let i=0;i<n;i++){
    const x=left+width*(i+.5)/n,odd=i%2
    const a=odd?-1.119:1.119,w=width/n/Math.cos(a)
    const c=scale(style.ink,odd?.87:1.28)
    face(x,.463,hem,w,2.048-hem,c,T.curtain,a,.062,1)
    for(const h of [hem+.054,hem+.094,1.936])face(x,.465,h,w,h===1.936?.011:.019,enamel,T.cloth,a)
  }
  m.observe?.(first,'showerCurtain')
  if(m.lightDetail)return
  const rings=m.n
  for(let i=1;i<n;i+=2){
    const X=left+width*i/n
    // A bent strip of sheet metal over the pole. The slight twist
    // leaves an edge visible as you move from the front to the side.
    let last
    for(let j=0;j<=8;j++){
      const a=j*TAU/8,s=Math.sin(a),c=Math.cos(a)
      const inner=pt(X-.006,.457+.03*s,2.079-.04*c)
      const outer=pt(X+.006,.457+.034*s,2.079-.044*c)
      if(last)m.quad(last[0],inner,outer,last[1],finish,T.metal)
      last=[inner,outer]
    }
  }
  m.observe?.(rings,'curtainRing')
}

// A shower on a sliding bracket, with the slack carried below the valve.
function handset(g,p,finish){
  const {x,z,wall,mixer}=p,{rod,pole,disc}=g
  const X=x+.236,Z=z+.019
  pole(X,z-.057,1.278,.628,.01,finish,T.metal,6)
  for(const h of [1.293,1.893])rod(X,wall,h,X,z-.049,h,.017,finish)
  rod(X,z-.061,1.531,X,Z,1.531,.025,black)
  rod(X,Z,1.404,X,Z+.014,1.635,.018,finish,T.metal,8,.023,true)
  rod(X,Z-.019,1.666,X,Z+.026,1.666,.048,finish,T.metal,11,.059,true)
  disc(X,Z+.027,1.666,.052,black,T.metal)
  for(let i=0;i<8;i++)disc(X+.034*Math.cos(TAU*i/8),Z+.029,1.666+.034*Math.sin(TAU*i/8),.004,enamel,T.solid,5)
  // A smooth, low hanging loop has vertical tangents at both ferrules.
  let a=x+.043,b=z,c=mixer-.043
  for(let i=1;i<=12;i++){
    const t=i/12,s=t*t*(3-2*t)
    const dx=x+.043+(X-x-.043)*s,dz=z+(Z-z)*t+.071*Math.sin(t*Math.PI)
    const h=(mixer-.043)*(1-t)+1.403*t-2.72*t*(1-t)
    rod(a,b,c,dx,dz,h,.0084,steel,T.metal,4)
    a=dx;b=dz;c=h
  }
  for(const [xx,zz,h] of [[x+.043,z,mixer-.071],[X,Z,1.366]])pole(xx,zz,h,.064,.013,finish,T.metal,6,.013,false)
}

function shelf(g,p,r,style,finish){
  const {wall}=p,{box,pole,face}=g
  const x=p.x-.318,z=wall+.074,y=r(1.28,1.48)
  box(x,z,y,.228,.014,.138,finish,T.metal,0,true)
  box(x,z+.065,y+.014,.227,.025,.009,finish,T.metal)
  for(const i of [-1,0,1]){
    if(i===1&&r()<.5)break
    const X=x+i*.065,H=r(.095,.162)
    pole(X,z,y+.014,H,.026,r.pick([style.spot,enamel,0x476e63]),T.porcelain,6,.024)
    pole(X,z,y+H+.013,.024,.018,black,T.metal,5)
    face(X,z+.027,y+.047,.032,.047,style.ink,T.paper)
  }
}

export function showerFitting(m,f,y,style,brief={}){
  const first=m.n,g=fittingFrame(m,f,y)
  const p=showerDimensions(f),{x,z,wall,mixer,arm,head}=p
  const {box,pole,rod,disc,face}=g
  const r=random(hash('shower set',f.stack??1327))
  const bath=f.fit?.kind==='bath'
  const finish=f.fit?.metal==='black'?black:f.fit?.metal==='bronze'?0xab793e:steel
  const tiles=r.pick([0x829e96,0x95a4a6,0xd3cfbf,0x788789,0x9fa292])
  if(bath)tub(g,p,style,finish)
  drain(g,f,p,scale(tiles,.77))
  if(!f.levelEntry){
    const base=bath?.529:.096
    box(0,wall-.033,base,f.w,f.h-base,.066,tiles,T.wallTile)
    curtain(g,f,style,finish)
  }
  if(m.dense){
    // Recess the valve and use a wall-fed rose on crowded floors.
    face(x,wall+.004,mixer-.079,.311,.158,finish,T.metal)
    box(x,z,mixer-.025,.238,.051,.075,finish,T.metal)
    rod(x,wall,head+.045,x,arm,head+.045,.015,finish,T.metal,4)
    const plate=m.n
    pole(x,arm,head,.049,.139,finish,T.metal,7,.047)
    m.observe?.(plate,'showerHead')
    for(const s of [-1,1])face(x+.094*s,z+.04,mixer-.011,.021,.022,s<0?0xbd482b:0x4285ad)
    if(!f.levelEntry)m.observe?.(first,bath?'showerBath':'shower')
    return
  }
  // Two wall unions, separate temperature and flow knobs, and a
  // vertical riser clipped back to the tiles below its top elbow.
  const riser=z-.015,Y=head+.067
  rod(x-.151,z,mixer,x+.151,z,mixer,.033,finish,T.metal,10,.033,true)
  for(const s of [-1,1]){
    const red=s<0?0xcc5135:0x458ac1,X=x+s*.084
    rod(X,wall,mixer,X,wall+.024,mixer,.048,finish,T.metal,8,.034,true)
    rod(X,wall+.014,mixer,X,z,mixer,.019,finish)
    if(m.lightDetail){
      disc(X,z+.035,mixer,.017,red)
      continue
    }
    rod(X,z+.023,mixer,X,z+.064,mixer,.031,finish,T.metal,10,.037,true)
    disc(X,z+.065,mixer,.03,black,T.metal)
    disc(X,z+.067,mixer,.013,red,T.enamel,9)
    face(X,z+.068,mixer+.014,.006,.012,enamel)
    for(let i=-3;i<=3;i++)face(X+.007*i,z+.059,mixer-.019,.002,.014,steel,T.metal)
  }
  pole(x,riser,mixer,Y-mixer,.015,finish,T.metal,6,.015,false)
  rod(x,wall,1.924,x,riser,1.924,.019,finish)
  rod(x,riser,Y,x,arm,Y,.015,finish,T.metal,8)
  pole(x,arm,head+.024,.053,.027,finish,T.metal,7,.016,false)
  // A rolled lip and dark perforated plate. The spray uses the same
  // four ring radii and counts.
  const plate=m.n
  pole(x,arm,head,.033,.139,finish,T.metal,16,.101,true)
  if(!m.lightDetail){
    pole(x,arm,head-.002,.002,.129,black,T.metal,16,.129,'base')
    for(const [dx,dz] of nozzles)g.flat(x+dx,arm+dz,head-.003,.007,.007,steel)
  }
  m.observe?.(plate,'showerHead')
  if(!m.lightDetail){
    if(f.fit?.handset??(!f.levelEntry||brief.wealth>.45))handset(g,p,finish)
    if(!f.levelEntry||r()<.63)shelf(g,p,r,style,finish)
  }
  if(!f.levelEntry)m.observe?.(first,bath?'showerBath':'shower')
}
