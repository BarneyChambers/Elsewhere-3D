import {at,clip,dot,scale,street,sub,width} from './geo.js'
import {financeFinish} from './chinese-towers.js'
import {T} from './surfaces.js'

// Check the whole face in wall coordinates, including high roads and the
// returns at a corner. A diagonal highway can skim a bay between samples.
export function avenueGap({q,len,u,out},roads,gap,returns=0){
  const p=q(0),r=q(len)
  const local=v=>[dot(sub(v,p),u),dot(sub(v,p),out)]
  const pad=gap+returns
  const x0=Math.min(p[0],r[0])-pad,x1=Math.max(p[0],r[0])+pad
  const z0=Math.min(p[1],r[1])-pad,z1=Math.max(p[1],r[1])+pad
  for(const g of roads||[]){
    if(!street(g.tags)||g.tags.tunnel)continue
    const d=width(g.tags)*.5+.097,b=g.box
    if(b&&(b[0]>x1+d||b[2]<x0-d||b[1]>z1+d||b[3]<z0-d))continue
    const box=[-returns-d,-d,len+returns+d,gap+d]
    for(let i=1;i<g.p.length;i++){
      const l=local(g.p[i-1]),r=local(g.p[i])
      const span=clip(l,r,box)
      if(!span)continue
      const z=l[1]+(r[1]-l[1])*span[r[1]<l[1]?1:0]
      gap=Math.min(gap,z-d)
      if(gap<=0)return 0
    }
  }
  return gap
}

// Piecewise folds follow the setbacks, flared rim or shoulders of the
// crown. At a corner the two half chamfers meet on the 45 degree line.
// They acquire width outside the building, leaving the .16 m jamb intact.
export function chineseFrames(a,wall,face,detail){
  const {len,cols,q,y,dy,levels,clearAbove=0,limit=1.5}=wall
  const {form,ink,trim,light}=financeFinish(a,levels)
  const gate=form==='gate',vessel=form==='vessel',terraces=form==='terraces'
  const moon=form==='moon',twin=form==='twin',spire=form==='spire'
  const pavilion=form==='pavilion'||form==='lantern'
  // Deep gallery rails carry the low terraces. By contrast, the tall
  // split shafts have continuous uprights past the intermediate slabs.
  const cadence=spire||twin?16:pavilion||terraces?4:8
  const start=Math.max(2,Math.ceil((clearAbove+.42)/dy))
  if(start>=levels||limit<.8)return
  const depth=i=>{
    if(i===2)return .381
    const t=i/levels
    const r=gate?.712+t*.25:vessel?.879-.394*Math.sin(Math.PI*t):
      moon?.55+.568*t*t:twin?.948-.198*t:spire?1.15-.726*t:
      pavilion?.774+.202*Math.cos(i*Math.PI/8):terraces?1.07-.098*Math.floor(i/4):.77-.251*t
    return Math.min(limit-.32,r)
  }
  const pt=(x,h,d)=>at(q(x,d),y+h)
  const shade=scale(ink,.634),edge=terraces||spire||twin||form==='plant'?T.metal:T.brass
  const inset=Math.max(1,Math.floor(cols*(gate?.32:twin?.419:moon?.21:.26)))
  const ribs=cols>2?[...new Set([inset,cols-inset])]:[]
  if(spire&&cols%2===0&&cols>=6)ribs.push(cols/2)

  // Keep the mezzanine lip behind the vertical signs. The first possible
  // blade starts .532 m out. Higher intakes can have deeper sun shades.
  const intake=i=>{
    const h=i*dy,roof=i===levels
    const d=i===2?.484:Math.min(limit,depth(i)+(roof?.228:pavilion?.634:terraces?.51:.346))
    const back=d-(i===2?.069:.14),lit=!roof&&form!=='plant'&&(!gate||i%16!==8)&&(!pavilion||i%8===0)
    const strip=(l,k,r,s,c,m)=>face(pt(-r,h+l,r),pt(len+r,h+l,r),
      pt(len+s,h+k,s),pt(-s,h+k,s),c,m,len/2.55,.27)
    if(detail)strip(-.398,-.317,.088,back,shade,T.metal)
    strip(-.317,.041,back,back,ink,T.louver)
    strip(.041,.173,back,d,trim,edge)
    strip(.173,.302,d,d,lit?light:trim,lit?T.tube:edge)
    if(detail)strip(.302,.394,d,.092,ink,T.metal)
  }
  for(let i=start;i<levels;){
    const next=Math.min(levels,(Math.floor(i/cadence)+1)*cadence)
    const b=depth(i),t=depth(next)
    const lo=i*dy+.319,hi=next*dy-.331
    intake(i)
    for(const sign of [-1,1]){
      const x=sign===1?len:0
      const section=(h,r)=>[
        pt(x-sign*.143,h,.072),pt(x-sign*.143,h,r),
        pt(x+sign*(r-.294),h,r),pt(x+sign*(r-.147),h,r-.147)]
      const lower=section(lo,b),upper=section(hi,t)
      const fold=(k,c,mat)=>face(lower[k],lower[k+1],upper[k+1],upper[k],c,mat)
      if(detail)fold(0,shade,T.metal)
      fold(1,gate||moon||spire?trim:ink,gate||moon?edge:T.metal)
      fold(2,trim,edge)
    }
    // The outer blades stand on opaque mullions. Reflective returns make
    // the depth of each pair visible along a street and at window level.
    for(const k of ribs){
      const x=k*len/cols
      const l=b*(terraces?.718:.884),h=t*(terraces?.718:.884)
      const panel=(w,offset,c,mat)=>face(pt(x-w,lo,l+offset),pt(x+w,lo,l+offset),
        pt(x+w,hi,h+offset),pt(x-w,hi,h+offset),c,mat)
      panel(.137,0,trim,edge)
      if(gate||twin||moon&&next===levels||vessel&&i>=16)panel(.054,.014,light,T.tube)
      else if(spire||form==='sail')panel(.079,.014,ink,T.metal)
      for(const s of [-1,1]){
        const z=x+s*.137
        if(detail||gate||twin||moon||spire)face(pt(z,lo,.078),pt(z,lo,l),pt(z,hi,h),pt(z,hi,.078),ink,T.metal)
      }
    }
    i=next
  }
  intake(levels)
}
