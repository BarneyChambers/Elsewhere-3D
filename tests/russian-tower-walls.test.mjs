import test from 'node:test'
import assert from 'node:assert/strict'
import {exchangeRibs,exchangeSteel} from '../src/russian-tower-walls.js'
import {officeBays} from '../src/commercial-towers.js'
import {T} from '../src/surfaces.js'

const dy=3.18,y=316.378
const style=(variant,frame,seed=2048)=>({
  variant,ink:0x2f3445,seed,pattern:{tier:((frame?0:2)+4-variant)%4}
})
function geometry(a,len,levels,clearAbove,detail){
  const quads=[],q=(x,d)=>[x,d],cols=officeBays(len)
  exchangeRibs(a,{q,len,levels,cols,dy,y,clearAbove},(a,b,c,d,col,t)=>quads.push({ps:[a,b,c,d],col,t}),detail)
  return quads
}

test('all eight tower supports retain their real floor and bay openings above neighbouring roofs',()=>{
  for(const variant of [0,1,2,3])for(const frame of [false,true])for(const len of [14,26,48]){
    const a=style(variant,frame),step=len/officeBays(len),levels=32
    for(const clear of [0,8.91*dy,30.82*dy]){
      const faces=geometry(a,len,levels,clear,true)
      assert(faces.length)
      for(const {ps} of faces){
        const x=ps.map(p=>p[0]),h=ps.map(p=>p[1]-y)
        const l=Math.min(...x),r=Math.max(...x),b=Math.min(...h),t=Math.max(...h)
        assert(l>-.0001&&r<len+.0001&&b>clear&&b>2*dy&&t<levels*dy)
        assert(ps.every(p=>p[2]>0&&p[2]<1.21))
        const pier=Math.round((r+l)*.5/step)*step,floor=Math.round((b+t)*.5/dy)*dy
        assert(l>pier-.16&&r<pier+.16||b>floor-.44&&t<floor+.5)
      }
    }
    assert.deepEqual(geometry(a,len,levels,31.82*dy,true),[])
  }
})

test('the visible faces of each exchange profile keep the same materials and corners at distance',()=>{
  const shapes=new Set()
  for(const variant of [0,1,2,3])for(const frame of [false,true]){
    const a=style(variant,frame)
    const street=geometry(a,42,34,0,true),far=geometry(a,42,34,0,false)
    const key=face=>JSON.stringify(face)
    const visible=new Set(street.map(key))
    assert(far.length&&far.length<48)
    assert(far.every(f=>visible.has(key(f))))
    assert(far.filter(f=>f.t===T.tube).every(f=>f.col===exchangeSteel[variant].lamp))
    shapes.add(JSON.stringify(far.map(f=>f.ps)))
  }
  assert.equal(shapes.size,8)
})

test('the stepped mullion follows either hand of the twisted glass and meets every transfer beam',()=>{
  for(const seed of [0,2048]){
    const faces=geometry(style(0,true,seed),39,31,0,false)
    const posts=faces.filter(({ps})=>ps[3][1]-ps[0][1]>1)
    assert(posts.length>4)
    for(let i=1;i<posts.length;i++){
      const left=posts[i-1].ps[3],right=posts[i].ps[0]
      assert(seed?left[0]<right[0]:left[0]>right[0])
      const connected=faces.some(({ps})=>ps[0][1]===left[1]&&ps[3][1]===right[1]&&
        ps[0][0]<=Math.min(left[0],right[0])&&ps[1][0]>=Math.max(left[0],right[0]))
      assert(connected)
    }
  }
})
