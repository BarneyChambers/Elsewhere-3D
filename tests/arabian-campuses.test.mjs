import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,dot,normal,rect,sub,tile} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {civicBuilding} from '../src/civic-buildings.js'
import {campusShade} from '../src/venues/campus.js'
import {education} from '../src/venues/education.js'
import {venueDoor} from '../src/venues/doors.js'
import {doorHandle,doorHeight} from '../src/interaction.js'
import {buildVenue,rectangle,venueSkyline} from '../src/venues/structure.js'

const designs=education.filter(m=>m.campus)
const sites=[...designs.map(model=>[model.id,model]),['school'],['hospital']]
const medical=new Set(['children','emergency','hospital'])

function campus(id,model,w,d){
  const building=medical.has(id)?'hospital':'school'
  const city={lang:'ar',key:9821,hot:true}
  const p=rect([-11082258,4213678],[.6,.8],w,d)
  const f={id:'campus/main',kind:'area',tags:{building},p}
  const site=model&&{...rectangle(f),rise:0,model}
  const plan={rise:0}
  const hall=civicBuilding(null,f,{city},plan,site)
  assert.equal(hall.style.id,id)
  assert(!civicBuilding(null,f,{city:{lang:'en'}},plan,site))
  assert(!civicBuilding(null,{...f,campus:{}},{city},plan,site))
  return {hall,site,f}
}

test('campus roofs share survey footprints, open decks and silhouette vertices from either distance',()=>{
  for(const [id,model] of sites)for(const [w,d] of [[26,15],[80,34]]){
    const {hall,site}=campus(id,model,w,d),p=hall.p,top=1929.21
    const mesh={base:new Batch(p),near:new Batch(p)},legacy=[],feet=[],sky=[],indices=[]
    if(site)buildVenue({base:new BatchLayout(),near:new BatchLayout()},site,top,(...a)=>legacy.push(a))
    buildVenue(mesh,hall,top,(...a)=>feet.push(a))
    assert.deepEqual(feet,legacy)
    venueSkyline(hall,top,p,(...point)=>sky.push(point)-1,indices)
    assert(mesh.base.n+mesh.near.n<6400&&sky.length&&sky.length<700)
    assert(indices.every(i=>i>=0&&i<sky.length))
    if(id==='emergency')assert(sky.some(v=>v[4]===79))
    const points=new Set()
    for(const batch of [mesh.base,mesh.near]){
      const {data}=batch.bake()
      assert(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE)points.add(data.slice(i,i+3).join(','))
    }
    for(const [x,y,z] of sky){
      assert(points.has([x,y,z].map(Math.fround).join(',')),id)
      assert(Math.abs(dot([x,z],hall.u))<w/2&&Math.abs(dot([x,z],hall.v))<d/2)
      if(y<=top+1)continue
      assert(feet.some(([c,u,W,D])=>{
        const r=sub([p[0]+x,p[1]+z],c)
        return Math.abs(dot(r,u))<W/2+.075&&Math.abs(dot(r,normal(u)))<D/2+.075
      }),id)
    }
  }
})

test('Arabic school and hospital solar shades, names and emblems stay outside every real opening',()=>{
  const q=(x,z=0)=>[x,z],u=[1,0],out=[0,1]
  for(const [id,model] of sites)for(const [len,gap,offset] of [[12.3,.38,-.44],[31,.712,.68],[48.5,2.73,0]]){
    const {hall,f}=campus(id,model,len,12.1),clinical=medical.has(id)
    const title=clinical?'مستشفى رأس الواحة':'مدرسة سوق الأرز'
    const ids=new Map([['campus/use',{tags:{name:title}}]])
    const cols=Math.floor(len/2.7),mid=len*.5+offset,dw=1.42,y=1922.618
    const dy=clinical?3.24:3.3,levels=clinical?4:2,top=y+dy*levels,windows=[]
    for(let level=0;level<levels;level++)for(let k=0;k<cols;k++){
      const x=(k+.5)*len/cols,w=Math.min(len/cols-.5,clinical?2.5:1.22+(k%5)*.115)
      if(!level&&Math.abs(x-mid)<(w+dw)*.5+.24)continue
      windows.push({x,w,h:1.7,base:y+level*dy+.81,level,k})
    }
    const cuts=[...windows,{x:mid,w:dw,h:doorHeight,base:y}]
    const wall={q,u,out,len,cols,mid,dw,y,top,dy,levels,windows,front:true,flip:1}
    const blocks=[{kind:'area',id:'block',tags:{building:'house'},box:[0,gap,len,gap+1],p:[[0,gap],[len,gap],[len,gap+1],[0,gap+1]]}]
    const labels=[],door={},old={}
    const mesh={base:new Batch(),near:new Batch(),blocks,ids,h:()=>y-.173,label:(...a)=>labels.push(a)}
    const layout={...mesh,base:new BatchLayout(),near:new BatchLayout(),label(){}}
    if(model)campusShade(mesh,wall,title,id,old)
    hall.front(layout,f,hall,wall,title,{})
    hall.front(mesh,f,hall,wall,title,door)
    assert.deepEqual(door.awning,old.awning)
    assert.equal(door.venueLeaf,clinical?'ar-hospital':'ar-school')
    assert.equal(labels.length,1)
    assert.equal(labels[0][5],title)
    assert(labels[0][0][0]===mid&&labels[0][8].rtl)
    for(const name of ['base','near']){
      assert.equal(mesh[name].n,layout[name].n)
      assert.equal(mesh[name].indices.length,layout[name].indices.length)
      const {data,indices}=mesh[name].bake()
      assert(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.fret)assert(data[i+7]<=1)
      for(let i=0;i<indices.length;i+=3){
        const j=indices[i]*STRIDE,k=indices[i+1]*STRIDE,l=indices[i+2]*STRIDE
        const left=Math.min(data[j],data[k],data[l]),right=Math.max(data[j],data[k],data[l])
        const low=Math.min(data[j+1],data[k+1],data[l+1]),high=Math.max(data[j+1],data[k+1],data[l+1])
        assert(low>=y-.002&&high<=top+2.51)
        assert(left>=-.001&&right<=len+.001&&Math.max(data[j+2],data[k+2],data[l+2])<gap)
        assert(!cuts.some(o=>left<o.x+o.w*.5-.003&&right>o.x-o.w*.5+.003&&low<o.base+o.h-.003&&high>o.base+.003))
      }
    }
  }
})

test('the conservatory and emergency department still open into their original rooms from the shaded approach',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.12}))
  for(const [id,p,venue,key] of [
    ['p1/-706/268/bamxv0q~bab/main',[-11082258,4213678],'conservatoire','ar-school'],
    ['p0/452/293/b1r547hw~abbababb/main',[24134758,15662181],'emergency','ar-hospital']
  ]){
    const s=land.generate(...p.map(tile),0),room=s.rooms.find(o=>o.id===id),door=s.doors.find(o=>o.id===id)
    assert.equal(room.venue,venue)
    assert.equal(door.venueLeaf,key)
    assert.equal(door.awning.depth,venue==='emergency'?2.43:1.83)
    const space=new Space()
    space.add(s)
    assert(space.solid(door.p,door.y,.28))
    space.open.add(id)
    const end=space.move(add(door.p,door.out,1.219),door.out.map(t=>-2*t),door.y,.28)
    assert.equal(space.room(end,door.y)?.id,id)
    const {data}=venueDoor(key,door.w),handle=[]
    for(let i=0;i<data.length;i+=STRIDE){
      const [x,y,z]=data.subarray(i,i+3)
      assert(x>=-.001&&x<=door.w+.001&&y>=-.001&&y<=doorHeight+.001&&Math.abs(z)<.141)
      if(data[i+8]===T.brass)handle.push([x,y,z])
    }
    for(const side of [-1,1]){
      const {p:[x,z],y}=doorHandle({a:[0,0],u:[1,0],out:[0,1],w:door.w,y:0},0,side)
      assert(handle.some(([a,h,b])=>Math.hypot(a-x,b-z,h-y)<.051))
    }
  }
})
