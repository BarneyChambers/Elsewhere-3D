import {Form,mix,ring,signed} from '../infected-form.js'
import {printPanel} from './fabric.js'
import {tint,limit} from './tailor.js'
import {ankleTrim,tread,vampTrim,crossedLaces} from './work-boot.js'

const flex=(x,a,b)=>limit((x-a)/(b-a))
const steel=0x96928c

// The last course of leather shares the trouser edge in bind space
// and in motion. Separate vertices keep dye, print and normals on
// their own side. Neither layer needs a cap across the join.
export function fittedShaft(b,j,c,path,power,skip){
  const {rim}=b.cuff
  const bands=path.map(([y,w,d,x,z=0,color=c],r)=>ring(rim.length,(a,h)=>
    b.add(j,color,x+signed(a,power)*w,y,z+signed(h,power)*d,r===0?.86:1)))
  bands.push(rim.map(i=>{
    const k=b.pin(b.points[i].clone(),b.rig.slice(4*i,4*i+4),0,1,0,b.offset)
    b.paint(c,.68)
    return k
  }))
  return Form.prototype.loft.call(b,bands,1,skip&&((r,k)=>r<path.length&&skip(r,k,rim.length)))
}

// Shoe lasts run heel-to-toe. Each section defines the waist, outside
// edge, instep, toe spring and lateral bias. A horizontal oval would make
// the heel as high and wide as the toe and disconnect it from the ankle.
// t, half-breadth, height above sole, medial displacement
const last=[
  [0,.31,.73,0],[.034,.63,.86,0],[.115,.79,.91,0],[.221,.81,.92,0],
  [.327,.79,1.02,0],[.408,.80,1,-.07],[.51,.88,.81,-.09],[.63,.976,.62,-.04],
  [.732,1,.48,.035],[.823,.96,.4,.071],[.908,.81,.36,.12],[.963,.57,.29,.16],
  [.99,.34,.18,.186],[1,.09,.08,.198]
]
export function lastMesh(b,g,s,shape,skin,sole){
  const [h,w,l,t,kind]=shape
  const j=(s===1?'Left':'Right')+'Foot',x=99*s,c=g.color
  const light=['lace','mesh','stripe','stud'].includes(kind)
  const low=kind==='welt'||kind==='strap'
  const boot=h>156
  const long=['western','plate','welt'].includes(kind)
  const ankle=boot?95:skin?89:low?73:84
  const size=b.person.female?.929:1
  const soleHeight=skin?1:Math.min(34,t)*(light?.85:.91)
  const width=Math.max(43,w*(boot?.862:.89))*size
  const length=(l+76)*size
  const at=f=>length*f-73*size
  if(!b.close){
    const rim=boot?h:Math.max(91,h)
    const z=length*.5-73*size
    const shade=skin?c:sole
    const low=b.far
    const base=[[2,width,length*.48,x,z,shade],
      ...(!low?[[soleHeight,width,length*.49,x,z,shade]]:[]),
      [soleHeight+28,width*.94,length*.477,x,z]]
    // One continuous low-detail last from sole to hem. The instep
    // ring is also the base of the shaft, anchored to the foot.
    if(b.cuff&&!skin)return fittedShaft(b,j,c,[...base,[soleHeight+74,width*.87,61,x,5]],.8)
    b.loft(j,c,[...base,[soleHeight+57,width*.85,length*.31,x,z*.41],
      [soleHeight+78,width*.87,56,x,0]],12,.8)
    if(!skin&&(boot||!low)){
      const calf=(s===1?'Left':'Right')+'UpLeg'
      b.loft(calf,c,[[52,width*.79,55,x],[rim-3,width*(h>201?1.11:.94),h>201?76:59,x,h>201?6:0]],12,.89)
    }
    return
  }
  const n=12
  const fitted=b.hero&&g.id==='workBoots'&&!skin
  const knots=fitted?last:last.filter((_,i)=>![3,5,12].includes(i))
  const loft=(bands,caps=3)=>Form.prototype.loft.call(b,bands,caps)
  const spring=f=>Math.max(0,(f-.764)*58)+Math.max(0,(.071-f)*61)
  const base=f=>soleHeight+spring(f)
  const centre=(f,k)=>x-s*width*(k+(long?.045*flex(f,.73,1):0))
  if(fitted)tread(b,j,c,last,width,centre,at,spring,soleHeight)
  else if(!skin){
    const rows=knots.map(([f,breadth,,shift])=>ring(n,(sin,cos)=>{
      const heel=1-flex(f,.23,.38),toe=flex(f,.4,.62)
      const bevel=1-.055*Math.abs(cos)
      const y=spring(f)+(cos>0?soleHeight*(.57+.53*cos**.31):
        (4+(low?13:5)*(1-heel-toe))*(1-(-cos)**.33)+1+Math.max(0,t-39)*(1-heel)+
          (low?12:4)*(1-heel-toe))
      const shade=cos<-.6?.48:cos<-.15?.75:cos>.72?.77:1
      return b.add(j,sole,centre(f,shift)+signed(sin,.41)*width*breadth*bevel,y,at(f)+(f-.5)*4,shade)
    }))
    loft(rows)
  }
  const vamp=knots.map(([f,breadth,high,shift])=>ring(n,(sin,cos)=>{
    const box=long?1-.26*flex(f,.69,1):1
    const a=centre(f,shift)+signed(sin,.88)*width*breadth*.965*box
    const crown=ankle*high
    const y=base(f)+(cos>=0?crown*cos**.78:Math.max(-soleHeight*.39,cos*12))
    const dark=cos<.24?.68:1
    return b.add(j,c,a,y,at(f),fitted?dark*(.83-.19*flex(f,.76,.9)):dark)
  }))
  loft(vamp)
  if(skin)return
  const calf=(s===1?'Left':'Right')+'UpLeg'
  const top=b.cuff?.hem??(boot?h:Math.max(94,Math.min(139,h))),tall=h>215
  const neck=boot?width*.94:Math.max(45,width*.95)
  const shade=tint(c,.54)
  const path=boot?
    [[64,neck*.84,61,x,7],[96,neck,67,x,3],[122,neck*.95,66,x,3]]:
    [[48,neck*.93,57,x],[top-18,neck,64,x],[top-4,neck+1,62,x],[top,neck,59,x]]
  if(boot){
    if(tall){
      path.push([158,neck*.96,64,x,4])
      if(192<top-15)path.push([192,neck+3,69,x,6])
    }
    // Leave space for the turn under a loose cuff. Only an exposed
    // shaft flares out around the calf and has a darker collar.
    if(b.cuff&&!b.cuff.tucked)path.push([top-5,neck,67,x,6])
    else path.push([top-10,neck+(tall?9:4),tall?82:72,x,tall?9:3],
      [top-(b.cuff?4:0),neck+(tall?8:3),tall?81:69,x,tall?9:3,b.cuff?shade:c])
  }
  const rows=b.cuff?fittedShaft(b,calf,c,path,.92):b.loft(calf,c,path,16,.92)
  if(fitted)ankleTrim(b,calf,c,x,top,path)
  else if(tall&&['steel','lace'].includes(kind)){
    rows.forEach((row,r)=>row.forEach((i,k)=>{
      // Keep the back of the boot free of eyelets.
      const angle=2*Math.PI*k/row.length
      const u=Math.sin(angle)
      const v=.19+.79*(h-(path[r]?.[0]??top))/(h-55)
      printPanel(b,i,'boot',Math.cos(angle)<-.1?(u<0?.033:.967):.5+.475*u,v)
    }))
  }
  if(b.far)return
  const [rim,radius,deep,,z=0]=path.at(-1)
  if(!b.cuff)b.loft(calf,shade,[[rim-8,radius+1,deep+2,x,z],[rim-2,radius+2,deep+2,x,z],[rim+1,radius,deep,x,z]],14,.91,0)
  if(fitted){
    vampTrim(b,j,c,ankle,last,width,centre,base,at)
    crossedLaces(b,j,base,at,width,ankle,centre)
    return
  }
  if(kind==='steel'){
    const cap=knots.filter(([t])=>t>.72).map(([f,w,h,d])=>ring(n,(a,y)=>
      b.add(j,tint(c,.74),centre(f,d)+signed(a,.88)*width*w*.985,base(f)+Math.max(0,y)**.78*(ankle*h+1.4),at(f)+1)))
    loft(cap,2)
  }
  if(kind==='strap')b.tube(j,shade,[[x-width*.8,61,45],[x,soleHeight+ankle+6,49],[x+width*.8,61,45]],9)
  if(boot&&['western','fire'].includes(kind)){
    for(const q of [-1,1])b.tube(calf,tint(c,1.38),[[x+q*48,top-26,69],[x,top-92,91]],4)
    return
  }
  if(light||kind==='steel'||kind==='welt'){
    const lace=light?tint(sole,.76):tint(c,.56)
    const loops=5
    for(let k=0;k<loops;k++){
      const f=.655-.263*k/(loops-1)
      const v=at(f),gap=(.29+.09*k/loops)*width
      const high=base(f)+ankle*(.58+(.655-f)*1.67)
      const dir=k%2?1:-1
      const left=high-4-dir*3,right=high-4+dir*3
      b.tube(j,lace,[[x-gap,left,v+dir*5],[x,high+1,v],[x+gap,right,v-dir*5]],light?2.7:2,4)
      if(b.close&&boot)for(const q of [-1,1])
        b.ball(j,steel,x+q*gap,q>0?right:left,v-dir*5*q,3.9,3.3,3.7,4)
    }
    if(b.close&&boot)for(let k=139;k<top-12;k+=26){
      const forward=mix(69,deep+z,flex(k,139,top))
      b.tube(calf,lace,[[x-19,k-6,forward-3],[x,k+2,forward+2],[x+19,k+9,forward-3]],3,4)
    }
    if(light){
      for(const q of [-1,1]){
        const side=width*q
        b.tube(j,tint(c,.64),[[x+side*.75,64,-36],[x+side*.79,48,24],[x+side*.94,43,95]],2.7,4)
        if(kind==='mesh'||kind==='stripe')b.tube(j,tint(sole,.76),
          [[x+side*.81,46,14],[x+side*.79,68,33],[x+side*.81,50,69]],4,4)
      }
    }
  }
}

export const heelRim=153
// A raised last slopes continuously from the heel counter to the ball.
// The heel itself is fixed to the hindfoot while the sole bends at the toe.
export function pump(b,g,s){
  const col=g.color,rubber=tint(col,.43),x=99*s
  const j=(s>0?'Left':'Right')+'Foot'
  const profile=[
    [-64,12,72,49],[-56,31,69,72],[-41,38,66,81],[-14,40,58,84],[8,39,44,93],
    [39,39,26,88],[68,43,9,75],[93,46,3,59],[121,49,2,49],[141,47,3,42],
    [167,42,6,36],[190,29,9,31],[207,14,13,22],[213,5,15,14]
  ]
  const rows=b.close?profile:profile.filter((_,i)=>i%2===0||i===profile.length-1)
  const loft=(color,shoe)=>{
    const bands=rows.map(([z,width,y,height])=>ring(b.count(12,8,6),(a,d)=>{
      const side=signed(a,shoe?.83:.61)
      const xx=x+side*width*(shoe?.96:1)-s*flex(z,121,203)*9
      const v=shoe?y+9+signed(d,d>0?.8:.34)*(d>0?height-11:3):y+4+signed(d,.35)*4
      return b.add(j,color,xx,v,z,d<0?.61:1)
    }))
    Form.prototype.loft.call(b,bands,3)
  }
  loft(rubber,false)
  loft(col,true)
  b.loft(j,col,[[2,9,11,x,-42,rubber],[9,10,11,x,-42],[47,13,16,x,-39],
    [65,24,28,x,-34],[74,31,33,x,-32]],10,.81)
  b.loft((s>0?'Left':'Right')+'UpLeg',col,[[83,43,56,x],[111,42,53,x],[136,39,47,x],
    [heelRim-5,39,46,x],[heelRim,39,46,x,0,rubber]],14,.94)
}

// Heel to metatarsals. Sections are in foot space so the upper ankle
// overlaps the shin, and the toe bases pick up the foot's flexion.
// z, half-width, floor, instep, outward shift of the centre line
const arch=[
  [-66,8,17,47,1],[-61,21,7,66,1],[-47,31,2,85,0],[-31,35,1,95,0],
  [-12,36,2,97,0],[5,37,4,92,1],[21,37,7,83,2],[42,38,8,72,3],
  [61,41,6,62,3],[83,46,2,53,1],[105,50,1,45,-2],[122,49,1,39,-3],
  [134,45,2,33,-6],[144,30,3,27,-17]
]
const sockTip=[[156,36,2,28,-10],[172,28,3,27,-18],[184,12,6,22,-29],[187,5,9,18,-31]]
const toes=[[-38,14,189,16],[-14,10.9,186,13],[6,9.9,177,12],[23,8.8,166,11],[38,7.9,150,10]]
export function barefoot(b,g,s,rise){
  const j=(s>0?'Left':'Right')+'Foot',x=99*s,c=g.color,size=b.person.female?.929:1
  const sock=!!g.id
  const at=(side,y,z,shade,color=c)=>b.add(j,color,x+s*size*side,Math.max(.85,rise+y-(rise?2:0)),z*size,shade)
  const shape=sock?arch.slice(0,-1).concat(sockTip):arch
  const bands=shape.map(([z,w,low,high,shift])=>ring(12,(sin,cos)=>{
    const inside=Math.max(0,-sin)
    const arching=inside*inside*flex(z,-15,31)*flex(z,105,39)
    const flat=cos>0?.42+.58*cos**.86:.42*(1-(-cos)**.45)
    const y=mix(low,high,flat)+arching*(cos<0?8:4)
    return at(shift+sin*(w+(sock?2:0)),y,z,.82+.16*cos)
  }))
  Form.prototype.loft.call(b,bands,3)
  if(sock)return
  // A separate, rounded distal joint for each toe. The first metatarsal
  // is larger and the little toe ends well behind the second.
  for(const [side,w,end,h] of toes){
    const base=side<15?126:side<30?121:109
    const rows=[[0,.91,1.01],[.35,1.02,1],[.53,.89,.87],[.75,.97,.93],[.94,.77,.69],[1,.32,.36]]
    const toe=rows.map(([v,width,height],r)=>ring(8,(sin,cos)=>{
      const y=h*(1+cos*height)+1.3+(r===2?1.3:0)
      return at(side*(.85+.15*v)+w*width*sin,y,mix(base,end,v),r===2?.78:.93+.09*cos)
    }))
    Form.prototype.loft.call(b,toe,2)
    const nail=b.person.loss?tint(c,1.15):tint(c,1.24)
    const edge=(f,height,width)=>[-1,0,1].map(k=>
      at(side*(.85+.15*f)+k*width*w,2.7+h*(height-.085*Math.abs(k)),mix(base,end,f),1,nail))
    const root=edge(.65,1.97,.51),tip=edge(.925,1.72,.48)
    b.join(root,tip,true)
    for(const i of root.concat(tip))b.normals[i].set(0,.945,.327)
  }
}

export function sandal(b,g,s,t,thong){
  const j=(s>0?'Left':'Right')+'Foot',x=99*s,c=g.color,size=b.person.female?.929:1
  const knots=[
    [-74,9,0],[-70,26,0],[-54,41,0],[-31,44,0],[3,45,1],[36,46,3],
    [69,54,1],[103,59,-1],[132,58,-3],[164,53,-6],[186,40,-12],[199,21,-17],[202,7,-20]
  ]
  const bands=knots.map(([z,w,d])=>ring(10,(sin,cos)=>{
    const rise=Math.max(0,z-153)*.082
    const side=d+signed(sin,.47)*w
    return b.add(j,cos>.7?tint(c,.69):0x282423,x+s*size*side,
      1+rise+(1+signed(cos,.3))*(t-1)*.5,z*size,cos<-.31?.65:1)
  }))
  Form.prototype.loft.call(b,bands,3)
  const point=(side,y,z)=>[x+s*side*size,y+t,z*size]
  if(thong){
    const post=point(-25,38,146)
    for(const side of [-1,1]){
      b.tube(j,c,[point(42*side,0,46),point(41*side,32,70),point(32*side-3,49,103),
        point(18*side-13,47,131),post],7,6)
    }
    b.tube(j,tint(c,.68),[point(-25,0,146),post],4,6)
    b.ball(j,tint(c,1.18),...post,9,7,9,6)
    return
  }
  for(const [z,w,h] of [[57,47,73],[117,55,47]]){
    const curve=Array.from({length:11},(_,i)=>{
      const a=Math.PI*(i*.1-.5),u=Math.sin(a),v=Math.cos(a)
      return ring(8,(sin,cos)=>{
        const d=sin*14
        const xx=u*(w+cos*3)+1
        const y=(h+cos*4-d*.36)*v**.8
        return b.add(j,c,...point(xx,y,z+d-6*u),Math.abs(sin)>.9?.61:1)
      })
    })
    Form.prototype.loft.call(b,curve,3)
    const buckle=point(w*.85+4,h*.59+1,z-5)
    b.box(j,steel,...buckle,8,12,28,0,0,s*.49)
  }
}
