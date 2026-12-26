import test from 'node:test'
import assert from 'node:assert/strict'
import {OrthographicCamera} from 'three'
import {advance,flat,world} from './fixture.mjs'
import {coachPlan} from '../src/coach/plan.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {add,dot,facing,GRID,normal,SIZE,sub,turn} from '../src/geo.js'
import {roadContact,stripSurface} from '../src/road-grip.js'
import {motorPanel,motorAction} from '../src/motor-panel.js'
import {crashes} from '../src/crash/record.js'
import {linePoses,timeline} from '../src/crash/lineup.js'
import {pathCamera} from '../src/crash/paths.js'
import {course,standardTrial,runTrial} from '../src/crash/trial.js'
import {canRematch,matchCourse,openRematch,referenceRun,runRematch} from '../src/crash/rematch.js'
import {readChange,rematchResult} from '../src/crash/rematch-panel.js'
import {signedTime} from '../src/crash/playback.js'

const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y)
function street({type='superbike',speed=22,angle=.36,offset=.31,grade=.02,yaw=1.43,cargo=false}={}){
  const data=flat()
  for(let r=0;r<=GRID;r++)for(let c=0;c<=GRID;c++)
    data.heights[r*(GRID+1)+c]=SIZE*(grade*(c/GRID-.5)-.017*(r/GRID-.5))
  const g=world({mode:'explore'},data)
  const build=(model,k,p,yaw,v)=>{
    const a={...orderVehicle(buildOrder('Test hit',model),k),p,y:g.space.height(p),u:facing(yaw),yaw,v,fuel:70,hp:88}
    return g.vehicles[a.id]=a
  }
  const a=build('estate','driver',[0,0],yaw,speed)
  const p=add(add(a.p,a.u,Math.sign(speed)*8),normal(a.u),offset)
  const b=build(type,'parked',p,yaw+angle,0)
  g.driving=a.id
  if(cargo)g.cache['boot/'+b.id]={water:6}
  g.reindex()
  advance(g,4)
  const source=crashes(g)[0]
  assert.ok(canRematch(source))
  return {g,a,b,source}
}

test('a hit can be repeated in the driver frame at any compass bearing, including in reverse on a crossfall',()=>{
  for(const options of [{},{speed:-10,angle:-.78,yaw:-2.98,grade:-.1},{type:'sidecar',speed:15,angle:1.31,yaw:.45,grade:.09}]){
    const {source:c}=street(options),trial=runRematch(c)
    assert.ok(trial)
    assert.equal(trial.frames[0],trial.contact)
    assert.equal(trial.reverse,c.reverse)
    near(c.contact.car.speed,trial.contact.car.speed)
    near(c.closing,trial.closing)
    const {forward,side}=matchCourse(c)
    const delta=sub([c.contact.bike.x,c.contact.bike.z],[c.contact.car.x,c.contact.car.z])
    near(trial.contact.bike.x,dot(delta,side))
    near(trial.contact.bike.z,-dot(delta,forward))
    near(trial.contact.bike.yaw,turn(c.contact.car.yaw,c.contact.bike.yaw))
    near(trial.slope[0],dot(c.slope,side))
    near(trial.slope[1],-dot(c.slope,forward))
    assert.equal(c.car.id,trial.car.id)
    assert.equal(c.bike.id,trial.bike.id)
    assert.equal(canRematch(trial),false)
  }
})

test('the street impact, cargo and later vehicle condition stay untouched through retests',()=>{
  const {g,a,b,source}=street({cargo:true,angle:0,offset:0})
  const saved=structuredClone(g.snapshot()),clip=structuredClone(source)
  const first=openRematch(source,0)
  const [original,base,half]=first.list
  assert.equal(original.kg,source.kg)
  assert.ok(base.kg<original.kg)
  near(base.kg,coachPlan(b).kg)
  assert.equal(base.contact.car.hp,100)
  assert.equal(base.contact.bike.hp,100)
  assert.ok(a.hp<100)
  assert.equal(half.frames[0].t,0)
  near(half.closing,.5*base.closing)
  assert.ok(half.metres<base.metres)
  const next=openRematch(source,0,first,{...referenceRun,speed:75,road:2,brake:.3,grade:6})
  assert.equal(next.list[1],base)
  assert.equal(next.list[0],original)
  assert.notEqual(next.list[2],half)
  const variant=next.list[2]
  near(variant.slope[0],-.08)
  near(variant.slope[1],0)
  assert.ok(!variant.frames.some(p=>p.t<.3&&p.car.brake))
  assert.ok(variant.frames.some(p=>p.t>=.3&&p.car.brake))
  assert.deepEqual(source,clip)
  assert.deepEqual(g.snapshot(),saved)
})

test('clearing the test pad carries a single surface across lateral slides and sector seams',()=>{
  const pad=course('fresh_asphalt',-.135,.082,-1,true)
  for(const [x,z] of [[-105,38],[-64.2,84],[-63.9,300],[19,9],[86,235],[122,408]]){
    const q=[x,z],y=pad.height(q)
    near(y,.082*x-.135*z,1e-5)
    assert.equal(roadContact(pad,q,false,true,y).label,'New asphalt')
    assert.equal(roadContact(pad,q,true,false,y).name,'snow')
  }
  assert.equal(stripSurface('asphalt','Patchwork'),'patched_asphalt')
  assert.equal(stripSurface('gravel','Dirt'),'dirt')
  assert.equal(stripSurface('asphalt','Mixed'),'asphalt')
  assert.equal(stripSurface('sand'),'sand')
  assert.equal(stripSurface('snow'),'asphalt')
})

test('the Motor book reopens the selected street clip and does not leak its conditions into separate tests',()=>{
  const {g}=street(),app={panelId:'journal',group:'Cars',game:g}
  const clips=crashes(g)
  clips.push(structuredClone(clips[0]))
  const render=()=>motorPanel(app,g)
  const start=render()
  const action=k=>motorAction(app,k,render)
  action('replay1')
  const clip=render()
  assert.match(clip,/Test this hit/)
  action('matchHit')
  assert.equal(app.motors.rematch.source,clips[1])
  assert.equal(app.motors.together,true)
  assert.match(render(),/Street vs strip/)
  assert.match(render(),/Follow pairs/)
  action('replay0')
  action('sourceHit')
  assert.equal(render(),clip)
  assert.equal(app.motors.replay,1)
  action('done')
  assert.equal(render(),start)
  action('strip')
  assert.doesNotMatch(render(),/Test this hit|Street vs strip/)
  action('matchHit')
  assert.ok(!app.motors.rematch)
  action('done')
  app.online={}
  action('matchHit')
  assert.doesNotMatch(render(),/Test this hit|Impact replay/)
})

test('all overhead pairs align at contact and keep a common scale and time even in reverse',()=>{
  const {source}=street({speed:-13,type:'roadking',angle:-.37})
  const list=openRematch(source,0).list
  const compare=['citybike','superbike','sidecar'].map(bike=>runTrial({...standardTrial,bike}))
  for(const group of [list,compare]){
    const length=timeline(group).end
    for(const [w,h] of [[270,380],[1050,420]])for(const follow of [true,false])for(const t of [0,.28,length]){
      const rows=linePoses(group,t)
      const camera=new OrthographicCamera(-1,1,1,-1,.1,1280)
      const {scale,lanes,lane,zero}=pathCamera(camera,rows,w,h,1,follow)
      assert.ok(scale>0)
      for(const {car,bike,top,row} of lanes){
        if(t===0){
          near(bike.cx,zero)
          near(bike.cy,lanes[0].bike.cy+(top-lanes[0].top))
          near(turn(row.bike.yaw,bike.body.yaw),0)
        }
        for(const p of [car,bike]){
          const q=p.origin.clone().project(camera)
          near((1+q.x)*w/2,p.cx)
          near((1-q.y)*h/2,p.cy)
          assert.ok(p.cx>0&&p.cx<w&&p.cy>top&&p.cy<top+lane)
        }
      }
    }
  }
})

test('only supported alternatives run and the result distinguishes a recording limit from a stop',()=>{
  const {source}=street()
  for(const bad of [{speed:0},{speed:0/0},{speed:150},{brake:.02},{grade:7},{road:5},{grade:1.25}]){
    assert.equal(runRematch(source,{...referenceRun,...bad}),undefined)
  }
  assert.equal(runRematch({...source,strike:null}),undefined)
  assert.equal(runRematch({...source,closing:.6},{...referenceRun,speed:25}),undefined)
  const form={querySelectorAll:()=>Object.entries(referenceRun).map(([name,n])=>({name,value:String(n)}))}
  assert.deepEqual(readChange(form),referenceRun)
  const study=openRematch(source,0)
  study.list[1].metres=.21346;study.list[2].metres=.21622
  assert.match(rematchResult(study),/0.01 m farther/)
  study.list[2].ended='Time limit'
  assert.match(rematchResult(study),/Incomplete run/)
  assert.equal(signedTime(1/240),'+0.004 s')
})
