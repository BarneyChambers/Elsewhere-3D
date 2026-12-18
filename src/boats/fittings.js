import {clamp,mix} from '../../Elsewhere/src/math.js'
import {hullSection} from './plan.js'
import {ink} from './finish.js'
import {sideAt} from './hull.js'

function ladder(m,c){
  const {p}=m,[x,y,z]=p.ladder
  const out=Math.max(x-.063,-p.beam*.5+.014)
  const bottom=Math.max(-p.draft+.021,-.303)
  for(const side of [-1,1]){
    const at=z+side*.148
    m.tube([[out,bottom,at],[out,y+.094,at],[out+.039,y+.143,at],
      [x+.083,y+.143,at],[x+.149,y+.056,at],[x+.149,y-.065,at]],.014,c.rail,'metal',7)
  }
  const n=Math.ceil((y-bottom)/.273)
  for(let i=0;i<n;i++){
    const h=bottom+.024+i*(y-bottom)/n
    m.beam([out,h,z-.15],[out,h,z+.15],.016,c.rail)
    if(m.fine)m.box([out+.009,h+.012,z],.047,.012,.196,ink.black,'flat')
  }
}

function lens(m,node,pos,col,nav){
  const [x,y,z]=pos
  m.box([x,y-.023,z],.076,.045,.121,ink.iron,'metal',.014)
  m.box([x,y+.015,z],.068,.037,.093,col,'paint',.012)
  node.box([x,y+.016,z],.072,.039,.096,nav,'lamp',.013)
}

function lights(m){
  const {p}=m,node=m.part('lamps',[0,0,0])
  for(const s of [-1,1]){
    const row=p.sections[3]
    const rise=p.hull==='rib'?p.beam*.111:.043
    const pos=[s*(row.x-.081),row.y+rise,row.z]
    lens(m,node,pos,s<0?0xb43129:0x188459,s<0?0xff4435:0x56f594)
  }
  const a=p.sections.at(-1)
  const y=a.y+Math.min(.255,p.height-a.y-.073)
  const x=Math.min(a.x*.664,p.beam*.31)
  m.beam([x,a.y-.026,a.z-.1],[x,y,a.z-.1],.012,ink.steel)
  lens(m,node,[x,y,a.z-.1],ink.linen,0xfff1d9)
}

function railing(m,c){
  const {p}=m
  const bow=p.details.some(v=>['rail','rescue','anchor','rods','flare','outriggers','teak'].includes(v))
  const wrap=p.hull==='pontoon'||p.layout==='bridge'||p.hull==='tug'||p.hull==='barge'
  const rise=wrap?.512:p.hull==='rib'?.451:.342
  if(!bow&&!wrap)return
  for(const s of [-1,1]){
    const line=[]
    for(let i=wrap?1:2;i<=(wrap?9:5);i++){
      const {x,y,z}=p.sections[i],w=s*(x-.064)
      const h=y+Math.min(rise,p.height-y-.131)
      const leg=[w,h,z-(i===9?.062:0)]
      line.push(leg)
      m.beam([w*.945,y-.028,leg[2]],leg,.015,c.rail)
    }
    m.tube(line,.022,c.rail)
    if(m.fine||wrap)m.tube(line.map(([x,y,z])=>[x,y-.186,z]),.011,c.rail,'metal',5)
    if(p.hull==='pontoon'){
      for(let i=1;i<line.length;i++){
        const [x,y,z]=line[i-1],[a,b,d]=line[i]
        if(i===5||i===8&&s===-1)continue
        m.quad([x,y-.454,z],[x,y-.109,z],[a,b-.109,d],[a,b-.454,d],c.hull)
        m.quad([x+s*.005,y-.147,z],[x+s*.005,y-.107,z],[a+s*.005,b-.107,d],[a+s*.005,b-.147,d],c.stripe)
      }
    }
  }
}

function cleats(m,c){
  const {p}=m
  for(const s of [-1,1])for(const i of [2,7]){
    const r=p.sections[i]
    const h=r.y+(p.hull==='rib'?p.beam*.11:.024)
    const x=s*(r.x-.069)
    m.box([x,h,r.z],.059,.023,.164,ink.iron,'metal',.016)
    for(const t of [-1,1])m.beam([x,h,r.z+t*.043],[x,h+.044,r.z+t*.051],.013,c.rail)
    m.beam([x,h+.045,r.z-.11],[x,h+.045,r.z+.11],.014,c.rail)
  }
}

function buoy(m,side,x,y,z){
  const r=.204,d=[1,0,0]
  m.ring([x,y,z],d,r,.046,ink.orange,'flat',25)
  m.ring([x,y,z],d,.273,.008,ink.rope,'cloth',25)
  for(let j=0;j<4;j++){
    const a=j*Math.PI*.5+.39
    const at=(a,r)=>[x,y+r*Math.cos(a),z+r*Math.sin(a)]
    m.beam(at(a-.146,r),at(a+.146,r),.048,ink.linen,'flat')
    m.beam(at(a,r),at(a,.271),.009,ink.rope)
    m.beam(at(a,r),[x-side*.071,y+r*Math.cos(a),z+r*Math.sin(a)],.017,ink.iron)
  }
}

function fenders(m,c){
  const {p}=m
  const work=p.hull==='tug'||p.details.includes('crane')
  for(const s of [-1,1]){
    for(const i of work?[3,4,5,6,7]:[3,6]){
      const q=p.sections[i],r=Math.min(.196,q.y*.198),x=s*(q.x-(work?.058:.082))
      const h=q.y-(work?.197:.108)
      if(work){
        m.ring([x,h,q.z],[1,0,0],r,.058,ink.black,'flat',18)
        if(m.fine)m.ring([x,h,q.z],[1,0,0],r*.766,.016,ink.iron,'flat',18)
      }else{
        m.tube([[x,h-.269,q.z],[x,h-.234,q.z],[x,h,q.z],[x,h+.053,q.z]],
          [.029,.081,.081,.038],c.base,'flat',10)
      }
      m.beam([x,h,q.z],[x*.961,q.y+.064,q.z],.0097,ink.rope,'cloth')
    }
  }
}

const digits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
const segments={
  a:[0,0,1,0],b:[1,0,1,1],c:[1,1,1,2],d:[0,2,1,2],
  e:[0,1,0,2],f:[0,0,0,1],g:[0,1,1,1]
}
function numbers(m,c){
  const {p}=m
  if(['rib','pontoon','cat','tunnel','hydro'].includes(p.hull))return
  const race=p.layout==='race'
  const code=String(race?c.number:c.serial)
  const z=mix(p.bow,p.stern,.535),w=Math.min(p.length*.117,race?.594:.35)
  const size=w/(code.length*1.57)
  for(const side of [-1,1]){
    const at=(x,y,offset)=>{
      const q=z-side*(x-(code.length*1.55-.55)*.5)*size
      const pos=sideAt(p,hullSection(p,q),side,.79-y*(race?.079:.041))
      pos[0]+=side*offset
      return pos
    }
    for(let i=0;i<code.length;i++){
      for(const k of digits[Number(code[i])]){
        const [x,y,u,v]=segments[k],delta=i*1.55
        const a=(v-y)*.095,b=(x-u)*.095
        m.quad(at(x+delta+a,y+b,.009),at(u+delta+a,v+b,.009),
          at(u+delta-a,v-b,.009),at(x+delta-a,y-b,.009),c.stripe,'flat')
      }
    }
  }
}

export function fittings(m,c){
  if(!m.near)return
  const {p}=m
  ladder(m,c)
  lights(m)
  railing(m,c)
  if(p.details.includes('fenders'))fenders(m,c)
  if(!m.fine)return
  cleats(m,c)
  numbers(m,c)
  if(['house','bridge','forward'].includes(p.layout)&&p.key!=='day'){
    const front=p.helm.p[2]-(p.layout==='bridge'?1.57:1.15)
    const x=Math.min(p.beam*.408,1.59,hullSection(p,front).x*.779)+.061
    buoy(m,1,x,p.floor+.469,p.helm.p[2]+.058)
  }
  if(p.details.includes('anchor')||p.layout==='cuddy'||p.layout==='bridge'){
    const row=p.sections[1],y=row.y+.041,z=row.z
    m.beam([0,y,z],[0,y+.063,z],.073,ink.iron)
    m.beam([0,y+.036,z],[0,y+.078,z],.055,c.rail)
    const a=hullSection(p,p.bow+clamp(p.length*.045,.129,.323))
    m.tube([[0,y+.064,z],[0,a.y+.047,a.z],[0,a.y+.018,p.bow+.041]],.013,c.rail)
    m.box([0,a.y+.012,a.z],.119,.046,.183,ink.steel,'metal',.018)
  }
}
