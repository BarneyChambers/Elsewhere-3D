// A physical reservation is a proposal for the owner to review. It cannot
// change a saved address, authorise travel or complete construction obligations.
import {commitCompileRegions} from '../../../../Elsewhere/src/world-depth/reg/owner/commit.js'
import {evaluateCompileRegions} from '../../../../Elsewhere/src/world-depth/reg/owner/evaluate.js'
import {checkRegionRequest,publicRegionSites} from '../../../../Elsewhere/src/world-depth/reg/contract.js'
import {World} from '../../../../Elsewhere/src/world.js'
import {GRID,SIZE,tile,tileKey} from '../../../geo.js'
import {Land} from '../../../tiles.js'
import {Game} from '../../../game.js'

function scene(world,site,tiles){
  const land=new Land(world)
  const g=new Game({seed:world.seed,p:site.p.slice(),centre:world.home.p,town:world.home.name,yaw:0},
    {mode:'explore',nonce:0,testKit:false})
  g.integrateRing(tiles.map(([i,j])=>land.generate(i,j,0,g.mode,'coarse',g.nonce)))
  return g
}

// Survey each quarter metre of the six-metre link, including both margins.
// The centre is the level-zero public arrival. The wider 20 m reservation
// excludes wet ground, rooms and other floors. Trees and street furniture
// beyond the walk can still require work before a tenant can build.
export function groundSurvey(world,space,bounds){
  const seen=new Map()
  // Many candidate plots overlap. Measure each square metre at most once
  // per loaded scene and never reuse it across worlds or later loads.
  const span=bounds[2]-bounds[0],surface=new Uint8Array(span*(bounds[3]-bounds[1]))
  const sweep=Math.hypot(3,.125) // cover the gap between quarter-metre samples
  function dry(p){
    const y=space.ground(p)
    return Number.isFinite(y)?!space.water(p,y):null
  }
  function point(x,z){
    const key=x+','+z
    if(seen.has(key))return seen.get(key)
    const p=[x,z],y=space.ground(p)
    if(!Number.isFinite(y))return null
    let clear=!space.solid(p,y,sweep,1.74)&&!space.room(p,y)&&!space.publicFloor(p,y)
    for(const offset of [0,-3,3,-1.5,1.5]){
      if(!clear)break
      const a=[x+offset,z],b=[x,z+offset]
      const first=dry(a),second=dry(b)
      if(first===null||second===null)return null
      if(!first||!second)clear=false
    }
    seen.set(key,clear)
    return clear
  }
  function clear(x,z,w,h){
    if(w===10&&h===10){
      const open=point(x,z)
      if(open!==true)return open
      const ref=world.groundAt(x,z),floor=space.ground([x,z],ref)
      if(!Number.isFinite(ref)||!Number.isFinite(floor))return null
      if(Math.abs(floor-ref)>.23)return false
      for(let i=x-10;i<=x+10;i++)for(let j=z-10;j<=z+10;j++){
        const key=(j-bounds[1])*span+i-bounds[0]
        if(!surface[key]){
          const p=[i,j],y=space.ground(p)
          if(!Number.isFinite(y))return null
          surface[key]=space.water(p,y)||space.room(p,y)||space.publicFloor(p,y)?2:1
        }
        if(surface[key]!==1)return false
      }
      return true
    }
    const dx=w-3,dz=h-3,n=Math.max(1,(dx+dz)*8)
    for(let i=0;i<=n;i++){
      const open=point(x-dx+2*dx*i/n,z-dz+2*dz*i/n)
      if(open!==true)return open
    }
    return true
  }
  return {world,bounds,clear}
}

// Synchronous commissioning/worker operation only. The loader may reuse a
// complete native scene from the same world. Never mix streamed partial data
// into the ranking or silently substitute an unmeasured atlas-only result.
export function reservePublicAccess(state,request,context,load=scene){
  return survey(state,request,context,load,evaluateCompileRegions)
}

// The evaluator previews a reservation. Publication additionally checks
// host eligibility and freezes a complete receipt with the original save.
export function commitPublicAccess(state,request,context,load=scene){
  return survey(state,request,context,load,commitCompileRegions)
}

function survey(state,request,context,load,owner){
  const fail=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})
  const world=context?.world
  if(!(world instanceof World)||world.seed!==context.seed||world.generatorId!==context.pair?.generator)
    return fail('invalid_world','context.world')
  if(typeof load!=='function'||Object.hasOwn(context,'accessSurvey'))
    return fail('invalid_sampler','context.accessSurvey')
  // Validate without resolving the old, unmeasured addresses.
  const prior=checkRegionRequest(state,request,context)
  if(!prior.ok)return prior
  if(!request.terrain.includes('ground'))return fail('insufficient_space','input.terrain')
  for(const site of publicRegionSites(world)){
    const [i,j]=site.p.map(tile),tiles=[]
    for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++)tiles.push([x,z])
    const bounds=[i-1.5,j-1.5,i+1.5,j+1.5].map(n=>n*SIZE)
    let game
    try{
      game=load(world,site,tiles.map(p=>p.slice()))
      if(!(game instanceof Game)||game.mode!=='explore'||game.seed!==world.seed||game.nonce!==0||
        game.space.slots.size!==tiles.length||tiles.some(([x,z])=>{
          const d=game.space.get([x*SIZE,z*SIZE])
          if(d?.seed!==world.s||d.key!==tileKey(x,z)||d.origin?.[0]!==x*SIZE||d.origin[1]!==z*SIZE||
            d.heights?.length!==(GRID+1)**2)return true
          // Array.every skips holes on a partially copied sector.
          for(let i=0;i<d.heights.length;i++){
            if(!Object.hasOwn(d.heights,i)||!Number.isFinite(d.heights[i]))return true
          }
          return false
        }))return fail('invalid_sample','context.accessSurvey')
    }catch{return fail('invalid_sample','context.accessSurvey')}
    const accessSurvey=groundSurvey(world,game.space,bounds)
    const result=owner(structuredClone(state),request,{...context,accessSurvey})
    if(result.ok){
      const answer={...result,next:state}
      return owner===commitCompileRegions?Object.freeze(answer):answer
    }
    if(!['insufficient_space','incompatible_approach'].includes(result.reason))return {...result,next:state}
  }
  return fail('insufficient_space','input.borders')
}
