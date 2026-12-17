import {add,basis,dist2,hash,normal,random} from './geo.js'
import {insideFloor} from './floor-space.js'
import {floorSpace,item} from './interior-space.js'
import {alongRun,privateRoom,byPlacementScore} from './room-runs.js'
import {fitKitchen} from './interior-services.js'

export const reverse=u=>[-u[0],-u[1]]
const sizes={
  counter:[2.28,.82,1.056],till:[1.52,.83,.98],displayCase:[1.92,.79,1.29],
  desk:[1.74,1.38,1.36],files:[.681,.638,1.381],bookcase:[1.237,.45,2.021],
  cabinet:[1.24,.56,.98],rack:[1.81,.679,1.862],shelf:[1.462,.468,1.873],
  industrial:[2.13,.72,1.862],market:[2.021,.811,1.56],clothing:[1.685,.722,1.91],tyres:[2.12,.8,1.705],
  bench:[2.216,.817,.805],table:[1.682,.977,.805],plant:[.626,.616,1.04],pallet:[1.26,1.12,1.09],
  couch:[2.012,.74,.88],armchair:[.854,.759,.91],wardrobe:[1.551,.686,2.071],
  barstool:[.593,.577,.92],barber:[.942,1.135,1.242],noticeboard:[2.693,.259,2.138],
  pupilDesk:[1.262,1.237,1.01],bed:[2.161,1.362,.553],trunk:[1.04,.535,.603],
  kitchen:[3.41,.733,.904],kitchenette:[1.668,.657,.91],fridge:[.83,.76,1.88],
  washbasin:[1.17,.623,.901],cloakroom:[.952,.845,1.989],lamp:[.447,.447,1.71]
}

function optionsFor(site,type,options){
  if(type==='desk')return {activity:'office',chair:true,crt:site.room.brief.fittingsYear<1998,...options}
  if(type==='armchair'||type==='couch')return {seat:.437,...options}
  return options
}

// Every programme uses the same street frame even if the upstairs door
// faces the landing. The flood and collision geometry always use this floor.
export function workSpace(room,e,grid,plan){
  const site=floorSpace(room,e,grid),{available,point,entrance,front,into}=site
  const b=room.brief,r=random(hash('trade / '+plan.kind,b.seed))
  const side=(b.riser>0)!==(plan.variant===1)?1:0
  const trade=room.workplace={kind:plan.kind,system:plan.variant,modern:b.fittingsYear>=1994,
    side,panels:[],finish:r.int(0,3)}
  // Keep the street entrance legible. A five-storey landing already has
  // both ends of the stair reserved by the structural plan.
  if(!room.level&&available>41)
    site.reserve({p:add(e.p,e.out,-1.59),u:e.u,w:1.92,d:3.094})

  function wall(type,target,role,options={},size=sizes[type]){
    const params=optionsFor(site,type,options)
    const height=params.clearHeight??Math.min(size[2],2.2)
    return alongRun(site,type,size,target,{zone:role,height,params,step:.576,
      wantsLight:params.daylight||0,attempts:6,pad:.167})
  }
  function place(type,p,u,role,options={},size=sizes[type],gap=.096){
    const [w,d,h]=size
    const f=item(type,p,u,w,d,h,optionsFor(site,type,options))
    if(!insideFloor(room,p,u,w+.258,d+.258))return null
    if(type==='kitchen'||type==='kitchenette'||type==='sinkUnit'){
      f.mobile=true
      fitKitchen(f,b)
    }
    return site.accept(f,role?{role,p,u,w,d}:null,gap)
  }
  function near(type,target,u,role,options={},size=sizes[type],range=1){
    const q=basis(target,u)
    for(const [x,z] of [[0,0],[1,0],[-1,0],[0,-1],[0,1],[-1,1],[1,-1],[-1,-1],[1,1]]){
      const f=place(type,q(x*range,z*range),u,role,options,size)
      if(f)return f
    }
    return null
  }
  // A glazed corner, a stair or an acute end can use every suitable
  // wall. Try a compact self-supporting fitting, scored by distance from
  // the intended department. No wall cupboards hang over a mobile unit.
  function island(type,target,role,options={},size=sizes[type]){
    const [w,d,h]=size
    const candidates=[]
    for(const u of [front,into,reverse(front),reverse(into)]){
      for(const x of [.13,.29,.5,.71,.87])for(const z of [.121,.312,.5,.688,.879]){
        const p=point(x,z)
        if(!site.free({p,u,w,d,h}))continue
        const score=dist2(p,target)+dist2(add(p,normal(u),d/2+.6),entrance)*.06
        candidates.push({p,u,score})
      }
    }
    candidates.sort(byPlacementScore)
    for(const {p,u} of candidates){
      const f=place(type,p,u,role,options,size)
      if(f)return f
    }
    return null
  }
  function fit(type,target,role,options={},size=sizes[type]){
    return wall(type,target,role,options,size)||near(type,target,front,role,options,size)||
      island(type,target,role,options,size)
  }
  function suite(role,anchor,w,d,contents,material='stud'){
    return privateRoom(site,role,anchor,w,d,contents,material)
  }
  // Pair rows around a main aisle and redistribute leftover width between
  // bays. Keep a cross-aisle between groups instead of pushing the last
  // shelf or chair through a corner, a stair or a private room.
  function rows({w,d,across=false,aisle=1.68,pitch=1.39,gap=.18,start=.13,end=.91,limit=30},make){
    const u=across?into:front
    const width=across?site.depth:site.width,depth=across?site.width:site.depth
    const span=depth*(end-start),half=(width-aisle)/2
    const cols=Math.floor((half-.23+gap)/(w+gap))
    const n=Math.floor((span+pitch)/(d+pitch))
    if(!n||!cols)return 0
    const q=basis(point(.5,.5),u)
    const xgap=Math.min(gap+.56,(half-.23-cols*w)/cols)
    const step=cols===1?0:w+xgap
    const stride=n===1?0:Math.min(d+pitch+.613,(span-d)/(n-1))
    let count=0
    for(let j=0;j<n&&count<limit;j++){
      const z=depth*((start+end)*.5-.5)+stride*(j-(n-1)*.5)
      for(let i=0;i<cols&&count<limit;i++)for(const hand of [-1,1]){
        if(count>=limit)break
        const x=aisle/2+w/2+i*step+xgap*.5
        if(make(q(hand*x,z),u,i,j,hand,count))count++
      }
    }
    return count
  }
  function receive(type='counter',role='reception',options={}){
    const dim=sizes[type]
    const target=point(side?.738:.262,Math.min(.43,Math.max(.19,3.45/site.depth)))
    const params={...options,service:true}
    const result=available>58&&near(type,target,reverse(front),role,params,dim,.68)||
      wall(type,entrance,role,params,dim)||near(type,target,front,role,params,dim,.55)
    if(result)return result
    // Display cases have a fixed glass assembly. Use a compact till if
    // there is no full width slot. Preserve the original shelf save key.
    if(type==='bench')return fit('bench',entrance,role,params,[1.464,.748,.805])
    return wall('counter',entrance,role,params,[1.38,.656,.943])||
      wall('cabinet',entrance,role,params,[.946,.51,.82])
  }
  function counterTable(target=point(.5,.48),role='service'){
    return fit('table',target,role,{collection:true})||
      fit('table',entrance,role,{collection:true},[1.251,.746,.805])
  }
  function series(count,action){
    let failed=0
    for(let i=0;i<count&&failed<2;i++)failed=action(i)?0:failed+1
  }
  return {...site,side,trade,variant:plan.variant,wall,place,fit,near,suite,rows,island,
    receive,counterTable,series}
}
