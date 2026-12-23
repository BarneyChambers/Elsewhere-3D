import {at,clamp,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {ring} from './pavilions.js'
import {corridor} from '../worksite.js'

const iron=0x374451,gold=0xe4b357,white=0xece2cb,red=0xb6442d,green=0x488659

export function factoryFront(tile,f,model,wall,shop,door){
  const {mid,len,y,top,u,q,flip,front,dw,cols}=wall,{base:m,near:n}=tile
  const {ink,trim}=shop,{id}=model
  const band=(x,z,h,w,d,H,c,t=T.enamel)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  // Leave the mapped loading bay and company display on their own walls.
  if(!front)return
  const w=clamp(Math.max(6.476,shop.name.length*.49),5.29,len-.411)
  const x=clamp(mid,w*.5+.144,len-w*.5-.144)
  const depth=corridor(tile,f,q,x,w,1.814)?1.771:.749
  const h=top-y
  for(let i=1;i<cols;i++){
    const a=i*len/cols
    if(Math.abs(a-mid)<dw*.5+.461||i%2!==0)continue
    band(a,.196,.321,.145,.165,h-.737,trim)
    for(let j=0;j<5;j++)band(a,.293,.323+j*.213,.153,.037,.099,iron)
  }
  band(x,depth*.5,2.605,w,depth,.139,iron,T.seam)
  band(x,depth,2.429,w+.084,.164,.927,ink)
  band(x,depth,3.341,w+.17,.209,.104,trim)
  tile.label(q(x,depth+.09),u,y+2.483,w-.073,.786,wall.title||shop.name,ink,flip,
    {ink:white,subtitle:wall.title?shop.name:model.title.toUpperCase()})
  if(door)door.awning={p:q(x,depth),y:y+2.429,span:w,depth,
    left:tile.h(q(x-w*.5,depth)),right:tile.h(q(x+w*.5,depth))}
  for(const s of [-1,1]){
    const a=x+s*w*.413
    n.beam(at(q(a,.112),y+3.251),at(q(a,depth),y+2.628),.071,iron,T.metal,4)
    n.box(q(a,depth*.511),y+2.548,.813,.051,.164,0xffdb8a,T.light,u)
    band(mid+s*(dw*.5+.117),.078,.014,.213,.174,2.542,ink)
  }
  const z=depth-.22
  const point=(a,t,offset=0)=>at(q(x+a,z+offset),y+3.38+t)
  const line=(a,b,A,B,r,c=trim)=>m.beam(point(a,b),point(A,B),r,c,T.enamel,5)
  const wheel=(a,b,r,c)=>ring(m,q,x+a,z,y+3.38+b,r,r,.083,c,T.metal,16)
  if(id==='paint-works'){
    for(let i=-2;i<=2;i++){
      const a=x+i*.572
      m.pole(q(a,z),y+3.358,.51+.191*(2-Math.abs(i)),.218,white,T.seam,9)
      m.pole(q(a,z),y+3.843+.191*(2-Math.abs(i)),.123,.246,[red,gold,ink,green,iron][i+2],T.metal,9)
    }
  }else if(id==='spares'){
    for(let j=-1;j<=1;j++){
      const X=j*1.221
      wheel(X,.684,.563,iron)
      wheel(X,.684,.346,trim)
      for(let i=0;i<6;i++)line(X,.684,X+.322*Math.cos(i*TAU/6),.684+.322*Math.sin(i*TAU/6),.036,white)
    }
  }else if(id==='frame-shop'||id==='cycle-depot'){
    for(const sign of [-1,1])wheel(sign*.982,.689,.622,ink)
    const c=id==='frame-shop'?trim:gold
    line(-.986,.691,-.294,1.387,.062,c)
    line(-.986,.691,.088,.691,.058,c)
    line(-.311,1.47,.088,.691,.058,c)
    line(-.279,1.267,.683,1.344,.058,c)
    line(.683,1.344,.99,.691,.061,c)
    line(.683,1.344,.088,.691,.057,c)
    line(-.523,1.457,-.103,1.457,.081,ink)
  }else if(id==='sorting'){
    band(x,z,.017+3.38,2.197,.081,1.148,white)
    for(const s of [-1,1])n.beam(point(s*1.044,1.114,.061),point(0,.372,.061),.054,ink,T.enamel,4)
  }else if(id==='freight'){
    for(let j=-2;j<=2;j++){
      line(j*.726,.02,j*.726+.301,.566,.137,gold)
      line(j*.726+.301,.566,j*.726,1.084,.137,gold)
    }
  }else if(id==='cannery'){
    for(let j=-1;j<=1;j++){
      const a=j*1.043
      m.beam(point(a,.539,-.224),point(a,.539,.174),.533,j?red:gold,T.enamel,12,.514,true)
      line(a,1.038,a+.231,1.307,.114,green)
    }
  }else if(id==='cold-store'){
    for(let j=0;j<6;j++){
      const a=j*TAU/6
      const X=r=>Math.cos(a)*r,H=r=>.974+Math.sin(a)*r
      line(0,.974,X(.956),H(.956),.077,0x89c8d9)
      for(const t of [-1,1])line(X(.534),H(.534),X(.719)-.213*Math.sin(a)*t,H(.719)+.213*Math.cos(a)*t,.046,white)
    }
  }else if(id==='coil-shop'){
    for(let i=-4;i<=4;i++){
      const base=x+i*.339
      band(base,z,3.369,.24,.387,.41+1.09*Math.cos(i*.404),i%2?trim:iron)
    }
  }else{
    for(const s of [-1,1])for(let j=1;j<=3;j++){
      const X=t=>j*.503*Math.cos(t)*s,H=t=>1.043+j*.503*Math.sin(t)
      for(let i=-3;i<3;i++)line(X(i*.239),H(i*.239),X((i+1)*.239),H((i+1)*.239),.058,trim)
    }
    line(0,0,0,1.101,.056,iron)
    wheel(0,1.033,.187,gold)
  }
}
