import {add,at,basis,dir,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const bronze=0x6b4935,patina=0x35766b,brass=0xd5a450
const steps=[[0,0],[.298,.748],[.564,1],[.764,.858],[.913,.487],[1,0]]

// A cast petal curves up along its length and folds on both sides of
// the vein. The narrow gold return joins the face to its darker underside.
function petal(m,n,q,y,k,reach,height,span,root,ink){
  let last
  for(const [i,[t,w]] of steps.entries()){
    const d=k*(.101+(reach-.101)*t),a=k*span*w
    const z=y+k*(root+(height-root)*(.247*t+.753*t*t))
    const row=[]
    for(const v of [-1,0,1]){
      const p=q(d-.114*Math.abs(v)*a,v*a),h=z+.312*Math.abs(v)*a
      row.push([at(p,h),at(p,h-k*.047)])
    }
    if(last){
      for(const side of [0,1]){
        const tone=side?scale(ink,.679):ink
        for(let j=0;j<2;j++){
          const lo=j+side,hi=j+1-side
          const a=last[lo][side],b=last[hi][side],c=row[hi][side],d=row[lo][side]
          if(i===1)m.tri(a,c,d,tone,T.brass)
          else if(w===0)m.tri(a,b,c,tone,T.brass)
          else m.quad(a,b,c,d,side?tone:scale(tone,j?.974:1.09),T.brass)
        }
      }
      m.quad(last[0][0],row[0][0],row[0][1],last[0][1],brass,T.brass)
      m.quad(last[2][1],row[2][1],row[2][0],last[2][0],brass,T.brass)
      if(i>1)n.beam(last[1][1],row[1][1],k*.014,brass,T.brass,3,k*(w?.014:.004))
    }
    last=row
  }
}

function spout(m,q,y,k){
  const pt=t=>at(q(k*(1.216+t*.674),0),y+k*(1.023*(1-t)+1.91*t*(1-t)))
  m.pole(q(k*1.207,0),y+k*.966,k*.069,k*.059,brass,T.brass,6,k*.04)
  for(let i=0;i<10;i++)m.beam(pt(i/10),pt((i+1)/10),k*.021,0x8dc4bf,T.pool,4,k*.024)
  m.pole(q(k*1.888,0),y-.017*k,.059*k,.167*k,0xafd9d9,T.pool,8,.033*k)
}

export function lotusBasin(tile,p,y,radius,u,city){
  const m=tile.base,n=tile.near,k=Math.min(1,radius*.379)
  const tier=(h,d,r,b,c,t=T.brass)=>m.pole(p,y+k*h,d*k,r*k,c,t,14,b*k)
  tier(-.092,.239,1.039,.992,0xb6ad92,T.dressedStone)
  tier(.143,.081,.991,.886,brass)
  tier(.218,.22,.834,.434,0xd2c8ae,T.dressedStone)
  tier(.435,.093,.488,.476,bronze)
  tier(.52,.891,.38,.118,patina)
  const flower=city.chinese==='wharf'?0x8eb19a:city.chinese==='lane'?0xc87649:0xf3c768
  const angle=Math.atan2(u[1],u[0])
  for(const [count,r,h,w,root,tone] of [[10,1.216,1.023,.309,.484,patina],
    [8,.912,1.366,.287,.612,scale(flower,.889)],[6,.526,1.611,.231,.836,flower]]){
    for(let i=0;i<count;i++){
      const a=angle+(i+(count===8?.5:0))*TAU/count,q=basis(p,dir(a))
      petal(m,n,q,y,k,r,h,w,root,scale(tone,.92+.074*(i%3)))
      if(count===10&&i%2===0)spout(m,q,y,k)
    }
  }
  tier(1.388,.133,.168,.307,brass)
  tier(1.517,.038,.289,.266,bronze)
  for(let i=0;i<7;i++){
    const a=add(p,dir(angle+i*TAU/7),k*.181)
    n.pole(a,y+1.55*k,.059*k,.039*k,brass,T.brass,5,.024*k)
  }
  n.pole(p,y+1.55*k,.104*k,.059*k,brass,T.brass,7,.022*k)
}
