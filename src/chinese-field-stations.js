import {at,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {sweptEave} from './chinese-roofs.js'

const sides=[-1,1],ivory=0xf2efdf,iron=0x323e44,steel=0x8d9999,clay=0x79503d
const workshops={
  'seed-bank':['种子库',0xdedfcf,T.wallTile,0x2a6350,0x91b359],
  'wind-power':['风力发电站',0xe1e3e0,T.wallTile,0x175583,0x40a2aa],
  'solar-power':['光伏发电站',0xdde1df,T.precast,0x214967,0xe5ad41],
  'weather-station':['气象观测站',0xe5e3d6,T.wallTile,0x215996,0xe47a33],
  sawmill:['锯木厂',0xe0d0b4,T.limewash,0x643827,0xcaa35a]
}

// Keep every instrument, rotor, photovoltaic row, roof slope and service
// bay on its original grid. Fit the verge to the real roof stations and
// keep the painted fascia outside the deck, including on instrument stores.
function fieldRoof(k,model,finish){
  const {w,d,block}=k,{trim,accent}=finish
  const timber=finish.use==='sawmill'
  model.draw({...k,cover(x,z,depth,path,c,t,gable,face){
    k.cover(x,z,depth,path,timber?0x474f4b:c,timber?T.greyTile:t,
      timber?finish.c:gable,timber?T.limewash:face)
    for(let i=1;i<path.length;i++){
      const [a,h]=path[i-1],[b,H]=path[i]
      for(const s of sides){
        const Z=z+s*(depth*.5+.125)
        k.section(x,Z,.272,[[a,h-.112],[a,h+.071],[b,H+.071],[b,H-.112]],trim,timber?T.wood:T.enamel)
        if(k.n&&timber)k.n.beam(k.pt(x+a,Z,h+.068),k.pt(x+b,Z,H+.068),.063,iron,T.greyTile,5)
      }
    }
  }})
  for(const s of sides){
    const x=s*(w*.5+.104),z=s*(d*.5+.104)
    const skin=timber?T.wood:T.enamel
    block(x,0,-.291,.216,d,.308,trim,skin)
    block(0,z,-.291,w+.424,.223,.308,trim,skin)
    if(!k.n)continue
    k.n.panel(k.q(x+s*.121,0),k.v,k.top-.259,d,.057,accent,skin)
    k.n.panel(k.q(0,z+s*.121),k.u,k.top-.259,w+.424,.057,accent,skin)
  }
}

function mark(tile,w,finish,center){
  const {q,flip,awning}=w,{use,accent}=finish,n=tile.near
  const point=(x,h)=>at(q(center+x*flip,awning.depth+.107),awning.y+.264+h)
  if(use==='wind-power'){
    for(let j=0;j<3;j++){
      const a=j*TAU/3+.267,c=Math.cos(a),s=Math.sin(a)
      n.tri(point(0,0),point(c*.211,s*.211),point(.091*c-.057*s,.091*s+.057*c),ivory,T.enamel)
    }
  }else if(use==='solar-power'||use==='weather-station'){
    const p=(i,r)=>point(Math.cos(i*TAU/10)*r,Math.sin(i*TAU/10)*r)
    for(let j=0;j<10;j++){
      n.tri(point(0,0),p(j,.093),p(j+1,.093),accent,T.enamel)
      n.beam(p(j,.132),p(j,.192),.016,ivory,T.enamel,4)
    }
  }else if(use==='seed-bank'){
    for(const s of sides)n.quad(point(0,-.109),point(.138*s,-.047),point(.206*s,.149),
      point(.014*s,.071),s>0?ivory:accent,T.enamel)
    n.beam(point(0,-.181),point(0,.054),.014,ivory,T.enamel,4)
  }else{
    for(let j=-1;j<=1;j++)n.tri(point(j*.116-.047,-.088),point(j*.116+.061,-.088),
      point(j*.116+.054,.108),accent,T.brass)
  }
}

function awning(tile,w,finish){
  const {q,u,y,mid,dw,flip,awning}=w,{use,title,trim,accent}=finish
  const {depth:d,span:L,y:b}=awning,m=tile.base,n=tile.near
  const timber=use==='sawmill',green=use==='seed-bank'
  const pt=(x,z,h)=>at(q(mid+x,z),b+h)
  const plate=timber?0x582b21:trim,skin=timber?T.wood:T.enamel
  const box=(batch,x,z,h,W,H,D,c,t=skin)=>batch.box(q(mid+x,z),b+h,W,H,D,c,t,u,true)
  if(timber){
    sweptEave(tile,{q,u,cover:T.greyTile,flare:.194},mid,L+.429,b+.627+d*.266,d+.117,.161,0x45494b,trim)
  }else{
    const edge=L*.5+.061,over=d+.122,back=green?.872:.733,front=.632
    const cover=use==='solar-power'?T.photovoltaic:green?T.curtain:T.seam
    m.quad(pt(-edge,0,back),pt(edge,0,back),pt(edge,over,front),pt(-edge,over,front),green?0x749e85:trim,cover,L*.67,.817)
    m.quad(pt(-edge,0,back-.082),pt(-edge,over,front-.082),pt(edge,over,front-.082),
      pt(edge,0,back-.082),green?0x92ac99:ivory,T.seam,L/1.337,1)
    box(m,0,over,.543,L+.162,.114,.073,trim)
    const bays=Math.ceil(L/(green?.72:1.175))
    for(let j=0;j<=bays;j++){
      const x=edge*(2*j/bays-1)
      n.beam(pt(x,.023,back-.022),pt(x,over,front-.023),.062,steel,T.metal,4)
    }
    const ceiling=back-.082+(front-back)*(.416*d/over)
    box(n,0,d*.416,ceiling-.128,1.092,.139,.194,iron,T.metal)
    box(n,0,d*.416,ceiling-.14,.908,.053,.148,ivory,T.light)
  }
  box(m,0,d,0,L,.548,.191,plate)
  box(n,0,d+.102,.022,L-.057,.029,.021,accent)
  const width=Math.min(L-.922,title.length*.393+.221)
  tile.label(q(mid+flip*.121,d+.107),u,b+.079,width,.403,title,plate,flip,{ink:ivory})
  mark(tile,w,finish,mid-flip*(width*.5+.192))
  for(const s of sides){
    const x=s*(dw*.5+.119)
    m.box(q(mid+x,.13),y+.017,.203,2.644,.214,trim,skin,u,true)
    n.beam(pt(x,.14,-.233),pt(x,d-.076,.242),.063,trim,skin,4)
    if(timber)box(n,x,d-.148,-.071,.348,.124,.337,trim)
    else{
      const color=green?accent:0xe6aa32
      for(let i=0;i<4;i++)n.panel(q(mid+x,.243),u,y+.214+i*.202,.174,.097,color,T.mark)
    }
  }
}

function front(tile,f,hall,w){
  const {q,u,len,y,top,dw,mid,cols,windows}=w
  const {finish}=hall,{trim,accent,use}=finish,m=tile.base,n=tile.near
  const timber=use==='sawmill',green=use==='seed-bank'
  const skin=timber?T.wood:T.enamel
  const bar=(batch,x,z,h,W,H,D,c,t=skin)=>batch.box(q(x,z),h,W,H,D,c,t,u,true)
  const band=(a,b)=>{
    bar(m,(a+b)*.5,.039,y-.02,b-a,.512,.119,timber?0x787363:trim,timber?T.brick:T.wallTile)
    bar(n,(a+b)*.5,.076,y+.503,b-a,.071,.134,accent)
    bar(n,(a+b)*.5,.055,y+.606,b-a,.034,.121,trim)
  }
  if(w.front){
    band(0,mid-dw*.5-.134)
    band(mid+dw*.5+.134,len)
  }else band(0,len)
  for(let i=0;i<=cols;i++){
    const end=!i||i===cols,x=end?i?len-.147:.147:i*len/cols
    if(w.front&&Math.abs(x-mid)<dw*.5+.522||windows.some(o=>Math.abs(x-o.x)<o.w*.5+.199))continue
    if(!end&&!timber)continue
    bar(m,x,.091,y+.014,.231,top-y-.252,.229,trim)
    if(timber){
      bar(n,x,.148,y-.021,.309,.578,.318,iron,T.ashlar)
      bar(n,x,.162,top-.53,.408,.171,.337,trim)
    }else n.panel(q(x,.212),u,top-1.267,.094,.823,accent,T.enamel)
  }
  for(const {x,w:width,base,h} of windows){
    const H=base+h
    bar(n,x,.098,base-.095,width+.247,.088,.204,trim)
    for(const s of sides)n.panel(q(x+s*(width*.5+.057),.116),u,base,.096,h,trim,skin)
    bar(m,x,.134,H+.024,width+.197,.109,.29,trim)
    if(green){
      bar(n,x,.231,base-.26,width,.163,.291,clay,T.ceramic)
      bar(n,x,.231,base-.129,width+.046,.046,.331,0xab714d,T.ceramic)
      for(let j=-2;j<=2;j++)n.panel(q(x+j*.178*width,.266),u,base-.194,width*.236,.216,0x758f35,T.leaf)
    }else{
      const vanes=timber?3:use==='weather-station'?6:4
      const step=timber?.131:.086
      for(let j=0;j<vanes;j++)bar(n,x,.157,H+.204+j*step,width+.037,step*.614,.176,timber?trim:scale(trim,1.364))
      for(const s of sides)bar(n,x+s*(width*.5+.028),.114,H+.102,.064,step*vanes+.142,.193,trim)
    }
  }
  if(w.front)awning(tile,w,finish)
}

export function fieldWorkshop(model){
  const use=model.id||model.storageFor
  const [name,c,tex,trim,accent]=workshops[use]
  const title=model.storageFor?use==='sawmill'?'木料库':'器材库':name
  const finish={use,c,tex,trim,accent,title}
  return {finish,front,roof:(k,m)=>fieldRoof(k,m,finish)}
}
