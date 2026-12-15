import earcut from 'earcut'
import {airframes,liveries} from './airframes.js'
import {roofDeck,terminalPlan} from './terminal-roof.js'
import {area,basis,centroid,contains,dist,dist2,hash,rect,sub,unit} from './geo.js'

// Distant silhouettes join the existing horizon buffer. With the detailed
// sectors culled there are no extra draw calls or active actors.
export function airportSkyline(plan,origin,vertex,indices,moved){
  const put=(p,h,c,k=4)=>vertex(p[0]-origin[0],h,p[1]-origin[1],c,k)
  const range=1850**2,y=plan.y
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
  function block(ring,low,high,color,roof=0xabb3b6,kind=4){
    const top=[],floor=[]
    for(const p of ring){
      top.push(put(p,high,color,kind));floor.push(put(p,low,color,kind))
    }
    for(let i=0;i<ring.length;i++)quad(top[i],floor[i],floor.at(i-1),top.at(i-1))
    const deck=ring.map(p=>put(p,high,roof))
    for(const i of earcut(ring.flat()))indices.push(deck[i])
  }
  for(const f of plan.terminals){
    const h=y+5.4+3.21*(+f.tags['building:levels']||1)
    block(f.p,y-.5,h,0x588490,roofDeck,5)
    const layout=terminalPlan(f)
    for(const part of layout.roof){
      const {p,sections}=part
      if(dist2(p,origin)>range)continue
      if(!sections){
        block(rect(p,layout.axis,19,8.6),h,h+(part.service?3.2:1.3),0x525f68,part.service?0x909da2:0x416b7a)
        continue
      }
      for(let i=2;i<sections.length;i+=2){
        const c=i===4||i===6?0x69818d:0xa5afb1
        const a=sections[i-2],b=sections[i]
        quad(put(a.a,h+a.h,c),put(a.b,h+a.h,c),put(b.b,h+b.h,c),put(b.a,h+b.h,c))
        for(const e of ['a','b'])quad(put(a[e],h,0x365a6a),put(b[e],h,0x365a6a),
          put(b[e],h+b.h,0x416b7a),put(a[e],h+a.h,0x416b7a))
      }
    }
    if(f!==plan.terminals[0]||plan.zone.aviation.control!=='towered')continue
    const p=centroid(f.p)
    if(!contains(p,f.p))continue
    const ring=r=>Array.from({length:10},(_,i)=>[p[0]+Math.cos(i*Math.PI/5)*r,p[1]+Math.sin(i*Math.PI/5)*r])
    block(ring(3.1),h,h+23,0xa4aeba)
    block(ring(6.56),h+23,h+25,0xc3d3d8)
    block(ring(6.21),h+25,h+29,0x467183)
    block(ring(6.84),h+29,h+30,0xd7d7cc)
  }
  for(const f of plan.hangars){
    if(dist2(centroid(f.p),origin)>range)continue
    const u=unit(area(f.p)<0?sub(f.p[0],f.p[2]):sub(f.p[2],f.p[0]))
    const w=dist(f.p[0],f.p[2]),d=dist(f.p[1],f.p[4]),q=basis(f.p[1],u)
    const h=y+Math.min(16.8,Math.max(6.4,w*.19)),c=[0x316476,0x425567,0xa05038,0x51706c][hash(f.id)%4]
    block(f.p,y-.4,h,0x9ba9ad,c)
    let last
    for(let i=0;i<=6;i++){
      const t=i/3-1,height=h+Math.min((h-y)*.48,w*.09)*(1-t*t)
      const a=put(q(t*w*.5,0),height,c),b=put(q(t*w*.5,d),height,c)
      if(last)quad(last.a,last.b,b,a)
      last={a,b}
    }
  }
  for(const plane of plan.planes){
    if(dist2(plane.p,origin)>range||moved?.includes(plane.id))continue
    const {length:l,axis:h,span,wing,body,height,prop}=airframes[plane.type]
    const color=liveries[plane.paint][0],ivory=0xdedfdc,wingColor=0xd0d3cf
    const q=basis(plane.p,plane.u),ring=[]
    for(const s of [-1,1]){
      const slices=[[-.5,.04],[-.28,.44],[.34,.49],[.49,.13]]
      for(const [t,r] of s>0?slices:slices.reverse())ring.push(q(t*l,s*r*body))
    }
    block(ring,y+h-.31*body,y+h+.32*body,ivory,ivory)
    const fin=(x,k)=>put(q(x*l,0),y+k,color)
    quad(fin(-.26,h),fin(-.49,h),fin(-.495,height),fin(-.424,height))
    for(const s of [-1,1]){
      const z=s*span*.5
      const a=put(q(l*.133,0),y+wing,wingColor)
      const b=put(q(-l*.096,0),y+wing,wingColor)
      const c=put(q((prop?-.04:-.18)*l,z),y+wing+.54,wingColor)
      const d=put(q((prop?.08:-.113)*l,z),y+wing+.54,wingColor)
      quad(a,b,c,d)
      const t=y+(plane.type==='prism'||plane.type==='tern'?height-.23:h+body*.25)
      quad(put(q(-l*.31,0),t,ivory),put(q(-l*.47,0),t,ivory),
        put(q(-l*.49,z*.361),t+.25,ivory),put(q(-l*.41,z*.361),t+.25,ivory))
    }
  }
}
