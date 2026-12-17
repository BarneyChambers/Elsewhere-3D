import {M,black,ivory,chrome,steel,signs,delta,lerp3} from '../coach/mesh.js'
import {band,strut,tube,carbon} from './parts.js'

// The centre of each pressed section is the outermost point of its
// upholstery. Stitch, rivet or patch that edge on either kind of bike.
export function upholstery(m,p,rows){
  const {kind,ink,side}=p.owner
  if(kind==='original'||!m.near)return
  for(const s of signs){
    const path=rows.map(([x,b,h,w])=>[x,(h+b)*.5,s*(w+.001)])
    const r=p.pedal?.0024:.004
    if(kind==='restored'||kind==='custom'||kind==='club'){
      tube(m,path,r,kind==='restored'?ivory:ink,M.fabric,5)
      if(m.fine&&kind==='restored')for(const point of path.slice(0,-1))band(m,...point,r*1.621,r*2,chrome,M.chrome,6)
    }else if(s===side&&(kind==='worn'||kind==='repair')){
      // A hand-sewn patch on the back panel and a taped split seam.
      const [u,v]=path.slice(1,3)
      const at=(t,y)=>delta(lerp3(u,v,t),0,y*(p.pedal?.013:.022),s*.004)
      const pts=[at(.06,-.71),at(.559,-.541),at(.49,.776),at(.11,.879)]
      m.quad(...pts,kind==='repair'?0x8f8473:0x73513d,M.fabric)
      if(m.fine)for(let j=0;j<4;j++){
        const f=.063+j*.12
        strut(m,at(f,.419),at(f+.041,.963),r*.37,ivory,M.fabric)
      }
    }
  }
}

// Bound grip tape, bar-end plugs, permit plates and the rolled route sheet
// are built inside the original steering joint, including on cargo bikes.
export function barTrim(m,p,mid){
  const {kind,ink,number,side}=p.owner
  if(!m.near||kind==='original')return
  const {barX:x,barY:y,handleW:w,pedal}=p,r=pedal?.0206:.0238
  for(const s of signs){
    if(kind==='repair'&&s!==side||kind==='fleet')continue
    const col=kind==='worn'?0x694837:kind==='repair'?0xa4a29c:kind==='restored'?0x774532:ink
    band(m,x,y,s*w,r,.105,col,M.fabric)
    if(m.fine)for(let j=-2;j<=2;j++)band(m,x,y,s*(w+.019*j),r+.0016,.004,carbon,M.rubber,7)
    band(m,x,y,s*(w+.064),r,.009,kind==='restored'?chrome:col,M.chrome)
  }
  if(kind==='tour'&&!p.has('frontbag')&&p.kit.cargo!=='Front basket'&&!p.sport&&!p.cowl){
    const a=delta(mid,.056,.035,0),l=pedal?.214:.27
    band(m,...a,.043,l,0xb09a6c,M.fabric)
    for(const d of signs){
      band(m,a[0],a[1],d*l*.333,.046,.018,0x46312b,M.fabric)
      strut(m,delta(mid,0,0,d*.062),delta(a,0,0,d*.062),.012,0x41392b)
      band(m,a[0],a[1],d*l*.5,.032,.006,ivory,M.fabric)
    }
  }else if(kind==='fleet'){
    const a=delta(mid,-.024,.014)
    m.block(...a,.023,.058,.116,.01,carbon,M.steel)
    m.endText(a[0]-.013,a[1],0,.076,.043,number,ivory)
  }
}

// Pump clips, a small frame lock and bands bind to the seat tube,
// following its slope across step-through, diamond and folding frames.
export function cycleClips(m,p,b,neck,r){
  const {kind,ink,side}=p.owner
  if(!m.near||kind==='original')return
  if(p.form==='aero'&&(p.style===1||p.style===3))return
  const at=(f,z=0)=>delta(lerp3(b,neck,f),0,0,z)
  r=p.form==='fold'?.031:r
  const band=(f,w,c,t)=>strut(m,at(f),at(f+w),r+.004,c,t)
  if(kind==='tour'||kind==='fleet'){
    const z=side*(r+.026)
    for(const f of [.28,.683])strut(m,at(f),at(f,z),.013,carbon)
    if(kind==='tour'){
      strut(m,at(.224,z),at(.656,z),.017,steel,M.chrome)
      strut(m,at(.62,z),at(.809,z),.019,carbon)
      strut(m,at(.205,z),at(.252,z),.02,ink)
    }else{
      const a=at(.281,z),u=at(.684,z)
      tube(m,[a,delta(a,-.067),delta(u,-.071),u],.012,ink,M.steel)
      strut(m,delta(u,-.096),delta(u,.019),.019,carbon)
      strut(m,a,u,.009,ink,M.steel)
    }
  }
  if(kind==='repair'||kind==='worn'){
    for(let j=0;j<4;j++)band(.548+j*.037,.029,j%2?0xa4a29e:black,M.fabric)
  }else{
    band(.434,.193,ink,M.matte)
    for(const f of [.371,.66])band(f,.034,kind==='restored'?chrome:black,M.chrome)
  }
}

// Follow the tank crown through the stations, instead of projecting
// stripes or a leather luggage strap through a curved tank.
export function tankTrim(m,p,rows){
  const {kind,ink,badge,number}=p.owner
  if(!m.near||kind==='original')return
  if(kind==='tour'||kind==='repair'||kind==='worn'){
    const [x,b,h,w]=rows[Math.max(1,rows.length-3)]
    for(const s of signs){
      const mid=(b+h)*.5
      const line=[[x,mid-(h-b)*.301,s*w*.862],[x,mid,s*(w+.007)],[x,h-(h-b)*.183,s*w*.862],
        [x,h-.013,s*w*.6],[x,h+.008,0]]
      for(let i=1;i<line.length;i++)m.bar(line[i-1],line[i],.027,.016,kind==='repair'?0x898780:0x453329,M.fabric)
      m.box(x,mid,s*(w+.015),.038,.046,.009,chrome,M.chrome)
    }
  }else if(kind==='restored'||kind==='custom'){
    for(const s of signs){
      const edge=rows.map(([x,b,h,w])=>[x,(b+h)*.5,s*(w+.006)])
      tube(m,edge,kind==='custom'?.011:.004,ink,M.matte)
    }
  }else{
    const [x,b,h,w]=rows.reduce((a,v)=>v[3]>a[3]?v:a)
    const y=(h+b)*.5,r=Math.min((h-b)*.242,.061)
    for(const s of signs){
      const pt=[x,y,(w+.009)*s]
      m.beam(delta(pt,0,0,-.032*s),pt,r,carbon,M.steel,12)
      m.disk(delta(pt,0,0,s*.0014),r*.914,kind==='club'?ivory:ink,M.matte,12,2)
      m.sideText(x,y,s*(w+.013),r*1.312,r*(kind==='club'?.82:.48),kind==='club'?number:badge,black)
    }
  }
}
