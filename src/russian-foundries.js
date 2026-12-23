import {fabricFor} from '../Elsewhere/src/fabric.js'
import {aatProfile} from './aat-roofs.js'
import {outsideWall} from './facade-space.js'
import {at,clamp,dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'

const iron=0x2d393c,oxide=0x844330,silicate=0xd7ceae

export function russianFoundry(f,a){
  const t=f?.tags,q=a?.quarter
  return a?.works==='ru'&&q?.district==='foundry'&&q.form==='works'&&q.region==='ru'&&
    a.city?.lang==='ru'&&(t?.building==='industrial'||t?.building==='warehouse')&&
    !t.aeroway&&!t.historic&&!f.airportId&&!f.waystation&&!f.highwayStop&&!f.port&&!f.polder&&
    !f.campus&&!f.hydro&&!f.ghost&&!f.abbey&&!f.split&&!f.wing&&!f.holes?.length
}

// Fit the end lights to the actual sweep, including the vertical return
// of a monitor and the declining side of a sawtooth. Each opening is a
// rectangle entirely below its two bearings. No glass on the roof itself.
function endLights(w,add){
  const {roof,q,u,out,len,top}=w
  if(roof?.shell?.cover!=='metal'||roof.main||roof.reservation)return
  const p=q(0,0)
  for(const part of roof.parts||[roof]){
    const {ps,rise}=part
    if(rise<1.29||ps.length!==4)continue
    const point=ps.map(a=>sub(a,p))
    const on=i=>Math.abs(dot(point[i],out))<.004
    const edge=on(0)&&on(3)?0:on(1)&&on(2)?1:roof.shell.shape==='skillion'&&on(2)&&on(3)?2:-1
    if(edge<0)continue
    const {form,hip,stations:s}=aatProfile(roof,part)
    if(hip)continue
    const x=dot(point[edge],u),d=dot(point[edge===1?2:3],u)-x
    function span(a,b,h){
      const j=x+d*a,k=x+d*b
      const l=Math.max(.36,Math.min(j,k)),r=Math.min(len-.36,Math.max(j,k))
      const low=top+.24,high=top+h*rise-.247
      if(high-low<.58||r-l<1.21)return
      const n=Math.ceil((r-l)/6.22),step=(r-l)/n
      for(let i=0;i<n;i++)add(l+i*step+.079,l+(i+1)*step-.079,low,high,true)
    }
    if(edge===2)span(.044,.956,.88)
    else if(form==='monitor')span(s[2][0]+.018,s[4][0]-.018,s[2][1])
    else if(form==='skillion'){
      span(.27,.526,.27)
      span(.542,.767,.542)
      span(.785,.976,.785)
    }else if(form==='sawtooth'){
      for(let i=1;i<s.length;i+=2){
        const start=s[i-1][0],step=s[i][0]-start
        span(start+step*.476,start+step*.943,.476)
      }
    }else if(form==='barrel'||form==='pointed-barrel'){
      // The lower flanking windows pick up the curve of the vault.
      for(const [l,r] of [[2,4],[4,6],[6,8]])span(s[l][0]+.006,s[r][0]-.006,Math.min(s[l][1],s[r][1]))
    }
  }
}

// Seat the glass and projecting stonework against the wall at oblique
// angles. Leave the back open to avoid a second skin in the occupied room.
function returns(m,w,l,r,b,t,d,c,skin=T.metal){
  const {q,u}=w
  m.wall(q(l,0),q(l,d),b,t-b,c,skin)
  m.wall(q(r,d),q(r,0),b,t-b,c,skin)
  m.flat(q((l+r)/2,d/2),u,t,r-l,d,c,skin)
  m.quad(at(q(l,0),b),at(q(r,0),b),at(q(r,d),b),at(q(l,d),b),scale(c,.73),skin,1,1,[0,-1,0])
}

function ledge(m,w,x,b,width,h,d,c,skin){
  returns(m,w,x-width/2,x+width/2,b,b+h,d,c,skin)
  m.panel(w.q(x,d),w.u,b,width,h,c,skin)
}

// The upper band is sealed on industrial buildings. Use the same bay
// centres as the operable lights below, even above a loading shutter.
// Keep a few working panes at the end of a line of otherwise dark glass.
function highLights(a,w,panel,tile){
  const {q,u,cols,len,top,y,index,fabric}=w,dx=len/cols
  const brick=a.tex===T.brick,old=brick&&fabric?.year<1956
  const metal=a.tex===T.seam,steel=old?oxide:(a.block&1)?0x2d5a5a:0x495967
  let bay=(a.seed>>>11)+index*3
  function add(l,r,b,t,end){
    const k=bay++,x=(l+r)/2,width=r-l,h=t-b
    const n=Math.max(2,Math.round(width/(old?.762:1.06))),step=width/n
    const glass=scale(old?0x567372:metal?0x415e6b:0x537581,.839+(k%4)*.077)
    const working=k%5===0,lit=old||a.block%3?0xb5814c:0x7f9996
    const right=working?r-step:r
    panel(l,right,b,t,glass,T.frosted)
    const rows=Math.max(1,Math.round(h/(metal?.893:.751)))
    if(working){
      // Confine night work to the lower two panes of a high truss.
      const light=h>2.4?b+2*h/rows:t
      panel(right,r,b,light,lit,T.tube)
      if(light<t)panel(right,r,light,t,glass,T.frosted)
    }
    if(!tile)return
    const m=tile.base,d=tile.near,trim=brick?silicate:steel
    returns(d,w,l,r,b,t,.097,iron)
    // Steel glazing bars and a transom. The wider end lights have
    // exposed diagonal bracing riveted between successive uprights.
    for(let i=0;i<=n;i++)d.panel(q(l+i*step,.115),u,b-.024,i&&i<n?.055:.097,h+.048,iron,T.metal)
    for(let j=1;j<rows;j++)d.panel(q(x,.124),u,b+j*h/rows-.025,width,.05,iron,T.metal)
    m.panel(q(x,.111),u,b-.084,width+.123,.106,trim,T.metal)
    m.panel(q(x,.121),u,t-.036,width+.123,.126,trim,T.metal)
    if(end&&h>1.25){
      const point=(x,y)=>at(q(x,.148),y)
      for(const [start,finish] of [[l,x],[r,x]]){
        const offset=start<x?.111:-.111
        m.quad(point(start,b),point(start+offset,b),point(finish+offset,t),point(finish,t),iron,T.metal)
      }
    }else if(old&&!end){
      // Stepped brick table and keystone beneath the parapet.
      ledge(d,w,x,t+.09,width+.327,.126,.208,a.edge,T.brick)
      ledge(d,w,x,t+.042,.327,.234,.236,silicate,T.slab)
    }
  }
  if(top-y>5.33&&dx>2.82){
    const half=(dx-(old?1.34:brick?.976:.833))*.5
    const low=Math.max(y+3.716,top-(old?2.86:metal?2.51:2.317))
    for(let i=0;i<cols;i++){
      const x=(i+.5)*dx
      add(x-half,x+half,low,top-(old?.747:.589),false)
    }
  }
  endLights(w,add)
}

function lowLights(tile,a,w){
  const {q,u,windows,top,y,front,mid,dw,fabric,gap,len,cols}=w
  const m=tile.base,n=tile.near,brick=a.tex===T.brick
  const old=brick&&fabric?.year<1956,stone=brick?silicate:0xadb5ac
  for(const {x,w:b,base,h,retail} of windows){
    if(retail||front&&Math.abs(x-mid)<(dw+b)*.5+.45)continue
    const head=base+h,span=Math.min(b+.25,len/cols-.55)
    if(span<b||head+.481>top-.396)continue
    ledge(n,w,x,base-.144,span,.119,.264,stone,T.slab)
    if(old){
      // A shallow brick relieving arch with a pale central key.
      const atX=(i,outer,back=false)=>{
        const t=i/3
        return at(q(x+t*(span*.5+outer*.11),back?0:.15+outer*.061),head+.064+.251*(1-t*t)+outer*.18)
      }
      for(let i=-3;i<3;i++){
        n.quad(atX(i,0),atX(i+1,0),atX(i+1,1),atX(i,1),i%2?a.edge:oxide,T.brick)
        for(const k of [0,1])n.quad(atX(i,k,true),atX(i+1,k,true),atX(i+1,k),atX(i,k),a.edge,T.brick)
      }
      for(const i of [-3,3])n.quad(atX(i,0,true),atX(i,1,true),atX(i,1),atX(i,0),a.edge,T.brick)
      ledge(n,w,x,head+.272,.241,.267,.254,stone,T.slab)
    }else{
      const c=brick?a.edge:a.ink
      m.panel(q(x,.157),u,head+.093,b,.284,iron,T.louver,Math.ceil(b/.815),1)
      returns(n,w,x-b*.5,x+b*.5,head+.093,head+.377,.157,iron)
      n.panel(q(x,.176),u,head+.086,.067,.309,stone,T.metal)
      ledge(n,w,x,head+.372,span,.112,.268,c,brick?T.brick:T.metal)
    }
  }
  // Paired district heating mains land on wall brackets. A U in plan
  // absorbs expansion on long runs. Stay off the loading apron entirely.
  if(front||w.bay||w.dock||gap<.804||len<13.7||top-y<3.33||w.index%2!==a.block%2)return
  const x=len*.5,low=y+2.603,left=.563,right=len-.563
  const run=(h,d,r,c)=>{
    const path=[[left,0],[left,d]]
    if(len>21.5)path.push([x-.945,d],[x-.945,d+.293],[x+.945,d+.293],[x+.945,d])
    path.push([right,d],[right,0])
    for(let i=1;i<path.length;i++)m.beam(at(q(...path[i-1]),h),at(q(...path[i]),h),r,c,T.metal,6,r,true)
  }
  run(low,.392,.083,0x8c6850)
  run(low+.235,.392,.102,a.block%3?0xb79660:0x94a29e)
  const bays=cols
  for(let i=0;i<=bays;i++){
    const xx=clamp(i*len/bays,left+.26,right-.26)
    if(len>21.5&&Math.abs(xx-x)<1.175)continue
    ledge(n,w,xx,low-.139,.13,.067,.532,iron,T.metal)
    n.box(q(xx,.477),low-.112,.095,.462,.064,iron,T.metal,u)
    ledge(n,w,xx,low-.348,.177,.213,.064,iron,T.metal)
    n.beam(at(q(xx,.031),low-.295),at(q(xx,.424),low-.134),.039,iron,T.metal,4)
    if(i%2===0)n.beam(at(q(xx+.113,.392),low+.235),at(q(xx+.213,.392),low+.235),.109,oxide,T.metal,6)
  }
}

export function foundryWall(tile,a,w){
  const panel=(l,r,b,t,c,skin)=>tile.base.wall(w.q(l,.097),w.q(r,.097),b,t-b,c,skin)
  highLights(a,w,panel,tile)
  lowLights(tile,a,w)
}

export function foundryOutline(f,a,base,height,levels,roof,blocks,origin,vertex,indices){
  if(!russianFoundry(f,a)||height<=5.33&&!roof?.shell)return
  const fabric=fabricFor(f.tags)
  for(let i=0;i<f.p.length;i++){
    const w=outsideWall(f,i,levels,blocks)
    if(!w||w.gap<.29||w.len<3.12)continue
    const panel=(l,r,b,t,c,skin)=>{
      const id=skin===T.tube?79:78
      const point=(p,y)=>vertex(p[0]-origin[0],y,p[1]-origin[1],c,id)
      const left=w.q(l,.097),right=w.q(r,.097)
      const j=point(left,b),k=point(right,b),m=point(right,t),n=point(left,t)
      indices.push(j,k,m,m,n,j)
    }
    highLights(a,{...w,y:base,top:base+height,cols:clamp(Math.floor(w.len/4.5),1,28),roof,fabric},panel)
  }
}
