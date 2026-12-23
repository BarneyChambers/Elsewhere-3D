import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Triangle,Vector3} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {walkConnection} from '../Elsewhere/src/topology.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {basis,centerBox,dist,dot,lerp,mix,normal,sub,tile,unit} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {buildEntrance} from '../src/underworld-entrance.js'
import {stationPath} from '../src/underworld-station.js'
import {stationStyle} from '../src/station-styles.js'
import {railPlatform} from '../src/rail-platform.js'

const origin=[-5607859,20325264],u=[.8,.6],v=normal(u),q=basis(origin,u)
function site(lang){
  return {district:{lang},base:new Batch(origin),near:new Batch(origin),glass:new Batch(origin),
    owns:()=>true,box:centerBox(origin,19),labels:[],solids:[],lights:[],cutouts:[],
    h:a=>dot(sub(a,origin),u)*.013,
    paths:[{boarding:true,p:[q(-8,.97),q(8,.97)],tags:{width:.42}}],
    label(...args){this.labels.push(args)},solid(...args){this.solids.push(args)}}
}

function points(site,lane){
  const vertices=[],face=new Triangle()
  for(const mesh of [site.base,site.near,site.glass]){
    const {data,indices}=mesh.bake(),local=[]
    assert(data.every(Number.isFinite))
    for(let i=0;i<data.length;i+=STRIDE){
      const a=[data[i],data[i+2]],x=dot(a,u),z=dot(a,v),h=data[i+1]
      local.push(new Vector3(x,h,z))
      vertices.push({x,z,h,t:data[i+8]})
    }
    if(lane)for(let i=0;i<indices.length;i+=3){
      face.set(local[indices[i]],local[indices[i+1]],local[indices[i+2]])
      assert(!lane.intersectsTriangle(face),'trim in the open stair lane')
    }
  }
  return vertices
}

function entrance(lang,style){
  const tile=site(lang),line={ref:'S3',name:'南湖',colour:'#bd2c17'}
  const s={id:'station',name:'华台',style,year:1952,entry:origin,ground:0,lines:[line],platforms:[
    {line,next:['南湖','东门']}]}
  buildEntrance({tile,s,m:tile.base,n:tile.near,style:{colour:0x713624},
    light(...a){tile.lights.push(a)}},q,u)
  return tile
}

test('the four headhouses preserve the open lane, grate, glass slot offsets and line directory',()=>{
  const lane=new Box3(new Vector3(-1.4,.16,-.35),new Vector3(.412,2.02,.35))
  for(const style of ['palace','tile','concrete','glass']){
    const d=entrance('zh',style),control=entrance('en',style)
    for(const key of ['solids','cutouts','lights'])assert.deepEqual(d[key],control[key])
    assert.equal(d.glass.n,control.glass.n,'offset of the next breakable window')
    const badge=d.labels.find(a=>a[8]?.metro==='name')
    assert.equal(badge[5],'华台')
    assert.deepEqual(badge[8].routes,[['S3','#bd2c17']])
    for(const name of ['地铁','线路图','南湖','东门'])assert(d.labels.some(a=>a[5]===name))
    const p=points(d,lane)
    assert(p.every(({x,z,h})=>x>=-1.251&&x<=8.28&&z>=-1.31&&z<=3.31&&h<4.95),style)
    const high=p.filter(a=>a.h>3.36)
    if(style==='palace')assert(high.some(a=>a.t===T.greyTile)&&high.every(a=>a.x<1.1))
    if(style==='tile')assert(high.some(a=>a.t===T.greyTile&&a.x>6)&&high.some(a=>a.t===T.limewash&&a.h>4.3))
    if(style==='concrete')assert.equal(high.filter(a=>a.t===T.stairGlass).length,64)
    if(style==='glass')assert(high.some(a=>a.t===T.seam&&a.x<-.97&&a.h>4.17))
  }
})

const calls=[{line:'m',ref:'S1',direction:'清谷'},{line:'j',ref:'M3',direction:'华台'}]
test('branch, terminus, through and transfer roofs fit the short and full platforms over displaced feet',()=>{
  for(const layout of ['interchange','terminus','through','halt'])for(const size of layout==='halt'?[6]:[6,14]){
    const d=site('zh'),shape=site('zh'),control=site('en'),style=stationStyle(d,'stop',origin)
    const f={id:'platform',tags:{name:'长州'},railStop:{id:'stop',layout,size,number:'1',calls}}
    let canopy
    const separate=c=>({...c,tile:shape,m:shape.base,n:shape.near})
    railPlatform(control,f,origin,u,0)
    railPlatform(d,f,origin,u,0,{...style,
      rail(c){canopy=c;style.rail(separate(c))},
      board(c){style.board(separate(c))}})
    assert.deepEqual(d.solids,control.solids)
    assert.deepEqual(d.lights,control.lights)
    const {span,depth,centre,supports}=canopy
    assert.equal(supports.length,span>9?4:2)
    assert(supports.every(a=>a.z===-.78))
    const p=points(shape)
    assert(p.every(({x,z,h})=>Math.abs(x)<=span*.5+.036&&Math.abs(z-centre)<=depth*.5+.026&&
      h>=2.18&&h<=4.59),layout+' '+size)
    assert(p.some(a=>a.t===T.greyTile)===['halt','terminus'].includes(layout))
    assert.equal(shape.labels.length,4)
    for(const side of [-1,1]){
      const rows=shape.labels.filter(a=>a[7]===side)
      assert(rows.some(a=>a[5].startsWith('长州')))
      assert(rows.some(a=>a[5].includes('S1')&&a[9]===true),'priority line title')
    }
  }
})

function returnTrip(d,path){
  const space=new Space()
  space.add(d)
  const trip=path.concat(path.slice(0,-1).reverse())
  let [p,y]=trip[0]
  y??=space.ground(p)
  for(let i=1;i<trip.length;i++){
    const [a,h]=trip[i-1],[b,k]=trip[i],n=Math.ceil(dist(a,b)/.178)
    for(let j=1;j<=n;j++){
      const target=lerp(a,b,j/n)
      p=space.move(p,sub(target,p),y,.34,1.74)
      assert(dist(p,target)<.01,'walk blocked at '+p)
      y=space.ground(p,y)
      if(h!=null)assert(Math.abs(y-mix(h,k,j/n))<.08)
    }
  }
}

test('walk the 阳峰 entrance flights and the 景阳 interchange path in both directions',()=>{
  const w=new World('Salt-1XQQGTC'),land=new Land(w)
  const stairs=[-5607700.695,20326535.652],pad=[-1832321.066,-13932971.533]
  const east=land.generate(...stairs.map(tile),0,'explore')
  const station=east.metroStops.find(s=>s.id==='p0/-105/381/underworld/0/stop1')
  assert.equal(station.name,'阳峰')
  const q=basis(station.entry,unit(sub(station.centre,station.entry)))
  returnTrip(east,[[q(-1.4,0),station.ground],...stationPath(station).slice(0,8)])
  const d=land.generate(...pad.map(tile),0,'explore'),id='p0/-34/-261/station'
  const link=w.query(centerBox(pad,89),19).find(f=>f.id===id+'/access')
  const platform=d.fixtures.find(f=>f.id===id+'/platform')
  assert.equal(platform.type,'transit')
  assert(d.labels.some(a=>a.text==='景阳'))
  const path=walkConnection(link).p.map(p=>[p])
  if(dist(path[0][0],platform.p)<.08)path.reverse()
  assert(dist(path.at(-1)[0],platform.p)<.08)
  returnTrip(d,path)
})
