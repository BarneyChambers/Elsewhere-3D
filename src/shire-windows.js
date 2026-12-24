import {clamp,dot,hash,hits,inShape,normal,pad,roll,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {shadeSalt,shadeCode,shadeUV} from './window-dressing.js'

// Give the door a bay of its own. The upper sashes follow the same
// verticals as the rooms below even where the lane puts the door off axis.
export function windowBays({len,front,mid,dw,store,q,u},flues){
  const bays=[]
  const interval=(a,b)=>{
    const span=b-a
    if(span<1.39)return
    const count=Math.max(1,Math.floor((span+.64)/(store&&front?3.51:2.74)))
    for(let i=0;i<count;i++){
      const a0=span/count
      bays.push({x:a+(i+.5)*a0,w:a0-.61})
    }
  }
  if(front){
    interval(.167,mid-dw*.5-.173)
    if(mid>1.17&&len-mid>1.17)bays.push({x:mid,w:1.19,door:true})
    interval(mid+dw*.5+.173,len-.167)
  }else if(flues?.length){
    // Keep a full masonry pier below a gable-end stack. The range uses
    // the same hearth centre and can then sit flush to that wall.
    const a=q(0,0),v=normal(u),piers=[]
    for(const stack of flues){
      const delta=sub(stack,a),x=dot(delta,u)
      if(Math.abs(dot(delta,v))<1.16&&x>.32&&x<len-.32)piers.push(x)
    }
    let left=.274
    for(const x of piers.sort((a,b)=>a-b)){
      interval(left,x-.891)
      left=x+.891
    }
    interval(left,len-.274)
  }else interval(.274,len-.274)
  return bays
}

// A bad party window looks into the next cottage's plaster. Only omit it
// if another real footprint is close to the face at these points.
function shared(neighbours,{q},bay){
  const p=q(bay.x,.46)
  const l=q(bay.x-bay.w*.46,.29),r=q(bay.x+bay.w*.46,.29)
  return neighbours.some(g=>inShape(p,g)||inShape(l,g)||inShape(r,g))
}

function casement({base:m,near:n},{q,u},light,finish){
  const {x,w,base:y,h,retail,level,panes}=light
  const {frame,stone}=finish
  const jamb=retail?finish.paint:finish.mullion?stone:frame
  const face=retail?finish.paint:frame
  const hard=finish.mullion&&!retail
  const post=retail?.122:hard?.107:.074
  const lintel=retail?.135:hard?.174:.132
  const white=scale(stone,1.046)
  const head=y+h
  const side=hard?T.dressedStone:T.woodwork
  // The edge of the filmed glass is in the rebate. Both returns and the
  // sill have thickness, so that the reveals are complete after a break.
  for(const sign of [-1,1]){
    const p=x+sign*w*.5
    m.box(q(p+sign*(post*.5-.018),.027),y-.022,post,h+.044,.162,jamb,side,u)
    n.box(q(p-sign*.029,.031),y,.032,h,.044,scale(face,.83),T.woodwork,u)
    if(hard)for(const b of [.177,.579,.864]){
      n.panel(q(p+sign*.033,.109),u,y+h*b,.104,.014,scale(jamb,.746),T.slab)
    }
  }
  m.box(q(x,.065),y-.102,w+post*2+.135,.124,.253,retail?face:stone,retail?T.woodwork:T.dressedStone,u,true)
  n.box(q(x,.122),y-.111,w+post*2+.054,.032,.113,scale(stone,.76),T.slab,u)
  m.box(q(x,.026),head-.018,w+post*2+.182,lintel,.178,retail?face:white,retail?T.woodwork:T.dressedStone,u,true)
  if(hard&&!level){
    n.box(q(x,.076),head+lintel-.006,w+.548,.053,.167,white,T.dressedStone,u,true)
    for(const sign of [-1,1])n.box(q(x+sign*(w*.5+.247),.073),head-.043,.062,.222,.123,stone,T.dressedStone,u)
  }
  // Operable sashes travel with their glass. The room draws their solid
  // joinery only while intact, the distant pane carries the same pattern.
  if(light.open)return
  const transom=y+h*(retail?.77:.671)
  m.panel(q(x,.019),u,transom,w,.055,face,T.woodwork,w,.055)
  for(let j=1;j<panes;j++){
    const p=x+(j/panes-.5)*w
    m.box(q(p,.025),y+.009,hard?.086:.055,h-.014,hard?.125:.074,hard?stone:face,side,u)
    if(hard)n.panel(q(p,.092),u,y+.076,.04,h-.135,white,T.slab)
  }
}

export function cottageWindows(tile,f,room,wall,finish,interior,stairs,glazing){
  const {q,u,i,flip,front,levels,dy,top,y,store}=wall
  const axis=flip===1?u:[-u[0],-u[1]]
  if(!finish.neighbours){
    const box=pad(f.box,.51)
    finish.neighbours=tile.blocks.filter(g=>g.id!==f.id&&g.tags.building&&hits(box,g.box))
  }
  const bays=windowBays(wall,room.flueTargets).filter(b=>!finish.neighbours.length||!shared(finish.neighbours,wall,b))
  const seed=hash(f.id+'/lights/'+i)
  for(let level=0;level<levels;level++){
    const retail=front&&store&&level===0
    const salt=shadeSalt(f.id,level,tile.seed)
    const c=retail?0xb1b6ac:level?0xa7aca9:0xcdcfc9
    const sill=retail?finish.pub?.773:.591:level?.829:.855
    const head=retail?2.347:level?2.205:2.282
    const base=y+level*dy+sill,h=Math.min(top-.288-base,head-sill)
    const open=interior&&(!level||stairs)
    if(h<.658)continue
    for(const [j,bay] of bays.entries()){
      if(!level&&bay.door)continue
      const {x}=bay
      const w=Math.min(bay.w,retail?2.654:(finish.mullion&&!level?1.818:1.403)+.159*roll(seed,j))
      if(w<.756)continue
      const panes=clamp(Math.round(w/(retail?.615:.574)),2,4)
      const cut={x,w,h,b:sill,panes,retail,slot:tile.glass.n}
      if(open){
        if(!level)interior.holes.push(cut)
        else{
          const windows=stairs.windows[level]
          glazing.levels[level]=windows[i]??=[]
          windows[i].push(cut)
        }
      }
      // Reserve the low eight bits for the ordinary household curtains.
      // The craft pattern disappears with its pane, never over a break.
      const code=store&&!level?0:shadeCode(salt,i,x,room.tier||0)
      const pattern=(finish.leaded&&!retail?1:4)+panes-2
      const [sx,sy]=shadeUV(code+256*pattern)
      const skin=level?T.pane:retail?T.marketGlass:T.homeGlass
      const mesh=open?tile.glass:tile.base
      const color=(c&0xffff00)|Math.floor(253*roll(seed,j+92*level))
      // A fixed light in a sealed storey needs to sit just in front
      // of the continuous wall. The operable panes sit in their reveals.
      mesh.panel(q(x,open?-.017:.01),axis,base,w,h,color,open?skin:retail?T.store:T.pane,1,1,sx,sy)
      const light={x,w,h,base,retail,level,panes,open:!!open}
      wall.windows.push(light)
      casement(tile,wall,light,finish)
    }
  }
}
