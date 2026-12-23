import test from 'node:test'
import assert from 'node:assert/strict'
import {add,basis,dir,dot,normal,polygon,sub} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {aatProfile} from '../src/aat-roofs.js'
import {worksGable} from '../src/works-bays.js'
import {millEnd} from '../src/chinese-mill-ends.js'

const origin=[21_899_039.27,-6_439_489.54],axis=dir(-.792),v=normal(axis),q=basis(origin,axis)
const a={works:'zh',quarter:{region:'zh',district:'mill',form:'works'},city:{lang:'zh'},
  seed:34,trim:0xe0e8dc,edge:0x375271,roof:0x36789a}
const shapes=['barrel','pointed-barrel','monitor','sawtooth','skillion']
const tile=(Mesh=Batch)=>({base:new Mesh(origin),near:new Mesh(origin)})
function make(shape,sign,depth,rise){
  const f=polygon('press',[origin,q(52,0),q(52,sign*depth),q(0,sign*depth)],
    {building:'industrial','roof:shape':shape,'roof:height':String(rise),'roof:material':'metal'})
  const roof=roofPlan(f)
  const side=i=>({...outsideWall(f,i,1,[f]),top:308.26,roof})
  return {f,roof,side}
}
function vertices(mesh){
  const {data,indices}=mesh.bake(),points=[]
  assert.ok(data.every(Number.isFinite))
  assert.ok(indices.every(k=>k>=0&&k<data.length/STRIDE))
  for(let i=0;i<data.length;i+=STRIDE){
    assert.ok(Math.hypot(data[i+3],data[i+4],data[i+5])>.999)
    points.push([data[i],data[i+1],data[i+2],data[i+8]])
  }
  return points
}

function support(stations,t){
  let h=0
  for(let i=1;i<stations.length;i++){
    const [l,b]=stations[i-1],[r,k,kind]=stations[i]
    if(kind==='glass'||r===l||t<l-.00001||t>r+.00001)continue
    h=Math.max(h,b+(k-b)*(t-l)/(r-l))
  }
  return h
}

test('flashings, louvers and fan guards land on the true end wall below every roof station and clear the glass',()=>{
  for(const shape of shapes)for(const sign of [1,-1])for(const [depth,rise] of [[7.1,1.7],[15.2,2.43],[42.2,7.2]]){
    const {f,roof,side}=make(shape,sign,depth,rise),original=structuredClone(roof)
    const {stations}=aatProfile(roof,roof)
    for(let i=0;i<4;i++){
      const w=side(i),t=tile(),layout=tile(BatchLayout)
      millEnd(t,f,a,w)
      millEnd(layout,f,a,w)
      const supported=i%2===1||shape==='skillion'&&i===2
      assert.equal(t.base.n>0,supported)
      for(const part of ['base','near']){
        assert.equal(t[part].n,layout[part].n)
        for(const [x,y,z] of vertices(t[part])){
          const world=add(origin,[x,z]),rel=sub(world,w.q(0))
          const along=dot(rel,w.u),out=dot(rel,w.out),fraction=dot([x,z],v)*sign/depth
          const height=i===2?rise:rise*support(stations,fraction)
          assert.ok(along>-.001&&along<w.len+.001&&out>-.001&&out<.421,[shape,depth,i,along,out].join(' / '))
          assert.ok(y>w.top+.097&&y<w.top+height-.047,[shape,depth,i,along,out,y-w.top,height].join(' / '))
          if(!['skillion','sawtooth'].includes(shape)){
            const monitor=shape==='monitor',b=Math.min(depth*(monitor?.209:.569),9.5)
            const head=.306+Math.min(2.12,rise*(monitor?.672:.573)-.29)
            if(Math.abs(along-depth*.5)<b*.5+.084)assert.ok(y>w.top+head+.02)
          }
        }
      }
    }
    assert.deepEqual(roof,original)
  }
})

test('the skyline keeps the actual fan bank and sheet metal joint endpoints through a large camera rebase',()=>{
  for(const shape of shapes){
    const {f,roof,side}=make(shape,-1,35.3,6.1),t=tile(),points=[],indices=[]
    for(let i=0;i<4;i++){
      worksGable(t,a,side(i))
      millEnd(t,f,a,side(i))
    }
    const near=vertices(t.base),p=add(origin,axis,-414),d=sub(p,origin)
    districtOutline(f,a,side(0).top-3.42,3.42,1,p,(x,y,z)=>points.push([x+d[0],y,z+d[1]])-1,indices,[f],roof)
    assert.ok(points.length>0&&indices.every(i=>i>=0&&i<points.length))
    for(const [x,y,z] of points)assert.ok(near.some(([a,b,c])=>Math.hypot(x-a,y-b,z-c)<.0001))
  }
})

test('only exposed Chinese mill roofs receive the equipment, with shutters in place of fans on frozen approaches',()=>{
  const {f,roof,side}=make('barrel',1,32.7,7.2),wall=side(1)
  for(const [lot,style,w] of [
    [{airportId:'runway'}],[{wing:true}],[{port:true}],[{holes:[f.p]}],[{tags:{building:'barn'}}],
    [{},{city:{lang:'ru'}}],[{},{works:'ar'}],[{},{quarter:{region:'zh',district:'gardens',form:'point'}}],
    [{},{},{gap:.38}],[{},{},{len:22}],[{},{},{roof:{...roof,main:{}}}],
    [{},{},{roof:{...roof,shell:{...roof.shell,cover:'copper'}}}]
  ]){
    const t=tile()
    millEnd(t,{...f,...lot},{...a,...style},{...wall,...w})
    assert.equal(t.base.n+t.near.n,0)
  }
  const cold=tile(),mild=tile()
  millEnd(cold,f,{...a,city:{...a.city,frozen:true}},wall)
  millEnd(mild,f,a,wall)
  assert.ok(vertices(cold.base).some(p=>p[3]===T.louver))
  assert.ok(cold.near.n<mild.near.n)
})
