import assert from 'node:assert/strict'
import test from 'node:test'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {add,dir,normal,polygon,sub,dot,basis,point} from '../src/geo.js'
import {gardenBays,housingWall} from '../src/chinese-housing.js'
import {estateFrame,estateBelt} from '../src/chinese-estate-frames.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'

const p=[-59343.1575935,-3892539.9491],u=dir(.817),v=normal(u),q=basis(p,u)
const len=22.38,y=585.83,dy=3.196
const f=polygon('site',[p,q(len,0),q(len,-16),q(0,-16)],{building:'apartments'})
const shop=point(f.id+'/business',q(5,0),{shop:'books'})
const finish=(order,variant)=>({
  quarter:{region:'zh',district:'gardens',form:'point'},block:57+1024*order,
  chinese:'avenue',pattern:{entrance:2},variant,seed:5377,c:0xc6b9ab,ink:0x3f342c,trim:0xf4e5ce
})
function wall(levels,store){
  return {...outsideWall(f,0,levels,[f]),front:true,y,dy,top:y+levels*dy,store,
    windows:[],mid:len/2,dw:store?1.83:1.42,type:'books'}
}
function local(x,h,z,m){
  return [dot([x,z],u),h,dot([x,z],v),m]
}
function baked(m){
  const {data}=m.bake(),vertices=[]
  for(let i=0;i<data.length;i+=STRIDE)vertices.push(local(data[i],data[i+1],data[i+2],data[i+8]))
  return vertices
}
const same=([x,h,z],[X,H,Z])=>Math.abs(x-X)+Math.abs(h-H)+Math.abs(z-Z)<.0003

test('paired roof frames turn towards the core, reverse, or carry a level screen within the original envelope',()=>{
  for(let order=0;order<3;order++)for(let j=0;j<7;j++){
    const w=wall(11+j,j%2===0),a=finish(order,j)
    if(j%3===0)w.gap=.86
    const plan=gardenBays(a,w),bottom=y+dy*(w.store?2:1)-.1
    assert.equal(plan.stacks.length,2)
    assert.equal(plan.order,order)
    assert.ok(estateBelt(plan,w.levels-plan.upper,w.levels))
    const peaks=[]
    for(const bay of plan.stacks){
      const m=new Batch(p)
      estateFrame(w,plan,bay,bottom,m)
      const vertices=baked(m)
      for(const [x,h,z] of vertices){
        assert.ok(x>=bay.left-.0001&&x<=bay.right+.0001)
        assert.ok(z>.017&&z<=plan.depth+.032&&z<w.gap)
        assert.ok(h>bottom-.0001&&h<=w.top+plan.up+.0141)
        if(h>w.top-.25)continue
        // Check the full jamb and mullion width against the largest
        // possible window on a storey, including its breakable pane.
        assert.ok(Math.abs(x-Math.round(x/plan.step)*plan.step)<.241)
      }
      const ends=[bay.left,bay.right].map(k=>Math.max(...vertices.filter(([x])=>Math.abs(x-k)<.0001).map(t=>t[1])))
      const peak=Math.max(...ends)
      if(peak>w.top+plan.up*.9){
        const right=order===0?bay===plan.stacks[0]:bay===plan.stacks[1]
        if(order===2)assert.ok(Math.abs(ends[0]-ends[1])<.001)
        else assert.ok(ends[+right]>ends[+!right]+.37)
      }
      peaks.push(peak)
    }
    assert.ok(Math.abs(Math.max(...peaks)-w.top-plan.up-.014)<.0001)
    assert.equal(Math.abs(peaks[0]-peaks[1])<.001,order===0)
  }
})

test('night strips stay on the supporting concrete at street, district and outer skyline distances',()=>{
  for(let order=0;order<3;order++)for(const store of [false,true]){
    const a=finish(order,store?2:0),w=wall(18,store)
    const tile={base:new Batch(p),near:new Batch(p)}
    housingWall(tile,f,a,w)
    // A shop has its own illuminated sign below the first balcony.
    const street=baked(tile.base),lamps=street.filter(t=>t[3]===T.tube&&t[1]>y+dy)
    assert.ok(lamps.length>0)
    const panels=[]
    for(let i=0;i<street.length;i+=4){
      const corners=street.slice(i,i+4)
      if(corners[0][3]!==T.slab||corners.some(t=>Math.abs(t[2]-corners[0][2])>.0001))continue
      panels.push(corners)
    }
    for(const [x,h,z] of lamps){
      assert.ok(panels.some(c=>{
        const xs=c.map(t=>t[0]),ys=c.map(t=>t[1])
        return z-c[0][2]>.004&&z-c[0][2]<.009&&x>=Math.min(...xs)&&x<=Math.max(...xs)&&h>=Math.min(...ys)&&h<=Math.max(...ys)
      }),'light lacks a supporting jamb or beam')
    }
    for(const range of [249,562,1031]){
      const origin=add(p,v,range),shift=sub(origin,p),vertices=[],indices=[]
      districtOutline(f,a,y,w.levels*dy,w.levels,origin,(x,h,z,c,m)=>
        vertices.push(local(x+shift[0],h,z+shift[1],m))-1,indices,store?[f,shop]:[f])
      assert.ok(indices.every(i=>i>=0&&i<vertices.length))
      const front=vertices.filter(([,h,z])=>h>=y&&z>.001)
      const strips=front.filter(t=>t[3]===79)
      assert.equal(strips.length,lamps.length)
      for(const row of strips)assert.ok(lamps.some(t=>same(row,t)))
      for(const row of front.filter(t=>t[1]>w.top+.5))assert.ok(street.some(t=>same(row,t)))
      const windows=front.filter(t=>t[3]===6)
      assert.equal(windows.length,8)
      assert.ok(Math.abs(Math.min(...windows.map(t=>t[1]))-y-(store?2:1)*dy+.1)<.0001)
    }
  }
})

test('short terrace lenses remain legible at 150 m without enlarging the lit area',()=>{
  for(let order=0;order<3;order++)for(const levels of [11,15,18]){
    const w=wall(levels,false),plan=gardenBays(finish(order,levels),w)
    let headers=0
    for(const bay of plan.stacks){
      const m=new Batch(p),n=new Batch(p)
      estateFrame(w,plan,bay,y+dy-.1,m,null,n)
      const rows=baked(m)
      let area=0,count=0
      for(let i=0;i<rows.length;i+=4){
        if(rows[i][3]!==T.tube)continue
        const width=Math.abs(rows[i+1][0]-rows[i][0])
        const high=rows[i+2][1]-rows[i][1]
        area+=width*high
        count++
        if(rows[i][1]<w.top)continue
        headers++
        // One pixel at 150 m in a 492-line, 36-degree projection.
        assert.ok(high*246/Math.tan(Math.PI/10)/150>1)
        assert.ok(width<bay.span-.23)
        if(width>1.22){
          const bars=baked(n)
          assert.equal(bars.length,4)
          assert.ok(bars.every(([x,h,z])=>Math.abs(x-(rows[i][0]+rows[i+1][0])*.5)<.054&&
            h>=rows[i][1]&&h<=rows[i+2][1]&&z>rows[i][2]&&z<w.gap))
        }
      }
      const jamb=order===2?0:.139*(plan.upper*dy-.989)
      const beam=order===0?0:.142*(bay.span-.302)
      assert.ok(area<jamb+beam)
      assert.ok(count<=(order===1?2:1))
    }
    assert.equal(headers,order===0?2:1)
  }
})
