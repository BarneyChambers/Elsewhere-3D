import {add,at,dist,middle,sub,unit} from './geo.js'
import {T} from './mesh.js'
import {arabianCourt,innerFinish,innerPlant} from './arabian-courts.js'
import {courtPaving,courtPot} from './chinese-courts.js'

// The atlas reverses the four points of the court. Work in the local frame
// of that void, independently of the angle and frontage of the entire lot.
export function enclosedCourt(tile,f,d,y,passage=true,court){
  const p=f.holes?.[0]
  if(d.plan!=='ring'||p?.length!==4)return
  const w=dist(p[0],p[1]),h=dist(p[0],p[3])
  const u=unit(sub(p[1],p[0])),v=unit(sub(p[3],p[0]))
  const center=middle(p[0],p[2]),q=(x,z)=>add(add(center,u,x),v,z)
  const m=tile.base,n=tile.near
  const garden=d.type==='riad',gallery=garden||d.type==='haveli'
  const finish=innerFinish(tile,f,d,center)
  const stone=finish?0xe7cfaa:garden?0xe5d7bc:gallery?0xc18b62:0xa99781
  const border=finish?finish.glaze:garden?0x157778:gallery?0x784435:0x71655a
  const material=garden?T.ceramic:T.ashlar
  const a=Math.min(.93,w*.14,h*.14)
  const width=w-2*a,depth=h-2*a
  if(court)courtPaving(tile,court,{q,u,w,h,width,depth,center,y})
  else{
    m.box(center,y-.155,w,.156,h,border,material,u)
    n.box(center,y+.001,w-.37,.013,h-.37,stone,material,u)
    // A double course of inlaid paving follows each return.
    for(const sign of [-1,1]){
      for(const delta of [0,.082]){
        n.box(q(sign*(width/2+delta),0),y+.014,.044,.008,depth+2*delta,border,material,u)
        n.box(q(0,sign*(depth/2+delta)),y+.014,width+2*delta,.008,.044,border,material,u)
      }
    }
  }
  if(gallery){
    for(let i=0;i<4;i++){
      const along=i%2?v:u,sign=i&2?-1:1
      const length=i%2?depth:width
      // Traverse clockwise so each corner has precisely one bearing.
      const pos=(l,s=0)=>i%2?q(sign*(width/2+s),sign*(length/2-l)):q(sign*(l-length/2),sign*(depth/2+s))
      const count=1+2*Math.floor(length/4.3),step=length/count
      // An odd number of bays keeps the middle of the entrance unobstructed.
      const c=pos(length/2,a/2)
      m.box(c,y+2.72,length+(i%2?0:2*a),.16,a+.04,stone,material,along,true)
      n.box(pos(length/2),y+2.58,length+.19,.17,.22,border,T.woodwork,along,true)
      for(let j=0;j<count;j++){
        const x=j*step,base=pos(x)
        n.box(base,y+.018,.315,.22,.315,stone,material,along)
        m.pole(base,y+.238,2.104,.122,stone,material,8,.096)
        n.pole(base,y+2.332,.146,.112,border,material,8,.192)
        n.box(base,y+2.478,.388,.132,.388,stone,material,along,true)
        tile.solid(base,base,y,2.6,null,.151)
        if(garden){
          const head=(k,z)=>at(pos(x+step*k/10,z),y+2.105+.487*Math.sin(Math.PI*k/10))
          for(let k=0;k<10;k++){
            for(const side of [-.086,.086]){
              const top=t=>at(pos(x+step*t/10,side),y+2.634)
              n.quad(head(k,side),head(k+1,side),top(k+1),top(k),stone,T.plaster)
            }
            n.quad(head(k,.086),head(k+1,.086),head(k+1,-.086),head(k,-.086),border,material)
          }
        }else{
          for(const side of [-1,1])n.beam(at(pos(x),y+2.122),at(pos(x+side*.39),y+2.58),.071,border,T.wood,4)
        }
      }
    }
  }
  const plant=(p,s)=>{
    if(court)courtPot(tile,court,p,y,s,u)
    else{
      n.pole(p,y+.02,s*.42,s*.27,0x955e43,T.clay,8,s*.33)
      n.pole(p,y+.44*s,s*.8,.05,0x694a2e,T.bark,5,.035)
      for(let i=0;i<5;i++){
        const b=add(p,[Math.cos(i*2.4),Math.sin(i*2.4)],s*.181)
        n.pole(b,y+s*(.88+i*.074),s*.48,s*.243,i%2?0x627538:0x3e653d,T.leaf,6,.063)
      }
    }
    if(finish)innerPlant(n,p,y+1.132*s,s,finish)
    tile.solid(p,p,y,1.34*s,null,s*.3)
  }
  if(garden){
    const side=Math.min(width,depth)
    // Quarter beds and axial paths adapt to the actual available width.
    for(const i of [-1,1])for(const j of [-1,1]){
      const p=q(i*width*.292,j*depth*.292),l=width*.27,b=depth*.27
      n.box(p,y+.018,l,.184,b,0x996644,T.brick,u)
      n.box(p,y+.202,l-.133,.05,b-.133,0x596836,T.grass,u)
      n.pole(p,y+.252,.65,.045,0x70472c,T.bark,5)
      n.pole(p,y+.636,.558,.288,0x4d713c,T.leaf,7,.214)
      if(finish)innerPlant(n,p,y+1.011,.956,finish)
      tile.solid(p,p,y,1.148,null,.285)
    }
    const r=Math.min(.59,side*.126)
    n.pole(center,y+.019,.202,r,stone,material,12)
    n.pole(center,y+.221,.049,r*1.09,border,material,12)
    n.pole(center,y+.27,.01,r*.88,0x499194,T.pool,12)
    n.pole(center,y+.28,.346,.061,stone,material,8,.132)
    n.pole(center,y+.626,.075,.116,border,material,10,r*.54)
    n.pole(center,y+.701,.013,.041,0x588a82,T.water,7)
    for(let i=0;i<8;i++){
      const v=[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)]
      n.beam(at(add(center,v,r*.49),y+.69),at(add(center,v,r*.68),y+.278),.011,0x8cc8d9,T.water,4)
    }
    tile.solid(center,center,y,.71,null,r)
  }else{
    const count=Math.min(6,Math.max(2,Math.floor(depth/2.1)))
    for(const sign of [-1,1])for(let i=0;i<count;i++)
      plant(q(sign*(width/2-.39),depth*((i+.5)/count-.5)),.68+(d.year+i*13)%17/68)
  }
  if(finish)arabianCourt(tile,{q,u,v,y,w,h,width,depth,a,garden,center,passage},finish)
  return {w,h,center}
}
