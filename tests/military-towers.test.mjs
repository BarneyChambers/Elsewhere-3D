import assert from 'node:assert/strict'
import test from 'node:test'
import {basis,contains,dir,rect,segDist2} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {militaryTower} from '../src/military-towers.js'

const p=[62017,-21782],y=183.125
function build(signals,u,Mesh){
  const tile={
    base:new Mesh(p),near:new Mesh(p),glass:new Mesh(p),lights:[],labels:[],walls:[],boxes:[],
    label(...args){this.labels.push(args)},
    solid(a,b,h,r,door,radius){this.walls.push({a,b,h,r,radius})},
    obstacle(c,axis,w,d,h,r){
      const ps=rect(c,axis,w,d)
      this.boxes.push({ps,h,r})
      for(let i=0;i<4;i++)this.solid(ps[i],ps[(i+1)%4],h,r,null,.055)
    }
  }
  militaryTower(tile,p,y,u,'05',signals)
  return tile
}

for(const relay of [false,true]){
  const name=relay?'Signals':'Control'
  test(name+' · the issue case and the entire entry aisle fit between solid cover',()=>{
    for(const a of [0,Math.PI/2,Math.PI,-Math.PI/2,.432]){
      const u=dir(a),q=basis(p,u),tile=build(relay,u,BatchLayout)
      const blocked=(at,radius)=>{
        const low=s=>s.h<y+1.91&&s.h+s.r>y
        return tile.boxes.some(s=>low(s)&&contains(at,s.ps))||
          tile.walls.some(s=>low(s)&&segDist2(at,s.a,s.b)<(s.radius+radius)**2)
      }
      for(const corner of rect(q(0,-4.6),u,1.34,.66))assert(!blocked(corner,.05))
      for(const x of [-1,0,1])for(let z=-4.27;z<10.1;z+=.2)assert(!blocked(q(x,z),.39))
      for(const [x,z] of [[0,-7.33],[3.7,3.33],[-4.49,-3.45],[6.33,0],[-9,-3]])assert(blocked(q(x,z),.32))
      assert.equal(tile.lights.length,2)
      assert(tile.labels.some(a=>a[5].includes(name.toUpperCase())&&a[5].includes('05')))
    }
  })

  test(name+' · upperworks fit the pad, keep the mast beacon and replay both detail levels',()=>{
    const u=dir(.773),tile=build(relay,u,Batch),replay=build(relay,u,BatchLayout)
    let triangles=0,height=0
    const finishes=new Set()
    for(const band of ['base','glass','near']){
      const {data,indices}=tile[band].bake()
      assert.equal(data.length,replay[band].n*STRIDE)
      assert.equal(indices.length,replay[band].indices.length)
      assert(indices.every(i=>i*STRIDE<data.length))
      assert(data.every(Number.isFinite))
      triangles+=indices.length/3
      for(let i=0;i<data.length;i+=STRIDE){
        const x=data[i]*u[0]+data[i+2]*u[1],z=data[i+2]*u[0]-data[i]*u[1]
        assert(Math.abs(x)<15&&z> -15&&z<11)
        height=Math.max(height,data[i+1]-y)
        finishes.add(data[i+8])
      }
    }
    assert(triangles<5500&&height>25)
    assert(finishes.has(T.red)&&finishes.has(T.display))
    assert.equal(finishes.has(T.stairGlass),!relay)
    assert.deepEqual(tile.boxes,replay.boxes)
    const tip=y+(relay?8.684+15.84:17.095+6.2)+2.83
    assert(tile.walls.some(s=>Math.abs(s.h+s.r-tip)<.001&&s.radius>=.14))
    assert(tile.boxes.some(s=>Math.abs(s.h+s.r-y-(relay?8.684:15.885))<.001))
    assert.deepEqual(tile.walls,replay.walls)
  })
}
