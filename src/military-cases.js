import {at,basis,hash,scale} from './geo.js'
import {T} from './mesh.js'
import {militaryLine} from './stock/military.js'

const rubber=0x1b2223,steel=0x91938a
// Width, height, depth, shell and lid stencil. Each shape also has a
// different pictogram so identification needn't depend on colour or text.
const shells={
  arms:[1.26,.43,.53,0x374638,0xffcd65],
  gear:[1.06,.61,.59,0x495135,0xdbdfb5],
  rations:[.93,.52,.55,0x78532c,0xffe2a2],
  aid:[.83,.47,.49,0x973d32,0xfff5d8],
  command:[1.26,.65,.59,0x27323a,0xffbd45]
}

function stencil(m,slot,q,u,y,c){
  const bar=(x,z,w,d)=>m.flat(q(x,z),u,y,w,d,c,T.enamel)
  const point=(x,z)=>at(q(x,z),y)
  if(slot==='aid'){
    bar(0,0,.302,.095)
    for(const s of [-1,1])bar(0,s*.101,.095,.107)
  }else if(slot==='arms'){
    for(const x of [-.127,0,.127]){
      bar(x,.017,.071,.182)
      bar(x,.135,.083,.024)
      m.tri(point(x-.035,-.08),point(x+.035,-.08),point(x,-.161),c,T.enamel)
    }
  }else if(slot==='command'){
    for(const z of [-.13,-.014,.102])for(const s of [-1,1]){
      const a=Math.min(0,s*.179),b=Math.max(0,s*.179)
      const tip=(x,d)=>point(x,z+Math.abs(x)*.5+d)
      m.quad(tip(a,0),tip(a,.052),tip(b,.052),tip(b,0),c,T.enamel)
    }
  }else if(slot==='gear'){
    for(const s of [-1,1]){
      bar(s*.096,-.108,.077,.106)
      bar(s*.08,.047,.14,.197)
    }
  }else{
    // A covered mess tin with two handles.
    bar(0,.039,.246,.162)
    for(const s of [-1,1])bar(s*.149,-.018,.046,.041)
    bar(0,-.079,.27,.033)
    bar(0,-.122,.08,.038)
  }
}

// p is the centre of the footprint, y the supporting floor. The catches
// face normal(u). Keep the search point above the rim even while crouched.
export function militaryCase(tile,f,key,slot,p,y,u){
  if(f.kind!=='area'||f.tags.landuse!=='military'||!tile.owns(p))return
  const id=f.id+'/military/'+key,info={military:slot,militarySite:f.id}
  const line=militaryLine({id,kind:'crate',...info})
  if(!line)return
  if(slot==='gear'||slot==='command')info.workwear='military'
  const [w,h,d,shell,ink]=shells[slot],front=d*.5
  const m=tile.base,n=tile.near,q=basis(p,u)
  const box=(batch,x,b,z,l,t,a,c,tex=T.metal)=>batch.box(q(x,z),y+b,l,t,a,c,tex,u)
  box(m,0,0,0,w-.04,.054,d-.04,rubber)
  box(m,0,.048,0,w,h-.17,d,shell)
  box(m,0,h-.122,0,w+.016,.029,d+.016,rubber)
  box(m,0,h-.093,0,w+.02,.093,d+.02,scale(shell,1.18),T.enamel)
  stencil(m,slot,q,u,y+h+.004,ink)
  for(const s of [-1,1]){
    const x=s*w*.341
    // Webbing wraps both faces. Bare metal shows through on the corners.
    box(m,x,.021,0,.081,h-.008,d+.038,rubber,T.cloth)
    m.flat(q(x,0),u,y+h+.016,.047,d+.038,ink,T.enamel)
    box(n,x,h-.191,front+.023,.11,.149,.012,steel)
    box(n,x,h-.166,front+.029,.067,.102,.007,rubber)
    box(n,x,h-.142,front+.033,.049,.064,.004,ink,T.brass)
    for(const t of [-1,1]){
      box(n,s*(w*.5-.022),.021,t*(front-.021),.067,.09,.063,steel)
      box(n,s*(w*.5+.008),h*.51,t*.088,.033,.054,.033,rubber)
    }
    box(n,s*(w*.5+.026),h*.525,0,.022,.026,.2,steel)
    const wear=(hash(id,s)&7)*.006
    n.flat(q(s*(w*.5-.063),front-.013),u,y+h+.003,.06+wear,.013,steel)
  }
  const width=w*.426
  m.panel(q(0,front+.003),u,y+.132,width,.127,rubber,T.enamel)
  if(slot==='command'){
    tile.label(q(0,front+.008),u,y+.14,width-.012,.107,'HQ   /   00',rubber,1,{ink,glow:true})
    for(const s of [-1,1])m.panel(q(s*.31,front+.005),u,y+.16,.043,.072,ink,T.light)
  }else{
    m.panel(q(0,front+.005),u,y+.167,width*.82,.06,ink,T.enamel)
    for(let i=0;i<5;i++)n.panel(q((i-2)*.033,front+.007),u,y+.173,.008+(i%3)*.005,.048,rubber,T.enamel)
  }
  tile.obstacle(p,u,w+.02,d+.026,y,h+.013,id)
  tile.loot(id,p,y+h-.044,'crate',line.name,null,info)
}
