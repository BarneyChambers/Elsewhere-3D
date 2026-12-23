import {T} from './surfaces.js'
import {scale} from './geo.js'

const chalk=0xe7dabc,oak=0x604328,iron=0x3e4647,gold=0xe1b151

// A boarded gable, a deep fascia and a folded return over each pair of
// rafters. Follow the original slopes all the way to the lower lean-tos.
function gables(k,t,x,z,d,path){
  const {pt,face,m,n,q,top,u}=k
  for(const s of [-1,1]){
    const edge=z+s*d*.5
    const p=(a,h,r)=>pt(x+a,edge+s*r,h)
    for(let i=1;i<path.length;i++){
      const [a,y]=path[i-1],[b,h]=path[i],width=Math.hypot(b-a,h-y)
      face(p(a,.009,.043),p(b,.009,.043),p(b,h,.043),p(a,y,.043),t.gable,T.boards,(b-a)/2.6,Math.max(y,h)/2.6)
      face(p(a,y-.215,.158),p(b,h-.215,.158),p(b,h,.158),p(a,y,.158),t.edge,T.woodwork,width/2,.18)
      face(p(a,y,0),p(b,h,0),p(b,h,.164),p(a,y,.164),t.roof,T.seam,width/2,.13)
      if(n)n.quad(p(a,y-.181,.166),p(b,h-.181,.166),p(b,h-.121,.166),p(a,y-.121,.166),t.trim,T.woodwork)
    }
    if(t.kind==='gambrel'){
      // Dress the existing hay door behind the crossed braces. Leave the
      // centre of the header free for the projecting beam and pulley.
      const board=(a,b,y,h,c)=>{
        if(m)m.box(q(x+(a+b)/2,edge+s*.094),top+y,b-a,h,.204,c,T.woodwork,u)
        else face(p(a,y,.196),p(b,y,.196),p(b,y+h,.196),p(a,y+h,.196),c,T.woodwork,1,1)
      }
      board(-1.342,1.342,.436,2.18,t.trim)
      board(-1.498,-1.342,.436,2.18,t.edge)
      board(1.342,1.498,.436,2.18,t.edge)
      board(-1.523,1.523,.307,.129,t.edge)
      board(-1.523,1.523,2.616,.159,t.edge)
      if(m)for(const hand of [-1,1])m.box(q(x+.851*hand,edge+s*.124),top+2.775,1.53,.062,.283,iron,T.seam,u)
    }
    if(!m||path.length!==3)continue
    const [a,h]=path[1]
    if(h<1.64)continue
    const width=Math.min(1.067,(path[2][0]-path[0][0])*.13)
    const panel=(lift,w,H,depth,c,skin)=>m.box(q(x+a,edge+s*depth),top+h-lift,w,H,.117,c,skin,u)
    panel(1.384,width+.203,.661,.103,t.edge,T.woodwork)
    panel(1.304,width,.511,.158,iron,T.louver)
    if(!n)continue
    // The painted pendant and braces follow the ridge even when
    // the ventilation shutter sits off centre.
    const apex=p(a,h-.294,.195)
    for(const side of [-1,1]){
      n.beam(apex,p(a+side*(width*.5+.197),h-.784,.195),.054,t.edge,T.woodwork,4)
      n.beam(p(a,h-.466,.182),p(a+side*.379,h-.747,.182),.038,t.trim,T.woodwork,4)
    }
    n.beam(p(a,h-.014,.192),p(a,h-.727,.192),.051,t.edge,T.woodwork,4)
    n.box(q(x+a,edge+s*.231),top+h-1.416,width+.281,.086,.185,t.trim,T.woodwork,u)
  }
}

// The elevator head carries a wheat ear on each end, below the real
// intake louvers and above the main ridge. The drum gallery stays clear.
function elevator(k,t,x,z,W,D,H){
  for(const side of [-1,1]){
    const p=(a,b,r)=>k.pt(x+a,z+side*(D*.5+r),H+b)
    const strip=(a,b,c,d,h,r,ink)=>k.face(p(a,b,r),p(c,d,r),p(c,d+h,r),p(a,b+h,r),ink,T.enamel,1,1)
    strip(-W*.5,-5.117,W*.5,-5.117,3.309,.046,t.trim)
    strip(-W*.5,-5.272,W*.5,-5.272,.155,.046,gold)
    strip(-.072,-4.991,.072,-4.991,2.772,.091,gold)
    for(const s of [-1,1]){
      for(let i=0;i<3;i++){
        const b=-4.78+i*.622
        strip(s*.071,b,s*(.944-i*.115),b+.539,.376,.091,gold)
      }
      if(k.n)for(let i=0;i<2;i++){
        const a=s*(1.34+i*.413)
        k.n.quad(p(a,-4.907,.069),p(a+s*.177,-4.907,.069),p(a+s*.177,-2.019,.069),p(a,-2.019,.069),chalk,T.enamel)
      }
    }
  }
}

export function farmRoof(k,model,t){
  const cover=(x,z,d,path,c,skin,wall,face)=>{
    // Keep the seed house, glazed nursery bay and generating cells intact.
    if(skin===T.curtain||skin===T.photovoltaic)return k.cover(x,z,d,path,c,skin,wall,face)
    k.cover(x,z,d,path,t.roof,T.seam,t.gable,T.boards)
    gables(k,t,x,z,d,path)
  }
  const block=(x,z,h,w,d,H,c,skin)=>{
    if(model.id==='elevator'&&skin===T.siding){
      k.block(x,z,h,w,d,H,0xc4beaa,T.precast)
      elevator(k,t,x,z,w,d,H)
    }else k.block(x,z,h,w,d,H,c,skin)
  }
  const tiers=(x,z,bands)=>k.tiers(x,z,bands.map(b=>b[4]===T.seam?[b[0],b[1],b[2],t.roof,b[4]]:b))
  const drum=(x,z,bands,sides)=>{
    if(model.id==='mill')bands=bands.map(([h,r,c,skin])=>{
      if(skin===T.limewash)return [h,r,scale(t.gable,1.08),T.boards]
      if(skin===T.siding)return [h,r,oak,T.boards]
      if(skin===T.seam)return [h,r,t.roof,skin]
      return [h,r,c,skin]
    })
    k.drum(x,z,bands,sides)
  }
  model.draw({...k,cover,block,tiers,drum})
}
