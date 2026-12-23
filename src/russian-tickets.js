import {at,TAU} from './geo.js'
import {T} from './surfaces.js'

const signs=[-1,1],ivory=0xf0dfbd,clay=0xaa503c,green=0x1d514c,copper=0x326860
const iron=0x233635,brass=0xd4ab52,granite=0x71665a

// The four dials sit below a square cornice. An octagonal lantern
// carries the tent roof, with a lower metal cap over each corner pier.
function roof(k,z){
  const {tiers,drum,block,m,n,pt,d,w}=k
  tiers(0,z,[[4.788,3.067,2.974,green],[4.923,3.423,3.319,green,T.seam],
    [5.041,3.423,3.319,ivory,T.ashlar],[5.256,2.328,2.328,copper,T.seam]])
  drum(0,z,[[5.193,1.207,ivory],[5.347,1.247,ivory,T.ashlar],[5.936,1.247,iron,T.louver],
    [6.041,1.349,ivory,T.limewash],[6.142,1.489,green,T.metal],[6.384,1.164,copper,T.seam],
    [8.035,.183,copper,T.seam],[8.131,.199,brass,T.brass],[8.297,.111,brass,T.brass],
    [8.618,.027,brass,T.brass]],8)
  for(const i of signs)for(const s of signs){
    tiers(i*1.348,z+s*1.297,[[4.989,.369,.369,ivory],[5.634,.369,.369,ivory,T.ashlar],
      [5.729,.434,.434,green,T.metal],[6.087,.049,.049,copper,T.seam]])
  }
  if(!m)return
  const point=(i,r,h)=>{
    const a=(i+.5)*TAU/8
    return pt(r*Math.cos(a),z+r*Math.sin(a),h)
  }
  for(let i=0;i<8;i++){
    m.beam(point(i,1.237,5.289),point(i,1.237,6.014),.059,ivory,T.ashlar,5)
    n.beam(point(i,1.191,6.362),point(i,.174,8.098),.026,green,T.metal,4)
  }
  // The winged wheel is centred in the triangular masonry gable. Its
  // upper rim clears the green verge and the bottom of the clock face.
  for(const s of signs){
    const b=s*d*.5
    const centre=t=>pt(0,b+s*t,.804)
    m.beam(centre(.014),centre(.127),.484,green,T.enamel,16,.484,true)
    m.beam(centre(.128),centre(.146),.403,brass,T.brass,16,.403,true)
    m.beam(centre(.147),centre(.164),.329,green,T.enamel,16,.329,true)
    for(let j=0;j<4;j++){
      const a=TAU*j/8,tip=i=>pt(i*.341*Math.cos(a),b+.177*s,.804+i*.341*Math.sin(a))
      n.beam(tip(-1),tip(1),.025,brass,T.brass,4)
    }
    n.beam(centre(.165),centre(.218),.108,brass,T.brass,8,.105,true)
    for(const i of signs){
      for(let j=0;j<3;j++){
        const span=.823+j*.371
        block(i*(.437+span*.5),b+.068*s,.572+j*.136,span,.133,.087,ivory,T.ashlar)
      }
      m.beam(pt(i*(w*.5-.248),b+.052*s,.083),pt(0,b+.052*s,1.663),.064,ivory,T.ashlar,4)
    }
  }
}

function surround(tile,wall,{x,w,h,base}){
  const {q,u,front}=wall,m=tile.base,n=tile.near
  const top=base+h+.008,cap=front?.109:.164
  const half=w*.5+.161,rise=front?0:.218
  m.box(q(x,.099),base-.118,w+.381,.112,.241,ivory,T.slab,u,true)
  n.panel(q(x,.115),u,base-.179,w+.198,.064,green,T.enamel)
  for(const s of signs){
    const side=x+s*(w*.5+.115)
    m.panel(q(side,.118),u,base,.122,h+.016,ivory,T.ashlar)
    for(let j=0;j<3;j++){
      const offset=j*half/3
      const a=top+rise*(1-(j/3)**2),b=top+rise*(1-((j+1)/3)**2)
      const point=(k,y)=>at(q(x+s*(offset+k*half/3),.143),y)
      n.quad(point(0,a),point(1,b),point(1,b+cap),point(0,a+cap),
        j===1&&!front?clay:ivory,T.ashlar)
    }
    if(!front)n.panel(q(side,.127),u,base+h-.163,.191,.177,ivory,T.stone)
  }
  if(!front){
    m.panel(q(x,.117),u,top,w+.121,.22,clay,T.brick)
    n.panel(q(x,.157),u,top+rise-.102,.179,.297,ivory,T.stone)
  }
}

function wall(tile,wall){
  const {q,u,y,top,len,mid,dw,front,windows}=wall,m=tile.base,n=tile.near
  const runs=front?[[0,mid-dw*.5-.221],[mid+dw*.5+.221,len]]:[[0,len]]
  for(const [l,r] of runs){
    m.panel(q((l+r)*.5,.084),u,y-.023,r-l,.489,granite,T.ashlar,(r-l)/2,.38)
    m.box(q((l+r)*.5,.072),y+.453,r-l,.119,.162,ivory,T.slab,u,true)
  }
  m.panel(q(len*.5,.139),u,top-.437,len,.192,ivory,T.ashlar,len/2,.16)
  const count=Math.round(len/.401)
  for(let j=0;j<count;j++)n.panel(q((j+.5)*len/count,.154),u,top-.407,.185,.113,clay,T.brick)
  for(const s of signs){
    const x=s<0?.207:len-.207
    m.box(q(x,.053),y+.532,.387,top-y-.936,.178,ivory,T.quoin,u)
    m.box(q(x,.091),top-.636,.449,.211,.201,ivory,T.slab,u,true)
    n.panel(q(x,.174),u,y+.649,.189,top-y-1.307,clay,T.brick)
  }
  for(const cut of windows)surround(tile,wall,cut)
}

function shade(tile,wall,span,depth,width){
  const {q,u,y,mid}=wall,m=tile.base,n=tile.near
  const inner=width*.5+.211,run=span*.5-inner-.14,step=run/3
  for(const s of signs){
    const centre=mid+s*(inner+run*.5)
    m.panel(q(centre,depth+.073),u,y+2.777,run,.057,ivory,T.enamel)
    n.panel(q(centre,depth+.074),u,y+2.612,run,.04,brass,T.brass)
    const p=(x,h)=>at(q(mid+s*(inner+x*step),depth),y+h)
    for(let i=0;i<3;i++){
      for(const dir of signs){
        const x=i+.5
        m.beam(p(x+.5*dir,2.268),p(x+.31*dir,2.468),.037,green,T.metal,5)
        m.beam(p(x+.31*dir,2.468),p(x,2.565),.037,green,T.metal,5)
      }
    }
    for(let i=0;i<=3;i++){
      m.beam(p(i,2.243),p(i,2.582),.047,green,T.metal,6)
      n.beam(p(i,2.242),p(i,2.333),.067,brass,T.brass,6,.056,true)
    }
  }
}

export const russianTickets={finish:{c:clay,tex:T.brick,trim:green,roof:copper},roof,wall,shade}
