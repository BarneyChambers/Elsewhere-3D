import {add,at,basis,clamp,contains,dist2,dot,hash,normal,random,sub} from './geo.js'
import {insideFloor} from './floor-space.js'
import {inWell,shaftEntry} from './stair-frame.js'
import {T} from './mesh.js'
import {counterSpace} from './worktop.js'
import {unitAt} from './room-power.js'

// The worktop and the interaction use the same bowl centre. Unbroken spans
// of wall above it may carry full cupboards, a hood or open shelf runs.
export function fitKitchen(f,brief){
  const r=random(hash('appliances',brief.seed)),width=f.w,half=width/2
  const windows=f.windows||[]
  const blocked=(x,radius)=>windows.some(([a,b])=>x+radius>a-.072&&x-radius<b+.072)
  const hand=r()<.5?1:-1
  f.modules=Math.max(2,Math.round(width/.604))
  f.worktopKit=[]
  if(f.type==='sinkUnit'){
    f.sink=.203
    f.hob=-.241
    f.uppers=[]
    return
  }
  const full=f.type==='kitchen',gap=full?.411:.31
  let bowl=hand*(full?Math.min(.779,width*.21):width*.244)
  const window=windows.map(([l,h])=>(l+h)/2).find(x=>Math.abs(x)<half-.393&&Math.abs(x)<.851)
  if(full&&window!=null)bowl=window
  f.sink=bowl
  const side=bowl>=0?-1:1
  let hob=full?side*(half-.51):side*(half-.344)
  let best=-Infinity
  const n=full?Math.ceil(width/.11):0
  for(let i=0;i<=n&&n;i++){
    const x=(i/n-.5)*(width-.86)
    if(Math.abs(x-bowl)<.855)continue
    const score=(blocked(x,gap)?0:5)-Math.abs(Math.abs(x-bowl)-width*.388)+(Math.sign(x)===side?.37:0)
    if(score>best){best=score;hob=x}
  }
  f.hob=hob
  if(f.mobile){f.uppers=[];return}
  if(full)f.worktopKit=counterSpace(f,brief)
  const mask=windows.map(([l,h])=>[l-.08,h+.08])
  const uppers=f.uppers=[]
  if(full&&!blocked(hob,gap))uppers.push({kind:'hood',x:hob,w:.774})
  mask.push([hob-gap,hob+gap])
  mask.sort((a,b)=>a[0]-b[0])
  let edge=-half+.038
  const shelves=x=>{
    const width=x-edge
    if(width<.427)return
    const count=Math.ceil(width/1.59)
    for(let j=0;j<count;j++){
      const left=edge+width*j/count,right=edge+width*(j+1)/count
      const kind=(brief.activity==='cooking'||r()<.61)?'open':'doors'
      uppers.push({kind,x:(left+right)*.5,w:right-left-.026})
    }
  }
  for(const [l,h] of mask){
    shelves(Math.min(l,half-.038))
    edge=Math.max(h,edge)
  }
  shelves(half-.038)
}

// Pick a clear wall strip near this floor's entrance, including the upper
// landing. Reject glazing and never mount a switch behind a cupboard.
function wallControl(room,grid){
  if(room.brief.radial||!grid)return
  let best,score=Infinity
  for(const {a,u,inward,len,holes} of room.walls){
    const pos=clamp(dot(sub(room.door,a),u),.226,len-.226)
    const origin=add(a,inward,.169),axis=[inward[1],-inward[0]]
    function sample(x){
      if(x<.21||x>len-.21)return
      const p=add(origin,u,x),rank=dist2(p,room.door)
      if(rank>=score||holes.some(c=>c.b<1.37&&Math.abs(c.x-x)<c.w*.5+.228))return
      if(unitAt(room,p))return
      for(const f of room.fittings){
        const dx=p[0]-f.p[0],dz=p[1]-f.p[1]
        if(Math.abs(dx*f.u[0]+dz*f.u[1])<f.w*.5+.244&&Math.abs(dz*f.u[0]-dx*f.u[1])<f.d*.5+.244)return
      }
      const piece={p,u:axis,w:.149,d:.058,h:1.194}
      const q=grid.approach(piece)
      if(!q||dot(sub(q,p),inward)<.397)return
      best=piece;score=rank
    }
    sample(pos)
    for(const c of holes){
      sample(c.x-c.w*.5-.291)
      sample(c.x+c.w*.5+.291)
    }
    for(let x=.261;x<len;x+=.686)sample(x)
  }
  // An intermediate landing can have no reachable wall between glazed
  // bays. Mount its control on a newel at the closed centre of the two
  // flights. The stair's middle barrier already occupies this footprint.
  const s=room.stairs
  if(!best&&s){
    const edge=s.kind==='elbow'?(room.level?1:-1)*s.turn/2:
      s.kind==='straight'?s.half:s.split||s.gap||0
    for(const pull of [false,true]){
      if(!pull&&(s.kind==='wind'||s.design?.frame==='folded'))continue
      // The upper exit can face a different wall. Where there is no
      // newel, hang a pull on the solid side of the opening instead.
      const entry=shaftEntry(s,room.level,pull?.35:.106)
      // A hanging grip is at face height. Put it beside the lane, on
      // the closed side of the spiral on this floor. Keep it on the
      // same side of the slab edge as the player who can reach it.
      const wind=s.kind==='wind',side=(room.level?1:-1)*(s.half-.157)
      const rim=s.kind==='elbow'?s.turn*.5-.106:s.kind==='straight'?s.half-.11:
        s.kind==='fork'?(room.level?0:s.split+.175):0
      const offsets=!pull?[edge]:wind?[side,-side]:rim?[rim,-rim]:[0]
      for(const offset of offsets){
        const p=add(entry.p,entry.u,offset)
        const piece={p,u:entry.u,w:.149,d:.058,h:pull?1.524:1.194,...(pull?{pull:true}:{newel:true})}
        const q=grid.approach(piece)
        if(q&&dot(sub(q,p),entry.out)<-.397)return piece
      }
    }
  }
  if(best)return best
  // A low trunk may fill the wall on both sides of a glazed entrance.
  // Try a shallow plate on the trim, then a ceiling pull just inside
  // the jamb if both mounting points are covered.
  for(const pull of [false,true])for(const {a,u,inward,holes} of room.walls){
    for(const c of holes)if(c.door)for(const side of [-1,1]){
      const p=add(add(a,u,c.x+side*(c.w/2+(pull?-.146:.107))),inward,pull?.438:.169)
      if(room.fittings.some(f=>{
        if(f.h<(pull?1.29:.91))return false
        const d=sub(p,f.p)
        return Math.abs(dot(d,f.u))<f.w/2+.139&&Math.abs(dot(d,normal(f.u)))<f.d/2+.139
      }))continue
      const piece={p,u:[inward[1],-inward[0]],w:.149,d:.058,h:pull?1.524:1.194,pull}
      const q=grid.approach(piece)
      if(q&&dot(sub(q,p),inward)>(pull?.24:.397))return piece
    }
  }
}

// Small powered sources belong to the equipment circuit. Give the media
// wall priority over a second set of shelves or a television opposite it.
function equipmentLight(room,out){
  const {activity}=room.brief
  if(!['gaming','records','music'].includes(activity))return
  const wall=room.fittings.find(f=>f.gallery&&f.facing)
  if(wall&&activity==='gaming'){
    const q=basis(wall.p,wall.u)
    for(const hand of [-1,1])out.push({p:q(wall.w*.344*hand,-wall.d*.5+.212),
      h:1.071,kind:'accent',group:'media',ink:hand===1?0xff4287:0x446eff})
    return
  }
  const source=room.fittings.find(f=>f.type==='bookcase'&&f.activity===activity&&activity!=='music')||
    room.fittings.find(f=>f.type==='desk'&&f.activity===activity)||
    room.fittings.find(f=>f.type==='television')
  if(!source)return
  const {p,u,w,d,type}=source,q=basis(p,u)
  const light=(x,z,h,ink)=>out.push({p:q(x,z),h,kind:'accent',group:'media',ink})
  if(type==='bookcase'){
    if(activity==='records')light(-w*.18,d*.5+.078,1.17,0xff973a)
    else{
      light(-w*.361,d*.5+.104,1.528,0x426bff)
      light(w*.361,d*.5+.104,.872,0xff429d)
    }
  }else if(type==='desk')light(0,-d*.5+.418,1.132,0x5d8cff)
  else light(0,.199,1.004,activity==='records'?0xff9951:0x8c6dff)
}

// Tables in the dining room are climbable. Move the pendant and its
// light together to an aisle clear of the entire table and nearby fittings.
// A tight bay keeps its existing ceiling lights.
function diningLight(room,f,lights){
  const axes=[[f.u,f.w],[normal(f.u),f.d]]
  for(const offset of [0,-.68,.68])for(const [axis,span] of axes)for(const side of [-1,1]){
    const p=add(add(f.p,axis,side*(span*.5+1.03)),normal(axis),offset)
    if(!insideFloor(room,p,f.u,.88,.88)||room.stairs&&inWell(room.stairs,p,.58))continue
    if(room.workplace.fan&&dist2(room.workplace.fan,p)<1.36**2)continue
    if(lights.some(light=>dist2(p,light.p)<1.07**2))continue
    const near=(g,pad)=>{
      const d=sub(p,g.p)
      return Math.abs(dot(d,g.u))<g.w*.5+pad&&Math.abs(dot(d,normal(g.u)))<g.d*.5+pad
    }
    // Leave room for the overhanging foot support, torso and shade.
    if(room.fittings.some(g=>near(g,.99))||room.zones.some(z=>z.door&&near(z,.44)))continue
    return p
  }
}

// A compact list doubles as the electrical plan for meshing and the pool
// list consumed by the renderer. Heights are relative to this storey.
export function lightingPlan(room,grid){
  const units=room.zones.filter(z=>z.unit&&z.wing)
  if(units.length)room.units=units
  for(const [i,z] of units.entries()){
    z.bit=1<<i
    const axis=[-z.u[0],-z.u[1]],q=basis(z.door,axis)
    // A built-in wardrobe can cover the inward jamb. Turn the switch
    // onto the side wall in that case. This return runs from the jamb
    // to the outside wall in both a private wing and a block of flats.
    const plate={p:q(.926,.121),u:axis,w:.149,d:.058,h:1.194}
    const blocked=room.fittings.some(f=>f.type==='wardrobe'&&f.wing===z.unit)
    const usable=f=>{
      const landing=grid?.approach(f)
      return landing&&unitAt(room,landing)===z
    }
    if(!blocked&&usable(plate))z.switch=plate
    else{
      const side={...plate,p:q(.037-z.opening/2,.523),u:normal(z.u)}
      // Leave the middle of the opening clear even if neither wall
      // has an approach. Keep the pull on the latch side of the door.
      z.switch=usable(side)?side:
        {p:q(z.opening/2-.127,.412),u:axis,w:.149,d:.058,h:1.32,pull:true}
    }
  }
  room.switch=wallControl(room,grid)
  const out=room.luminaires=[]
  const b=room.brief,r=random(hash('light plan',b.seed))
  const top=room.stairs?.ceiling||2.92
  const building=room.office||room.workplace
  if(room.subdivision){
    const {corridors,lobby}=room.subdivision
    for(const {p} of corridors)out.push({p,h:top-.219,kind:'ceiling',group:'corridor',cold:!room.subdivision.warm})
    if(lobby)out.push({p:lobby.p,h:top-.236,kind:'ceiling',group:'lobby'})
  }
  if(building?.globe)
    out.push({p:building.globe,h:top-.143,kind:'ceiling',group:room.layout,cold:room.finish.cold})
  if(building)for(const p of building.panels)
    out.push({p,h:top-(building.industrial?.224:.084),kind:'panel',group:room.layout,cold:room.finish.cold})
  for(const f of room.fittings){
    if((f.type==='kitchen'||f.type==='kitchenette'||f.type==='sinkUnit')&&!f.waterJar){
      if(f.hob==null)fitKitchen(f,b)
      if(f.mobile)out.push({p:f.p,h:2.16,kind:'pendant',group:'kitchen'})
      else out.push({p:add(f.p,normal(f.u),.108),h:1.561,kind:'under',group:'kitchen'})
    }
    if(f.type==='island'){
      const length=f.w*.714
      const y=clamp(top-r(.78,1.03),1.9,2.17)
      for(let j=0;j<f.pendants;j++){
        const x=length*(j/(f.pendants-1)-.5)
        const p=basis(f.p,f.u)(x,(f.counterDepth-f.d)/2-.067)
        out.push({p,h:y,kind:'pendant',group:'kitchen'})
      }
    }
    if(f.type==='nightstand')out.push({p:f.p,h:.839,kind:'table',group:'sleep'})
    if(f.type==='lamp')out.push({p:f.p,h:1.43,kind:'standard',group:'living'})
    if(f.type==='desk'&&f.activity&&!building)out.push({p:add(f.p,f.u,-f.w*.312),h:1.25,kind:'task',group:'work'})
    if((f.type==='table'||f.type==='dining')&&f.group==='dining'&&f.chairs){
      // Allow a standing jump under the relocated bulb in the aisle.
      if(room.workplace&&top<2.84)continue
      const p=room.workplace?diningLight(room,f,out):f.p
      if(p)out.push({p,h:room.workplace?top-.262:2.099,kind:'pendant',group:'dining'})
    }
  }
  if(!b.radial){
    for(const z of room.zones)if(z.door){
      if(building){
        const u=room.street.u
        const overlap=p=>{
          const d=sub(p,z.p)
          return Math.abs(dot(d,u))<.84&&Math.abs(dot(d,normal(u)))<.53
        }
        if(building.panels.some(overlap)||building.globe&&overlap(building.globe)||
          building.fan&&dist2(building.fan,z.p)<1.19**2)continue
      }
      out.push({p:z.living||z.p,h:top-.143,kind:'ceiling',group:z.living?'living':z.role})
    }
  }
  let primary,nearest=Infinity
  if(room.subdivision){
    for(const z of units)equipmentLight({brief:z.brief,fittings:room.fittings.slice(z.first,z.last)},out)
  }else if(!building)equipmentLight(room,out)
  for(const light of out){
    const unit=unitAt(room,light.p)
    if(unit){light.circuit=unit.unit;continue}
    if(light.kind!=='pendant'&&light.kind!=='panel'&&light.p!==building?.globe)continue
    const d=dist2(light.p,room.center)
    if(d<nearest){primary=light;nearest=d}
  }
  room.primary=primary
}

function switchPlate(m,room,s,plate,dark){
  const witness=m.n
  const ceiling=room.stairs?.ceiling||2.92
  if(plate.pull){
    const {p,h}=plate,y=room.y+h,top=room.y+ceiling
    m.pole(p,top-.054,.048,.082,0xefe9d6,T.enamel,10)
    m.pole(p,y,top-y-.054,.007,0xd2bb91,T.cloth,5)
    m.pole(p,y-.076,.151,.036,s.trim,T.wood,9,.021)
    m.pole(p,y-.092,.024,.042,dark?0xc16935:0x548669,T.enamel,9)
  }else{
    const {p,u,h}=plate,y=room.y+h
    if(plate.newel){
      const post=add(p,normal(u),-.106)
      m.box(post,room.y,.134,1.371,.134,0x404449,T.metal,u,true)
      m.box(post,room.y+1.371,.159,.046,.159,s.trim,T.wood,u,true)
      m.box(add(p,normal(u),-.023),y-.097,.14,.194,.049,0x6a6c67,T.metal,u,true)
    }
    m.box(p,y-.105,.143,.21,.025,0xefede2,T.enamel,u,true)
    m.box(add(p,normal(u),.02),y-(dark?.061:.031),.079,.092,.022,0xbebcb7,T.enamel,u,true)
    m.box(add(p,normal(u),.032),y+(dark?.041:-.056),.052,.011,.008,dark?0xa85c34:0x548669,T.solid,u,true)
  }
  m.observe?.(witness,'switch')
}

export function interiorLights(m,room,s,power){
  const ceiling=room.stairs?.ceiling||2.92
  if(m.streetBlock){
    for(const {p,h,kind,cold} of room.luminaires){
      if(kind!=='pendant'&&kind!=='ceiling')continue
      const y=room.y+h,down=kind==='pendant'
      if(down)m.pole(p,y+.066,ceiling-h-.066,.011,0x262323,T.metal,4,.011,false)
      m.pole(p,y-.027,down?.148:.126,.181,cold?0xd9eeff:0xffdfa6,T.light,6,down?.071:.181)
    }
    return
  }
  if(room.switch)switchPlate(m,room,s,room.switch,power?.dark||power?.outage)
  for(const z of room.units||[]){
    const dark=power?.outage||(power?.circuitMask==null?power?.dark:z.bit&power.circuitMask)
    switchPlate(m,room,s,z.switch,dark)
  }
  for(const {p,h,kind,group,cold} of room.luminaires||[]){
    const y=room.y+h
    if(kind==='ceiling'){
      const fixture=m.n
      if(m.dense){
        // The rose meets the ceiling. Only the bright underside needs
        // a cap. Adjacent rings share the rim inside the housing.
        m.pole(p,y,.136,.206,s.trim,T.wood,6,.206,false)
        m.pole(p,y-.027,.03,.183,cold?0xd9eeff:0xffdfa6,T.light,6,.206,'base')
      }else{
        m.pole(p,y,.136,.206,s.trim,T.wood,10)
        m.pole(p,y-.027,.043,.173,cold?0xd9eeff:0xffdfa6,T.light,10)
      }
      m.observe?.(fixture,'ceilingFixture')
    }else if(kind==='pendant'){
      const pendant=m.n
      const glass=group==='kitchen'&&s.scheme<3
      const top=ceiling+(room.gallery&&!room.gallery.deck&&contains(p,room.gallery.ring)?room.stairs.rise:0)
      m.pole(p,room.y+top-.063,.061,.081,0x242323,T.metal,10)
      m.pole(p,y+.127,top-h-.142,.011,0x1f1f23,T.metal,5)
      m.pole(p,y+.055,.123,.041,0x382f28,T.brass,9,.032)
      m.pole(p,y-.039,.102,.064,0xffd092,T.light,10,.031)
      m.pole(p,y-.083,.044,.024,0xffce78,T.light,10,.064)
      m.observe?.(pendant,'pendant')
      if(glass){
        // Thin wire cradle and rolled glass lip, kept in the opaque batch.
        // The filament stays visible with no blended draw per pendant.
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6,b=a+Math.PI/6
          const side=(angle,d)=>add(p,[Math.cos(angle),Math.sin(angle)],d)
          m.beam(at(side(a,.143),y-.101),at(side(b,.143),y-.101),.006,0xaa8052,T.brass,4)
          if(j%3===0)m.beam(at(side(a,.143),y-.1),at(side(a,.038),y+.118),.004,0xc5b08d,T.metal,4)
        }
      }else{
        const wide=group==='dining'?.289:.177
        m.pole(p,y-.002,.148,wide,s.scheme===5?s.spot:0x292525,T.enamel,12,.069,false)
        m.pole(p,y-.011,.012,wide-.009,0xffcc86,T.light,12)
      }
    }
  }
}
