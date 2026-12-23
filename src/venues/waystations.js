import {at,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {layouts} from './waystation-sites.js'
import {stationDesign,stationStyle} from '../station-styles.js'

const red=0xb63f2d,cream=0xeedeb5,white=0xf1ede1,iron=0x333e40,steel=0x909c99
const green=0x305741,copper=0x508573,brass=0xd7b35e,navy=0x23526a,wood=0x854f30

function refuge({w,d,cover,block,pt,m,n,footprint}){
  const a=w*.5
  cover(0,0,d,[[-a,.164],[0,4.39],[a,.164]],red,T.seam,wood,T.wood)
  const x=-w*.259,z=d*.239
  footprint(x,z,.758,.826)
  block(x,z,1.175,.746,.791,3.669,iron,T.ashlar)
  block(x,z,4.827,.834,.881,.149,white,T.stone)
  const tx=w*.143
  footprint(tx,-z,.314,.337)
  block(tx,-z,2.714,.142,.146,4.431,steel,T.metal)
  if(!m)return
  for(const s of [-1,1]){
    const b=s*(d*.5+.093)
    for(const i of [-1,1]){
      m.beam(pt(0,b,4.472),pt(i*(a+.377),b,-.224),.186,red,T.seam,4)
      n.beam(pt(0,b,3.712),pt(i*a*.692,b,.231),.106,cream,T.wood,4)
      m.beam(pt(i*a,0,.212),pt(i*a,b,.212),.146,iron,T.metal,5)
    }
    // High-visibility first aid mark in the truss.
    block(0,b,1.016,1.831,.174,1.839,green,T.enamel)
    block(0,b+s*.106,1.228,.432,.072,1.397,white,T.mark)
    block(0,b+s*.106,1.719,1.409,.078,.432,white,T.mark)
    for(const j of [0,1,2])n.beam(pt(tx,-z,6.676-j*.334),pt(tx+s*(.339+j*.118),-z,6.676-j*.334),.037,iron,T.metal,6)
  }
  n.beam(pt(tx,-z,7.111),pt(tx,-z,7.287),.083,red,T.light,8)
}

function keeper({w,d,cover,footprint,drum,block,m,n,pt}){
  const a=w*.5
  cover(0,0,d,[[-a,.091],[-1.536,2.319],[a,.091]],navy,T.seam,white,T.siding)
  const x=w*.282,z=.116*d
  footprint(x,z,2.74,2.74)
  drum(x,z,[[0,1.36],[3.063,1.36,white,T.limewash],[3.408,1.49,navy,T.metal],
    [3.511,1.068,iron],[4.879,1.068,0x92bbbc,T.curtain],[4.99,1.202,iron],
    [5.745,.183,red,T.seam],[6.083,.091,white]],10)
  const chimney=-w*.291
  footprint(chimney,-z,.811,.76)
  block(chimney,-z,1.127,.782,.754,2.245,0xab6546,T.brick)
  block(chimney,-z,3.326,.877,.815,.216,white,T.ashlar)
  if(!m)return
  const p=(i,r,y)=>pt(x+Math.cos((i+.5)*TAU/10)*r,z+Math.sin((i+.5)*TAU/10)*r,y)
  for(let i=0;i<10;i++){
    m.beam(p(i,1.078,3.476),p(i,1.078,4.959),.058,navy,T.metal,5)
    m.beam(p(i,1.439,3.377),p(i,1.439,4.176),.044,white,T.metal,5)
    for(const y of [3.776,4.161])n.beam(p(i,1.439,y),p(i+1,1.439,y),.039,white,T.metal,5)
  }
  for(const s of [-1,1]){
    const b=s*(d*.5+.06)
    block(-1.536,b,.559,1.821,.114,.703,navy,T.louver)
    m.beam(pt(-a-.171,b,.067),pt(-1.536,b,2.373),.096,red,T.wood,4)
    m.beam(pt(-1.536,b,2.373),pt(a+.171,b,.067),.096,red,T.wood,4)
  }
}

// The ticket hall owns a survey, room, clock reservation and real walkable
// roof. A regional finish can change the clock cap and dress the actual
// window cuts without moving the ticket desk, door, lamp or sign.
export function ticketBuilding(venue,city){
  if(venue?.model.id!=='tickets')return
  const {hall}=stationDesign(city)
  if(!hall)return
  const {finish}=hall
  const model={...venue.model,trim:finish.trim,draw:k=>tickets(k,hall)}
  return {...venue,model,finish,front(tile,f,site,wall,name,door){
    waystationFront(tile,model,wall,door,hall)
  }}
}

function tickets(k,hall){
  const {w,d,cover,footprint,tiers,m,n,pt,block,face}=k
  const a=w*.5,z=-d*.243
  const {c,tex,trim,roof}=hall?.finish??{c:0xb57651,tex:T.brick,trim:green,roof:green}
  if(m||!hall)cover(0,0,d,[[-a,.146],[0,1.79],[a,.146]],roof,T.seam,hall?c:0xb47755,tex)
  else{
    // A shared ridge would tint the two masonry gables like sheet metal.
    for(const s of [-1,1]){
      const b=d*.5*s
      face(pt(a*s,b,.146),pt(a*s,-b,.146),pt(0,-b,1.79),pt(0,b,1.79),roof,T.seam)
      face(pt(a*s,b,0),pt(a*s,b,.146),pt(0,b,1.79),pt(0,b,0),c,tex)
      face(pt(0,b,0),pt(0,b,1.79),pt(-a*s,b,.146),pt(-a*s,b,0),c,tex)
    }
  }
  footprint(0,z,2.942,2.863)
  const body=[hall?[0,2.92,2.82,c,tex]:[0,2.92,2.82],[4.563,2.92,2.82,c,tex],[4.788,3.067,2.974,cream,T.ashlar]]
  if(!hall)body.push([4.969,3.261,3.181,green],[5.413,2.344,2.271,copper,T.seam],
    [6.524,.143,.141,copper,T.seam],[7.088,.091,.091,brass,T.brass])
  tiers(0,z,body)
  if(hall)hall.roof(k,z)
  if(!m&&!hall)return
  // Four faces so passengers and people on the street both see the clock.
  for(const s of [-1,1]){
    if(m)for(const i of [-1,1]){
      block(1.398*i,z+s*1.344,1.33,.175,.159,3.211,cream,T.quoin)
      const b=s*(d*.5+.071)
      m.beam(pt(i*a,b,.171),pt(0,b,1.845),.101,roof,T.metal,5)
    }
    for(const axis of [0,1]){
      const p=(x,y,r=.167)=>axis?pt((1.46+r)*s,z+x*s,y+3.229):pt(x*s,z+(1.41+r)*s,y+3.229)
      if(!m){
        const ring=i=>p(Math.cos((i+.5)*TAU/8)*(axis?-.963:.963),Math.sin((i+.5)*TAU/8)*.963,.139)
        for(const [a,b,c,d] of [[0,1,2,3],[0,3,4,7],[4,5,6,7]])face(ring(a),ring(b),ring(c),ring(d),cream,T.enamel)
        continue
      }
      // A beam's cap shares its rim normals, giving a flat dial an
      // apparent crease through the centre. Give both discs a single
      // outward normal, keeping the casing width and hand clearance.
      const [dx,dz]=axis?k.u:k.v,out=[s*dx,0,s*dz]
      for(const [back,front,r,c] of [[-.017,.091,1.111,trim],[.086,.139,.963,cream]]){
        m.beam(p(0,0,back),p(0,0,front),r,c,T.enamel,20,r,!hall)
        if(!hall)continue
        const start=m.n
        for(let i=0;i<20;i++){
          const a=i*TAU/20,x=Math.cos(a),y=Math.sin(a)
          const j=m.vertex(p((axis?-x:x)*r,y*r,front),out,.5+.5*x,.5+.5*y,T.enamel,c)
          if(i>1)m.indices.push(start,j-1,j)
        }
      }
      for(let i=0;i<12;i++){
        const tick=r=>p(Math.sin(i*TAU/12)*r,Math.cos(i*TAU/12)*r)
        n.beam(tick(i%3?.763:.683),tick(.921),.037,iron,T.metal,4)
      }
      n.beam(p(.029,-.061),p(-.418,.384),.061,iron,T.metal,5)
      n.beam(p(-.069,-.047),p(.646,.348),.046,iron,T.metal,5)
    }
  }
}

function ferry({w,d,cover,footprint,block,m,n,pt}){
  // A pair of staggered sails on the same central mast.
  const a=w*.5
  for(const s of [-1,1]){
    const span=a*.5,h=s<0?4.177:2.891
    const profile=Array.from({length:9},(_,i)=>{
      const t=s<0?i/8:1-i/8
      return [span*(i/4-1),.194+h*(1-(1-t)**2)]
    })
    cover(span*s,0,d,profile,white,T.seam,0x6c9fa4,T.curtain)
    if(m)for(const side of [-1,1]){
      const b=side*(d*.5+.048)
      for(let i=1;i<profile.length;i++){
        const [x,y]=profile[i],prev=profile[i-1],X=x+span*s
        m.beam(pt(X,b+.011*side,y),pt(prev[0]+span*s,b+.011*side,prev[1]),.093,navy,T.metal,5)
        n.beam(pt(X,b,0),pt(X,b,y),.064,steel,T.metal,5)
      }
    }
  }
  const z=-d*.352
  footprint(0,z,.551,.583)
  block(0,z,0,.297,.286,6.948,navy,T.metal)
  block(.636,z,5.935,1.242,.063,.722,red,T.cloth)
  block(.636,z,6.244,1.242,.077,.127,white,T.mark)
  if(!m)return
  for(const s of [-1,1])for(const side of [-1,1]){
    const x=s*(a-.267),b=side*(d*.5-.171)
    n.beam(pt(0,z,5.768),pt(x,b,.363),.046,navy,T.metal,6)
  }
}

export const waystations=[
  ['refuge',refuge,wood,T.wood,red],['tickets',tickets,0xb77654,T.brick,green],
  ['ferry',ferry,0x9ebbb5,T.siding,navy],['keeper',keeper,white,T.limewash,red]
].map(([id,draw,wall,material,trim])=>({id,draw,wall,material,trim,roof:iron,waystation:true,...layouts[id]}))

export function waystationFront(tile,model,wall,door,hall){
  const {q,u,flip,y,top,len,mid,front,dw}=wall,{trim,id,title}=model,m=tile.base,n=tile.near
  const pt=(x,z,h)=>at(q(x,z),y+h)
  const box=(x,z,h,w,d,H,c,t=T.woodwork)=>m.box(q(x,z),y+h,w,H,d,c,t,u,true)
  const hut=id==='refuge',house=id==='keeper',port=id==='ferry'
  const frame=hut?cream:house?navy:trim,cap=top-y
  hall?.wall?.(tile,wall)
  box(len*.5,.097,cap-.236,len+.342,.372,.244,frame)
  if(!front||!door)return
  const depth=hut?1.441:house?1.274:2.114,span=hut?4.91:house?4.879:len-.137
  const paint=hut||house?trim:frame
  box(mid,depth*.5,2.666,span,depth,.157,paint,T.seam)
  box(mid,depth,2.562,span+.116,.127,.316,frame)
  // The service and room keep their original title. Only the street
  // sign follows the platform language, fitted to its own script.
  const office=id==='tickets'&&stationStyle(tile,door.id,q(mid,0)).words.office
  const w=office?.width??3.761,style={ink:white,glow:true}
  if(office?.rtl)style.rtl=true
  else if(office)style.metro='badge'
  box(mid,depth+.067,2.542,w+.203,.193,.586,paint,T.enamel)
  tile.label(q(mid,depth+.171),u,y+(office?2.576:2.618),w,office?.522:.438,
    office?.text??title,paint,flip,style,!!office)
  for(const sign of [-1,1]){
    const x=mid+sign*(dw*.5+.132)
    box(x,.111,.054,.171,.247,2.616,frame)
    const a=mid+sign*span*.416
    // The old bracket anchors lie inside the two outermost panes.
    // Carry each regional truss from the masonry beside the jamb.
    const anchor=hall?mid+sign*(len*.5-.55):a
    m.beam(pt(anchor,.054,2.379),pt(a,depth,2.701),.091,frame,T.wood,5)
    n.box(q(mid+sign*1.451,depth*.61),y+2.56,.479,.091,.177,0xffefc7,T.shopLamp,u)
    if(port||house){
      const X=mid+sign*(port?4.826:3.424)
      const p=i=>pt(X+.477*Math.cos(i*TAU/16),.184,1.681+.477*Math.sin(i*TAU/16))
      box(X,.086,1.047,.438,.112,1.264,navy,T.siding)
      for(let i=0;i<16;i++)n.beam(p(i),p(i+1),.127,i%4?0xe3662e:white,T.enamel,7)
    }else if(hut){
      for(const offset of [-.121,.121]){
        const X=mid+sign*3.666+offset
        n.beam(pt(X,.149,.096),pt(X-.376*sign,.149,2.131),.087,white,T.fir,4)
        n.beam(pt(X-.376*sign,.149,2.131),pt(X-.414*sign,.211,2.316),.086,trim,T.enamel,4)
        box(X-.233*sign,.192,1.076,.119,.083,.237,iron,T.metal)
      }
    }else if(!hall?.shade){
      for(let j=0;j<4;j++){
        const X=mid+sign*(2.579+j*.968)
        m.beam(pt(X-.388,depth,2.572),pt(X,depth,2.416),.055,cream,T.metal,5)
        m.beam(pt(X+.388,depth,2.572),pt(X,depth,2.416),.055,cream,T.metal,5)
      }
    }
  }
  hall?.shade?.(tile,wall,span,depth,w)
  door.awning={p:q(mid,depth),y:y+2.562,depth,span,left:tile.h(q(mid-span/2,depth)),right:tile.h(q(mid+span/2,depth))}
  door.shopLamp={kind:'fascia',p:q(mid,depth*.61),y:y+2.567,out:door.out,gap:1.451}
}
