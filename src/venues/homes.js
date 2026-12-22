import {T} from '../mesh.js'
import {at} from '../geo.js'

const bark=0x5d3929,oak=0x945d33,cream=0xe9debe,slate=0x50575a,white=0xefe4cf
const brick=0x965640,stone=0xb8a589,brass=0xd2a454,teal=0x287572,green=0x325842

// Each design follows the surveyed material, number of storeys and roof
// type. The long ridge of the gabled houses runs perpendicular to the
// street-facing wall. Reuse that ridge and its existing walking surface.
export const homes=[
  ['chalet','Timber chalet',chalet,'wood','timber',T.wood,bark,oak,slate],
  ['cottage','Stone cottage',cottage,'stone','cottage',T.ashlar,cream,stone,slate],
  ['villa','Roof garden villa',villa,'plaster','villa',T.limewash,teal,white,0xc69f75],
  ['townhouse','Stepped brick townhouse',townhouse,'brick','terrace',T.brick,cream,brick,slate]
].map(([id,title,draw,finish,join,material,trim,wall,roof])=>({id,title,draw,finish,join,material,trim,wall,roof,home:true}))

export function homeModel(t,{w,d},code){
  if(w<7.61||d<7.61||w>23||d>25||(code>>>8)%3===0)return
  const floors=+t['building:levels'],shape=t['roof:shape'],material=t['building:material']
  if(!(floors>0&&floors<=4))return
  if(material==='stone'&&floors<=2&&['hipped','half-hipped'].includes(shape))return homes[1]
  if(material==='plaster'&&shape==='flat'&&floors<=3)return homes[2]
  if(shape!=='gabled'||d<w)return
  if(material==='wood'&&floors<=2)return homes[0]
  if(material==='brick'&&floors>=2)return homes[3]
}

function chalet({w,d,rise:h,footprint,section,block,m,n,pt}){
  // An extended, cut timber verge and crossed wind braces protect the
  // exposed gable. The eave sits above the existing bedroom windows.
  const a=w*.498,z=d*.473
  for(const s of [-1,1]){
    const Z=s*z
    for(const side of [-1,1]){
      const l=side===-1?.041:h+.067,r=side===1?.041:h+.067
      section(side*a*.5,Z,d*.049,[[-a*.5,l],[a*.5,r],[a*.5,r+.214],[-a*.5,l+.214]],bark,T.wood)
    }
    footprint(0,Z,a*2,d*.049)
    if(!m)continue
    const e=s*(d*.5+.066)
    for(const i of [-1,1]){
      m.beam(pt(0,e,h+.17),pt(a*i,e,.131),.121,oak,T.wood,4)
      m.beam(pt(.32*w*i,e,.054),pt(.096*w*i,e,h*.726),.096,bark,T.wood,4)
      n.beam(pt(.204*w*i,e,.083),pt(0,e,h*.364),.072,cream,T.woodwork,5)
      for(let j=1;j<=7;j++){
        const x=i*(a*j/8)
        const y=(h+.106)*(1-j/8)
        n.beam(pt(x,e,y),pt(x,e,y+.282),.066,cream,T.woodwork,4)
      }
    }
    m.beam(pt(0,e,h*.549),pt(0,e,h+.811),.091,oak,T.wood,4)
    n.beam(pt(-.251,e,h+.641),pt(.251,e,h+.641),.066,cream,T.woodwork,4)
  }
  const x=w*.183
  footprint(x,0,1.028,.964)
  block(x,0,0,.82,.726,h+1.196,stone,T.ashlar)
  block(x,0,h+1.096,1.021,.951,.17,bark,T.wood)
  block(x,0,h+1.266,.617,.574,.391,slate,T.louver)
  block(x,0,h+1.655,1.024,.953,.134,slate,T.seam)
}

function cottage({w,d,rise:h,inset,footprint,block,drum,m,n,pt}){
  // Three small chimney pots rise from a stack at each end of the hip.
  const across=w>d
  for(const s of [-1,1]){
    const x=across?s*w*.311:0,z=across?0:s*d*.311
    const a=across?.827:1.658,b=across?1.658:.827
    footprint(x,z,a+.266,b+.266)
    block(x,z,0,a,b,h+1.188,stone,T.ashlar)
    for(const H of [h+.753,h+1.148])block(x,z,H,a+.251,b+.251,.149,cream,T.quoin)
    for(const i of [-1,0,1]){
      const X=across?x:x+i*.483,Z=across?z+i*.483:z
      drum(X,Z,[[h+1.296,.184],[h+1.796,.14,brick,T.clay],[h+1.854,.189,brick,T.clay],
        [h+1.919,.181,slate,T.metal]],8)
    }
    if(!m)continue
    for(const t of [-1,1]){
      const a=across?w:d,b=across?d:w
      const p=(u,v,H)=>across?pt(u,v,H):pt(v,u,H)
      const A=p(s*a*.5,t*b*.5,.026),B=p(s*(a*.5-inset),0,h+.043)
      // Follow the hip exactly at both steep and shallow setbacks.
      if(t===1)n.beam(A,p(s*a*.5,-b*.5,.026),.122,stone,T.ashlar,6)
      m.beam(A,B,.101,slate,T.stone,6)
    }
  }
}

function villa({w,d,footprint,block,tiers,drum,m,n,pt,top,q}){
  const x=-w*.221,z=-d*.22,a=w*.423,b=d*.412
  footprint(x,z,a+.224,b+.209)
  block(x,z,0,a,b,2.737,white,T.limewash)
  block(x,z,2.719,a+.201,b+.206,.206,teal,T.azulejo)
  tiers(x,z,[[2.925,a,b],[3.535,a*.69,b*.69,brick,T.clay],[3.729,a*.666,b*.672,brick,T.clay]])
  // Deep, vine-covered pergola opposite the tiled stair head.
  const X=w*.22,Z=d*.222
  footprint(X,Z,a+.16,b+.159)
  for(const s of [-1,1]){
    block(X+s*a*.437,Z,2.637,.144,b,.172,bark,T.woodwork)
    for(const t of [-1,1]){
      const i=X+s*a*.439,j=Z+t*b*.452
      drum(i,j,[[0,.203],[.281,.207,stone,T.ashlar],[.379,.138,white,T.limewash],
        [2.434,.137,white,T.limewash],[2.679,.213,stone,T.ashlar]],8)
    }
    const px=s*w*.329,pz=-s*d*.333
    footprint(px,pz,1.267,1.279)
    drum(px,pz,[[0,.429],[.613,.548,brick,T.clay],[.744,.566,teal,T.azulejo],
      [1.172,.496,green,T.hedge],[2.282,.563,green,T.hedge],[2.703,.103,green,T.hedge]],9)
  }
  for(let j=0;j<=7;j++)block(X,Z+b*(j/7-.5),2.819,a,.096,.127,oak,T.wood)
  if(!m)return
  for(const side of [-1,1]){
    const z=Z+b*.311*side
    m.beam(pt(X-a*.482,z,2.923),pt(X+a*.482,z,2.923),.154,green,T.hedge,7)
    for(let j=-3;j<=3;j++)n.pole(q(X+j*a*.142,z),top+2.784,.301,.143,j%2?green:0x699348,T.leaf,7)
  }
}

function townhouse({w,d,rise,footprint,block,n,pt}){
  const steps=5
  for(const s of [-1,1]){
    const z=s*(d*.5-.227)
    footprint(0,z,w,.454)
    for(let i=0;i<steps;i++){
      const width=w*(1-i/steps)-.074
      const y=rise*i/steps,h=rise/steps+.413
      block(0,z,y,width,.348,h,brick,T.brick)
      block(0,z,y+h,width+.062,.447,.127,cream,T.ashlar)
      if(!n)continue
      for(const t of [-1,1]){
        const x=t*(width*.5-w*.046),Z=z+.192*s
        n.beam(pt(x,Z,y+h*.442),pt(x,Z,y+h*.886),.062,cream,T.quoin,4)
      }
    }
    block(0,z,rise+.442,.449,.439,.487,cream,T.ashlar)
    block(0,z,rise+.912,.336,.35,.17,brass,T.brass)
  }
  for(const side of [-1,1]){
    const x=w*.23*side
    footprint(x,0,.784,.916)
    block(x,0,0,.642,.78,rise+1.732,brick,T.brick)
    block(x,0,rise+1.581,.779,.906,.203,cream,T.ashlar)
  }
}

export function homeFront(tile,model,wall){
  const {q,u,len,top,y,mid,front,dw,dy,cols}=wall,m=tile.base,n=tile.near
  const {id,trim}=model
  const box=(x,z,h,w,d,H,c,t=T.woodwork)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const pt=(x,z,h)=>at(q(x,z),y+h)
  const beam=(x,z,h,X,Z,H,r,c,t=T.wood)=>n.beam(pt(x,z,h),pt(X,Z,H),r,c,t,5)
  const height=top-y
  if(id==='chalet'){
    for(let i=0;i<=cols*2;i++){
      const x=Math.max(.124,Math.min(len-.124,len*i/(cols*2)))
      box(x,.197,height-.481,.157,.581,.359,oak,T.wood)
      beam(x,.481,height-.341,x,.07,height-.813,.061,bark)
    }
  }else if(id==='villa'){
    box(len*.5,.122,height-.346,len+.185,.379,.349,teal,T.azulejo)
    box(len*.5,.093,height-.117,len+.21,.412,.193,white,T.ashlar)
    for(let i=0;i<cols;i++){
      const x=len*(i+.5)/cols
      box(x,.162,height-.56,.341,.391,.288,teal,T.azulejo)
    }
  }else if(id==='townhouse'){
    for(let i=1;i*dy<height;i++)for(const h of [-.242,.112])
      box(len*.5,.142,i*dy+h,len+.056,.296,.069,cream,T.quoin)
  }
  if(!front)return
  const a=Math.min(mid-.077,len-mid-.077,id==='chalet'?2.269:1.79)
  if(a<1.02)return
  const depth=id==='chalet'?1.619:id==='villa'?1.43:1.016
  if(id==='chalet'||id==='cottage'){
    const h=id==='chalet'?1.067:.652,c=id==='chalet'?bark:slate
    for(const sign of [-1,1]){
      const x=mid+a*sign
      m.tri(pt(x,depth,2.557),pt(mid,depth,2.551),pt(mid,depth,2.626+h),trim,T.wood)
      m.quad(pt(x,.046,2.561),pt(mid,.046,2.631+h),pt(mid,depth,2.631+h),pt(x,depth,2.561),c,T.seam)
      beam(x,depth,2.546,mid,depth,2.691+h,.082,cream)
      beam(x-sign*.252,.037,2.077,x-sign*.252,depth-.03,2.546,.086,c)
      if(id==='cottage')for(let j=0;j<7;j++)
        box(mid+sign*(dw*.5+.151),.091,.021+.356*j,.293,.263,.334,j%2?stone:cream,T.ashlar)
    }
    box(mid,depth,2.498,a*2,.118,.147,c)
    if(id==='chalet')for(const sign of [-1,1]){
      beam(mid,depth+.026,2.565,mid+sign*a*.46,depth+.026,3.163,.076,cream)
      beam(mid+sign*a*.46,depth+.026,2.578,mid,depth+.026,3.591,.057,oak)
    }
  }else if(id==='villa'){
    for(let i=-3;i<=3;i++)box(mid+a*i/3,depth*.5,2.727,.116,depth,.129,oak,T.wood)
    box(mid,depth-.083,2.579,2*a+.231,.167,.163,bark,T.wood)
    for(const sign of [-1,1])beam(mid+sign*a,.091,2.207,mid+sign*a,depth,2.645,.077,bark)
  }else{
    box(mid,.152,2.429,2*a,.396,.311,cream,T.ashlar)
    for(let i=0;i<=8;i++){
      const p=j=>[mid+Math.cos(Math.PI*j/8)*a,.231,2.723+Math.sin(Math.PI*j/8)*.776]
      if(i)beam(...p(i-1),...p(i),.162,cream,T.ashlar)
    }
    for(const sign of [-1,1])box(mid+sign*(dw*.5+.139),.146,.013,.263,.303,2.482,cream,T.ashlar)
  }
}
