import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster} from 'three'
import {companies} from '../src/companies.js'
import {assignFleet,manifest} from '../src/delivery.js'
import {transportFor,companyRuns} from '../src/stock/transport.js'
import {coats,depotCoats,paintCode} from '../src/garage.js'
import {plateIndex,registration} from '../src/motor-record.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {assemble} from '../src/coach/assembly.js'
import {M,joint} from '../src/coach/mesh.js'
import {coachSheets,columns,writeState} from '../src/coach/finish.js'
import {fleetBody,fleetPanel} from '../src/coach/fleet-identity.js'
import {fleetArt} from '../src/coach/fleet-art.js'

// A real ladder van with a Petrel baggage consignment, a replacement
// nearside door and an old PLUMBING transfer in the shared body mesh.
const petrel={id:'p0/154/-235/b18elh44~b/s/1/kerb/4',model:2,variant:132,operator:1}
function state(v,options={}){
  const data=new Float32Array(columns*4)
  const coat=coats[v.finish??depotCoats[v.operator]]?.[1]
  writeState(data,0,coachPlan(v),v,{coat,...options})
  return data
}

test('the signed ladder van keeps its boot, registration and driver state on a peer or a repaint',()=>{
  const v={...petrel},p=coachPlan(v),sign=fleetPanel(p)
  assert.equal(p.key,'plumber')
  assert.equal(registration(v),'EE 75 D2X')
  assert.equal(transportFor(manifest(v)),'flightRun')
  assert.equal(sign.leaf,1)
  assert.ok(sign.width>1.46&&sign.badge>.3)
  const peer={...v,source:v.id,id:'peer/'+v.id}
  for(const sheet of coachSheets.keys()){
    const options={sheet,driver:true,left:.42,running:true}
    const a=state(v,options)
    assert.equal(a.length,64)
    assert.equal(a[38],plateIndex(v)+128*sheet)
    assert.equal(Math.floor(a[39]),4)
    assert.equal(a[55],1)
    assert.equal(a[32],Math.fround(.42))
    assert.deepEqual(state(peer,options),a)
    assert.equal(state(v,{...options,cockpit:true})[55],2)
  }
  assert.deepEqual(v,petrel)
  const delivery=manifest(v)
  Object.assign(v,{finish:2,livery:8})
  const next=state(v)
  assert.equal(Math.floor(next[39]),8)
  assert.equal(next[0],Math.fround((coats[2][1]>>16)/255))
  assert.equal(next[38],plateIndex(petrel))
  assert.deepEqual(manifest(v),delivery)
  assert.equal(transportFor(manifest(v)),'flightRun')
  assert.equal(paintCode(v),24)
  assert.deepEqual(state(structuredClone(v)),next)
  for(const livery of [0,1,2]){
    const plain=state({...v,livery})
    assert.equal(plain[39],livery)
    assert.ok(plain[53]<p.sill)
  }
})

test('projected fleet signs fit the original pressings and leave dispatch and door channels separate',()=>{
  const vehicles=Array.from({length:800},(_,i)=>({id:'road/car/'+i,p:[i%50,5],model:i%4}))
  assignFleet({vehicles,containers:[],rooms:[],wrecks:[],seed:3123566})
  const shapes=new Set(),brands=new Set()
  for(const v of vehicles){
    if(v.operator==null)continue
    const p=coachPlan(v),a=state(v)
    assert.ok(fleetBody(p,v))
    const {x,y,width,badge,leaf}=fleetPanel(p)
    const code=(a[39]%1)*4
    assert.equal(Math.floor(a[39])-3,v.operator)
    assert.equal(transportFor(manifest(v)),companyRuns[v.operator])
    assert.equal(code%1*.5,badge)
    assert.equal(Math.floor(code),leaf===1?1:leaf===-1?2:0)
    assert.equal(a[55],0)
    assert.equal(a[56],Math.fround(p.doorB))
    assert.equal(a[57],Math.fround(p.doorA))
    assert.ok(width>.3&&width<=1.91)
    if(['post','panel','plumber'].includes(p.key)){
      assert.equal(leaf,-p.owner.side)
      assert.ok(x-width/2>Math.max(p.rear,p.cabEnd)&&x+width/2<p.doorB)
      assert.ok(y-width/8>p.sill&&y+width/8<p.top)
    }else if(p.key==='box'&&!p.kit.visor){
      assert.ok(y>p.sill&&x-width/2>p.R&&x+width/2<p.rear)
      assert.ok(width/4<=.441)
    }else{
      assert.ok(x-width/2>p.doorB&&x+width/2<p.doorA)
      assert.ok(y-width/8>p.floor&&y+width/8<p.sill)
      assert.equal(badge,0)
    }
    shapes.add(p.key==='box'&&p.kit.visor?'plainBox':p.key)
    brands.add(v.operator)
  }
  assert.equal(shapes.size,9)
  assert.equal(brands.size,8)
})

test('an explicit service build keeps its trade panel and a private van keeps its service livery',()=>{
  for(const key of ['plumber','post','minibus','box','police','ambulance']){
    const v=orderVehicle(buildOrder('Custom transfer',key))
    v.operator=4
    const p=coachPlan(v),a=state(v)
    assert.equal(fleetBody(p,v),false)
    assert.equal(a[39],7)
    assert.ok(a[53]<p.sill)
  }
  const privateVan={...petrel,operator:undefined,fleet:true}
  assert.equal(coachPlan(privateVan).key,'plumber')
  assert.equal(fleetBody(coachPlan(privateVan),privateVan),false)
  assert.equal(state(privateVan)[39],0)
  assert.equal(fleetBody(coachPlan(petrel,true),petrel),false)
})

test('side and tail pictures land on metal, with the opposite replacement door left in primer at every detail level',()=>{
  const p=coachPlan(petrel),s=fleetPanel(p)
  const ray=new Raycaster(),material=new MeshBasicMaterial({side:DoubleSide})
  for(const level of [0,1,2]){
    const {solid,glass}=assemble(p,level),mesh=new Mesh(solid,material)
    const {surfaceData,jointData}=solid.attributes
    const face=(x,y,z,dx,dz)=>{
      ray.ray.origin.set(x,y,z);ray.ray.direction.set(dx,0,dz)
      // The shader suppresses the old trade ink above a signed blind panel.
      const {face}=ray.intersectObject(mesh,false).find(f=>
        surfaceData.getX(f.face.a)!==M.letter||Math.floor((f.uv.y+.2)*.5)!==9)
      return [surfaceData.getX(face.a),jointData.getW(face.a)]
    }
    for(const u of [-.4,0,.4])for(const t of [-.34,0,.34]){
      for(const side of [-1,1]){
        const rear=face(s.x+s.width*u,s.y+s.width*t/4,side*2,0,-side)
        assert.deepEqual(rear,[M.paint,joint.fixed])
        const door=face((p.doorB+p.doorA)/2+u*s.badge*4/3,p.sill-.282+s.badge*(t-.5),side*2,0,-side)
        assert.deepEqual(door,[side===p.owner.side?M.steel:M.paint,level<2?joint.door:joint.fixed])
      }
      const h=Math.min(.362,p.w*.406,(p.top-p.sill)*.488)
      const back=face(-3,p.sill+(p.top-p.sill)*.55+t*h,p.w*.374*s.leaf+u*h*4/3,1,0)
      assert.deepEqual(back,[M.paint,joint.fixed])
    }
    solid.dispose();glass?.dispose()
  }
  material.dispose()
})

test('the eight liveries paint distinct motifs and complete local names, preserving joined scripts',()=>{
  for(const [script,sheet] of coachSheets.entries()){
    const motifs=new Set()
    for(const company of companies){
      const words=[],marks=[]
      const g={
        measureText:text=>({actualBoundingBoxAscent:55,actualBoundingBoxDescent:5,
          actualBoundingBoxLeft:text.length*20,actualBoundingBoxRight:text.length*20}),
        fillText:(text,x,y)=>{assert.ok(Number.isFinite(x+y));words.push(text)}
      }
      for(const op of ['save','restore','translate','scale','rotate','beginPath','closePath','arc','moveTo','lineTo','roundRect','fill','stroke']){
        g[op]=(...args)=>{
          assert.ok(args.every(Number.isFinite))
          if(op==='arc'||op==='lineTo'||op==='roundRect')marks.push([op,...args])
        }
      }
      const label=sheet[48+company.index]
      fleetArt(g,0,0,company,label,script)
      assert.equal(words.join(' '),label.toUpperCase())
      if(script===1||script===3)assert.equal(words.length,1)
      motifs.add(JSON.stringify(marks))
    }
    assert.equal(motifs.size,8)
  }
})
