import {at,scale} from '../geo.js'
import {T} from '../surfaces.js'
import {facadeSpace} from '../facade-space.js'
import {campusShade} from './campus.js'
import {campusGate} from './arabian-campus-gates.js'
import {campusRoof} from './arabian-campus-roofs.js'

const sides=[-1,1],brass=0xcb9852
const accents={
  observatory:[0x285675,0xc99f54],ateliers:[0xa35031,0xe9b053],botanical:[0x2a6658,0xe1b166],
  conservatoire:[0x82442b,0xe6b56b],emergency:[0x20616e,0xcba873],children:[0x256b78,0xe1b053],
  school:[0x715137,0xd88c4c],hospital:[0x265570,0xedc675]
}
const enamel=[0x3b8582,0xc4603b,0xe2ac3d,0x3a6285,0x498464]

// Angled concrete hoods turn into a broad horizontal sunshade on the
// hospital wings. They begin above the full cut in the breakable glass.
function hood(tile,w,o,style,d){
  const {q,u,dy,y}=w,{x,base,h,level,k,w:width}=o
  const m=tile.base,n=tile.near,half=width/2
  const bottom=base+h+.041,high=y+(level+1)*dy-.117
  const rise=high-bottom,foot=level?d*.658:Math.min(.213,d)
  const shade=scale(style.stone,.748)
  const tone=style.play?enamel[(k+style.phase+level)%5]:style.trim
  m.panel(q(x,foot),u,base-.139,width+.171,.123,style.stone,T.ashlar)
  n.flat(q(x,foot*.5),u,base-.014,width+.167,foot,shade,T.ashlar)
  for(const side of sides){
    const a=x+side*(half+.039)
    m.wall(q(a,.052),q(a,foot),base-.031,h+.049,shade,T.ashlar)
    n.panel(q(a,foot+.019),u,base-.064,.074,h+.081,tone,T.enamel)
  }
  if(rise<.141)return
  const r=Math.min(w.len/w.cols*.5-.113,half+.284)
  if(style.medical){
    m.flat(q(x,d*.5),u,bottom,2*r,d,shade,T.slab)
    m.panel(q(x,d),u,bottom,2*r,rise,style.stone,T.precast)
    const offset=(k+style.phase)%3
    if(style.play||!offset){
      const col=style.play?tone:style.accent
      n.panel(q(x,d+.012),u,bottom+.093,2*r-.091,rise-.193,col,T.screen,6,1)
    }
    n.panel(q(x,d+.019),u,bottom,2*r,.066,tone,T.enamel)
    return
  }
  if(style.arcade){
    // Carve a broad arch in the wings of the garden schools.
    const rim=(i,h,z)=>at(q(x+r*Math.cos(Math.PI*i/6),z),bottom+h)
    for(let i=0;i<6;i++){
      const point=(i,z)=>rim(i,rise*.873*Math.sin(Math.PI*i/6),z)
      const a=point(i,d),b=point(i+1,d)
      m.quad(a,b,rim(i+1,rise,d),rim(i,rise,d),tone,T.ashlar)
      m.quad(a,b,point(i+1,.045),point(i,.045),shade,T.ashlar)
      n.quad(point(i,d+.012),point(i+1,d+.012),rim(i+1,b[1]-bottom+.068,d+.012),rim(i,a[1]-bottom+.068,d+.012),brass,T.brass)
    }
    return
  }
  for(const sign of sides){
    const a=x+sign*r,shoulder=x+sign*r*(style.fold?.39:.663)
    const edge=(x,h,z=d)=>at(q(x,z),h)
    const b=style.fold?bottom+.043:bottom+rise*.163,lift=rise*(style.fold?.782:.647)
    m.quad(edge(a,b),edge(shoulder,bottom+lift),edge(shoulder,high),edge(a,high),tone,T.ashlar)
    m.quad(edge(a,b),edge(shoulder,bottom+lift),edge(shoulder,bottom+lift,.042),edge(a,b,.042),shade,T.ashlar)
    n.quad(edge(a,b,d+.009),edge(shoulder,bottom+lift,d+.009),edge(shoulder,bottom+lift+.066,d+.009),edge(a,b+.066,d+.009),brass,T.brass)
  }
  const widthTop=2*r*(style.fold?.39:.663),b=bottom+rise*(style.fold?.782:.647)
  m.flat(q(x,d*.5),u,b,widthTop,d,shade,T.slab)
  m.panel(q(x,d),u,b,widthTop,high-b,tone,T.ashlar)
}

// Surround the classroom banks with paired piers. Below head height,
// the first floor rests on shallow pilasters outside the pedestrian way.
function campusWall(tile,f,hall,w,name,door){
  const {q,u,front,mid,dw,len,cols,dy,levels,windows,y,top}=w
  const m=tile.base,n=tile.near,style=hall.style
  const {stone,trim,accent,medical,play,id,phase}=style
  let shade
  if(front){
    if(door)door.venueLeaf=medical?'ar-hospital':'ar-school'
    const mapped=tile.ids?.get(f.id.replace(/\/main$/,'/use'))?.tags.name
    const title=mapped||f.tags.name||(medical?'مستشفى':'مدرسة')
    shade=campusShade(tile,w,hall.campus?name:title,id,hall.campus?door:undefined)
    if(shade)shade.title=title
  }
  const {gap}=facadeSpace(f,w,tile.blocks,2.718)
  if(gap<.357)return
  const step=len/cols,depth=Math.min(gap-.131,front?style.depth:style.depth*.587)
  const foot=Math.min(.241,depth)
  for(const o of windows)hood(tile,w,o,style,depth*.907)
  for(let i=0;i<=cols;i++){
    const corner=!i||i===cols,heavy=corner||(i+phase)%(medical?3:2)===0
    const x=corner?i?len-.117:.117:i*step
    const width=corner?.219:heavy?.286:.116
    const d=heavy?depth:depth*.747
    const tone=play?enamel[(phase+i)%5]:heavy?stone:trim
    const low=y+2.575
    if(!(front&&Math.abs(x-mid)<dw*.5+.262)){
      m.box(q(x,foot*.5),y+.008,width,2.591,foot,heavy?stone:tone,T.ashlar,u)
      if(heavy)n.panel(q(x,foot+.018),u,y+.289,width*.695,2.183,trim,T.screen,1,12)
    }
    m.panel(q(x,d),u,low,width,top-low,tone,T.ashlar)
    for(const sign of sides){
      const px=x+sign*width*.5
      m.wall(q(px,.041),q(px,d),low,top-low,heavy?stone:trim,T.slab)
    }
    if(heavy){
      n.panel(q(x,d+.013),u,low+.111,width*.641,top-low-.216,play?stone:accent,T.azulejo,1,levels*11)
      n.panel(q(x,d+.019),u,low+.078,width*.206,top-low-.163,brass,T.brass)
    }
  }
  // Leave an open break at the canopy. Each sunshade has a soffit and
  // a narrow ceramic coping facing the pavement.
  for(let i=1;i<=levels;i++){
    const cap=i===levels,b=y+i*dy-.102
    const z=depth+.043,h=cap?.356:medical?.531:.43
    const strips=shade&&i===1?[[0,mid-shade.w*.5],[mid+shade.w*.5,len]]:[[0,len]]
    for(const [a,e] of strips){
      const width=e-a,x=(a+e)/2
      m.panel(q(x,z),u,b,width,h,cap?trim:stone,T.ashlar)
      m.flat(q(x,z*.5),u,b,width,z,scale(stone,.673),T.ashlar)
      n.flat(q(x,z*.5),u,b+h,width,z,stone,T.ashlar)
      n.panel(q(x,z+.021),u,b+.039,width,h-.104,cap?brass:trim,T.fret,Math.ceil(width/.395),1)
      n.panel(q(x,z+.028),u,b+h-.066,width,.052,accent,T.enamel)
    }
  }
  if(shade)campusGate(tile,w,hall,shade,shade.title,gap)
}

export function arabianCampus(frame,plan,venue,city,regional,type){
  const id=venue?.model.id||type
  if(!accents[id]||frame.w<7.5||frame.d<5.75)return
  const medical=type==='hospital',play=id==='children'||id==='ateliers'
  const [trim,accent]=accents[id]
  const stone=medical?0xf5ecd8:city.port?0xf3e7c9:city.arid||city.mountain?0xe1bc87:0xeacfa1
  const ink=scale(trim,.688),fold=id==='ateliers'||id==='conservatoire'
  const depth=city.hot||regional?.medina?1.336:city.port?1.141:city.frozen?.812:1.013
  const arcade=id==='botanical'||id==='school'
  const style={id,medical,play,fold,arcade,stone,trim,ink,accent,depth,phase:(city.key>>>9)%5}
  const finish={c:medical?stone:scale(stone,fold?.879:.967),tex:medical?T.precast:T.limewash,trim}
  const model={draw:k=>campusRoof(k,venue?.model,style)}
  return {...frame,rise:plan.rise,style,model,finish,front:campusWall,campus:!!venue}
}
