import {add,at,normal,scale} from './geo.js'
import {T} from './mesh.js'

// In the window shader, shop panes have a separate set of styles from
// the residential blinds. The negative offsets also survive a break.
export const tradePane={salon:1,jeweller:2,dining:3}

// The trade belongs to the surveyed business. A shop name or a building
// colour alone cannot tell a hairdresser from a grocer.
export function shopFront(t){
  if(t.shop==='hairdresser'||t.shop==='barber')return 'salon'
  if(t.shop==='jewelry'||t.shop==='watches')return 'jeweller'
  if(t.amenity==='restaurant'||t.amenity==='cafe'||t.amenity==='pub')return 'dining'
}

// Change the street silhouette without moving the actual address, hinge
// or pavement approach. All accents mount above or beside the doorway.
export function tradeTrim(tile,kind,q,u,y,mid,dw,len,paint){
  const n=tile.near
  const side=mid>len/2?-1:1
  const edge=mid+side*(dw*.5+.148)
  const brass=0xd4ab67,metal=0x353c3a
  if(kind==='salon'){
    // Two narrow enamel spirals wind around a white tube. Build the
    // stripes into the same surface to avoid layers fighting at distance.
    const pole=q(edge,.439),v=normal(u),base=y+1.21
    const point=(i,t)=>{
      const a=i*Math.PI/6+t*.55
      return at(add(add(pole,u,.119*Math.cos(a)),v,.119*Math.sin(a)),base+.12*t)
    }
    for(let i=0;i<12;i++)for(let j=0;j<8;j++){
      const tone=[0x99322e,0xf2eee2,0x32567b,0xf2eee2][Math.floor(i/3)]
      n.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),tone)
    }
    for(const h of [base-.06,base+.96]){
      n.pole(pole,h,.071,.136,metal,T.metal,10)
      n.beam(at(q(edge,.12),h+.035),at(pole,h+.035),.036,metal,T.metal,5)
      n.pole(pole,h+.014,.025,.14,brass,T.brass,10)
    }
    n.pole(pole,base+1.027,.088,.124,0xe6d5aa,T.solid,10,.065)
    // Recessed lintel and cream fluting on the two painted pilasters.
    for(const dir of [-1,1]){
      const x=mid+dir*(dw*.5+.138)
      for(const off of [-.063,0,.063])n.box(q(x+off,.254),y+.279,.018,1.97,.027,0xe2cfad,T.wood,u)
    }
  }else if(kind==='jeweller'){
    const dark=scale(paint,.45)
    for(const dir of [-1,1]){
      const x=mid+dir*(dw*.5+.146)
      n.box(q(x,.205),y+.18,.225,2.148,.119,dark,T.metal,u)
      for(const off of [-.081,.081])n.box(q(x+off,.271),y+.205,.019,2.12,.014,brass,T.brass,u)
    }
    // Shallow stepped hood and a faceted gilt stone above the handle.
    for(let i=0;i<3;i++){
      n.box(q(mid,.309+.066*i),y+2.282+i*.079,dw+.456+i*.194,.081,.59+.125*i,
        i===1?brass:dark,T.metal,u,true)
    }
    const mark=(x,h)=>at(q(edge+x,.305),y+1.81+h)
    const a=mark(-.153,.061),b=mark(-.078,.153),c=mark(.078,.153),d=mark(.153,.061),e=mark(0,-.13)
    for(const [l,r] of [[a,b],[b,c],[c,d],[d,e],[e,a],[a,d],[b,e],[c,e]]){
      n.beam(l,r,.012,brass,T.brass,4)
    }
  }else if(kind==='dining'){
    for(const dir of [-1,1]){
      const p=mid+dir*(dw*.5+.15),shade=q(p,.372)
      n.box(q(p,.189),y+1.457,.15,.517,.15,metal,T.metal,u)
      n.beam(at(q(p,.156),y+1.884),at(shade,y+1.957),.021,metal,T.metal,5)
      n.pole(shade,y+1.85,.134,.127,metal,T.metal,6,.035)
      n.pole(shade,y+1.601,.249,.083,0xffc97f,T.light,6,.115)
      n.pole(shade,y+1.57,.034,.1,metal,T.metal,6)
      n.pole(shade,y+1.51,.06,.021,brass,T.brass,6,.045)
    }
  }
}

// Merge the actual column and opening footprints before looking for a
// display pier. Avoid allocating a frame unless its whole outline fits.
export function posterSpace(holes,len,posts=[]){
  const cuts=holes.map(h=>{
    const gap=h.door?.349:.224
    return [h.x-h.w*.5-gap,h.x+h.w*.5+gap]
  })
  cuts.push(...posts)
  cuts.sort((a,b)=>a[0]-b[0])
  cuts.push([len-.27,len])
  let start=.27,best=0,centre=0
  for(const [a,b] of cuts){
    if(a-start>best){best=a-start;centre=(a+start)*.5}
    start=Math.max(start,b)
  }
  if(best>.514)return {centre,w:Math.min(.89,best-.147)}
}

// Below a deep canopy the main lettering disappears above the camera.
// Suspend a smaller enamel plate over the display beside the entrance.
export function approachName(tile,q,u,flip,y,mid,dw,centre,span,title,ink,trim){
  const left=centre-span*.5+.3,right=centre+span*.5-.3
  const side=right-mid>=mid-left?1:-1
  const room=Math.max(right-mid,mid-left)-dw*.5-.291
  if(room<1.19)return
  const width=Math.min(1.78,room),x=mid+side*(dw*.5+.291+width*.5)
  const m=tile.base
  m.box(q(x,.42),y+2.024,width,.291,.079,ink,T.metal,u,true)
  tile.label(q(x,.468),u,y+2.041,width-.044,.254,title,ink,flip,{ink:0xffebbb})
  for(const s of [-1,1])m.pole(q(x+s*width*.38,.42),y+2.313,.055,.021,trim,T.brass,4)
}
