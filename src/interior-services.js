import {add,at,basis,clamp,dist2,dot,hash,normal,random,sub} from './geo.js'
import {onStair} from './stair-frame.js'
import {T} from './mesh.js'

// The worktop and the interaction use the same bowl centre. Unbroken spans
// of wall above it may carry full cupboards, a hood or open shelf runs.
export function fitKitchen(f,brief){
  const r=random(hash('appliances',brief.seed)),width=f.w,half=width/2
  const windows=f.windows||[]
  const blocked=(x,radius)=>windows.some(([a,b])=>x+radius>a-.072&&x-radius<b+.072)
  const hand=r()<.5?1:-1
  f.modules=Math.max(2,Math.round(width/.604))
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
  if(room.brief.radial||!grid?.walk(room.fittings))return
  let best,score=Infinity
  for(const {a,u,inward,len,holes} of room.walls){
    const pos=clamp(dot(sub(room.door,a),u),.226,len-.226)
    const origin=add(a,inward,.169),axis=[inward[1],-inward[0]]
    function sample(x){
      if(x<.21||x>len-.21)return
      const p=add(origin,u,x),rank=dist2(p,room.door)
      if(rank>=score||holes.some(c=>c.b<1.37&&Math.abs(c.x-x)<c.w*.5+.228))return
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
  if(!best&&s&&(room.workplace||room.office)){
    const p=onStair(s,-.106,0)
    const piece={p,u:s.v,w:.149,d:.058,h:1.194,newel:true}
    const q=grid.approach(piece)
    if(q&&dot(sub(q,p),s.u)<-.397)return piece
  }
  return best
}

// A compact list doubles as the electrical plan for meshing and the pool
// list consumed by the renderer. Heights are relative to this storey.
export function lightingPlan(room,grid){
  room.switch=wallControl(room,grid)
  const out=room.luminaires=[]
  const b=room.brief,r=random(hash('light plan',b.seed))
  const top=room.stairs?.ceiling||2.92
  const building=room.office||room.workplace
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
        const p=basis(f.p,f.u)(x,-.067)
        out.push({p,h:y,kind:'pendant',group:'kitchen'})
      }
    }
    if(f.type==='nightstand')out.push({p:f.p,h:.839,kind:'table',group:'sleep'})
    if(f.type==='lamp')out.push({p:f.p,h:1.43,kind:'standard',group:'living'})
    if(f.type==='desk'&&f.activity&&!building)out.push({p:add(f.p,f.u,-f.w*.312),h:1.25,kind:'task',group:'work'})
    if((f.type==='table'||f.type==='dining')&&f.group==='dining'&&f.chairs)
      out.push({p:f.p,h:2.099,kind:'pendant',group:'dining'})
  }
  if(!b.radial){
    for(const z of room.zones)if(z.door)
      out.push({p:z.p,h:top-.143,kind:'ceiling',group:z.role})
  }
  let primary,nearest=Infinity
  for(const light of out){
    if(light.kind!=='pendant'&&light.kind!=='panel'&&light.p!==building?.globe)continue
    const d=dist2(light.p,room.center)
    if(d<nearest){primary=light;nearest=d}
  }
  room.primary=primary
}

export function interiorLights(m,room,s,dark){
  if(room.switch){
    const {p,u,h}=room.switch,y=room.y+h
    if(room.switch.newel){
      const post=add(p,normal(u),-.106)
      m.box(post,room.y,.134,1.371,.134,0x404449,T.metal,u,true)
      m.box(post,room.y+1.371,.159,.046,.159,s.trim,T.wood,u,true)
      m.box(add(p,normal(u),-.023),y-.097,.14,.194,.049,0x6a6c67,T.metal,u,true)
    }
    m.box(p,y-.105,.143,.21,.025,0xefede2,T.enamel,u,true)
    m.box(add(p,normal(u),.02),y-(dark?.061:.031),.079,.092,.022,0xbebcb7,T.enamel,u,true)
    m.box(add(p,normal(u),.032),y+(dark?.041:-.056),.052,.011,.008,dark?0xa85c34:0x548669,T.solid,u,true)
  }
  const ceiling=room.stairs?.ceiling||2.92
  for(const {p,h,kind,group,cold} of room.luminaires||[]){
    const y=room.y+h
    if(kind==='ceiling'){
      m.pole(p,y,.136,.206,s.trim,T.wood,10)
      m.pole(p,y-.027,.043,.173,cold?0xd9eeff:0xffdfa6,T.light,10)
    }else if(kind==='pendant'){
      const glass=group==='kitchen'&&s.scheme<3
      m.pole(p,room.y+ceiling-.063,.061,.081,0x242323,T.metal,10)
      m.pole(p,y+.127,ceiling-h-.142,.011,0x1f1f23,T.metal,5)
      m.pole(p,y+.055,.123,.041,0x382f28,T.brass,9,.032)
      m.pole(p,y-.039,.102,.064,0xffd092,T.light,10,.031)
      m.pole(p,y-.083,.044,.024,0xffce78,T.light,10,.064)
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
