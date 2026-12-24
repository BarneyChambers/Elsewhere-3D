import {floorWings} from '../Elsewhere/src/installation.js'
import {add,basis,clamp,dist,hash,normal,random} from './geo.js'
import {orientHome} from './aat-layouts.js'
import {floorSpace,item} from './interior-space.js'
import {alongRun,bathroom,compactBathroom,neighbour,privateRoom} from './room-runs.js'
import {hearthPlan} from './hearth-plan.js'
import {shireHearth} from './shire-interiors-hearth.js'
import {chairFrame} from './fitted-seats.js'
import {wantsSafe} from './stock/home-safe.js'
import {homeStory} from './places.js'
import {sharedRooms} from './shared-homes.js'
import {apartmentPlan} from './apartment-plan.js'

const sleeping={tatami:'futon',carved:'charpai',zellij:'divan',cane:'woven',clay:'platform',
  log:'pine',lattice:'platform',reed:'mat'}
const screens={tatami:'shoji',lattice:'lattice',carved:'jali',zellij:'mashrabiya',cane:'woven',clay:'adobe'}
const opposite=u=>[-u[0],-u[1]]

// Determine relationships from the entrance, depth and household. Work in
// street coordinates even upstairs. A new extension pulls the quieter
// spaces to its end. The court belongs to the public side of a ring house.
function programme(site,pass){
  const {room,point,available}=site
  const b=room.brief,r=random(hash('rooms',b.seed))
  const install=b.riser>0?1:0
  const reverse=pass===1||pass>2&&pass%2
  const pipe=reverse?1-install:install
  const service=r(.24,.57)
  const quietLeft=r()<.64?1-pipe:pipe
  let sleep=orientHome(site,quietLeft,r)
  if(pass===2)sleep=point(1-quietLeft,.92)
  if(pass>=3)sleep=point(pass%2,pass<5?.05:.74)
  const study=['writing','music','graphics','study','repair','photography','ceramics','textiles'].includes(b.activity)
  const shared=b.people>2||room.layout==='shared'||room.layout==='lodgings'
  const beds=1+Math.min(3,Math.max(0,Math.floor((available-39)/51)),Math.max(shared?1:0,Math.ceil((b.people-2)/1.7)))
  const type=sleeping[b.craft]||((b.renovated||b.fittingsYear>1990)&&r()<.52?'upholstered':'slatted')
  const wall=screens[b.craft]||((b.conversion||room.layout==='atelier')&&r()<.71?'steel':'stud')
  const wash=point(pipe,r(.65,.96))
  const cook=point(pipe,pass>=4?.87:service)
  const lounge=point(1-pipe,room.holes?.length?.38:r(.06,.34))
  const work=point(study?1-pipe:pipe,r(.22,.59))
  return {sleep,wash,cook,lounge,work,study,shared,beds,type,wall,pipe,pass}
}

function bedroom(site,p,anchor,index){
  const {room,available}=site,b=room.brief,r=random(hash('bedroom/'+index,b.seed))
  const single=index&&b.people<5
  const bw=single?r(.92,1.18):r(1.38,1.81)
  const depth=r(1.96,2.17),height=p.type==='futon'?.16:p.type==='charpai'?.52:r(.44,.61)
  const w=clamp(bw+r(1.74,2.98),3.17,Math.min(4.74,3.64+available/196))
  const d=depth+r(1.73,2.54)
  const make=(q,u,v,width,length)=>{
    const x=-width/2+.38+bw/2,z=-length/2+depth/2+.22
    const parts=[item('bed',q(x,z),u,bw,depth,height,{sleep:p.type,zone:'bedroom',group:'sleep',head:true})]
    const free=width-bw-.38
    if(free>1.61)parts.push(item('nightstand',q(x+bw/2+.264,-length/2+.49),u,.414,.51,.53,{lamp:true}))
    if(free>2.12&&length>3.68){
      const wardrobe=item('wardrobe',q(width/2-.451,-length/2+1.084),v,1.48,.58,2.21,{builtIn:true})
      parts.push(wardrobe)
    }
    return parts
  }
  return privateRoom(site,'bedroom',anchor,w,d,make,p.wall)||
    privateRoom(site,'bedroom',anchor,Math.max(3.15,bw+1.49),depth+1.65,make,p.wall)
}

function openBed(site,p,compact=false,index=0){
  const b=site.room.brief
  const r=random(hash('open bed/'+index,b.seed))
  const height=p.type==='futon'?.16:p.type==='charpai'?.52:r(.44,.57)
  const options={zone:'sleep',wantsLight:.69,params:{group:'sleep',sleep:p.type,head:false},exhaustive:p.pass>=2}
  // A long single camp bed still fits beside a full doorway when a
  // standard cot would steal part of the approach to a light well.
  if(p.pass>=7)return alongRun(site,'cot',[1.834,.668,height],p.sleep,
    {...options,step:.097,pad:.118,gap:.017})
  const at=size=>alongRun(site,size[1]>1.22?'bed':'cot',size,p.sleep,options)
  return !compact&&at([r(1.99,2.17),r(1.31,1.65),height])||
    p.pass<2&&at([r(1.88,2.02),r(.814,.96),height])||
    alongRun(site,'cot',[1.84,.776,height],p.sleep,{...options,step:.139,pad:.12,gap:.024,attempts:96})
}

function kitchenRun(site,p,compact){
  const {available,room}=site,b=room.brief,r=random(hash('cupboards',b.seed))
  const depth=r(.627,.724),h=r(.866,.936)
  const width=clamp(2.38+r(0,.91)+b.wealth*.66+available/168+(b.activity==='cooking'?.71:0),2.48,5.49)
  const options={zone:'kitchen',wantsLight:1.53,params:{group:'kitchen'},exhaustive:p.pass>=2}
  const run=w=>alongRun(site,'kitchen',[w,depth,h],p.cook,options)
  return !compact&&(run(width)||run(Math.max(2.52,width*.786))||run(2.41))||
    alongRun(site,'kitchenette',[p.pass<2?r(1.42,1.72):1.412,.619,h],p.cook,
      compact?{...options,pad:.12,gap:.032,step:.16,attempts:54}:options)||
    alongRun(site,'sinkUnit',[.969,.537,h],p.cook,{...options,step:.192,gap:.027,pad:.122})
}

function openWash(site,p,compact){
  const upstairs=!!site.room.level
  // Start with the same washstand footprint as an existing save. The
  // room can enclose it once the kitchen and its storage have been fitted.
  const options={zone:'washing',params:upstairs?{basin:true,laundry:true}:{basin:true},exhaustive:p.pass>=2}
  return !compact&&alongRun(site,'washbasin',[1.249,.61,1.78],p.wash,options)||
    alongRun(site,'washbasin',[.49,.33,1.78],p.wash,
      {...options,params:{basin:true,compact:true},step:.18,pad:.118,gap:.026,solid:true})||
    alongRun(site,'washbasin',[.46,.327,1.054],p.wash,
      {...options,params:{basin:true,compact:true},step:.098,pad:.12,gap:.012,attempts:26})
}

function essentials(site,p){
  const {available,room}=site,compact=available<37||p.pass>=2
  const enclose=p.pass===0&&available>=66&&!room.shelter
  const open=room.layout==='studio'||room.brief.conversion&&room.brief.people===1
  const first=p.pass>=9&&kitchenRun(site,p,true)
  const bed=enclose&&!open&&bedroom(site,p,p.sleep,0)||openBed(site,p,compact)
  if(!bed)return
  const wash=enclose&&bathroom(site,p.wash)
  const cook=first||kitchenRun(site,p,compact)
  if(!cook)return
  const basin=wash||openWash(site,p,compact)
  if(!basin)return
  return {bed,cook,basin}
}

function otherBeds(site,p,bed){
  const {available,point,room}=site
  for(let i=1;i<p.beds;i++){
    const target=i===1?point(p.pipe,.98):point(i%2,.09)
    if(available>99&&room.layout!=='studio'&&bedroom(site,p,target,i))continue
    if(available>68)openBed(site,{...p,sleep:target},true,i)
  }
  if(!bed.zone&&available>39){
    const q=basis(bed.p,bed.u),v=normal(bed.u)
    for(const hand of [1,-1]){
      const d=bed.d+.82
      const f=item('partition',q(hand*(bed.w*.5+.28),.39),v,d,.086,2.05,{kind:p.wall,partial:true})
      if(site.accept(f))break
    }
  }
}

function kitchenGroup(site,cook){
  const {room,available}=site,b=room.brief,r=random(hash('galley',b.seed))
  const full=cook.type==='kitchen',task=b.activity==='cooking'
  const pt=basis(cook.p,cook.u)
  const hand=r()<.5?1:-1
  const compact=available<58
  if(full&&!compact&&(task||b.renovated||r()<.38+b.wealth*.48)){
    const depth=r(1.08,1.32),w=Math.min(cook.w*.88,r(2.16,3.19))
    const aisle=r(b.people>2?1.226:1.16,1.51)
    const z=aisle+(depth+cook.d)*.5
    for(const dx of [0,hand*.49,-hand*.49,hand*.95]){
      const gap={p:pt(dx,(cook.d+aisle)/2),u:cook.u,w,d:aisle-.07}
      if(!site.fits(gap,.01))continue
      // The cook's edge stays aligned with the service aisle. Reserve
      // the extra depth on the dining side for the pulled-out stools.
      const extension=.586
      const island=item('island',pt(dx,z+extension/2),cook.u,w,depth+extension,.957,
        {group:'kitchen',counterDepth:depth,stools:Math.max(2,Math.min(4,Math.floor(w/.706))),pendants:w>=2.13?3:2})
      if(site.accept(island)){
        cook.island=true
        // Do not let a later furniture pass occupy the approved work aisle.
        site.blocks.push(gap)
        break
      }
    }
  }
  if(full&&(!cook.island||task)&&available>61){
    const length=r(1.31,2.29),depth=.621
    for(const sign of [hand,-hand]){
      const x=sign*(cook.w+depth)/2,z=(length-cook.d)/2
      const u=normal(cook.u).map(t=>t*sign)
      const part=item('worktop',pt(x,z),u,length,depth,cook.h,{group:'kitchen',return:sign})
      if(site.accept(part,null,.001)){
        cook.return=sign
        break
      }
    }
  }
  const cold=b.fittingsYear>1974||b.renovated||b.wealth>.62
  if(cold){
    const size=[r(.66,.83),.711,b.wealth<.32?1.36:r(1.75,1.99)]
    const near=neighbour(site,cook,'fridge',size,{group:'kitchen'},.034,-hand)
    if(!near)alongRun(site,'fridge',size,cook.p,{height:size[2],params:{group:'kitchen'}})
  }else if(full)neighbour(site,cook,'cabinet',[1.13,.58,.98],{larder:true},.043,-hand)
}

// Treat the rug, sofas and coffee table as one group. Reserve the aisles
// between them as well as checking their edges against the whole walk grid.
// Low floor seating and opposing media walls have their own arrangement.
function conversation(site,bay){
  const {room,available,point,front}=site,b=room.brief
  if(available<82||['gaming','records','collecting'].includes(b.activity)||
    ['tatami','zellij','carved','cane','clay'].includes(b.craft))return
  const r=random(hash('conversation',b.seed))
  if(!bay&&b.activity!=='music'&&(available<132||r()>.52))return
  const centre=bay?.p||point(.5,.5),axis=bay?.u||front
  const q=basis(centre,axis),width=r(2.09,2.715),depth=r(.922,1.026)
  const dz=r(1.868,2.09),w=width+.4,d=dz*2+depth
  const split=!bay&&r()<.45,seat=r(.442,.486),jitter=r(-.15,.15)
  for(const [x,z] of [[0,0],[.7,0],[-.7,0],[0,.6],[0,-.6],[1.72,0],[-1.72,0],[0,1.79],[0,-1.79]]){
    for(const u of [axis,normal(axis)]){
      const p=q(x,z),foot={p,u,w,d}
      if(!site.fits(foot,.184))continue
      const pt=basis(p,u),params={group:'living',pair:true,seat}
      const main=item('couch',pt(0,-dz),u,width,depth,1.009,params)
      const parts=[main]
      if(split){
        for(const side of [-1,1])parts.push(item('armchair',pt(side*.653,dz),opposite(u),
          1.036,depth-.042,.971,{...params,contrast:true}))
      }else parts.push(item('sofa',pt(jitter,dz),opposite(u),width-.166,depth-.063,.993,
        {...params,contrast:true,slatted:b.activity==='music'||r()<.46}))
      parts.push(item('coffeeTable',pt(-jitter,0),u,width*.63,.753,r(.378,.447),{group:'living',pair:true}))
      if(site.commit(foot,parts,{role:'conversation',...foot}))return main
    }
  }
}

function lounge(site,p){
  const {room,available}=site,b=room.brief,r=random(hash('lounge',b.seed))
  const low=['tatami','zellij','carved','cane','clay'].includes(b.craft)
  const media=['gaming','records','collecting'].includes(b.activity)
  const params={low,seat:low?.35:r(.432,.508),group:'living'}
  const options={zone:'living',wantsLight:media?-3.17:1.37,params}
  const width=r(1.91,2.73)+(b.people>=3?.52:0)
  const gallery=media||['graphics','photography','travel','writing'].includes(b.activity)||r()<.26
  const chair=gallery&&alongRun(site,'couch',[Math.max(2.18,Math.min(2.61,width)),.952,.934],p.lounge,
    {...options,solid:true,pad:.17})||
    alongRun(site,'couch',[width,r(.87,1.04),low?.72:.934],p.lounge,options)||
    alongRun(site,'sofa',[1.746,.836,.864],p.lounge,options)||
    alongRun(site,'armchair',[.931,.81,.94],p.lounge,options)
  if(!chair)return
  if(gallery&&!chair.windows&&chair.w>=1.71&&chair.support!=='court'){
    const n=media?3:r.int(2,3),rows=b.activity==='gaming'?2:1
    const width=Math.min(.7,(chair.w-.18)/n-.058)
    chair.gallery=Array.from({length:n*rows},(_,i)=>({
      x:(i%n-(n-1)*.5)*(width+.071),b:rows>1?1.136+Math.floor(i/n)*.766:1.324,
      w:width,h:rows>1?.694:.875,motif:r.int(0,11)
    }))
  }
  const pt=basis(chair.p,chair.u),axis=opposite(chair.u)
  if(media||b.fittingsYear>1976&&r()<.53){
    const w=media?r(1.58,2.23):1.46
    for(const d of [3.49,2.86,4.14,2.43]){
      const q=pt(0,d)
      const view={p:pt(0,d/2),u:chair.u,w:1.11,d:d-1.23}
      if(!site.free(view))continue
      const tv=item('television',q,axis,w,.53,1.33,{group:'living',crt:b.activity==='records'||b.fittingsYear<1999})
      if(site.accept(tv)){
        chair.facing=true
        if(media&&available>74){
          for(const hand of [1,-1]){
            const side=neighbour(site,tv,'bookcase',[.812,.448,1.91],
              {activity:b.activity,group:'collection'},.074,hand)
            if(side)break
          }
        }
        break
      }
    }
  }
  const w=Math.min(1.47,chair.w*.624)
  const depth=low?.812:.629
  for(const side of [0,.384,-.384]){
    const coffee=item('coffeeTable',pt(side,chair.d/2+depth/2+1.064),chair.u,w,depth,low?.32:.429,{group:'living',low})
    if(site.accept(coffee))break
  }
  if(available>82&&chair.w>1.76&&(b.people>2||r()<.54)){
    for(const side of [1,-1]){
      const u=normal(chair.u).map(v=>v*side)
      const other=item('armchair',pt(side*(chair.w*.5+.702),1.46),u,1.07,.93,.934,params)
      if(site.accept(other))break
    }
  }
  return chair
}

function meals(site,cook,p,allowLedge){
  const {room,front,available,point}=site,b=room.brief,r=random(hash('dining',b.seed))
  const central=point(.5,.5),aim=add(cook.p,normal(cook.u),cook.island?4.77:2.61)
  const w=clamp(.85+.31*b.people+r(0,.34),1.51,2.61)
  const chairs=available>48&&!(b.craft==='tatami'&&!b.renovated)
  const d=chairs?1.826:.874
  const options=[],covers=chairs?Math.min(6,2*Math.floor(w/.74)):0
  function place({table,aisles}){
    if(!site.commit(table,[table],{role:'dining',p:table.p,u:table.u,w,d}))return
    for(const pad of aisles)site.reserve(pad)
    return table
  }
  function consider(goal){
    for(const u of [cook.u,normal(cook.u)]){
      const table=item('table',goal,u,w,d,.805,{chairs:covers,group:'dining'})
      if(!site.fits(table))continue
      const q=basis(goal,u),aisles=[]
      for(let i=0;i<table.chairs;i++){
        const {x,hand}=chairFrame(table,i)
        const pad={p:q(x,hand*(d/2+.51)),u,w:.808,d:.808}
        if(site.fits(pad,.012))aisles.push(pad)
      }
      const option={table,aisles}
      if(aisles.length===covers){
        if(place(option))return table
      }else options.push(option)
    }
  }
  for(const goal of [aim,central,add(central,front,1.47),add(central,front,-1.47)]){
    const table=consider(goal)
    if(table)return table
  }
  // A conversation group occupies the centre. Try the ends of the
  // kitchen and each free side of the rug before shrinking to a wall
  // table. Search nearest the cook first, preserving every pull-out.
  if(chairs&&available>=61){
    const goals=[],run=basis(cook.p,cook.u)
    for(const sign of [-1,1])for(const z of [2.36,4.61]){
      goals.push(run(sign*(cook.w+w+1.88)/2,z))
    }
    for(const z of [.21,.36,.5,.64,.79])for(const x of [.21,.36,.5,.64,.79]){
      if(x!==.5||z!==.5)goals.push(point(x,z))
    }
    goals.sort((a,b)=>dist(a,aim)-dist(b,aim))
    for(const goal of goals){
      const table=consider(goal)
      if(table)return table
    }
  }
  for(const option of options.sort((a,b)=>b.aisles.length-a.aisles.length)){
    const table=place(option)
    if(table)return table
  }
  if(allowLedge&&homeStory(room)==='meal'){
    const ledge=alongRun(site,'table',[1.338,1.218,.805],cook.p,
      {zone:'dining',clearance:.84,params:{group:'dining',chairs:1,ledge:true}})
    if(ledge)return ledge
  }
  return alongRun(site,'table',[Math.min(w,1.72),.809,.805],cook.p,{zone:'dining',params:{group:'dining'}})||
    alongRun(site,'table',[1.338,.72,.805],p.lounge,{zone:'dining',params:{group:'dining'}})
}

function workspace(site,p){
  const {room,available}=site,b=room.brief,r=random(hash('studio',b.seed))
  const music=b.activity==='music',media=['gaming','records','collecting'].includes(b.activity)
  const focus=music||media||b.activity==='graphics'
  const task={activity:b.activity,group:'work'}
  const main=media?'bookcase':'desk'
  const desk=alongRun(site,main,media?[r(1.21,1.78),.49,2.06]:
    [music?r(2.34,3.04):r(1.46,2.16),1.362,1.33],p.work,
    {zone:'work',height:media?1.94:0,wantsLight:focus?-2.93:3.67,params:{...task,chair:!media}})||
    alongRun(site,'desk',[1.51,.843,1.26],p.work,{zone:'work',params:task})
  if(!desk)return
  if(available>53){
    const size=music?[.597,.48,1.03]:[1.04,.44,1.93]
    const type=music?'amplifier':'bookcase'
    if(!neighbour(site,desk,type,size,task,.059)&&music)
      alongRun(site,type,size,desk.p,{params:task})
  }
  return desk
}

function extras(site,p,seat,bed,desk){
  const {room,available,point}=site,b=room.brief,r=random(hash('extras',b.seed))
  const garden=b.activity==='garden'||b.wet>.5
  const count=clamp(Math.floor(available/12),1,18)
  const corner=seat?.p||p.lounge
  let left=count
  function addOne(type,size,target,options){
    if(left<1)return
    const f=alongRun(site,type,size,target,{attempts:2,step:.928,...options})
    if(f)left--
    return f
  }
  if(!room.fittings.some(f=>f.type==='wardrobe')){
    const pull=room.level?{clearance:.72,params:{drawers:true},fallback:[.946,.467,.688]}:null
    const wardrobe=addOne('wardrobe',[r(1.23,1.96),.623,2.13],bed.p,{height:2.13,...pull})
    // Low clothes drawers carry the same persistent cache as a wardrobe.
    // A window over a short run rules out tall doors, not clothes storage.
    if(!wardrobe)addOne('wardrobe',[1.23,.552,.688],bed.p,{height:.688,...pull})
  }
  if(!desk&&available>43)workspace(site,p)
  if(available>59||garden)
    addOne('plant',[.52,.52,.84],corner,{wantsLight:5.8})
  if(room.brief.heat<.24&&available>79){
    addOne('radiator',[1.19,.214,.731],corner,{wantsLight:3.66})
  }else if(room.brief.coast||room.brief.hillside){
    addOne('benchSeat',[1.36,.42,.46],site.entrance,{params:{boots:true,seat:.45}})
  }
  if(available<78)return
  addOne('bookcase',[r(1.11,1.66),.464,r(1.36,2.2)],desk?.p||corner,{height:1.41})
  addOne('lamp',[.42,.42,1.67],corner)
  addOne('cabinet',[1.34,.586,.98],point(p.pipe,.72))
  if(garden)addOne('plant',[.62,.61,1.36],bed.p,{wantsLight:6})
  if(available<135)return
  const rest=point(1-p.pipe,.66)
  addOne('armchair',[1.01,.92,.971],rest,{params:{seat:.448}})
  addOne('trunk',[1.09,.57,.594],rest)
  if(available>195){
    if(!p.study)addOne('desk',[1.813,1.28,1.31],rest,{params:{chair:true}})
    addOne('plant',[.61,.61,1.23],point(.528,.98),{wantsLight:5.9})
    addOne('bookcase',[1.431,.427,1.87],rest,{height:1.88})
  }
}

export function domesticPlan(room,e,grid,overlook){
  const block=apartmentPlan(room,e,grid,overlook)
  if(block)return block.stash
  const layout=room.layout
  if(room.brief.radial){
    const stash=hearthPlan(floorSpace(room,e,grid))
    const has=type=>room.fittings.some(f=>f.type===type)
    if(has('hearth')&&has('cot')&&has('sinkUnit')&&has('washbasin'))return stash
    // A clipped or extended footprint may keep its former survey tags.
    // Keep the household craft, but retire the missing circular canopy.
    room.layout=layout
    room.brief={...room.brief,radial:false}
  }
  const chimney=room.shire&&!room.level&&room.flueTargets?.length
  const reservePier=chimney&&!wantsSafe(room)
  let site,p,core
  for(let pass=0;pass<11;pass++){
    room.fittings.length=0
    site=floorSpace(room,e,grid,pass>=7?1.42:undefined)
    p=programme(site,pass)
    // The chimney breast has just one usable pier. Fit it before furniture
    // can claim that wall, then retry this exact layout with a clean floor
    // if the breast prevents a reachable bed, kitchen or washstand.
    if(pass===0&&reservePier&&shireHearth(site)){
      core=essentials(site,p)
      if(core)break
      room.fittings.length=0
      site=floorSpace(room,e,grid)
    }
    core=essentials(site,p)
    if(core)break
  }
  if(!core){
    // Nothing from the last failed search is a real fitting, obstacle,
    // loot source or service. Keep the entrance and its existing bag.
    room.fittings.length=room.zones.length=0
    room.layout='unfurnished'
    room.unsuitable='no accessible sleeping, cooking and washing arrangement'
    grid.walk(room.fittings)
    return
  }
  const {bed,cook}=core
  const {available,entrance}=site
  const brief=room.brief
  if(room.gallery?.deck)room.layout='gallery'
  else if(brief.conversion&&available>76&&room.layout!=='parlour')room.layout='loft'
  else if(room.holes?.length)room.layout='courtyard'
  else if(brief.craft==='tatami')room.layout='washitsu'
  else if(room.fabricPlan==='addition'&&room.layout!=='parlour'&&room.layout!=='shared')room.layout='extended'
  otherBeds(site,p,bed)
  const stash=alongRun(site,'trunk',[1.04,.519,.61],entrance,{zone:'entrance',params:{painted:brief.craft==='carved'}})
  kitchenGroup(site,cook)
  // A studio's own fridge may also contain supplies. Preserve the floor
  // plan leading up to that solve, including the opening to a floor above.
  const wings=floorWings(brief,available,room.level||0)
  const single=room.level&&!wings.some(w=>w.role==='studioApartment')
  if(single&&!overlook&&core.basin.laundry)compactBathroom(site,p.wash,core.basin)
  const priority=p.study
  const desk=priority&&available>37&&workspace(site,p)
  const bay=overlook?.(room)
  const seat=conversation(site,bay)||lounge(site,p)
  const archive=!desk&&['gaming','collecting','records'].includes(brief.activity)&&workspace(site,p)
  meals(site,cook,p,single)
  sharedRooms(site,p,bay,wings)
  extras(site,p,seat,bed,desk||archive)
  // Use the nearest free wall run after fitting the household. Never evict
  // a bed, change a saved drawer key or block the way to another fitting.
  if(wantsSafe(room))alongRun(site,'gunSafe',[.52,.38,.68],entrance,
    {height:.68,pad:.06,step:.27,attempts:16})
  // In the few houses assigned a safe, give it the usual choice of wall.
  if(chimney&&!reservePier)shireHearth(site)
  return stash
}
