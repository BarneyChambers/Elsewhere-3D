import {at,clamp,scale} from './geo.js'
import {T} from './mesh.js'
import {campusShade} from './venues/campus.js'
import {sweptEave} from './chinese-roofs.js'

const chalk=0xf2ecdc,bronze=0xc19057,slate=0x353f43
export function campusFinish(setting,hospital,id,seed){
  const modern=setting==='avenue',wharf=setting==='wharf',children=id==='children'
  const art=id==='ateliers'&&modern
  const tile=art?0xb24829:hospital?(children?0x217a83:0x15546a):modern?0xa33625:wharf?0x633423:0x884035
  const c=art?0xd8d4bd:hospital?0xe3ebe6:modern?0xbb6750:wharf?0xe4dac6:0xeeeade
  const tex=art?T.precast:hospital?T.wallTile:modern?T.brick:T.limewash
  const accent=hospital?(children?0xe79d32:0x348ca6):id==='botanical'?0x417665:modern?0xbf5a36:0xb1915c
  const trim=hospital?0x325362:modern?0x603222:0x4a3630
  const finish={c:scale(c,.97+(seed%4)*.012),trim,tex}
  return {finish,tile,accent,modern,wharf,art,side:seed%2?1:-1}
}

function facadeSpan(len,cols){
  return len*(cols%2?3:4)/cols
}

// Light enters through the open space beside each working school
// clock. The teaching block and gate share a pier grid even when the
// clock tower moves to one side of an art school.
function clockGate(k,hall,z,span,step){
  const {m,n,block,face,pt,q,top,u}=k
  const {art,modern,wharf,tile,accent}=hall
  const half=span*.5,x=art?hall.side*(half+step*.5):0
  const w=art?step:modern?3.29:2.333
  const h=art?4.56:modern?3.044:1.989
  const r=art?.947:modern?1.037:.707
  const post=art?0xd46336:tile
  const axis=[-u[0],-u[1]]
  const skin=modern?T.precast:T.limewash
  // All the upper masonry and clock mechanism are on the street side
  // of the roof perimeter, leaving the existing rooftop walk clear.
  block(x,z(.573),h-r-.519,w,1.09,2*r+.943,post,modern?T.brick:T.wood)
  block(x,z(.694),h+r+.347,w+.42,1.366,.195,chalk,skin)
  block(x,z(.688),h+r+.511,w+.622,1.351,.167,art?tile:slate,T.enamel)
  for(const sign of [-1,1]){
    block(x+sign*(w*.5-.15),z(.535),-.03,.382,1.02,h+r+.566,post,modern?T.brick:T.wood)
    block(x+sign*(w*.5-.176),z(1.079),.036,.134,.119,h+r+.23,chalk,T.precast)
    block(sign*half,z(.433),-.174,.491,.838,art?2.807:2.026,post,skin)
    block(sign*half,z(.522),art?2.54:1.774,.824,.959,.218,accent,T.enamel)
    if(!art){
      const length=half-w*.5
      block(sign*(half-length*.5),z(.404),1.429,length,.783,.268,tile,T.wood)
      block(sign*(half-length*.5),z(.445),1.681,length,.847,.135,chalk,skin)
      if(n)for(let i=1;i<5;i++){
        const a=sign*(half-i*length/5)
        n.box(q(a,z(.411)),top+.477,.122,.974,.288,post,T.wood,u)
      }
    }
  }
  if(m){
    const centre=b=>pt(x,z(b),h)
    m.beam(centre(1.078),centre(1.211),r+.127,bronze,T.brass,16,r+.094,true)
    m.panel(q(x,z(1.224)),axis,top+h-r,2*r,2*r,chalk,T.clock)
    n.panel(q(x,z(.561)),axis,top+.508,w-.763,Math.max(.147,h-r-1.049),slate,T.screen,6,art?6:2)
  }
  if(art){
    const spacing=span*.25
    for(let j=0;j<4;j++){
      const left=-half+j*spacing,right=left+spacing
      const peak=left+spacing*.671
      const root=1.564
      for(const edge of [left,right]){
        face(pt(edge,z(.056),root),pt(edge,z(1.135),root),pt(peak,z(1.135),2.472),pt(peak,z(.056),2.472),
          j%2?chalk:0xe19b45,T.enamel,1,.51)
        m?.beam(pt(edge,z(1.137),root),pt(peak,z(1.137),2.472),.065,j%2?chalk:0xe19b45,T.enamel,4)
      }
      block(left,z(.486),.361,.161,.817,1.243,tile,T.metal)
      block((left+right)*.5,z(.554),1.409,spacing,1.087,.172,chalk,T.precast)
    }
  }else if(!modern){
    if(m)sweptEave({base:m,near:n},{u,q:(a,b)=>q(a,z(b)),cover:T.greyTile,flare:.774},
      0,w+.83,top+h+r+1.144,1.622,wharf?.671:.523,slate,tile)
    else block(0,z(.825),h+r+.684,w+1.497,1.56,.418,slate,T.greyTile)
  }else{
    for(const sign of [-1,1])for(let i=0;i<3;i++){
      const length=(half-w*.5)*(.837-.198*i)
      block(sign*(w+length)*.5,z(.341),1.779+i*.298,length,.652,.316,tile,T.brick)
      block(sign*(w+length)*.5,z(.414),2.029+i*.298,length+.16,.777,.107,chalk,T.precast)
    }
  }
}

// Keep entrances and large roof services recognisable before the local
// windows and their frames stream in.
export function campusRoof(k,hall){
  const {w,d,block,m}=k,{hospital,tile,modern,accent,wharf,height,dy}=hall
  const cols=clamp(Math.floor(w/2.7),1,28),span=facadeSpan(w,cols)
  const light=wharf?0xe6d7b6:chalk
  for(const side of [-1,1]){
    const z=a=>side*(d*.5+a)
    block(0,z(.199),-.343,w+.381,.383,.744,light,T.precast)
    block(0,z(.288),.358,w+.582,.546,.143,hospital?tile:slate,T.metal)
    if(side>0){
      // The classroom yard sees a screened return. Keep the clock or
      // nameboard on the entrance elevation of this rectangular campus.
      block(0,z(.247),1.119,span+.39,.424,.186,tile,T.metal)
      for(const sign of [-1,1])block(sign*span*.5,z(.227),.31,.257,.398,.943,tile,T.metal)
      m?.panel(k.q(0,z(.263)),k.u,k.top+.485,span,.658,tile,T.screen,Math.round(span/.279),2)
    }else if(hospital){
      block(0,z(.243),.155,span,.468,2.416,tile,T.porcelain)
      block(0,z(.375),2.51,span+.78,.729,.204,light,T.enamel)
    }else clockGate(k,hall,z,span,w/cols)
    for(const sign of [-1,1]){
      if(hospital&&side<0){
        const x=sign*span*.5
        block(x,z(.331),-.321,.493,.661,3.076,tile,T.porcelain)
        block(x,z(.446),2.729,.876,.776,.231,accent,T.enamel)
      }
      if(hospital||modern){
        const width=(w-span)*.206
        block(sign*(span+width)*.5,z(.263),.267,width,.379,.746,hospital?light:tile,T.precast)
        block(sign*(span+width)*.5,z(.32),.991,width+.28,.54,.117,accent,T.metal)
      }else{
        for(let i=0;i<3;i++){
          const width=1.82-i*.418
          block(sign*(w*.5-width*.5),z(.171),.398+i*.212,width,.327,.298,light,T.limewash)
          block(sign*(w*.5-width*.5),z(.244),.619+i*.212,width+.161,.46,.096,slate,T.greyTile)
        }
      }
    }
    if(!m){
      for(const sign of [-1,1])block(sign*span*.5,z(.219),-height,.392,.413,height,tile)
      block(0,z(.232),dy-height-.379,w,.468,.362,tile)
    }
  }
  for(const side of [-1,1]){
    block(side*(w*.5+.159),0,-.287,.312,d,.673,light,T.precast)
    block(side*(w*.5+.251),0,.344,.487,d,.16,hospital?tile:slate,T.metal)
  }
}

function cross(m,q,u,x,z,y,size){
  m.box(q(x,z),y+size*.346,size,size*.308,.084,chalk,T.enamel,u)
  m.box(q(x,z+.017),y,size*.308,size,.084,chalk,T.enamel,u)
}

function inscription(tile,hall,wall,name){
  const {q,u,len,top,mid,flip,cols}=wall
  if(!hall.hospital||Math.abs(mid-len*.5)>.05||Math.abs(len-hall.w)>.05)return
  const width=facadeSpan(len,cols)-.876
  cross(tile.base,q,u,mid-flip*(width*.5-.97),.557,top+.592,1.606)
  if(name)tile.label(q(mid+flip*.957,.49),u,top+.627,width-2.41,1.522,name,hall.tile,flip,{ink:chalk})
  return !!name
}

function entrance(tile,hall,wall,name,door,named){
  const {q,u,y,mid,dw,flip}=wall,{id,hospital,modern,tile:colour,accent}=hall
  const size=campusShade(tile,wall,name||'',id,id?door:null)
  if(!size)return
  const {w,deep}=size,m=tile.base,n=tile.near
  const text=named?(id==='emergency'?'急诊入口':id==='children'?'儿科入口':'主入口'):name
  const signColour=id==='emergency'?0x8b2021:colour
  const glass=hospital||id==='botanical'
  m.box(q(mid,deep*.5),y+2.856,w,.213,deep,glass?0x659496:chalk,glass?T.curtain:T.precast,u,true)
  m.box(q(mid,deep),y+2.629,w+.14,.766,.173,signColour,T.enamel,u,true)
  n.box(q(mid,deep-.014),y+2.607,w+.26,.061,.236,accent,T.metal,u)
  n.box(q(mid,deep-.014),y+3.359,w+.241,.069,.252,accent,T.metal,u)
  if(text)tile.label(q(mid,deep+.094),u,y+2.697,w-.297,.652,text,signColour,flip,{ink:hospital?chalk:0xffdc90,glow:hospital})
  for(const sign of [-1,1]){
    const x=mid+sign*w*.42
    const point=(z,h)=>at(q(x,z),y+h)
    n.beam(point(deep-.21,3.077),point(.086,3.939),.052,slate,T.metal,5)
    n.beam(point(deep-.19,2.827),point(.027,2.827),.089,colour,T.metal,4)
    n.box(q(x,deep*.47),y+2.722,.087,.043,deep*.696,0xffe7b9,T.light,u)
    const pier=mid+sign*(dw*.5+.114)
    m.box(q(pier,.16),y,.191,2.868,.325,colour,T.porcelain,u)
    n.box(q(pier,.341),y+.268,.089,2.401,.061,accent,T.brass,u)
    const end=mid+sign*w*.501
    n.box(q(end,deep*.484),y+2.792,.113,.312,deep*.989,colour,T.metal,u,true)
    if(hospital){
      n.box(q(mid+sign*(w*.5-.461),deep+.042),y+2.847,.426,.318,.136,colour,T.enamel,u)
      cross(n,q,u,mid+sign*(w*.5-.461),deep+.13,y+2.808,.391)
    }
  }
  if(!hospital&&!modern){
    sweptEave(tile,{...wall,front:false,cover:T.greyTile,flare:.672},mid,w,y+3.937,deep+.217,.355,slate,colour)
    n.panel(q(mid,deep-.142),u,y+2.42,dw+.237,.207,bronze,T.screen,7,1)
  }else for(let i=-3;i<=3;i++){
    const x=mid+i*w*.129
    n.box(q(x,deep*.461),y+3.036,.087,.155,deep*.903,i%2?accent:chalk,T.metal,u,true)
  }
}

// The long sides shade the classroom glazing from both directions.
// Project the upper fins from the solid gaps between the mapped panes.
// At pavement level every blade returns onto the shallow masonry plinth.
function gallery(tile,hall,wall,span){
  const {q,u,len,y,top,mid,dw,dy,cols,front}=wall
  const {tile:colour,art}=hall,m=tile.base,n=tile.near
  const step=len/cols,edge=art?1.332:1.157
  const low=y+dy-.194,high=top-.394
  const palette=[0xad452b,0xd78728,0x1e7873,0x53658a,0xb55036]
  if(high-low<2.1)return
  m.box(q(len*.5,edge*.5),low-.196,len+.382,.271,edge,chalk,T.precast,u,true)
  m.box(q(len*.5,edge*.5),high,len+.534,.311,edge+.187,chalk,T.precast,u,true)
  m.box(q(len*.5,edge-.019),high+.197,len+.611,.127,.264,colour,T.metal,u,true)
  m.box(q(len*.5,edge-.029),low+.531,len+.263,.097,.129,art?slate:colour,T.metal,u,true)
  for(let i=0;i<=cols;i++){
    const x=i*step
    const jamb=Math.abs(Math.abs(x-len*.5)-span*.5)<.01
    const major=jamb||!i||i===cols||i%(art?4:3)===0
    const entrance=front&&Math.abs(x-mid)<dw*.5+.493
    if(major&&!entrance){
      const depth=jamb?.327:.252
      m.box(q(x,depth*.477),y,.514,dy-.314,depth,colour,T.brick,u)
      n.box(q(x,depth*.473),y,.563,.391,depth+.109,slate,T.ashlar,u)
      const point=(z,h)=>at(q(x,z),y+dy+h)
      m.beam(point(depth*.641,-.693),point(edge*.813,-.333),.122,chalk,T.precast,4)
    }
    if(art){
      const lean=(i%2?1:-1)*.242
      const base=(dx,z)=>at(q(x+dx,z),low+.057)
      const cap=(dx,z)=>at(q(x+dx,z),high)
      const pattern=palette[Math.min(4,Math.floor(5*i/cols))]
      m.quad(base(-.087,.105),base(lean,edge),cap(lean,edge),cap(-.087,.105),pattern,T.enamel)
      m.quad(base(lean,edge),base(.113,.105),cap(.113,.105),cap(lean,edge),chalk,T.precast)
      if(major)m.box(q(x,edge*.493),low+.04,.157,high-low,.993*edge,pattern,T.enamel,u,true)
    }else{
      const d=major?edge:.24
      m.box(q(x,d*.5),low+.04,major?.382:.197,high-low,d,major?colour:chalk,major?T.brick:T.precast,u,true)
      if(major)n.box(q(x,edge+.021),low+.176,.113,high-low-.177,.098,bronze,T.brass,u)
    }
    if(i===cols)break
    const x0=x+step*.5
    m.panel(q(x0,edge-.076),u,low+.074,step,.459,art?slate:colour,art?T.iron:T.screen,Math.round(step/.309),1)
    if(!art&&major){
      for(const sign of [-1,1])n.beam(at(q(x+sign*.067,edge*.92),high-.231),
        at(q(x+sign*.734,edge*.92),high+.061),.081,colour,T.wood,4)
    }
  }
}

export function campusFront(tile,hall,wall,name,door){
  const {q,u,len,cols,dy,levels,y,top,mid,dw,front,windows}=wall
  const {hospital,modern,wharf,accent,id,tile:colour,finish:{trim}}=hall
  const step=len/cols,m=tile.base,n=tile.near
  const width=facadeSpan(len,cols),school=modern&&!hospital
  const frame=hospital?T.porcelain:modern?T.brick:T.wood
  if(school)gallery(tile,hall,wall,width)
  else for(let i=0;i<=cols;i++){
    const x=i*step
    if(front&&Math.abs(mid-x)<dw*.5+.411)continue
    const jamb=Math.abs(Math.abs(x-len*.5)-width*.5)<.01
    const major=jamb||i===0||i===cols||i%(hospital?4:3)===0
    if(!major&&!wharf)continue
    const depth=jamb?.336:major?.271:.207
    const c=major?colour:chalk
    m.box(q(x,depth*.493),y-.012,major?.406:.189,top-y-.124,depth,c,major?frame:T.precast,u,true)
    if(major){
      n.panel(q(x,depth+.013),u,y+.466,.123,top-y-.62,hospital?accent:bronze,T.metal)
      n.box(q(x,depth*.492),y,.462,.476,depth+.04,slate,T.ashlar,u,true)
      if(hospital)m.box(q(x,.463),y+dy-.298,.263,top-y-dy+.256,.694,colour,T.porcelain,u,true)
    }
  }
  if(!school)for(let j=1;j<levels;j++){
    const h=y+dy*j
    const edge=wharf?.963:hospital?.597:.752
    m.box(q(len*.5,edge*.5),h-.437,len+.323,.228,edge,chalk,T.precast,u,true)
    m.box(q(len*.5,edge-.043),h-.261,len+.312,.203,.12,colour,frame,u,true)
    n.box(q(len*.5,edge-.014),h-.127,len+.339,.062,.132,accent,T.enamel,u,true)
    if(!hospital){
      sweptEave(tile,{...wall,cover:T.greyTile},len*.5,len,h+.339,edge+.188,.319,slate,colour,[1,1])
    }else{
      m.box(q(len*.5,.113),h-.103,len+.274,.583,.321,0xc4d6d4,T.wallTile,u,true)
      for(let i=0;i<cols;i++){
        const x=(i+.5)*step
        if(id==='children'&&i%3===j%3)n.panel(q(x,.287),u,h+.051,step-.519,.331,accent,T.porcelain)
        else n.panel(q(x,.289),u,h+.022,step-.514,.384,trim,T.fret,Math.round(step/.428),1)
      }
    }
  }
  for(const {x,w,base,h,level} of windows){
    const shade=hospital||school?chalk:trim
    n.panel(q(x,.218),u,base-.13,w+.269,.117,shade,T.precast)
    n.flat(q(x,.118),u,base-.014,w+.269,.203,shade,T.precast)
    n.panel(q(x,.199),u,base+h+.018,w+.267,.135,colour,frame)
    if(hospital||wharf){
      for(const sign of [-1,1]){
        const v=x+sign*(w*.5+.073)
        n.panel(q(v,.182),u,base-.047,.115,h+.115,trim,T.metal)
        n.wall(q(v-sign*.058,.027),q(v-sign*.058,.184),base-.038,h+.107,trim,T.metal)
      }
    }
    if(level&&wharf)n.panel(q(x,.114),u,base-.489,w+.182,.257,trim,T.screen,Math.round(w/.257),1)
  }
  if(!front)return
  const named=inscription(tile,hall,wall,name)
  entrance(tile,hall,wall,name,door,named)
}
