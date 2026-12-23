import {at,basis,normal,scale} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1],iron=0x353532
const half=1.194,depth=1.053,edge=1.286

// The searchable object is a closed store. Fit the eaves, lock and
// projecting sills inside its original 2.63 × 2.42 × 2.83 m volume.
function shell(tile,q,u,y,t){
  const m=tile.base,n=tile.near
  const pt=(x,z,h)=>at(q(x,z),y+h)
  const pitch=t.work?[[-1.193,2.638],[1.193,2.279]]:
    [[-1.189,2.223],[-.573,2.381],[0,2.648],[.573,2.381],[1.189,2.223]]
  const lip=t.work?.133:.106,trim=t.work?t.pale:t.trim
  const roof=t.work?t.trim:t.roof,skin=t.work?T.seam:T.greyTile
  m.box(q(0,0),y+.002,2.528,.261,2.243,t.stone,T.ashlar,u)
  for(let i=1;i<pitch.length;i++){
    const [a,h]=pitch[i-1],[b,k]=pitch[i]
    const point=(x,z,d=0)=>pt(x,z,h+(k-h)*(z-a)/(b-a)-d)
    m.quad(point(-edge,a),point(edge,a),point(edge,b),point(-edge,b),roof,skin,1.08,(b-a)/1.86,null,0,(a+1.2)/1.86)
    m.quad(point(-edge,b,lip),point(edge,b,lip),point(edge,a,lip),point(-edge,a,lip),trim,T.wood)
    // Cut both gable infills to this exact soffit, including the change
    // of slope in a pan-tile roof and the tall end of a metal lean-to.
    const l=Math.max(-depth,a),r=Math.min(depth,b)
    for(const side of sides){
      const x=side*half,e=side*edge
      // Use wall-space UVs so brick courses stay level through the
      // pitch break and down the long fall of an estate shed.
      const normal=[u[0]*side,0,u[1]*side],start=m.n
      for(const z of [l,r]){
        const top=point(x,z,lip),across=(z+depth)/2.55
        m.vertex(pt(x,z,.252),normal,across,.252/2.55,t.skin,t.wall)
        m.vertex(top,normal,across,(top[1]-y)/2.55,t.skin,t.wall)
      }
      m.indices.push(start,start+1,start+2,start+2,start+1,start+3)
      m.quad(point(e,a),point(e,b),point(e,b,lip),point(e,a,lip),trim,T.woodwork)
      if(!t.work)n.beam(point(e*.982,a,.012),point(e*.982,b,.012),.043,t.roof,T.clay,5,.043,false)
    }
    for(const side of sides){
      const z=side*depth
      if(z<a||z>b)continue
      const e=side<0?a:b
      m.quad(pt(-half,z,.252),pt(half,z,.252),point(half,z,lip),point(-half,z,lip),t.wall,t.skin,.946,.819)
      m.quad(point(-edge,e),point(edge,e),point(edge,e,lip),point(-edge,e,lip),trim,T.woodwork)
      const column=t.work?t.pale:t.trim
      for(const sign of sides){
        const pos=q(sign*1.155,side*1.035),cap=point(0,side*1.035,lip-.023)[1]
        m.box(pos,y+.244,.153,cap-y-.244,.123,column,t.work?T.precast:T.woodwork,u)
        n.box(pos,y+.262,.171,.216,.159,t.stone,T.dressedStone,u)
      }
    }
  }
  if(!t.work){
    m.beam(pt(-1.279,0,2.662),pt(1.279,0,2.662),.069,t.roof,T.clay,6)
    for(const sign of sides){
      n.beam(pt(sign*1.021,0,2.699),pt(sign*1.265,0,2.776),.043,t.roof,T.clay,5)
      n.box(q(0,sign*1.089),y+2.049,2.447,.088,.13,trim,T.wood,u)
    }
  }else{
    n.panel(q(0,-1.066),u,y+2.187,1.248,.208,t.trim,T.louver,2,1)
    n.panel(q(0,1.066),u,y+1.891,2.338,.174,t.trim,T.enamel)
  }
}

function shutters(tile,q,u,y,t){
  const m=tile.base,n=tile.near,v=normal(u)
  const wood=t.water?0x74452f:0x633e2b,frame=t.work?t.trim:wood
  const accent=t.work?t.pale:t.trim
  for(const s of sides){
    const x=s*1.202,z=t.seed%2?-.094:.147
    m.panel(q(x,z),v,y+.969,1.078,.84,frame,T.woodwork)
    m.panel(q(s*1.212,z),v,y+1.041,.923,.674,0x3d5050,T.frosted)
    if(t.work){
      n.panel(q(s*1.241,z),v,y+1.058,.903,.649,t.trim,T.iron,6,1)
      n.box(q(s*1.227,z),y+1.789,1.267,.082,.157,t.pale,T.slab,v,true)
    }else{
      n.panel(q(s*1.219,z),v,y+1.39,.924,.315,frame,t.water?T.screen:T.fret,3,1)
      for(let i=-1;i<2;i++)n.panel(q(s*1.232,z+i*.23),v,y+1.023,.038,.692,frame,T.wood)
    }
    n.panel(q(s*1.239,z),v,y+1.356,.933,.045,frame,T.woodwork)
    m.box(q(s*1.227,z),y+.923,1.193,.082,.157,accent,T.slab,v,true)
    const outer=s*.719
    m.box(q(outer,-1.1),y+.111,.126,1.89,.142,frame,T.woodwork,u)
    const centre=s*.326
    m.panel(q(centre,-1.132),u,y+.131,.642,1.839,frame,t.work?T.metal:T.woodwork)
    n.panel(q(centre,-1.137),u,y+.212,.517,1.702,scale(frame,.658),T.wood)
    for(const h of [.235,.768])
      n.panel(q(centre,-1.147),u,y+h,.459,h<.3?.456:1.112,frame,t.work?T.enamel:T.woodwork)
    if(t.work){
      n.panel(q(centre,-1.152),u,y+1.352,.392,.356,iron,T.louver)
      for(const k of sides)n.panel(q(centre+k*.16,-1.152),u,y+.332,.028,.849,accent,T.metal)
    }else{
      n.panel(q(centre,-1.153),u,y+1.452,.432,.381,t.trim,T.fret,2,2)
      n.panel(q(centre,-1.154),u,y+.932,.422,.044,t.trim,T.wood)
    }
    for(const h of [.488,1.693])n.panel(q(s*.531,-1.167),u,y+h,.324,.055,iron,T.metal)
  }
  m.panel(q(0,-1.128),u,y+.134,1.324,1.837,iron,T.wood)
  m.box(q(0,-1.127),y+1.969,1.702,.098,.148,frame,T.woodwork,u,true)
  m.box(q(0,-1.116),y+.063,1.557,.084,.166,t.stone,T.slab,u)
  n.box(q(0,-1.166),y+1.029,.373,.077,.041,iron,T.metal,u,true)
  n.box(q(.061,-1.184),y+.953,.096,.112,.043,0xbf944f,T.brass,u,true)
  if(!t.work){
    m.panel(q(0,1.061),u,y+1.425,1.063,.411,frame,T.woodwork)
    m.panel(q(0,1.073),u,y+1.483,.952,.312,iron,T.louver)
    n.panel(q(0,1.086),u,y+1.494,.941,.302,0xb99769,T.screen,4,1)
  }
}

export function toolHouse(tile,p,u,y,t){
  const q=basis(p,u)
  shell(tile,q,u,y,t)
  // On every parcel the search point sits in front of the negative-Z
  // wall. Keep the hasp on that face even when the plot is reversed.
  shutters(tile,q,u,y,t)
}
