import {add,at,bounds,clip,dist,dot,hash,hits,rect,ringsIntersect,scale,street,sub,water,width} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1],bronze=0xb38a52,soffit=0x925e39,slate=0x394446,light=0xffdf9a

// Only the first entrance in a run of three tower plots gets a drive-through
// canopy. Its supports reuse both reserved, solid planters. A missing planter
// or an obstructed span leaves the original planted entrance in place.
export function principalEntrance(g,door){
  if(g.front<4.96||door.tier<=0||door.store)return false
  if(g.courtWalk)return !door.bay&&g.courtWalk.tags.highway==='footway'
  if(!g.access||g.f.tags['elsewhere:district']!=='zh/gardens/point')return false
  const index=/\/lot\d+-(\d+)$/.exec(g.id)
  return !!index&&+index[1]%3===0
}

export function gatehousePlan(tile,g,door){
  if(g.planters.length!==2)return
  const [a,b]=g.planters,{u,out}=g
  const span=dist(a.p,b.p),drive=!!door.bay||g.drive
  if(span<(drive?6.4:3.34)||span>20.6||Math.abs(a.y-b.y)>.38)return
  const center=add(a.p,u,span*.5)
  const q=(x,z)=>add(add(center,u,x),out,z)
  const local=p=>[dot(sub(p,center),u),dot(sub(p,center),out)]
  const half=span*.5
  // Survey the aperture at the walk and the actual shutter, not just at
  // the two posts. The door can be off centre and the walk can be skew.
  const walk=local(g.q(g.aim*(g.front-.972),g.front-.972))[0]
  if(Math.abs(walk)+g.corridor+1.31*Math.abs(g.aim)+.33>half)return
  if(door.bay&&Math.abs(local(g.q(door.bay,g.front-.972))[0])+2.59>half)return
  const rim=half+1.14,deep=1.26
  if(g.courtWalk){
    // A shared approach may turn before the door. Test every segment that
    // crosses the roof, including both sides of this permissive footway.
    const path=g.courtWalk.p.map(local),margin=width(g.courtWalk.tags)*.5+.393
    let near=Infinity,far=-Infinity
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],part=clip(a,b,[-Infinity,-deep,Infinity,deep])
      if(!part)continue
      for(const t of part){
        if(Math.abs(a[0]+t*(b[0]-a[0]))+margin>=half)return
        const z=a[1]+t*(b[1]-a[1])
        near=Math.min(near,z);far=Math.max(far,z)
      }
    }
    if(near>-.99*deep||far<.99*deep)return
  }
  const clear=rect(center,u,2*rim+3.18,2*deep+3.18),box=bounds(clear)
  for(const f of tile.fs){
    const t=f.tags
    if(f.kind==='area'){
      if(!hits(box,f.box)||!(t.building||t.railway||t.aeroway||t['area:highway']||water(t)))continue
      if(ringsIntersect(clear,f.p))return
    }else if(f.kind==='line'&&!t.tunnel&&(street(t)||t.railway||t.waterway||t.aeroway||t.bridge)){
      const r=width(t)*.5+.18
      const own=(door.bay&&f.localDrive&&f.id===g.id+'/garage-drive')||(f===g.access&&g.drive)
      if(own&&t.service==='driveway'&&!t.bridge&&f.p.every(p=>Math.abs(local(p)[0])+r+.33<half))continue
      const band=[-rim-r,-deep-r,rim+r,deep+r]
      for(let i=1;i<f.p.length;i++)if(clip(local(f.p[i-1]),local(f.p[i]),band))return
    }else if(f.kind==='point'&&(t.natural==='tree'||t.highway==='street_lamp')){
      const [x,z]=local(f.p[0])
      if(Math.abs(x)<rim+1.12&&Math.abs(z)<deep+1.12)return
    }
  }
  let level=Math.max(a.y,b.y)
  const count=Math.ceil(rim*2)
  for(let i=0;i<=count;i++)for(const z of [-deep,0,deep]){
    const h=tile.h(q(rim*(2*i/count-1),z))
    if(Math.abs(h-a.y)>.52)return
    level=Math.max(level,h)
  }
  const base=level+(drive?4.56:3.03)
  for(const s of tile.solids){
    if(s.y+s.h<base-.18||s.y>base+1.69)continue
    const d=s.r+(s.tree?1.68:.12)
    if(clip(local(s.a),local(s.b),[-rim-d,-deep-d,rim+d,deep+d]))return
  }
  const block=hash(g.id.split('/lot')[0],tile.seed)
  return {q,u,span,half,walk,base,drive,piers:[a,b],hipped:!!g.courtWalk||(block&4)===0}
}

function columns(tile,plan,finish){
  const {q,u,base,piers,half,hipped,drive}=plan
  const {stone,trim}=finish,m=tile.base,n=tile.near
  for(const [i,s] of sides.entries()){
    const {p,y}=piers[i],x=s*half
    m.box(p,y-.13,.587,.566,.564,slate,T.dressedStone,u)
    m.box(p,y+.432,.492,base-y-.388,.503,stone,T.wallTile,u)
    m.box(p,y+.389,.563,.095,.587,trim,T.slab,u)
    // A steel shoe spreads the beam load over the pier. The two diagonal
    // struts return towards the span, away from the neighbouring plot.
    const rise=drive?.756:.523,reach=drive?1.748:.936
    const end=hipped?soffit:trim
    m.box(p,base-rise-.074,.566,.131,.552,end,T.metal,u)
    m.box(q(x-s*.092,0),base-.431,.963,.188,.685,trim,T.dressedStone,u,true)
    m.box(q(x-s*.164,0),base-.254,1.414,.157,.862,end,T.wood,u,true)
    m.box(q(x-s*.319,0),base-.119,1.959,.133,1.088,slate,T.metal,u,true)
    for(const side of sides){
      m.panel(q(x,.257*side),u,y+.56,.277,base-y-.912,slate,T.metal)
      n.panel(q(x,.264*side),u,y+.662,.226,base-y-1.124,bronze,T.fret,1,8)
      n.panel(q(x+s*.183,.261*side),u,y+.593,.022,base-y-1.023,bronze,T.brass)
      const knee=at(q(x-s*.214,side*.182),base-rise)
      m.beam(knee,at(q(x-s*reach,side*.182),base+.018),.107,end,T.metal,4,.081)
      n.panel(q(x-s*.164,side*.439),u,base-.204,1.269,.049,bronze,T.brass)
      n.box(q(x,side*.548),base-.128,.512,.154,.216,end,T.wood,u,true)
    }
    n.box(p,y+.478,.539,.037,.546,bronze,T.brass,u)
  }
}

// A low hip turns at the four corners. The inflected eave is one continuous
// run across the driveway, with a short return underneath each raised tip.
function foldedRoof(tile,{q,u,span,half,base},roof){
  const m=tile.base,n=tile.near
  const top=base+.522,w=half+.989,d=1.121,end=Math.min(1.37,half*.45)
  const point=(x,z,h)=>at(q(x,z),top+h)
  for(const side of sides){
    let last
    for(const [x,inset,lift] of [[-w,end,.245],[-w+end*.54,end*.62,.061],[-w+2*end,0,0],
      [w-2*end,0,0],[w-end*.54,-end*.62,.061],[w,-end,.245]]){
      const row=[point(x+inset,0,.527),point(x+inset*.48,d*.51*side,.236+lift*.47),
        point(x,d*side,lift+.083),point(x,d*side,lift-.028),point(x+inset*.47,0,.118)]
      if(last){
        const length=x-last.x
        for(let j=0;j<4;j++)m.quad(last.row[j],row[j],row[j+1],last.row[j+1],
          j===3?soffit:j===2?slate:roof,j===3?T.wood:j===2?T.metal:T.greyTile,length/2.38,j===3?.61:.31,null,(last.x+w)/2.38)
      }
      if(lift>.24){
        const tip=point(x,0,lift+.083),lip=point(x,0,lift-.028)
        m.quad(row[0],row[1],row[2],tip,roof,T.greyTile,.49,.32)
        m.quad(row[2],row[3],lip,tip,slate,T.metal)
        m.tri(row[4],row[3],lip,soffit,T.wood)
        n.beam(row[0],row[1],.075,slate,T.greyTile,5,.062)
        n.beam(row[1],row[2],.062,slate,T.greyTile,5,.057,true)
      }
      last={x,row}
    }
  }
  m.box(q(0,0),top+.482,span+2*(.989-end)+.278,.156,.218,slate,T.greyTile,u,true)
}

// At newer estates a raised frame marks the pedestrian end of a long,
// flat stone roof. Both variants keep the drive open at full height.
function lanternRoof(tile,{q,u,walk,span,half,base},finish){
  const m=tile.base,n=tile.near
  const x=Math.sign(walk)*Math.max(0,half-2.27),y=base+.51
  m.box(q(0,0),y,span+1.775,.183,2.25,finish.stone,T.dressedStone,u,true)
  m.box(q(0,0),y+.182,span+1.925,.088,2.38,slate,T.metal,u)
  m.box(q(x,0),y+.613,4.783,.209,1.807,finish.stone,T.slab,u,true)
  m.box(q(x,0),y+.818,4.919,.085,1.932,slate,T.metal,u)
  for(const side of sides){
    m.panel(q(x,side*.756),u,y+.251,4.422,.372,bronze,T.screen,11,1)
    m.box(q(x+side*2.198,0),y+.26,.126,.375,1.573,finish.trim,T.metal,u)
    n.panel(q(x,side*.915),u,y+.655,4.39,.034,bronze,T.brass)
  }
}

export function estateGate(tile,g,door,finish){
  const plan=gatehousePlan(tile,g,door)
  if(!plan)return false
  const {base,q,u,span,hipped}=plan
  const m=tile.base,n=tile.near
  columns(tile,plan,finish)
  m.box(q(0,0),base,span+.97,.176,1.323,soffit,T.wood,u,true)
  m.box(q(0,0),base+.174,span+.343,.373,.782,slate,T.metal,u)
  m.box(q(0,0),base+.465,span+1.278,.116,1.797,finish.trim,T.metal,u,true)
  for(const side of sides){
    const c=hipped?bronze:finish.stone
    m.panel(q(0,side*.412),u,base+.209,span+.231,.227,c,T.fret,Math.round(span/.342),1)
    n.panel(q(0,side*.667),u,base+.102,span+.812,.031,bronze,T.brass)
    n.flat(q(0,side*.525),u,base-.016,span-2.62,.116,light,T.tube)
  }
  const steps=Math.round(span/.648)
  for(let i=0;i<=steps;i++){
    const x=span*(i/steps-.5)
    n.box(q(x,0),base+.268,.085,.213,1.556,scale(soffit,.79),T.wood,u,true)
  }
  if(hipped)foldedRoof(tile,plan,finish.trim)
  else lanternRoof(tile,plan,finish)
  return true
}
