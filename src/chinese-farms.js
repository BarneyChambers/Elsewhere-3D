import {at,hash,scale} from './geo.js'
import {T} from './surfaces.js'
import {printedSheet} from './chinese-notices.js'
import {lantern} from './chinese-streets.js'
import {sweptEave} from './chinese-roofs.js'
import {farmRoof} from './chinese-farm-roofs.js'
import {fieldWorkshop} from './chinese-field-stations.js'

const titles={
  honey:'养蜂场',smokehouse:'熏制坊',nursery:'育苗圃',gambrel:'草料库',oast:'啤酒花烘房',
  press:'榨汁坊',stable:'马厩',dairy:'挤奶站',elevator:'粮仓',mill:'风力磨坊'
}
const sides=[-1,1],iron=0x383d3d,stone=0x797873,red=0xa72b1e,ivory=0xeee1c7,gold=0xd5ab66
const lime=[0xd8cba9,0xd9d5c4,0xe1d7c1,0xcab99d],clay=[0x535555,0x4e5150,0x424748,0x55504b]

// Both sides of a drive share the clay source. A nursery, family
// kitchen, kiln or modern milk plant still has its own construction.
function materials(f,city,id){
  const yard=hash(f.id.slice(0,f.id.lastIndexOf('/')),city.key),variant=yard%4
  const plant=id==='dairy'||id==='elevator',timber=id==='stable'||id==='honey'&&variant===3
  const brick=id==='oast'||id==='smokehouse'&&variant===1||city.frozen
  const trim=plant?0x2f5d69:id==='nursery'?0x306153:id==='mill'?0x693d24:variant%2?0x593222:0x643927
  const c=timber?0x9b7151:brick?city.frozen?0x867e70:0xa06d51:lime[variant]
  const tex=timber?T.boards:brick?T.brick:plant?T.wallTile:T.limewash
  const roof=plant?0x456272:clay[variant],skin=plant?T.seam:T.greyTile
  const stepped=!plant&&!timber&&(id==='mill'||id==='press'||id==='smokehouse'||variant===2)
  return {c,tex,trim,roof,skin,stepped,plant}
}

// An extra-wide workshop pane can occupy the usual notice position.
// Keep the original decision to post a sheet, then choose a free pier
// after the actual cuts, shutter bearings and corner posts are known.
function sheet(tile,w){
  const {mid,len,cols,dw,windows,q,u,y}=w
  const clear=x=>Math.abs(x-mid)>dw*.5+.483&&
    windows.every(o=>Math.abs(o.x-x)>o.w*.5+.438)&&
    Math.abs(x-Math.round(x*cols/len)*len/cols)>.401
  for(let d=dw*.5+.612;d<mid-.532;d+=.094)for(const s of sides){
    const x=mid+s*d
    if(!clear(x))continue
    tile.near.box(q(x,.075),y+1.048,.414,.546,.134,0x655848,T.woodwork,u,true)
    printedSheet(tile,w,x,.148,y+1.067,.368,.504)
    return
  }
}

// Join the projecting central canopy to shallow lateral eaves. The
// hanging tablet sits under the lowest tile, forward of the drip rail.
// Its face stays on the original protected span recorded on the door.
function porch(tile,w,model,finish,garden){
  const {q,u,y,len,top,levels,dy,mid,flip,awning}=w
  const {trim,roof,skin,plant}=finish,{id,house}=model
  const m=tile.base,n=tile.near,side=plant?.522:.697
  const depth=garden?Math.max(awning.depth,garden.deep+.079):awning.depth
  const edge=garden?Math.max(awning.span*.5,garden.corner+.337):awning.span*.5
  const span=edge*2,tip=Math.min(1.078,mid-edge-1.052,len-mid-edge-1.052)
  const start=levels>1?y+dy+.035:top+.025
  const spring=plant?.142:Math.min(.207,.326/depth),lift=plant?.031:.24
  const eave=start-spring*depth,under=eave-.114
  const box=(b,x,z,h,W,H,D,c,t=T.wood)=>b.box(q(x,z),h,W,H,D,c,t,u,true)
  const pt=(x,d,h)=>at(q(x,d),h)
  const rows=[[0,side,lift],[tip,side,0],[mid-edge-.942,side,0],
    [mid-edge,depth,0],[mid+edge,depth,0],[mid+edge+.942,side,0],
    [len-tip,side,0],[len,side,lift]]
  let last
  for(const [x,d,l] of rows){
    const out=x===0?-side:x===len?side:0
    const point=(a,b)=>pt(x+a*out,d*a,start+b+l*a*a)
    const drip=d===side?.266:spring,fall=d===side?.171:spring*.656
    const row=[point(0,.042),point(.47,-d*fall),point(1,-d*drip),
      point(1,-d*drip-(d===side?.123:.114)),point(.47,-d*fall-.128),point(0,-.121)]
    if(last){
      const du=(x-last.x)/2.471
      for(let i=0;i<5;i++){
        const c=i<2?roof:i===2?scale(roof,.74):trim
        m.quad(last.row[i],row[i],row[i+1],last.row[i+1],c,i<2?skin:i===2?T.seam:T.wood,du,.341,null,last.x/2.471)
      }
      if(d!==last.d)n.beam(row[2],last.row[2],.057,roof,T.clay,5)
    }
    last={x,d,row}
  }
  box(m,mid,depth-.113,under-.116,span+.028,.128,.179,trim,plant?T.metal:T.wood)
  if(garden){
    // Both original diagonal braces end just below the capitals. Keep a
    // lower lintel between them even when the fitted hood sits higher.
    box(m,mid,garden.deep-.174,y+garden.h-.079,garden.corner*2+.182,.132,.151,trim)
  }
  const title=titles[id],width=title.length*.416+.417
  // The levelled threshold continues into a neighbouring sector. Raw
  // heights outside this batch can still be a metre above that apron.
  const bottom=awning.y
  const h=Math.min(.579,under-bottom-.009)
  const plate=plant?ivory:id==='stable'||id==='nursery'?0x20473d:0x522b1e
  const ink=plant?red:house?0xf4cf8a:0xffdf9e
  box(m,mid,depth+.041,bottom,width+.209,h,.138,plate,plant?T.enamel:T.woodwork)
  tile.label(q(mid,depth+.118),u,bottom+.034,width-.015,h-.068,title,plate,flip,{ink})
  for(const side of sides){
    const x=mid+side*(width+.105)*.5
    box(n,x,depth+.12,bottom+.034,.024,h-.068,.026,plant?trim:gold,T.brass)
    box(n,x,depth+.021,bottom+h-.034,.074,under-bottom-h+.062,.104,trim)
    const a=mid+side*(edge-.362)
    if(garden){
      const px=mid+side*garden.corner,pz=garden.deep-.174,cap=y+garden.h
      box(m,px,pz,cap-.007,.156,under-cap,.147,trim)
      box(m,px,(pz+depth-.07)*.5,under-.174,.205,.157,depth-pz+.193,trim)
      box(n,px,pz,cap+.021,.274,.082,.254,trim)
      box(n,px,pz-.296,cap-.084,.157,.133,.717,trim)
      n.beam(pt(px,pz,cap+.042),pt(px-side*.527,depth-.116,under-.051),.061,trim,T.wood,4)
    }else{
      m.beam(pt(a,.071,y+(house?2.676:2.244)),pt(a,depth-.152,under-.032),.078,trim,plant?T.metal:T.wood,4)
      box(n,a,depth-.193,under-.226,.237,.118,.332,trim)
    }
    if(plant){
      box(n,a,depth-.122,under-.364,.64,.166,.122,iron,T.metal)
      n.panel(q(a,depth-.046),u,under-.331,.563,.102,ivory,T.light)
    }else if(id==='honey'){
      box(n,x+side*.582,depth-.051,bottom,1.159,h,.131,trim)
      for(let i=0;i<3;i++){
        const c=x+side*(.306+i*.261),v=bottom+h*.5+(i===1?.066:-.049)
        const cell=j=>pt(c+.148*Math.sin(j*Math.PI/3),depth+.029,v+.148*Math.cos(j*Math.PI/3))
        for(let j=0;j<6;j++)n.beam(cell(j),cell(j+1),.026,gold,T.brass,4)
      }
    }else if(house||id==='press'){
      const x=mid+side*(edge-.634)
      lantern(tile,w,x,depth-.124,under-.507,.131,red)
    }else{
      const span=edge-width*.5-.761
      n.panel(q(x+side*(span*.5+.132),depth-.066),u,under-.373,span,.267,trim,T.fret,span*3,1)
    }
  }
}

function frame(tile,w,finish,house){
  const {q,u,y,top,len,front,levels,cols,windows,mid,dw}=w
  const {trim,plant}=finish,m=tile.base,n=tile.near
  const postSkin=plant?T.precast:T.woodwork
  const base=(a,b)=>{
    m.box(q((a+b)*.5,.041),y-.018,b-a,.521,.139,stone,T.brick,u,true)
    n.box(q((a+b)*.5,.074),y+.464,b-a,.084,.21,iron,T.stone,u,true)
  }
  if(front){
    base(0,mid-dw*.5-.168)
    base(mid+dw*.5+.168,len)
  }else base(0,len)
  for(let i=0;i<=cols;i++){
    const x=!i?.129:i===cols?len-.129:len*i/cols
    if(front&&Math.abs(mid-x)<dw*.5+.966||windows.some(o=>Math.abs(o.x-x)<o.w*.5+.186))continue
    m.box(q(x,.065),y+.277,.186,top-y-.311,.192,trim,postSkin,u,true)
    n.box(q(x,.094),y+.036,.289,.438,.214,stone,T.dressedStone,u,true)
    n.box(q(x,.151),top-.389,.316,.129,.32,trim,postSkin,u,true)
  }
  m.box(q(len*.5,.069),top-.193,len,.198,.237,trim,postSkin,u,true)
  if(levels>1)m.box(q(len*.5,.098),y+w.dy-.182,len,.227,.28,trim,postSkin,u,true)
  if(!front||levels>1){
    // The adjacent front canopy has an identical corner depth.
    const d=plant?.522:.697
    sweptEave(tile,{q,u,flare:d,cover:finish.skin},len*.5,len,top+.025,d,plant?.031:.24,finish.roof,trim)
  }
  for(const {x,w:width,base:b,h,level} of windows){
    n.box(q(x,.116),b-.103,width+.234,.096,.232,stone,T.dressedStone,u,true)
    m.box(q(x,.086),b+h+.017,width+.217,.114,.181,trim,postSkin,u,true)
    for(const s of sides)n.panel(q(x+s*(width*.5+.068),.122),u,b,.073,h,trim,postSkin)
    if(house||plant)continue
    const height=Math.min(.381,top-b-h-.89)
    if(height>.156){
      n.panel(q(x,.089),u,b+h+.185,width-.069,height,iron,T.louver)
      n.box(q(x,.132),b+h+height+.175,width+.229,.091,.276,trim,T.wood,u,true)
    }
    if(front&&!level&&!plant){
      n.box(q(x,.225),b+h+.156,width+.314,.096,.474,trim,T.wood,u,true)
      for(const s of sides)n.beam(at(q(x+s*(width*.5+.107),.142),b+h-.176),
        at(q(x+s*(width*.5+.107),.411),b+h+.183),.047,trim,T.wood,4)
    }
  }
}

function cover(tile,{w,model,finish,width,depth}){
  const garden=width?{corner:width*.5-.224,deep:depth,h:2.532}:null
  porch(tile,w,model,finish,garden)
}

function front(tile,f,hall,w,name,door){
  const {model,finish}=hall,{house,id}=model
  const {q,u,mid,dw,y,flip,windows}=w,n=tile.near
  frame(tile,w,finish,house)
  if(!w.front)return
  if(house&&door&&!door.fittedPortal){
    // Gardens may reserve a deeper deck on two real posts. Delay this
    // single canopy until the width and depth of that deck are known.
    const covers=tile.porchCovers??=new Map()
    covers.set(door,{w,model,finish,paint:finish.trim,stain:stone,timber:true,draw:cover})
  }else porch(tile,w,model,finish)
  for(const s of sides){
    const x=mid+s*(dw*.5+.108)
    n.box(q(x,.156),y+.019,.168,2.482,.178,finish.trim,T.woodwork,u,true)
    if(house)tile.label(q(x,.253),u,y+.44,.132,1.503,s*flip>0?'福临吉祥地':'春到幸福家',red,flip,
      {vertical:true,ink:0xffdc83})
  }
  for(const {x,w:width,base:b,level} of windows){
    if(id==='nursery'){
      n.box(q(x,.224),b-.22,width,.21,.317,0x995635,T.clay,u,true)
      for(let j=-1;j<=1;j++)n.panel(q(x+width*j*.291,.31),u,b-.087,width*.392,.326,0x66822a,T.leaf)
    }
    if(house&&level){
      n.box(q(x,.219),b-.186,width+.497,.128,.491,stone,T.dressedStone,u,true)
      n.panel(q(x,.428),u,b-.06,width+.376,.428,finish.trim,T.iron,width*1.639,1)
      for(const s of sides)n.box(q(x+s*(width*.5+.194),.428),b-.065,.047,.496,.058,finish.trim,T.metal,u)
    }
  }
}

function farmBuilding(f,city,model){
  const finish=materials(f,city,model.id)
  return {finish,front,roof:(k,m)=>farmRoof(k,m,finish)}
}

export function chineseFarm(f,city,model){
  const exterior=model.field?fieldWorkshop(model):farmBuilding(f,city,model)
  return model.house?exterior:withFarmNotice(exterior)
}

export function withFarmNotice(exterior){
  const draw=exterior.front
  let posted=false
  exterior.notice=()=>{posted=true}
  exterior.front=(tile,f,hall,w,name,door)=>{
    draw(tile,f,hall,w,name,door)
    if(w.front&&posted)sheet(tile,w)
  }
  return exterior
}
