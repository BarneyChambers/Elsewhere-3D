import {add,area,at,dist,sub,middle,unit,normal,dot,scale,clamp,hash,random} from './geo.js'
import {T} from './mesh.js'
import {homeStory} from './places.js'

// Each roof is already split into convex wings. Keep the entire dormer on
// one plane of the largest wing, even when the entrance is in a recess.
export function atticPlan(plan,face,r){
  const {span,rise,depth,ps,u,inset,pyramid}=plan
  if(plan.shell||pyramid||!rise||span<4.2||rise<1.38||depth<4.31)return []
  const across=unit(sub(ps[3],ps[0]))
  if(Math.abs(dot(u,across))>.004)return []
  const front=dot(across,face)
  const sign=Math.abs(front)>.1?Math.sign(front):r()<.5?-1:1
  const out=across.map(x=>x*sign)
  const eave=sign<0?middle(ps[0],ps[1]):middle(ps[2],ps[3])
  const slope=2*rise/depth
  const y0=clamp(rise*.139,.203,.418)
  const wide=r()<.31
  const height=Math.min(r(.87,1.56),rise*.88-y0)
  const apex=wide?height*.123:height*.282
  const edge=height-apex
  const setback=y0/slope
  const returnAt=height/slope
  // The usable length of a hip falls linearly towards its ridge.
  const length=span-2*inset*(y0+height)/rise-.49
  const half=Math.min(length*.465,wide?r(1.22,2.07):r(.74,1.076))
  if(half<.671||returnAt<.59||edge<.676||setback<.22)return []
  const count=Math.max(1,Math.min(3,Math.floor((length+.81)/(2*half+1.66))))
  const windows=[]
  for(let i=0;i<count;i++){
    const x=length*((i+.5)/count-.5)
    const p=add(add(eave,u,x),out,-setback)
    windows.push({p,u,out,setback,half,slope,y0,edge,apex,returnAt,wide})
  }
  return windows
}

function light(tile,d,y,tex,c,{paint,stain}){
  const {p,u,out,half:w,slope,y0,edge:h,apex:r,returnAt:run,wide}=d
  const m=tile.base,n=tile.near
  const q=(x,z=0)=>add(add(p,u,x),out,z)
  const a=(x,z,b)=>at(q(x,z),y+y0+b)
  const trim=scale(paint,.77),wood=scale(stain,.96)
  const base=y+y0
  // T.pane is single-sided. Mirror the quad on the opposite pitch.
  const face=dot(normal(u),out)<0?[-u[0],-u[1]]:u
  const front=(x,w,b,h,t,col,z)=>m.panel(q(x,z),face,base+b,w,h,col,t)
  const seed=hash(Math.round(p[0]*11)+'/'+Math.round(p[1]*11),tile.seed)
  front(0,w*2,-.038,h+.066,T.siding,wood,0)
  const panes=wide&&w>1.02?2:1
  const glass=(2*w-.361)/panes-.056
  for(let i=0;i<panes;i++){
    const x=(i-(panes-1)*.5)*(glass+.058)
    front(x,glass+.036,.084,h-.161,T.wood,paint,.018)
    front(x,glass-.09,.154,h-.302,T.pane,0x939500|((seed+i*47)&255),.032)
    n.panel(q(x,.05),u,base+.137,.035,h-.26,paint,T.wood)
  }
  n.box(q(0,.056),base+.042,w*2-.202,.055,.167,trim,T.slab,u,true)
  const e=w+.086
  for(const side of [-1,1]){
    const x=w*side
    const end=wide?run:h/slope
    m.tri(a(x,0,-.031),a(x,0,h),a(x,-end,slope*end),wood,T.siding,end/3,h/3)
    n.panel(q(x-side*.044,.022),u,base,.087,h+.019,paint,T.wood)
    n.beam(a(x,.005,.002),a(x,-end,slope*end),.046,0x505353,T.metal,4)
    if(!wide){
      const foot=a(side*e,.14,h)
      // Valley runs along the intersection of both pitched surfaces.
      m.quad(foot,a(side*e,-end-.044,h),a(0,-run-.044,h+r),a(0,.14,h+r),c,tex,end/2.4,e/2.37)
      m.beam(foot,a(0,.14,h+r),.074,paint,T.wood,4)
      n.beam(foot,a(e*side,-end,h),.041,trim,T.wood,4)
    }
  }
  if(wide){
    m.quad(a(-e,.178,h),a(e,.178,h),a(e,-run-.04,h+r),a(-e,-run-.04,h+r),c,tex,e/1.723,run/2.57)
    n.panel(q(0,.173),u,base+h-.071,e*2,.081,paint,T.wood)
  }else{
    m.tri(a(-w,0,h),a(w,0,h),a(0,0,h+r),wood,T.siding,w*.8,r*.39)
    n.panel(q(0,.027),u,base+h-.027,w*2,.058,paint,T.wood)
    n.beam(a(0,.159,h+r),a(0,-run,h+r),.048,scale(c,1.28),T.metal,4)
  }
}

function flue(r,p,stone){
  const count=r.int(1,3),w=.273+count*.301
  const brick=stone?0x81776b:r.pick([0x915140,0x854438,0x6c4036,0xa7795b])
  const height=r(.83,1.63),pots=[]
  for(let i=0;i<count;i++)pots.push(r(.282,.477))
  return {p,w,brick,height,pots}
}

// Chimneys sit across the ridge instead of rising unsupported out of a hip.
// Model the coping, flashings and pots separately with the same masonry.
function stack(tile,plan,y,{p,w,brick,height,pots}){
  const {rise,u}=plan,m=tile.base,n=tile.near
  const crown=y+rise+height
  const h=crown-y-rise
  m.box(p,y+rise-.33,w,h+.33,.545,brick,T.brick,u)
  n.box(p,y+rise-.22,w+.138,.288,.675,0x565451,T.metal,u)
  n.box(p,crown-.278,w+.092,.095,.652,scale(brick,1.06),T.brick,u)
  m.box(p,crown-.041,w+.153,.149,.697,0xaaa18a,T.concrete,u)
  for(let i=0;i<pots.length;i++){
    const q=add(p,u,.307*(i-(pots.length-1)*.5))
    const tall=pots[i]
    m.pole(q,crown+.096,tall,.125,0x9c5a3d,T.clay,7,.099,false)
    n.pole(q,crown+tall+.031,.084,.119,0xac6b4d,T.clay,7,.123,false)
    n.flat(q,u,crown+tall+.085,.172,.172,0x241919)
  }
}
function aerial(tile,p,u,y,a){
  const d=[u[0]*Math.cos(a)-u[1]*Math.sin(a),u[1]*Math.cos(a)+u[0]*Math.sin(a)]
  const across=[-d[1],d[0]],m=tile.near,c=0x484746
  tile.base.pole(p,y-.194,2.941,.027,c,T.metal,5,.019,false)
  for(const [b,w] of [[1.45,.471],[2.473,.996]]){
    m.beam(at(add(p,d,-w),y+b),at(add(p,d,w),y+b),.02,c,T.metal,4)
    for(let i=-2;i<=2;i++){
      const t=add(p,d,w*i*.442)
      const side=w*(.447-.061*i)
      m.beam(at(add(t,across,-side),y+b-.017),at(add(t,across,side),y+b+.017),.013,0x868780,T.metal,4)
    }
  }
  m.beam(at(p,y+1.297),at(add(p,d,.706),y+.091),.013,c,T.metal,4)
}
// Keep all choices in the roof's own stream. The same household can
// then be surveyed at distance without creating a room or a drawing batch.
export function atticSurvey(f,plan,face,scene,seed){
  const {u,left,right,rise,pyramid,span,inset}=plan
  if(plan.shell||!rise||span<2.91)return
  const r=random(hash(f.id+'/roof joinery',seed))
  const d=atticPlan(plan,face,r)
  const lights=scene==='painter'||scene==='birdwatch'||r()<.449?d:[]
  let chimney,mast
  if(!pyramid&&span-inset*2>2.17){
    const length=span-2*inset,center=middle(left,right)
    const pos=(r()<.5?-1:1)*Math.min(length*.335,length/2-.79)
    const hearth=['bottling','pieDay','meal'].includes(scene)
    if(hearth||r()<.627)chimney=flue(r,add(center,u,pos),f.tags['building:material']==='stone')
    if(scene==='radio'||scene==='lateShow')mast={p:add(center,u,-pos),angle:r(-.42,.42)}
  }
  return {lights,chimney,mast}
}

// Only opt in to lots with their street entrance on wall zero, even
// when the overview omits door points. Match planRoom's salt after
// excluding shops and special buildings with a separate survey.
const houses=['house','detached','semidetached_house']
export function cottageSurvey(f,plan,seed,tenant,types=houses){
  const t=f.tags
  if(tenant||t.shop||t.amenity||t.tourism||!types.includes(t.building))return
  const [a,b]=f.p,size=area(f.p)
  if(dist(a,b)<=2.48||Math.abs(size)<=8||f.wing||f.split||plan.main)return
  const face=normal(unit(sub(b,a)))
  if(size>0){face[0]*=-1;face[1]*=-1}
  const scene=homeStory({id:f.id,salt:hash(f.id+'/layout',seed)})
  return atticSurvey(f,plan,face,scene,seed)
}

export function attic(tile,f,plan,y,face,decor,scene,tex,reserve){
  const survey=atticSurvey(f,plan,face,scene,tile.seed)
  if(!survey)return
  const {u,left,rise,pyramid}=plan,{lights,chimney,mast}=survey
  for(const a of lights){
    reserve?.(add(a.p,a.out,-a.returnAt/2),a.u,a.half*2+.18,a.returnAt+.35)
    const draw=plan.finish?.dormer??light
    draw(tile,a,y,tex,plan.finish?.colour??plan.colour,decor,plan)
  }
  if(chimney){
    reserve?.(chimney.p,u,chimney.w+.138,.675)
    const draw=plan.finish?.stack??stack
    draw(tile,plan,y,chimney)
  }
  if(mast){
    reserve?.(mast.p,u,.36,.36)
    aerial(tile,mast.p,u,y+rise,mast.angle)
  }
  if(pyramid){
    const p=left,z=y+rise
    reserve?.(p,u,.522,.522)
    tile.base.pole(p,z-.21,.362,.261,0x414e4d,T.metal,9,.108)
    tile.near.pole(p,z+.095,.546,.043,0x484135,T.metal,5,.017)
    tile.near.pole(p,z+.426,.138,.053,0xb68d44,T.metal,7,.086)
  }
}
