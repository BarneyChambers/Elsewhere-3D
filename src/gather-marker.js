import {add,dist2,normal,sub,tileAt,unit} from './geo.js'
import {T} from './mesh.js'
import {activePick} from './gather-walk.js'

// A temporary survey stake, attached to the accepted walking leg. Stand
// it just beyond the destination so it stays in view in first person.
// It is neither a plant nor a container and has no physics or save ID.
const markers=new WeakMap()
const offsets=[[1.64,1],[1.42,.78],[1.64,-1.33],[.85,.65],[.35,-.95],[0,0]]
function place(g,plan){
  const {p:path,pick}=plan,s=g.space,end=path.at(-1)
  const forward=unit(sub(end,path.at(-2))),u=normal(forward)
  for(const [ahead,side] of offsets){
    const p=add(add(end,forward,ahead),u,side*pick.shoulder)
    if(tileAt(p)!==pick.square||!s.get(p))continue
    const y=s.ground(p,pick.y)
    if(!Number.isFinite(y)||Math.abs(y-pick.y)>.79||s.room(p,y)||s.water(p,y)||
      s.solid(p,y,.34,1.58)||s.cast(end,pick.y+1.1,p,y+1.08,.032)<.993||
      g.structures.some(b=>dist2(b.p,p)<.86**2&&Math.abs(b.y-y)<1.6))continue
    return {id:'pick/'+pick.square+'/'+pick.id+'/'+pick.amount,type:'wildPatch',
      sample:pick,crop:pick.id,p,y,u}
  }
}

export function gatheringMarker(g){
  const plan=g.routePlan
  if(!activePick(g)||g.dead||g.driving||g.flight||g.trainTrip||g.helm||g.pilot||g.passenger||
    dist2(g.p,plan.p.at(-1))>100**2)return
  const sector=g.space.get(plan.p.at(-1))
  if(!sector)return
  let cached=markers.get(plan)
  if(!cached||cached.heights!==sector.heights||cached.until<g.time||cached.wet!==sector.wetLimit){
    cached={stake:place(g,plan),until:g.time+.35,heights:sector.heights,wet:sector.wetLimit}
    markers.set(plan,cached)
  }
  return cached.stake
}

const oak=0x925631,brass=0xe9b34b,ink=0x173947,white=0xfff0be,red=0xe15323

// A folded, double-sided swallowtail, bright bands on a dark spine and
// one cream tally per unit. All silhouettes survive the coarse terrain.
function pennant(m){
  const cloth=(a,b,c,d,tint)=>{
    m.quad(a,b,c,d,tint)
    m.quad(d,c,b,a,tint)
  }
  const a=[.01,1.41,0],b=[.01,1.086,0],c=[.155,1.064,.052],d=[.155,1.393,.052]
  const e=[.34,1.087,-.006],f=[.34,1.401,-.006],tail=[.49,1.25,.05]
  cloth(a,b,c,d,red)
  cloth(d,c,e,f,white)
  cloth(f,e,tail,[.627,1.357,.069],red)
  const tip=[.627,1.041,.069]
  m.tri(e,tip,tail,red)
  m.tri(tail,tip,e,red)
  m.pole([0,0],-.11,1.59,.031,oak,T.wood,7,.027)
  for(const y of [.09,.26,.43,.95,1.38])m.pole([0,0],y,.079,.034,white,T.enamel,7)
  m.pole([0,0],1.466,.054,.045,brass,T.metal,7,.033)
}

function specimen(m,id){
  if(id==='rush'){
    for(let i=0;i<7;i++){
      const x=(i-3)*.047
      const top=[x*1.08,.958+(i%3)*.038,.144+Math.sin(i)*.04]
      m.beam([x*.28,.721,.155],top,.013,i%2?0x618b34:0x95ac42,T.solid,4,.008)
      m.beam(top,[x*1.21,top[1]+.093,top[2]],.021,0x8e5425,T.solid,5,.016,true)
    }
    m.pole([0,.155],.772,.027,.069,brass,T.wood,6)
  }else if(id==='sand'){
    m.pole([0,.154],.717,.046,.113,0xc87638,T.enamel,10,.131)
    m.pole([0,.154],.761,.026,.135,white,T.enamel,10)
    m.pole([0,.154],.785,.097,.124,0xe3b563,T.gravel,10,.051)
    m.pole([0,.154],.88,.017,.053,0xfad99b,T.gravel,9,.019)
  }else if(id==='clay'){
    for(let i=0;i<3;i++){
      const x=(i-1)*.091,y=.719+i*.027
      m.pole([x,.154],y,.089,.105,i===1?0xa84929:0xc7693b,T.gravel,6,.082)
      m.pole([x,.154],y+.088,.028,.082,0xe89558,T.gravel,6,.048)
    }
  }else{
    const stones=[0xb6c6bf,0x708181,0x8f9082,0xd9ceb2]
    for(let i=0;i<8;i++){
      const p=[.096*(i%4-1.5),.117+.093*Math.floor(i/4)],h=.073+i%3*.021
      m.pole(p,.721,h,.062,stones[(i*3+Math.floor(i/4))%4],T.gravel,5,.031)
    }
  }
}

export function drawGatheringMarker(m,{id,amount}){
  pennant(m)
  // The sample sits in a shallow, braced tray facing the approach.
  m.beam([0,.455,0],[0,.67,.204],.025,oak,T.wood,5)
  m.box([0,.146],.684,.48,.044,.288,oak,T.wood)
  for(const x of [-.229,.229])m.box([x,.146],.715,.023,.065,.285,brass,T.wood)
  m.box([0,.283],.629,.49,.138,.02,ink,T.enamel)
  for(let i=0;i<amount;i++)m.box([(i-(amount-1)*.5)*.091,.298],.65,.046,.094,.011,white,T.enamel)
  specimen(m,id)
}
