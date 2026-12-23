import {T} from '../mesh.js'
import {mosqueWall} from './arabian-prayer-fronts.js'
import {at,clamp,TAU,scale} from '../geo.js'

// The medallion is set into the solid triangular gable, never over the
// interactive panes. The quatrefoils and radial tracery are near detail.
function rose(tile,wall,rise,trim){
  if(rise<1.21)return
  const {q,top,len}=wall,x=len*.5,y=top+rise*.39,r=rise*.244
  const centre=d=>at(q(x,d),y)
  const m=tile.base,n=tile.near
  m.beam(centre(.018),centre(.092),r,trim,T.ashlar,16,r,true)
  m.beam(centre(.092),centre(.105),r*.89,0x26374a,T.solid,16,r*.89,true)
  const point=(i,k,z)=>at(q(x+Math.cos(i*TAU/12)*r*k,z),y+Math.sin(i*TAU/12)*r*k)
  for(let i=0;i<12;i++){
    n.tri(point(i,.86,.115),point(i+1,.86,.115),point(i+.5,.18,.115),i%2?0xb5543d:0x407889,T.enamel)
    n.beam(point(i,.08,.139),point(i,.88,.139),r*.029,trim,T.ashlar,4)
    n.beam(point(i,.71,.139),point(i+.5,.58,.139),r*.024,trim,T.ashlar,4)
    n.beam(point(i+1,.71,.139),point(i+.5,.58,.139),r*.024,trim,T.ashlar,4)
  }
  n.beam(centre(.111),centre(.171),r*.209,0xe7bc61,T.brass,12,r*.18,true)
}

// Piers are shallow relief on the same grid as the opening cuts. Keep
// the street path entirely open, including diagonal approaches to a door.
export function worshipWall(tile,f,site,wall){
  if(site.model.mosque)return mosqueWall(tile,f,site,wall)
  const {q,u,flip,y,top,len,cols,front,mid,dw}=wall
  const {trim,wall:stone,roof,id}=site.model,m=tile.base,n=tile.near
  const wood=['pagoda','stave'].includes(id),tone=wood?0x542d22:trim,tex=wood?T.wood:T.ashlar
  const step=len/cols,pitch=id==='folded'?1:2
  for(let i=1;i<cols;i+=pitch){
    const x=i*step
    if(front&&Math.abs(x-mid)<dw*.5+.39)continue
    m.box(q(x,.063),y-.08,.217,top-y-.12,.174,tone,tex,u)
    n.box(q(x,.086),y,.321,.54,.202,scale(tone,.84),tex,u)
    n.box(q(x,.083),top-.56,.398,.239,.242,tone,tex,u)
  }
  m.box(q(len*.5,.06),top-.217,len+.06,.191,.229,tone,tex,u,true)
  if(id==='friday'||id==='square-minaret'){
    m.panel(q(len*.5,.187),u,top-.49,len,.302,trim,T.azulejo,len/.72,.71)
    n.box(q(len*.5,.119),top-.54,len,.064,.204,stone,T.ashlar,u)
  }
  if(len<site.w*.6&&f.tags.building==='church'&&id!=='folded')rose(tile,wall,site.rise,trim)
  if(!front)return
  const w=Math.min(2*Math.min(mid,len-mid)-.06,clamp((f.tags.name?.length||9)*.323,3.85,9.6))
  if(w<1.81)return
  const ink=id==='square-minaret'?trim:roof
  m.box(q(mid,.119),y+2.617,w,.739,.31,ink,T.enamel,u,true)
  if(f.tags.name)tile.label(q(mid,.285),u,y+2.713,w-.19,.518,f.tags.name,ink,flip,{ink:0xfff2d8})
  const depth=wood?1.16:id==='folded'?1.31:.91
  m.box(q(mid,depth*.5),y+3.358,w+.13,.152,depth,tone,tex,u,true)
  for(const sign of [-1,1]){
    const x=mid+sign*(w*.5-.18)
    n.box(q(x,.248),y+2.622,.073,.791,.109,trim,T.brass,u)
    n.beam(at(q(x,.281),y+3.017),at(q(x,depth-.05),y+3.363),.043,tone,tex,4)
  }
  const post=(x,d,h)=>at(q(mid+x,d),y+h)
  // A canopy over the step has no outer columns. The supporting jambs
  // hug the existing frame, keeping the full-width threshold open.
  for(const sign of [-1,1]){
    const dx=sign*(dw*.5+.098)
    m.box(q(mid+dx,.174),y,.169,2.62,.296,tone,tex,u)
    n.box(q(mid+dx,.192),y+2.37,.224,.236,.379,trim,tex,u)
    n.box(q(mid+dx,.192),y,.221,.236,.379,trim,tex,u)
    m.beam(post(dx,.16,2.46),post(sign*(w*.5-.09),.172,2.658),.064,tone,tex,5)
  }
  const width=w+.29
  if(id==='pagoda'||id==='carved-temple'){
    const carved=id==='carved-temple'
    for(let i=0;i<3;i++){
      const ww=width*(1.12-.157*i)
      m.box(q(mid,depth*.5),y+3.5+i*.129,ww,.139,depth*(1.22-.18*i),
        i===1?trim:roof,carved?T.ashlar:T.clay,u,true)
    }
    for(const sign of [-1,1]){
      const x=sign*width*.422
      m.beam(post(x,depth*1.1,3.571),post(x*1.44,depth*1.1,3.88),.105,trim,T.brass,5,.028)
      if(carved)continue
      n.pole(q(mid+x,depth*.718),y+3.14,.224,.016,trim,T.brass)
      n.pole(q(mid+x,depth*.718),y+2.737,.417,.177,0xbc3b27,T.cloth,10,.186)
      n.pole(q(mid+x,depth*.718),y+2.694,.066,.153,trim,T.brass,8)
    }
  }else if(f.tags.building==='mosque'){
    m.box(q(mid,depth*.5),y+3.5,width,.336,depth+.08,trim,T.azulejo,u,true)
    for(let i=0;i<9;i++){
      const x=width*(i-4)/9
      n.box(q(mid+x,depth-.037),y+3.229,width*.058,.128,.19,stone,T.ashlar,u)
      m.box(q(mid+x,depth-.037),y+3.832,width*.053,.118,.144,stone,T.ashlar,u)
    }
  }else if(id==='folded'){
    for(const sign of [-1,1])
      m.beam(post(sign*width*.43,depth,3.396),post(sign*width*.43,.05,3.976),.051,trim,T.metal)
    n.box(q(mid,depth),y+3.389,width,.11,.066,roof,T.seam,u)
  }else{
    const rise=.432,cap=wood?0x43352c:0x606763
    m.tri(post(-width*.5,depth,3.493),post(width*.5,depth,3.493),post(0,depth,3.493+rise),stone,tex)
    for(const s of [-1,1]){
      const dx=s*width*.5
      m.quad(post(dx,0,3.49),post(0,0,3.49+rise),post(0,depth+.069,3.49+rise),post(dx,depth+.069,3.49),cap,T.seam)
      m.beam(post(dx,depth+.063,3.49),post(0,depth+.063,3.49+rise),.074,tone,tex,4)
    }
    n.beam(post(0,depth,3.65),post(0,depth+.11,3.65),.123,trim,T.brass,10,.118,true)
  }
}

// Everything above the glass starts outside the lintel. Nothing is baked
// across an opening that can later be broken or viewed from the room.
export function worshipOpening(tile,site,light){
  if(site.model.mosque)return // Fit both tiers of each arcade together in mosqueWall.
  const {q,u,x,w,base,h,dy}=light,{id,trim,roof}=site.model
  const m=tile.base,n=tile.near,head=base+h+.07,clear=dy-h-.935
  if(clear<.3)return
  const point=(dx,d,y)=>at(q(x+dx,d),head+y)
  const width=w+.19,r=width*.5
  if(['stave','pagoda','carved-temple','bell-gable'].includes(id)){
    const step=id==='carved-temple',wood=id==='pagoda'||id==='stave'
    if(step){
      for(let i=0;i<3;i++)m.box(q(x,.094),head+.131*i,width+.28-.26*i,.136,.29+.04*i,trim,T.ashlar,u)
      n.box(q(x,.209),head+.059,width+.31,.061,.146,roof,T.clay,u)
    }else if(id==='pagoda'){
      m.box(q(x,.191),head+.055,width+.26,.134,.494,roof,T.clay,u,true)
      for(const sign of [-1,1]){
        const end=sign*(r+.067)
        n.beam(point(end*.76,.43,.124),point(end*1.13,.43,.294),.049,trim,T.brass,5,.021)
        n.box(q(x+end*.86,.139),head-.19,.143,.25,.232,0x94342a,T.wood,u)
      }
    }else{
      const peak=clear*.81
      m.tri(point(-r,.078,.017),point(r,.078,.017),point(0,.078,peak),wood?trim:site.model.wall,T.wood)
      for(const sign of [-1,1]){
        const dx=sign*(r+.044)
        m.quad(point(dx,.031,0),point(0,.031,peak),point(0,.29,peak),point(dx,.29,0),roof,T.seam)
        n.beam(point(dx,.293,0),point(-dx*.095,.293,peak*1.088),.049,trim,T.wood,4)
      }
    }
    if(wood)for(const sign of [-1,1])
      n.box(q(x+sign*(r+.016),.101),base-.165,.118,h+.25,.118,0x663624,T.woodwork,u)
    return
  }
  if(id==='folded'){
    const blade=width*.56
    m.box(q(x-blade,.273),base-.12,.147,h+.36,.591,trim,T.precast,u,true)
    m.box(q(x,.273),head+.063,width+.29,.168,.591,trim,T.precast,u,true)
    n.box(q(x,.567),head+.089,width+.26,.088,.037,roof,T.seam,u)
    return
  }
  const moor=id==='square-minaret'||id==='friday',pointed=moor||id==='basilica'
  const glass=moor?0x216456:id==='onion'?0x334e83:0x5d3740
  const shape=(t,radius,z)=>{
    const dx=Math.cos(t)
    const rise=pointed?1-Math.pow(Math.abs(dx),1.48):Math.sin(t)
    return point(dx*r*radius,z,clear*radius*rise)
  }
  const count=pointed?8:10
  for(let i=0;i<count;i++){
    const a=i*Math.PI/count,b=(i+1)*Math.PI/count
    const c=moor&&i%2?site.model.wall:trim
    n.tri(point(0,.064,0),shape(a,.84,.064),shape(b,.84,.064),i%2?glass:scale(glass,1.42),T.enamel)
    n.quad(shape(a,.84,.136),shape(b,.84,.136),shape(b,1.07,.136),shape(a,1.07,.136),c,moor?T.ceramic:T.slab)
    if(i>0&&i%2===0)n.beam(point(0,.091,0),shape(a,.86,.091),.016,0xd2b06c,T.brass,4)
  }
  for(const s of [-1,1]){
    const dx=s*r*.986
    n.box(q(x+dx,.113),base-.132,.121,h+.211,.134,trim,T.ashlar,u)
    n.box(q(x+dx,.117),head-.13,.216,.13,.218,trim,T.slab,u)
  }
}
