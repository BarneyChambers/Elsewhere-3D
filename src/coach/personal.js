import {M,black,ivory,chrome,iron,steel,signs,white} from './mesh.js'

// A replacement pressing uses independent primer or enamel. Colour the
// actual door skin, including its return, so opening it never leaves a
// duplicate panel or sticker suspended in the jamb.
export function replacement(p,x,s){
  const {owner}=p
  if(owner.kind!=='repair'||owner.side!==s||x<=p.doorB||x>=p.doorA)return
  if(p.bus||p.brass||p.single||p.form==='military'||p.form==='bubble')return
  return [owner.donor,M.steel]
}

export function windowDecals(m,p,at,front){
  const {kind,ink,badge,number,side}=p.owner
  if(!m.fine||kind==='original'||kind==='custom'||p.wreck)return
  const small=front||kind==='restored'||kind==='repair'
  if(front&&!(p.open||kind==='fleet'||kind==='restored'||kind==='tour'))return
  const x=side*(front?-1:1)
  // Follow the curvature of this window. Keep the windscreen centre
  // clear, including on the tiny open sports cars.
  const count=small?1:kind==='tour'?3:kind==='club'?2:1
  for(let i=0;i<count;i++){
    const w=small?.063:kind==='tour'?.123:.141,h=small?.105:.122
    const u=(x<0?.117:1-w-.117)+x*(i%2)*.013,v=.149+i*(h+.027)
    const q=(a,b,d)=>at(u+a*w,v+b*h,d)
    const rect=(a,b,d)=>[q(a,b,d),q(1-a,b,d),q(1-a,1-b,d),q(a,1-b,d)]
    m.quad(...rect(0,0,.011),i===1?iron:ivory,M.matte)
    m.quad(...rect(.035,.067,.012),i===1?ink:i===2?0x466267:kind==='worn'?0x99694f:0x88332b,M.matte)
    if(small){
      m.quad(...rect(.247,.186,.013),0xded8b4,M.matte)
      m.quad(...rect(.328,.262,.014),0x334d5e,M.matte)
    }else m.label(...rect(.091,.163,.015),kind==='fleet'?number:i===1?58:i===2?57:badge,i===1?black:ivory)
  }
}

function teamBadge(m,p,x,y,z,r){
  const {number,ink}=p.owner,s=Math.sign(z)
  m.beam([x,y,z-s*.032],[x,y,z],r,black,M.matte,20)
  m.disk([x,y,z+s*.001],r*.938,ink,M.matte,20,2)
  m.disk([x,y,z+s*.002],r*.868,ivory,M.matte,20,2)
  m.sideText(x,y,z+s*.003,r*1.132,r*1.065,number,black)
}

function dispatch(m,p,x,y,z,r){
  const {number,ink}=p.owner,s=Math.sign(z)
  m.block(x,y,z-s*.013,r*1.381,r,.036,.018,0x303634,M.matte)
  m.box(x-r*.414*s,y,z+s*.007,r*.186,r*.769,.009,ink,M.matte)
  m.sideText(x+r*.097*s,y,z+s*.009,r*.761,r*.653,number,ivory)
}

// Local fittings stay in the same two material batches and use the
// original door hinge. The far mesh keeps only the large paint breaks.
export function personalDetails(m,p){
  if(!m.near||p.wreck)return
  const {kind,side,variation,ink}=p.owner
  if(kind==='original'||kind==='custom')return
  const {hip,doorA,doorB,sill,w,axles,arch,floor}=p
  if(p.bus){
    if(kind!=='fleet'&&kind!=='tour'&&kind!=='club')return
    for(const s of signs)dispatch(m,p,axles.at(-2)+arch+.393,sill-.574,s*(w+.049),.174)
    return
  }
  if(p.single||p.brass||p.form==='buggy'||p.form==='bubble')return
  if(kind==='club'||kind==='fleet'){
    const x0=Math.max(doorB+.036,axles.at(-2)+arch+.051)
    const x1=Math.min(doorA-.046,axles.at(-1)-arch-.076)
    const height=sill-floor
    const r=Math.min(height*.258,(x1-x0)*.384,.21)
    if(r<=.062)return
    const x=(x0+x1)/2,y=sill-.58*height
    const official=['sheriff','police','patrol','rescue','pursuit','taxi','medic','post','plumber'].includes(p.key)
    if(official||['tuner','prototype','rally','desert'].includes(p.key)||p.form==='military')return
    // A door on the mid-engined body has a deep cooling channel below
    // its shoulder. Keep the roundel above the blade and on the hinge.
    const duct=p.key==='hypercar'
    const centre=duct?x0+(x1-x0)*.663:x
    const high=duct?floor+.668*height:y
    const radius=duct?Math.min(r,height*.157,(x1-x0)*.25):r
    for(const s of signs)m.door(s,()=>{
      const z=s*(w+(p.sport?.047:.029))
      if(kind==='club')teamBadge(m,p,centre,high,z,radius)
      else dispatch(m,p,centre,high,z,Math.min(radius,.131))
    })
  }
  if(kind==='restored'&&m.fine&&!p.rugged&&!p.sport&&!p.truck){
    // A polished scuff plate is revealed as the door swings out.
    const a=Math.max(axles.at(-2)+arch+.06,doorB+.033)
    const b=Math.min(axles.at(-1)-arch-.062,doorA-.065)
    if(a<b)for(const s of signs){
      m.box((a+b)/2,floor+.084,s*(w-.137),b-a,.016,.124,chrome,M.chrome)
      for(let j=0;j<3;j++)m.box((a+b)/2,floor+.095,s*(w-.161+j*.027),(b-a)*.764,.006,.009,iron,M.steel)
    }
  }
  if((kind==='repair'||kind==='worn')&&m.fine){
    const x0=Math.max(doorB+.021,axles.at(-2)+arch+.031)
    const x1=Math.min(doorA-.025,axles.at(-1)-arch-.052)
    if(x1-x0<.273||p.form==='military'||p.key==='hypercar'||p.key==='prototype')return
    m.door(side,()=>{
      const y=floor+.149+(sill-floor)*.192
      const z=side*(w+.016),x=x0+(x1-x0)*.421
      if(kind==='repair'){
        const size=Math.min(.263,(x1-x0)*.713)
        m.box(x,y,z-side*.023,size,.091,.053,steel,M.steel)
        for(const d of signs)for(const t of signs)m.disk([x+size*.414*d,y+.031*t,z+.006*side],.008,iron,M.steel,6,2)
      }else{
        for(let i=0;i<3+variation;i++){
          const u=x0+(x1-x0)*(.078+.081*i),h=y+.019*i
          const point=(t,v)=>[u+t*(x1-x0)*.42,h+v+.041*t,side*(w+.007)]
          m.tri(point(0,0),point(.32,.009),point(1,.002),i%2?0x4f4035:0xab9281,M.steel)
        }
      }
    })
  }
  if(kind==='worn'&&p.open&&p.form!=='military'){
    const [x,y,z]=hip
    m.box(x-.203,y+.226,-z,.171,.029,.401,ink,M.fabric)
  }
}

export function bonnetStripe(m,p,a,b){
  if(!m.near||p.owner.kind!=='custom'||a.spine[0]<p.front-.0001||p.key==='tuner')return
  const u=.188+p.owner.variation*.11
  const at=(q,f,h)=>q.spine.map((x,i)=>x+f*(q.ridge[i]-x)+(i===1?h:0))
  for(const [v,w,c,t] of [[u-.155,u+.064,white,M.secondary],[u+.104,u+.137,p.owner.ink,M.matte]]){
    m.quad(at(a,v,.012),at(b,v,.012),at(b,w,.012),at(a,w,.012),c,t)
  }
}
