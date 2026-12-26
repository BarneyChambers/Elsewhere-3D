import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {outfits,Survivor} from '../src/survivor.js'
import {decay,GRID,SIZE,turn} from '../src/geo.js'
import {onStair,stairHeight} from '../src/stairs.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {equip} from '../src/wardrobe/wardrobe.js'
import {flat,input,world} from './fixture.mjs'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})

const rates=[30,60,120]
const drift=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const grade=(x,z)=>.095*x-.116*z
const stairs={id:'home',p:[0,0],u:[0,-1],v:[1,0],y:0,levels:3,rise:3.3,steps:9,half:1.383,run:9*.263,length:9*.263+1.42}
function slope(name){
  const tile=flat()
  for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++)
    tile.heights[j*(GRID+1)+i]=grade(SIZE*(i/GRID-.5),SIZE*(j/GRID-.5))
  return world({mode:'explore',outfit:name},tile)
}
async function rig(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:()=>({defines:{}})},name,{root,mesh,animations})
}

// Inspect the rendered shoe as well as the ankle and toe joints. The
// fitted toe cap can be longer than the imported mesh used by the solver.
const soles=new WeakMap()
function sample(a,g,hz,i){
  const offset=i%13<4?128:0
  a.root.position.set(g.p[0]+offset,g.y,g.p[1])
  a.pose(g,g.time,1/hz)
  a.root.updateMatrixWorld(true)
  const m=a.clothes,p=m.geometry.attributes.position,v=new Vector3()
  if(!soles.has(p)){
    const indices=[[],[]]
    for(let j=0;j<p.count;j++)if(p.getY(j)<.035)indices[p.getX(j)>0?0:1].push(j)
    assert(indices.every(list=>list.length))
    soles.set(p,indices)
  }
  const position=b=>{
    const point=new Vector3().setFromMatrixPosition(b.matrixWorld)
    point.x-=offset
    return point
  }
  return a.feet.legs.map((leg,j)=>{
    let gap=Infinity
    for(const k of soles.get(p)[j]){
      m.applyBoneTransform(k,v.fromBufferAttribute(p,k)).applyMatrix4(m.matrixWorld)
      const floor=g.room?stairHeight(stairs,[v.x-offset,v.z],g.y,true):grade(v.x-offset,v.z)
      gap=Math.min(gap,v.y-floor)
    }
    return {ankle:position(leg.boot),toe:position(leg.profile.toe),knee:position(leg.lower),gap}
  })
}

// Compare a contact against its first solved position, never just the
// preceding frame. Use the same world-space tolerances at every rate.
function contacts(){
  const planted=[null,null]
  return {count:0,drift:0,toe:0,
    track(b,j,bearing){
      if(!bearing){planted[j]=null;return}
      if(!planted[j]){planted[j]=b;return}
      this.count++
      this.drift=Math.max(this.drift,drift(b.ankle,planted[j].ankle))
      this.toe=Math.max(this.toe,drift(b.toe,planted[j].toe))
    }
  }
}

for(const name of Object.keys(outfits)){
  test(name+' keeps the loaded boot planted through a crouch and focused half-turns on a slope',async()=>{
    const a=await rig(name)
    for(const hz of rates)for(const dir of [-1,1]){
      const g=slope(name),turn=contacts(),squat=contacts(),steps=new Set()
      a.reset()
      let highest=0
      for(let i=0;i<3*hz;i++){
        const t=i/hz
        g.crouch=t>.33&&(dir<0||t<.96)
        if(t>=1.41)g.focus=true
        if(t>=1.96)g.camYaw=dir*(Math.PI-.0001)
        g.update(1/hz,input)
        const feet=sample(a,g,hz,i)
        if(t>.31&&t<1.38)feet.forEach((b,j)=>squat.track(b,j,true))
        if(t<1.96)continue
        highest=Math.max(highest,Math.min(feet[0].gap,feet[1].gap))
        feet.forEach((b,j)=>{
          if(b.gap>.048)steps.add(j)
          turn.track(b,j,feet[1-j].gap>.033)
        })
      }
      const why=JSON.stringify({hz,dir,squat,turn,highest})
      assert(squat.drift<.004&&squat.toe<.009,why)
      assert.equal(steps.size,2,why)
      assert(turn.count>=3&&turn.drift<.006&&turn.toe<.014&&highest<.029,why)
    }
  })

  test(name+' takes a low first step and catches a creeping or diagonal stop without skating',async()=>{
    const a=await rig(name)
    for(const hz of rates)for(const keys of [{w:true,slow:true},{w:true,d:true},{s:true}]){
      const g=slope(name),start=contacts(),stop=contacts()
      a.reset()
      g.crouch=true;g.focus=!keys.slow
      let first,press=0,peak=0,gap=0
      for(let i=0;i<2.1*hz;i++){
        const t=i/hz-.6
        g.update(1/hz,t>=0&&t<.8?{...input,...keys}:input)
        const feet=sample(a,g,hz,i)
        if(t<0){first=feet;continue}
        if(t<.08)press=Math.max(press,Math.min(...feet.map((b,j)=>drift(b.ankle,first[j].ankle))))
        if(t>.17&&t<.8)continue
        gap=Math.max(gap,Math.min(feet[0].gap,feet[1].gap))
        for(const [j,b] of feet.entries()){
          if(t>=.8)peak=Math.max(peak,b.gap)
          const track=t<.8?start:stop
          track.track(b,j,b.gap<.026)
        }
      }
      const why=JSON.stringify({hz,keys,press,start,stop,gap,peak})
      assert(start.count>1&&stop.count>hz*.32&&peak>.045,why)
      assert(press<.005&&start.drift<.009&&stop.drift<.018&&gap<.032,why)
    }
  })

  test(name+' rolls off the first support and brakes from a walk, jog, sprint or strafe on a grade',async()=>{
    const a=await rig(name)
    for(const hz of rates)for(const keys of [{w:true,slow:true},{w:true},{w:true,run:true},{d:true}]){
      const g=slope(name),start=contacts(),stop=contacts()
      a.reset()
      g.focus=!!keys.d
      let peak=0,last
      // Release during the high heel kick. Dropping the jog correction
      // on this frame used to move the ankle upwards by more than 20 cm.
      for(let i=0;i<2.54*hz;i++){
        const t=i/hz-.6
        g.update(1/hz,t>=0&&t<1.24?{...input,...keys}:input)
        const feet=sample(a,g,hz,i)
        if(t>=1.24||t>=0&&t<.17)feet.forEach((b,j)=>{
          const track=t<1.24?start:stop
          track.track(b,j,b.gap<.026)
          peak=Math.max(peak,b.ankle.distanceTo(last[j].ankle)*hz/60)
        })
        last=feet
      }
      const why=JSON.stringify({hz,keys,start,stop,peak})
      assert(start.count>0&&stop.count>hz*.38,why)
      assert(start.drift<.025&&stop.drift<(keys.run?.043:.028)&&peak<.18,why)
    }
  })

  test(name+' holds fitted soles on each tread while crossing a flight in either direction',async()=>{
    const a=await rig(name)
    for(const hz of rates)for(const dir of [-1,1]){
      const g=world({mode:'explore',outfit:name}),stance=contacts(),hits=[]
      a.reset()
      g.room={stairs,y:0}
      g.focus=true;g.yaw=g.camYaw=dir>0?0:Math.PI
      const speed=1.27,side=.324
      g.speed=Math.hypot(speed,speed*side)
      g.velocity=[dir*speed*side,-dir*speed]
      g.footfall=(p,side)=>hits.push(side)
      let low=Infinity,high=-Infinity
      for(let i=0;i<2.46*hz;i++){
        const t=i/hz,x=dir>0?-.41+t*speed:stairs.run+.41-t*speed
        g.time=10+t;g.p=onStair(stairs,x,.691+side*(x-1.19))
        g.y=stairHeight(stairs,g.p,0)-dir*.023
        const feet=sample(a,g,hz,i)
        if(t<.59||t>1.965)continue
        const at=x/.263-.5,step=Math.round(at)
        feet.forEach((b,j)=>{
          const loaded=Math.abs(at-step)<.43&&step%2===j
          stance.track(b,j,loaded)
          if(loaded){low=Math.min(low,b.gap);high=Math.max(high,b.gap)}
        })
      }
      const why=JSON.stringify({hz,dir,stance,low,high,hits})
      assert(stance.count>hz*.65&&stance.drift<.01,why)
      assert(low>-.008&&high<.026,why)
      assert(hits.length>=8&&hits.every((side,i)=>!i||side!==hits[i-1]),why)
    }
  })

  test(name+' keeps the fitted boots continuous across both ends of a flight',async()=>{
    const a=await rig(name)
    a.view.player=a
    // Start far enough back to cross the broad well query as well as
    // the first riser. Changing solvers there used to skip half a swing.
    for(const [hz,speed] of [[24,1.07],[60,1.48],[120,3.03],[30,5.69]])for(const dir of [-1,1]){
      a.reset()
      const g=world({mode:'explore',outfit:name}),run=speed>2
      g.room={stairs,y:0}
      g.crouch=speed<1.2;g.yaw=g.camYaw=dir>0?0:Math.PI
      g.speed=speed;g.velocity=[0,-dir*speed]
      let strike,last,gap=0,low=0,peak=0,sound=0,offset=0,hits=0
      g.footfall=(p,side)=>{strike={p,j:side<0?0:1}}
      for(let i=-Math.round(.46*hz);i<hz*(stairs.run+1.84)/speed;i++){
        const t=i/hz,x=dir>0?-.92+t*speed:stairs.run+.92-t*speed
        g.time=10+t;g.p=onStair(stairs,x,.691)
        g.room.y=x>stairs.run?stairs.rise*.5:0
        const y=x>stairs.run?g.room.y:stairHeight(stairs,g.p,0)
        g.y=last?decay(g.y,y,26,1/hz):y
        strike=null
        const feet=sample(a,g,hz,i)
        if(i>=0&&x<stairs.run+.72){
          const bottom=Math.min(feet[0].gap,feet[1].gap)
          low=Math.min(low,bottom);gap=Math.max(gap,bottom)
          for(const [j,b] of feet.entries()){
            peak=Math.max(peak,b.ankle.distanceTo(last[j].ankle)*hz)
            if(strike?.j!==j)continue
            hits++
            sound=Math.max(sound,b.gap)
            offset=Math.max(offset,Math.hypot(b.ankle.x-strike.p[0],b.ankle.z-strike.p[1]))
          }
        }
        last=feet
      }
      const why=JSON.stringify({hz,dir,speed,low,gap,peak,sound,offset,hits})
      assert(low>-.007&&gap<(run?.18:.054),why)
      assert(peak<(speed>4?24:14),why)
      assert(hits>=(run?2:7)&&sound<.032&&offset<.017,why)
    }
  })

  test(name+' restarts at a nosing, stops one foot at a time and sidesteps on a single tread',async()=>{
    const a=await rig(name)
    for(const hz of rates)for(const dir of [-1,1])for(const pace of [0,1.48,3.03,5.69]){
      const across=!pace,fast=pace>2
      const g=world({mode:'explore',outfit:name}),stance=contacts(),steps=new Set()
      a.reset()
      g.room={stairs,y:0}
      g.focus=across;g.crouch=across
      g.yaw=g.camYaw=dir>0?0:Math.PI
      g.footfall=()=>{}
      let x=.263*(across?4.3:dir>0?4.99:4.01),z=across?.339:.691
      let low=Infinity,gap=0,peak=0,last
      for(let i=0;i<1.76*hz;i++){
        const t=i/hz,move=t>.46&&(across?z<1.044:t<.46+.67/pace)
        g.speed=decay(g.speed,move?(pace||1.22):0,move?12:19,1/hz)
        if(across)z+=g.speed/hz
        else x+=dir*g.speed/hz
        g.velocity=across?[g.speed,0]:[0,-dir*g.speed]
        g.time=10+t;g.p=onStair(stairs,x,z)
        const y=stairHeight(stairs,g.p,0)
        g.y=i?decay(g.y,y,26,1/hz):y
        const feet=sample(a,g,hz,i)
        if(t>.35){
          const floor=Math.min(feet[0].gap,feet[1].gap)
          gap=Math.max(gap,floor);low=Math.min(low,floor)
          feet.forEach((b,j)=>{
            stance.track(b,j,b.gap<.026)
            peak=Math.max(peak,b.ankle.distanceTo(last[j].ankle)*hz/60)
            if(b.gap>.046)steps.add(j)
          })
        }
        last=feet
      }
      const why=JSON.stringify({hz,dir,pace,stance,low,gap,peak})
      assert.equal(steps.size,2,why)
      assert(stance.count>hz*.8&&stance.drift<(fast?.036:.019),why)
      assert(low>-.008&&gap<(fast?.235:.049)&&peak<(fast?.35:across?.097:.2),why)
    }
  })

  test(name+' opens onto the next tread for a side view and can walk out of a stair reversal',async()=>{
    const a=await rig(name),kit=identity(starterDNA(name)).state
    for(const hz of rates)for(const dir of [-1,1])for(const resume of [false,true]){
      const g=world({mode:'explore',outfit:name}),support=contacts()
      a.reset()
      g.room={stairs,y:0}
      g.focus=true;g.crouch=dir<0
      // Refit the same skeleton. The longer ski boot needs a different
      // landing offset from a trainer to clear the same nosing.
      g.equip={};g.wardrobe=equip(kit,resume?'trainers':'skiBoots')
      g.footfall=()=>{}
      const yaw=dir>0?0:Math.PI
      g.yaw=g.camYaw=yaw
      let x=.263*(dir>0?4.01:4.99),gap=0,low=Infinity,split=0,peak=0,knee=0,last
      for(let i=0;i<hz*(resume?1.48:2.03);i++){
        const t=i/hz-.48
        if(t>=0)g.camYaw=yaw+dir*(!resume&&t<.64?Math.PI/2:Math.PI-.0001)
        g.yaw+=turn(g.yaw,g.camYaw)*Math.min(1,14/hz)
        if(resume&&t>.196)g.speed=decay(g.speed,1.48,12,1/hz)
        x-=dir*g.speed/hz
        g.velocity=[0,dir*g.speed]
        g.time=10+t;g.p=onStair(stairs,x,.691)
        const y=stairHeight(stairs,g.p,0)
        g.y=i?decay(g.y,y,26,1/hz):y
        const feet=sample(a,g,hz,i)
        if(t>=0){
          const floor=Math.min(feet[0].gap,feet[1].gap)
          low=Math.min(low,floor);gap=Math.max(gap,floor)
          if(t>.41&&t<.6)split=Math.max(split,Math.abs(feet[0].ankle.y-feet[1].ankle.y))
          feet.forEach((b,j)=>{
            support.track(b,j,b.gap<.026)
            peak=Math.max(peak,b.ankle.distanceTo(last[j].ankle)*hz/60)
            knee=Math.max(knee,drift(b.knee,last[j].knee)*hz/60)
          })
        }
        last=feet
      }
      const why=JSON.stringify({hz,dir,resume,support,low,gap,split,peak,knee})
      assert(resume||split>.14,why)
      assert(low>-.008&&gap<(resume?.069:.032)&&support.count>hz*.57,why)
      assert(support.drift<.015&&support.toe<.021,why)
      assert(peak<(resume?.29:.153)&&knee<.39,why)
    }
  })
}
