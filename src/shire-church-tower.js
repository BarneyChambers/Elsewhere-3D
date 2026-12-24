import {add,at,normal,roll,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {pointedHead} from './shire-church-stonework.js'

const signs=[-1,1],lead=0x4a5555,brass=0xcfaa60,slate=0x32424b

// The short wall at the west end of the nave carries a square tower.
// The near mesh, distant skyline and no-landing area share these stations.
export function parishTower({u,w,d},seed,rise){
  const width=d*(.565+.077*roll(seed,4)),s=width/7.7
  const sign=u[0]<0?1:-1
  const x=sign*((w-width)*.5+.129*s)
  const course=rise+s*(4.154+.372*roll(seed,5))
  const bed=course+s*(4.46+.37*roll(seed,6))
  const spire=roll(seed,7)<.215
  return {x,width,s,sign,course,bed,spire,pinnacle:spire||roll(seed,8)<.41}
}

function towerFace(k,axis,p,hall,along){
  const {m,n,top}=k,{tower,finish,rise}=hall,{trim,c}=finish,{s,course,bed}=tower
  const out=normal(axis),q=(x,z)=>add(add(p,axis,x),out,z)
  // Programme time is shared with the weather, sun and HUD. The horizontal
  // axis always points to the viewer's right, even on the rear dial.
  const y=top+(course+rise)*.5
  if(along){
    const sill=top+rise-2.415*s
    m.panel(q(0,.046*s),axis,sill,.443*s,1.379*s,0x323733,T.solid)
    m.box(q(0,.078*s),sill-.115*s,.894*s,.143*s,.226*s,trim,T.slab,axis)
    for(const i of signs)m.box(q(i*.287*s,.071*s),sill,.138*s,1.397*s,.161*s,trim,T.dressedStone,axis)
    pointedHead(m,n,q,0,sill+1.379*s,.454*s,.459*s,trim,0x323733,.125*s,.158*s)
  }
  const r=1.484*s
  for(const [start,end,rim,col,t] of [[.02,.16,1.16,trim,T.dressedStone],
    [.151,.197,1.084,slate,T.metal],[.191,.233,1.031,brass,T.brass]]){
    m.beam(at(q(0,start*s),y),at(q(0,end*s),y),r*rim,col,t,20,r*rim,'both')
  }
  m.panel(q(0,.249*s),axis,y-r,2*r,2*r,0xefdfc1,T.clock)
  // Keep the hands driven by the public time uniform. Relief indices
  // and the bronze retaining beads still read at the far end of the green,
  // beyond the distance at which the fine painted minutes have faded.
  for(let i=0;i<12;i++){
    const a=i*TAU/12
    const mark=(l,v,d)=>at(q(r*(Math.sin(a)*l+Math.cos(a)*v),d*s),y+r*(Math.cos(a)*l-Math.sin(a)*v))
    const major=i%3===0,lo=major?.698:.766,w=major?.038:.026
    m.quad(mark(lo,-w,.271),mark(lo,w,.271),mark(.901,w,.271),mark(.901,-w,.271),0x1f292a,T.solid)
    n.beam(mark(1.054,0,.184),mark(1.054,0,.256),.056*s,brass,T.brass,6,.043*s,'both')
  }
  const base=top+course+.632*s,w=1.461*s,h=2.102*s
  const stone=scale(trim,.917)
  m.box(q(0,.119*s),base-.211*s,4.217*s,.213*s,.437*s,stone,T.slab,axis)
  m.box(q(0,.077*s),base-.274*s,4.111*s,.08*s,.359*s,scale(c,.649),T.dressedStone,axis)
  for(const side of signs){
    const x=.948*s*side
    m.panel(q(x,.047*s),axis,base,w,h,0x2e2e28,T.solid)
    pointedHead(m,n,q,x,base+h,w,1.109*s,trim,0x252c2a,.202*s,.297*s)
    for(const sign of signs){
      const a=x+sign*.832*s
      m.box(q(a,.132*s),base,.201*s,h,.306*s,trim,T.dressedStone,axis)
      m.box(q(a,.166*s),base+h-.136*s,.26*s,.148*s,.372*s,trim,T.slab,axis)
    }
    // Leaded quatrefoil lights over the wooden sound shutters.
    for(const [dx,dy] of [[0,.289],[-.122,.445],[.122,.445],[0,.595]]){
      const a=q(x+dx*s,.106*s)
      n.beam(at(a,base+h+dy*s),at(add(a,out,.057*s),base+h+dy*s),
        .137*s,stone,T.slab,7,.102*s,'both')
    }
    for(let i=1;i<8;i++){
      const h=base+i*.257*s
      m.quad(at(q(x-.73*s,.193*s),h-.085*s),at(q(x+.73*s,.193*s),h-.085*s),
        at(q(x+.73*s,.05*s),h+.061*s),at(q(x-.73*s,.05*s),h+.061*s),0x59584e,T.wood)
      n.panel(q(x,.194*s),axis,h-.112*s,1.451*s,.031*s,0x797967,T.wood)
    }
    const a=side*2.53*s
    n.box(q(a,.17*s),top+bed-.183*s,.195*s,.15*s,.648*s,scale(c,.88),T.slab,axis,true)
    n.panel(q(a,.498*s),axis,top+bed-.138*s,.107*s,.08*s,0x322e29,T.dark)
  }
}

function towerSpire(k,hall){
  const {tower,finish}=hall,{x,s,bed}=tower
  // An octagonal broach carries the lead roof inside the battlements.
  const h=bed+1.39*s,apex=h+12.24*s
  k.drum(x,0,[[bed+.15*s,3.61*s],[h,3.465*s,finish.c,T.limestone],
    [h+.247*s,3.56*s,finish.trim,T.slab],[h+1.18*s,2.78*s,lead,T.seam],
    [apex,.103*s,slate,T.seam],[apex+.278*s,.191*s,brass,T.brass]],8)
  if(k.m)for(let i=0;i<8;i++){
    const a=TAU*(i+.5)/8
    const pt=(r,y)=>k.pt(x+r*Math.cos(a)*s,r*Math.sin(a)*s,y)
    k.m.beam(pt(2.78,h+1.18*s),pt(.103,apex),.059*s,0x75817d,T.metal,4,.025*s)
  }
  k.block(x,0,apex,.108*s,.108*s,1.55*s,brass,T.brass)
  k.block(x,0,apex+.99*s,.835*s,.103*s,.102*s,brass,T.brass)
}

function towerVane(k,tower){
  const {s,x,bed}=tower
  // The thin mast and gilded arrow share a height in both passes.
  k.block(x,0,bed+.09*s,.131*s,.131*s,3.89*s,lead,T.metal)
  k.drum(x,0,[[bed+3.88*s,.085*s],[bed+4.013*s,.171*s,brass,T.brass],
    [bed+4.188*s,.055*s,brass,T.brass]],8)
  k.block(x,0,bed+3.51*s,1.86*s,.081*s,.082*s,brass,T.brass)
  if(!k.m)return
  const pt=(dx,dy)=>k.pt(x+dx*s,0,bed+dy*s)
  k.m.tri(pt(1.22,3.55),pt(.676,3.83),pt(.676,3.275),brass,T.brass)
  k.m.quad(pt(-.688,3.565),pt(-1.06,3.787),pt(-1.18,4.035),pt(-.91,3.996),brass,T.brass)
  k.m.tri(pt(-.742,3.548),pt(-1.054,3.744),pt(-1.029,3.355),brass,T.brass)
  k.m.beam(pt(-.61,2.919),pt(.61,2.919),.041*s,lead,T.metal,4)
  k.m.beam(k.pt(x,-.61*s,bed+2.919*s),k.pt(x,.61*s,bed+2.919*s),.041*s,lead,T.metal,4)
}

export function drawTower(k,hall){
  const {tower,finish,rise}=hall,{x,width,s,bed,course,pinnacle}=tower
  const {c,trim}=finish,grey=scale(c,.846),light=scale(trim,1.041)
  const r=width/2
  const base=(y,b,h,col,t)=>k.block(x,0,y,b,b,h,col,t)
  k.footprint(x,0,width+1.39*s,width+1.39*s)
  base(-.21*s,width,bed+.362*s,c,T.limestone)
  for(const level of [rise+.024*s,course,bed]){
    base(level-.116*s,width+.311*s,.217*s,trim,T.slab)
    if(k.m)base(level-.189*s,width+.211*s,.081*s,grey,T.dressedStone)
  }
  base(bed+.099*s,width+.557*s,.171*s,light,T.slab)
  base(bed+.262*s,width,.077*s,lead,T.seam)
  for(const side of signs){
    for(const along of [true,false]){
      // Return the parapet down all four sides. Keep a dark hollow
      // behind the teeth, visible when looking down on the lead deck.
      const strip=(dx,h,w,d,dy,col,t)=>{
        const off=(r-.226*s)*side
        k.block(x+(along?dx:off),along?off:dx,h,along?w:d,along?d:w,dy,col,t)
      }
      strip(0,bed+.245*s,width,.451*s,.79*s,c,T.limestone)
      if(k.m)strip(0,bed+.96*s,width,.501*s,.123*s,trim,T.slab)
      for(const dx of [-1.93,0,1.93]){
        strip(dx*s,bed+1.028*s,1.094*s,.471*s,.754*s,trim,T.dressedStone)
        if(k.m)strip(dx*s,bed+1.765*s,1.193*s,.555*s,.133*s,light,T.slab)
      }
      if(k.m){
        const axis=along?k.u.map(a=>a*side):k.v.map(a=>-a*side)
        const p=along?k.q(x,side*r):k.q(x+side*r,0)
        towerFace(k,axis,p,hall,along)
      }
    }
    for(const end of signs){
      const dx=x+side*(r-.158*s),z=end*(r-.158*s)
      const stage=(h,width,height,col,t)=>k.block(dx,z,h,width*s,width*s,height,col,t)
      stage(-.17*s,1.134,course+.288*s,scale(trim,.906),T.limestone)
      stage(course+.081*s,.926,bed-course+1.925*s,scale(trim,.953),T.dressedStone)
      if(k.m)for(const level of [rise+.04*s,course,bed])
        stage(level-.111*s,1.245,.233*s,trim,T.slab)
      stage(bed+1.921*s,1.113,.184*s,light,T.slab)
      const high=pinnacle?4.187:3.146
      stage(bed+2.078*s,.869,.355*s,trim,T.dressedStone)
      stage(bed+2.382*s,.991,.085*s,light,T.slab)
      k.tiers(dx,z,[[bed+2.466*s,.959*s,.959*s],[bed+high*s,.146*s,.146*s,trim,T.slab]])
      if(pinnacle){
        stage(bed+4.112*s,.178,.417*s,light,T.slab)
        stage(bed+4.296*s,.347,.108*s,light,T.dressedStone)
        if(k.n)for(const t of [.217,.492,.743]){
          const span=(.48-.407*t)*s
          for(const i of signs)for(const j of signs){
            const p=k.q(dx+span*i,z+span*j)
            k.n.box(p,k.top+bed+(2.466+t*(high-2.466))*s,.146*s,.184*s,.147*s,light,T.slab,k.u)
          }
        }
      }
    }
  }
  if(tower.spire)towerSpire(k,hall)
  else towerVane(k,tower)
}
