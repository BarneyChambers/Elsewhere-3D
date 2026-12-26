import {Form,ring,signed,mix} from '../infected-form.js'
import {limit,tint} from './tailor.js'

const rubber=0x292725,edge=0x4a4236,ground=0x1e1c1a,brass=0xa08c63
const lift=t=>limit((t-.23)/.12)*limit((.56-t)/.16)

// Follow the same last, floor contacts, toe break and rocker as the
// plain sole. Each tread has a low pad and a chamfer to catch grazing
// light from the side. Recess the arch and keep the toe clear in swing.
export function tread(b,j,c,last,width,centre,at,spring,height){
  const atLast=f=>{
    let k=1
    while(k<last.length-1&&last[k][0]<f)k++
    const [a,w,,d]=last[k-1],[z,u,,q]=last[k],t=(f-a)/(z-a)
    return [centre(f,mix(d,q,t)),width*mix(w,u,t),at(f)+(f-.5)*5]
  }
  const welt=tint(c,.76)
  const bands=last.map(([f])=>{
    const [x,w,z]=atLast(f),y=spring(f)
    const h=7+6*lift(f)
    const edgeRow=[[.82,h,ground],[.98,h+1,rubber],[1,h+6,edge],
      [.985,height-9,rubber],[1.022,height-6,welt],[1.018,height-3,tint(c,1.12)],
      [.955,height-1,welt],[.85,height+4,rubber]]
    const row=q=>edgeRow.map(([u,v,col])=>b.add(j,col,x+q*w*u,y+v,z))
    return row(-1).concat(row(1).reverse())
  })
  // At the ends carry each strip straight across the toe/heel. A fan
  // would drag the bottom colour and normal up through all eight bands.
  Form.prototype.loft.call(b,bands,0)
  for(const q of [-1,1]){
    const ring=bands.at(q<0?0:-1),row=ring.slice(0,8)
    const other=ring.slice(8).reverse()
    for(const id of ring){
      const n=b.normals[id]
      n.set(n.x*.4,n.y,q*.92).normalize()
    }
    b.join(row,other,true)
  }
  const pads=[[.018,.091],[.105,.181],[.197,.264],[.283,.354],[.393,.461],
    [.482,.552],[.575,.649],[.665,.737],[.756,.825],[.847,.904],[.924,.979]]
  for(const [a,z] of pads){
    const rows=[a,z].map(f=>{
      const [x,w,d]=atLast(f),y=1+spring(f)+7*lift(f)
      return [[-.97,3],[-.87,0],[.87,0],[.97,3],[1,8],[-1,8]].map(([s,h])=>
        b.add(j,h<4?ground:edge,x+s*w,y+h,d))
    })
    Form.prototype.loft.call(b,rows)
  }
}

export function ankleTrim(b,j,c,x,top,path){
  const dark=tint(c,.52),lip=tint(c,.78)
  // Side panels and an external counter around the heel. Keep the
  // eyelet edges on the front and a pull tab at the centre of the rear.
  let low
  for(const [y,w,d,,z] of path){
    const next=[]
    for(let k=-7;k<=7;k++){
      const a=Math.PI+k*.339,t=Math.abs(k/7)
      const h=y+(k===0?1:0)-Math.max(0,y-115)*(.19-.16*t)
      const col=t===1?dark:t>.81?lip:k===0?dark:y<=96?lip:c
      next.push(b.add(j,col,x+(w+3)*signed(Math.sin(a),.92),h,z+(d+4)*signed(Math.cos(a),.92)))
    }
    if(low)b.join(low,next,true)
    for(const [k,i] of next.entries()){
      const a=Math.PI+(k-7)*.339
      b.normals[i].set(Math.sin(a),.17,Math.cos(a)).normalize()
    }
    low=next
  }
  if(top<175)return
  const h=top-25
  const collar=path.at(-1)
  const [,radius,deep,,z]=collar
  b.loft(j,lip,[
    [top-26,radius+3,deep+2,x,z,dark],[top-22,radius+6,deep+4,x,z,lip],
    [top-15,radius+6,deep+4,x,z],[top-9,radius+4,deep+2,x,z,dark],
    [top-6,radius,deep,x,z]
  ],16,.9,0)
  b.loft(j,lip,[[h-15,12,5,x,-61,dark],[h-4,12,6,x,-65],[h+5,14,7,x,-67],
    [h+14,13,6,x,-65,dark],[h+22,11,5,x,-57]],8,.51)
  for(const q of [-1,1]){
    b.tube(j,lip,[[x+25*q,100,72],[x+26*q,136,65],[x+25*q,h,65]],5,5)
    for(let k=118;k<top-19;k+=23){
      const z=69+5*limit((142-k)/22)
      b.tube(j,brass,[[x+24*q,k,61],[x+24*q,k,z+2]],5.3,7)
      b.tube(j,dark,[[x+24*q,k,z+2],[x+24*q,k,z+3]],3.5,6)
      if(k+23<top-19)b.tube(j,0x403025,[
        [x+24*q,k,z+4],[x,k+11,z+6+q*2],[x-24*q,k+23,73]
      ],2.5,5)
    }
  }
}

export function crossedLaces(b,j,base,at,width,ankle,centre){
  let prev
  for(const [f,h,shift] of [[.697,.53,0],[.63,.62,-.04],[.569,.72,-.065],[.51,.81,-.09],[.455,.918,-.079]]){
    const y=base(f)+h*ankle,d=at(f),gap=width*(.31+.18*(.7-f))
    const a=centre(f,shift)
    for(const q of [-1,1]){
      b.tube(j,brass,[[a+q*gap,y-10,d],[a+q*gap,y-2,d+2]],5.7,7)
      b.tube(j,ground,[[a+q*gap,y-2,d+2],[a+q*gap,y-.6,d+2.5]],3.3,6)
      if(prev)b.tube(j,0x493424,[
        [a+q*gap,y,d+3],[(a+prev.a)*.5,(y+prev.y)*.5+4.5+q*2,(d+prev.d)*.5+1],
        [prev.a-q*prev.gap,prev.y,prev.d+3]
      ],2.8,5)
      else if(q<0)b.tube(j,0x493424,[[a-gap,y,d+3],[a,y+4,d+4],[a+gap,y,d+3]],2.8,5)
    }
    prev={a,y,d,gap}
  }
}

export function vampTrim(b,j,c,ankle,last,width,centre,base,at){
  // Turn the toe leather over a reinforced rubber bumper. A higher
  // last at the front keeps the lower edge inside the stitched welt.
  const body=tint(c,.59),welt=tint(c,.81)
  const rows=last.filter(([f])=>f>=.732).map(([f,w,h,d],k)=>ring(16,(u,y)=>{
    const top=Math.max(0,y),toe=limit((f-.84)/.1)
    const rim=base(f)+(y<0?y*9:top**.78*(ankle*h+2.5))
    const color=k===0?welt:toe>.5&&top<.42?rubber:body
    return b.add(j,color,centre(f,d)+signed(u,.88)*width*w*(.989+toe*.028),rim,at(f)+1.8,
      top<.27?.64:1)
  }))
  Form.prototype.loft.call(b,rows,2)
  const [f,w,h,d]=last.find(([f])=>f===.732)
  const cap=Array.from({length:11},(_,k)=>{
    const a=(k/10-.5)*Math.PI
    return [centre(f,d)+signed(Math.sin(a),.88)*width*w,base(f)+Math.cos(a)**.78*(ankle*h+3),at(f)+3]
  })
  b.tube(j,welt,cap,2.1,4)
}
