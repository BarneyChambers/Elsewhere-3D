import {at,basis,clamp,mix,normal,roll,scale} from './geo.js'
import {T} from './surfaces.js'
import {hasBrow,joinRows,pitches,ridgeSet,tileSlope} from './shire-roof-form.js'

const iron=0x383936,oak=0x534439

// Follow the actual plaster/stone silhouette under the lifted thatch.
// UV height is vertical here, so the courses continue horizontally behind
// the window even on the steep part of an eyebrow.
function heads(m,f,xs,h,side,y,style){
  const q=basis(f.p,f.u),[a,b]=normal(f.u),n=[a*side,0,b*side]
  const low=[],high=[],brow=hasBrow(f,side)
  const unit=style.tex===T.limestone?1:1/2.55
  for(const [x,lift,sag] of xs){
    const z=h+sag+(brow?lift:0),p=q(x,side*f.d),s=(x+f.w)*unit
    low.push(m.vertex(at(p,y),n,s,0,style.tex,style.c))
    high.push(m.vertex(at(p,y+z),n,s,z*unit,style.tex,style.c))
  }
  joinRows(low,high,side,m.indices)
}

function gable(m,f,bands,end,side,y,style){
  const q=basis(f.p,f.u),n=[end*f.u[0],0,end*f.u[1]]
  const low=[],high=[],unit=style.tex===T.limestone?1:1/2.55
  for(const [z,h] of bands){
    if(z>f.d)continue
    const p=q(end*f.w,z*side),s=(f.d+z*side)*unit
    low.push(m.vertex(at(p,y),n,s,0,style.tex,style.c))
    high.push(m.vertex(at(p,y+h),n,s,h*unit,style.tex,style.c))
  }
  joinRows(low,high,end*side,m.indices)
}

// Dress the cut reed ends into a rounded, dark underside. Every point
// receives the same lift as the corresponding course of the upper coat.
function eave(tile,shire,xs,side,y){
  const {base:m,near:n}=tile
  const {form:f,colour}=shire,q=basis(f.p,f.u),v=normal(f.u)
  const brow=hasBrow(f,side)
  const edge=[[.223,.068,.49,.957],[.239,.003,.025,.91],[.223,-.062,-.362,.877],
    [.17,-.133,-.728,.804],[.097,-.163,-.974,.628],[0,-.127,-.94,.516]]
  const raised=([,lift,sag])=>sag+(brow?lift:0)
  const slopes=xs.map((_,j)=>{
    const a=xs[Math.max(0,j-1)],b=xs[Math.min(j+1,xs.length-1)]
    return (raised(b)-raised(a))/(b[0]-a[0])
  })
  let last
  for(const [i,[z,h,k,shade]] of edge.entries()){
    const radius=side*Math.sqrt(1-k*k)
    const c=scale(colour,shade)
    // Bend the underside normal with the soffit at each eyebrow. A
    // constant outward normal makes every lifted section look flat.
    const row=xs.map((a,j)=>{
      const tilt=-slopes[j]*k,r=1/Math.hypot(tilt,1)
      const facing=[(v[0]*radius+f.u[0]*tilt)*r,k*r,(v[1]*radius+f.u[1]*tilt)*r]
      return m.vertex(at(q(a[0],side*(f.d+z)),y+h+raised(a)),facing,a[0]+f.w,-.081*i,T.thatch,c)
    })
    if(last)joinRows(last,row,-side,m.indices)
    last=row
  }
  for(const sign of pitches){
    const a=(z,h)=>at(q(sign*f.w,side*(f.d+z)),y+h)
    for(let i=1;i<edge.length;i++)m.tri(a(0,.283),a(...edge[i-1]),a(...edge[i]),scale(colour,.68),T.thatch,.23,.23)
  }
  // Split a few handfuls out of the worn lower edge. Bury their
  // roots in the coat instead of overlaying a row of flat, dark tabs.
  const seed=shire.seed+side
  let salt=0
  for(let i=1;i<xs.length;i++){
    const [a,h,H]=xs[i-1],[b,k,K]=xs[i]
    const pieces=clamp(Math.round((b-a)/.142),1,26)
    const tip=(t,drop)=>{
      const x=mix(a,b,t),lift=mix(H,K,t)+(brow?mix(h,k,t):0)
      return at(q(x,side*(f.d+.218-.068*drop)),y+lift-.054-.112*drop)
    }
    for(let j=0;j<pieces;j++){
      const start=(j+.04)/pieces,end=(j+.965)/pieces
      const drop=.741+.349*roll(seed,salt++)
      n.quad(tip(start,0),tip(end,0),tip(end-.117/pieces,drop),tip(start+.061/pieces,drop+.067),
        scale(colour,.668+.205*roll(seed,salt++)),T.thatch,(end-start)*(b-a),-.113,null,f.w+mix(a,b,start),-.145)
    }
  }
}

// A rolled verge, turned down at the gable. Close the cut at the eave
// rather than carrying a large bargeboard over the front wall.
function reedVerge(m,shire,bands,end,side,y){
  const {form:f,colour}=shire,q=basis(f.p,f.u)
  const section=[[0,0,.986],[.091,-.058,.898],[.124,-.176,.795],[.078,-.264,.676],[0,-.303,.534]]
  // The combed gable kicks out slightly just under the bound tip.
  const cut=(z,h,[x,a])=>at(q(end*(f.w+x*(1+.29*Math.max(0,1-z/.53))),side*z),y+h+a)
  for(let i=1;i<section.length;i++){
    const a=section[i-1],b=section[i],c=scale(colour,b[2])
    for(let j=1;j<bands.length;j++){
      const [z,h]=bands[j-1],[r,t]=bands[j]
      if(z>f.d)continue
      const length=Math.hypot(t-h,z-r)
      m.quad(cut(z,h,a),cut(z,h,b),cut(r,t,b),cut(r,t,a),c,T.thatch,.108,length,null,(i-1)*.108,f.d-z)
    }
    if(i>1)m.tri(cut(f.d,.283,section[0]),cut(f.d,.283,a),cut(f.d,.283,b),c,T.thatch,.13,.2)
  }
}

function tileVerge(tile,shire,end,side,y,style){
  const {form:f,coped}=shire,{base:m,near:n}=tile
  const q=basis(f.p,f.u),{slope,lip,edge}=tileSlope(f)
  const outer=coped?.074:.059,inner=coped?-.169:-.031
  const limit=f.row==='side'?f.d-.025:f.d+(coped?.112:.147)
  const thick=coped?.268:.157
  const skin=coped?T.slab:T.wood,c=coped?scale(style.trim,.92):oak
  const p=(x,z,k=0)=>at(q(end*(f.w+x),side*z),y+lip+slope*(edge-z)+(coped?.111:.022)+k)
  const a=p(outer,limit),b=p(outer,0),h=p(inner,limit),j=p(inner,0)
  const r=p(outer,limit,-thick),s=p(outer,0,-thick),t=p(inner,limit,-thick),u=p(inner,0,-thick)
  m.quad(a,b,j,h,c,skin,limit,.19)
  m.quad(r,s,b,a,c,skin,limit,thick)
  m.quad(t,h,j,u,c,skin,thick,limit)
  m.quad(h,a,r,t,c,skin,.24,thick)
  n.quad(s,r,t,u,scale(c,.58),skin,limit,.19)
  if(!coped)return
  // A projecting kneeler takes the foot of the sloping coping.
  m.box(q(end*(f.w-.063),side*(limit-.22)),y-.194,.303,.318,.439,c,T.slab,f.u,true)
  const count=clamp(Math.round(limit*Math.hypot(1,slope)/.748),2,16)
  for(let i=1;i<count;i++){
    const z=i*limit/count,x=outer+.006
    n.quad(p(x,z,-thick),p(x,z+.015,-thick),p(x,z+.015),p(x,z),scale(c,.68),T.slab,.019,thick)
    n.quad(p(x,z,.006),p(x,z+.015,.006),p(inner,z+.015,.006),p(inner,z,.006),scale(c,.72),T.slab,.019,.23)
  }
}

function gutter(tile,shire,y,side){
  const f=shire.form
  const length=f.w+(f.row?-.018:.046)
  const cuts=side===f.face&&f.eaveCuts
  if(!cuts)return gutterRun(tile,shire,y,side,-length,length)
  let start=-length
  for(let i=0;i<cuts.length;i+=2){
    gutterRun(tile,shire,y,side,start,cuts[i])
    start=cuts[i+1]
  }
  gutterRun(tile,shire,y,side,start,length)
}

function gutterRun(tile,shire,y,side,start,end){
  const {form:f,seed,colour}=shire
  const {base:m,near:n}=tile,q=basis(f.p,f.u)
  // The necks of the downpipes meet the centre at +217 mm.
  const length=end-start
  const atEdge=(x,z,h)=>at(q(x,side*(f.d+z)),y+h)
  const run=(a,b,c,tex)=>m.quad(atEdge(start,...a),atEdge(end,...a),
    atEdge(end,...b),atEdge(start,...b),c,tex,length,.123)
  run([.157,.014],[.157,-.091],oak,T.wood)
  run([.157,-.091],[0,-.056],scale(oak,.61),T.wood)
  // A hand-cut slate has a projecting, uneven drip edge. Match the
  // limestone course's U grid, clipping each end against the gables.
  const pitch=f.cover==='stone'?.37:f.cover==='slate'?.314:.211
  for(let i=Math.max(0,Math.floor((start+f.w)/pitch));i*pitch<Math.min(f.w,end)+f.w;i++){
    const a=Math.max(start,i*pitch-f.w)+.004,b=Math.min(f.w,end,(i+1)*pitch-f.w)-.003
    if(b-a<.035)continue
    const cut=.166+.019*roll(seed+side,i)
    const bottom=-.038+.019*roll(seed,i+648)
    const c=scale(colour,.837+.206*roll(seed,i+361))
    n.quad(atEdge(a,.157,.014),atEdge(b,.157,.014),atEdge(b,cut,.006),
      atEdge(a,cut-.003,.006),c,T.slab,b-a,.025)
    n.quad(atEdge(a,cut-.003,.006),atEdge(b,cut,.006),atEdge(b,cut,bottom),
      atEdge(a,cut-.002,bottom-.008),scale(c,.83),T.slab,b-a,.045)
  }
  const profile=[[.154,-.068],[.157,-.137],[.188,-.178],[.24,-.178],[.278,-.139],[.281,-.068]]
  for(let i=1;i<profile.length;i++)run(profile[i-1],profile[i],iron,T.metal)
  for(const x of [start,end]){
    const a=k=>atEdge(x,...profile[k])
    for(let i=2;i<profile.length;i++)n.tri(a(0),a(i-1),a(i),iron,T.metal,.13,.093)
  }
  const count=clamp(Math.round(length/1.24),1,26)
  for(let j=0;j<count;j++){
    const x=start+(j+.5)/count*length
    n.quad(atEdge(x-.021,.284,-.092),atEdge(x+.021,.284,-.092),
      atEdge(x+.021,.269,-.168),atEdge(x-.021,.269,-.168),0x484842,T.metal)
    n.quad(atEdge(x-.021,.269,-.168),atEdge(x+.021,.269,-.168),
      atEdge(x+.021,0,-.193),atEdge(x-.021,0,-.193),iron,T.metal)
  }
}

// A block ridge is a second coat of shorter straw. The top edge is
// housed in the roll. Below it a deep cut casts a shadow on the longer
// reed. Work in the same section as the deck so it never floats free.
function bindRidge(tile,shire,{xs,bands},side,y){
  const {form:f,colour,flues}=shire,{base:m,near:n}=tile
  const q=basis(f.p,f.u),v=normal(f.u)
  const [z0,h0]=bands.at(-4),[z1,h1]=bands.at(-3)
  const fall=(h1-h0)/(z0-z1)-.213,run=Math.hypot(1,fall)
  const face=[v[0]*side*fall/run,1/run,v[1]*side*fall/run],edge=[v[0]*side,0,v[1]*side]
  const point=(x,z,k=0)=>at(q(x,side*z),y+ridgeSet(xs,x)+h1-fall*(z-z1)+k)
  const style=f.reed&3
  const count=clamp(Math.round(2*f.w/(style===1?.689:.823)),5,32)
  const step=2*f.w/count,divisions=style===0?1:style===1?2:4
  const knots=xs.map(([x])=>x)
  for(let i=1;i<count*divisions;i++){
    const x=i*step/divisions-f.w
    if(!xs.some(a=>Math.abs(a[0]-x)<.006))knots.push(x)
  }
  knots.sort((a,b)=>a-b)
  const root=[],coat=[],lip=[],heel=[]
  const reed=scale(colour,1.165),straw=scale(colour,1.047)
  const cut=scale(colour,.748),shadow=scale(colour,.471)
  for(const x of knots){
    const u=x+f.w,t=Math.abs(u/step-Math.round(u/step))*2
    // Straight, pointed, scalloped, or alternating long and short waves.
    const lobe=style===0?.392:style===1?.345+.161*t:style===2?.348+.132*t*(2-t):
      .349+(Math.floor(u/step)%2?.166:.109)*t*t*(3-2*t)
    const z=lobe-.042*Math.max(0,1-(f.w-Math.abs(x))/.321)
    const p=point(x,z),b=point(x,z,-.213*(z-z1)-.012)
    const distance=1.57-(z-z1)*run
    root.push(m.vertex(point(x,z1),face,u,1.57,T.thatch,reed))
    coat.push(m.vertex(p,face,u,distance,T.thatch,straw))
    lip.push(m.vertex(p,edge,u,distance,T.thatch,cut))
    heel.push(m.vertex(b,edge,u,distance-.066,T.thatch,shadow))
    if(Math.abs(x)===f.w)m.tri(point(x,z1),p,b,cut,T.thatch,.275,.065)
  }
  joinRows(coat,root,side,m.indices)
  joinRows(heel,lip,side,m.indices)

  // Old flush cuts keep one plain ligger. On decorative ridges the
  // split hazel spars cross under it, clear of the lead at each stack.
  const hazel=scale(colour,.743),band=scale(colour,.674)
  for(let i=0;i<count;i++){
    const a=i*step-f.w,b=(i+1)*step-f.w
    if(flues.some(s=>Math.abs(s.x-(a+b)/2)<(step+(s.cross?s.depth:s.width))*.5+.064))continue
    const spar=(l,r,z,k,d,c)=>n.quad(point(l,z,d),point(r,k,d),point(r,k+.021,d),
      point(l,z+.021,d),c,T.wood,step,.029,face)
    if(style){
      spar(a,b,.171,.281,.011,hazel)
      spar(b,a,.171,.281,.018,hazel)
    }
    spar(a,b,.266,.266,.026,band)
  }
}

function ridgeJoints(n,shire,bands,side,y){
  const {form:f,colour}=shire,q=basis(f.p,f.u)
  const count=clamp(Math.round(2*f.w/(shire.coped?.64:.408)),4,51)
  const cap=bands.slice(-3)
  const p=(x,[z,h])=>at(q(x,side*z),y+h+.012)
  for(let i=1;i<count;i++){
    const x=f.w*(2*i/count-1)
    for(let j=1;j<cap.length;j++){
      const a=cap[j-1],b=cap[j]
      n.quad(p(x,a),p(x+.024,a),p(x+.024,b),p(x,b),scale(colour,.765),T.slab,.024,.116)
    }
  }
}

export function roofEdges(tile,shire,{xs,bands},y,style){
  const {form:f}=shire,thatch=f.cover==='thatch'
  for(const side of pitches){
    heads(tile.base,f,xs,bands[f.row==='side'?0:1][1],side,y,style)
    if(f.row!=='side'){
      if(thatch)eave(tile,shire,xs,side,y)
      else gutter(tile,shire,y,side)
    }
    for(const end of pitches){
      gable(tile.base,f,bands,end,side,y,style)
      if(f.row==='end')continue
      if(thatch)reedVerge(tile.base,shire,bands,end,side,y)
      else tileVerge(tile,shire,end,side,y,style)
    }
    if(thatch)bindRidge(tile,shire,{xs,bands},side,y)
    else ridgeJoints(tile.near,shire,bands,side,y)
  }
}
