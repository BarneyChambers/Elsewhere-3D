import {clamp,mix} from '../../Elsewhere/src/math.js'
import {hullSection} from './plan.js'
import {ink,tint} from './finish.js'

export function coaming(p){
  const x=p.seats.length===1?.426:Math.min(p.beam*.394,p.helm.p[0]+.339)
  const y=p.platform+.52
  const a=p.helm.p[2]-1.03,b=p.seats.at(-1).p[2]+.412
  return {x,y,a,b}
}

function duct(m,c,x,y,z,w,d){
  const colour=c.variant%2?c.accent:c.hull
  const rows=[[0,.039,.51],[.17,.136,.53],[.38,.184,.49],[.83,.106,.34],[1,.032,.18]]
  const wall=rows.map(([s,h,r])=>{
    const width=r*w,at=z+s*d
    return [[x-width,y,at],[x-width*.881,y+h,at],[x,y+h+.027,at],[x+width*.881,y+h,at],[x+width,y,at]]
  })
  m.grid(wall,colour)
  const [a,b,f,g,e]=wall[1]
  m.quad(a,b,g,e,ink.black,'flat');m.tri(b,f,g,ink.black,'flat')
  if(m.fine){
    m.tube(wall[1],.014,c.stripe,'paint',5)
    for(let j=-2;j<=2;j++){
      const q=x+w*.131*j
      m.beam([q,y+.016,z+.174*d],[q,y+.132,z+.174*d],.007,ink.iron,'metal',.007,4)
    }
  }
}

function tailPlane(m,c,w,y,z){
  const {p}=m
  const h=p.height-.069
  for(const s of [-1,1]){
    const at=s*w*.784
    const front=[at,y,z-.551],tip=[at,h,z-.142],back=[at,y,z+.084]
    m.quad(front,tip,[at,h,z+.076],back,c.hull)
    m.beam(front,tip,.019,c.accent,'paint')
    if(m.near){
      m.beam(tip,[at,h,z+.076],.018,c.stripe,'paint')
      m.beam([at,y+.049,z-.214],[at,h-.028,z+.017],.027,ink.iron)
    }
  }
  for(const s of [-1,1])m.grid([0,.62,1].map(t=>{
    const x=s*w*t
    return [[x,h-.021,z-.207],[x,h+.027,z-.113],[x,h+.013,z+.037],[x,h-.026,z+.109]]
  }),c.stripe)
}

function jetHood(m,c,y,z){
  const {p}=m
  const w=p.beam*.306
  m.loft([[0,y-.052,z,w,.912],[0,y+.198,z+.033,w*.777,.887],
    [0,y+.276,z+.056,w*.597,.746]],tint(c.hull,.767),'paint',.116)
  const back=[0,y+.138,z+.448]
  m.beam([0,y+.141,z+.324],back,.223,ink.iron,'metal',.209,16)
  if(!m.near)return
  m.ring(back,[0,0,1],.194,.023,ink.steel,'metal',19)
  m.beam(back,[0,y+.138,z+.456],.178,ink.black,'flat',.178,14)
  if(m.fine){
    for(let i=-2;i<=2;i++)m.box([i*.084,y+.296,z],.035,.066,.379,ink.iron,'metal',.014)
    for(const s of [-1,1]){
      m.beam([w*s*.458,y+.079,z-.36],[w*s*.412,y+.103,z+.447],.062,c.rail,'metal')
    }
  }
}

export function racingDeck(m,c){
  const {p}=m
  if(p.layout!=='race')return
  const {x,y,a,b}=coaming(p)
  const cat=p.hull==='tunnel'||p.hull==='hydro',record=p.hull==='hydro'
  const long=p.key==='trimaran',tail=p.stern-.028
  const start=p.bow+(cat?(long?.46:.672):.112)
  const base=p.floor+.069,peak=p.platform+.536
  const top=z=>{
    const t=clamp((z-start)/(a-start))
    const r=clamp((z-b)/(tail-b))
    return peak-(cat?.162:.049)*(1-t)-.095*r+.091*Math.sin(r*Math.PI)
  }
  const spine=z=>{
    if(z<=a)return mix(cat?.053:.012,x,clamp((z-start)/(a-start))**.634)
    return mix(x,x*(long?.62:.714),clamp((z-b)/(tail-b)))
  }
  const edge=z=>{
    const h=hullSection(p,z),t=clamp((z-start)/(a-start))
    return Math.max(spine(z)+.061,h.x*(cat?.58+.237*t:.946))
  }
  const rail=z=>cat?Math.min(hullSection(p,z).y-.096,top(z)-.117):hullSection(p,z).y+.012
  const nose=[0,.123,.257,.454,.656,.856,1].map(t=>mix(start,a,t))
  const stern=[0,.236,.584,.841,1].map(t=>mix(b,tail,t))
  const path=nose.concat([mix(a,b,.19),mix(a,b,.79)],stern)
  const upper=(side,t,z)=>{
    const h=mix(top(z),rail(z),t)+.074*Math.sin(Math.PI*t)
    return [side*mix(spine(z),edge(z),t),h,z]
  }
  for(const s of [-1,1]){
    const side=path.map(z=>[upper(s,0,z),upper(s,.38,z),upper(s,.79,z),upper(s,1,z),[s*edge(z)*.931,base,z]])
    m.grid(side,c.hull)
    const stripe=(z,u)=>{
      const a=upper(s,u,z)
      a[1]+=.013
      return a
    }
    m.grid(path.map(z=>[stripe(z,.361),stripe(z,.531)]),c.stripe)
    if(m.near){
      m.grid(path.map(z=>[stripe(z,.614),stripe(z,.68)]),c.accent)
      m.tube(path.map(z=>upper(s,1,z)),.021,c.rub,'flat')
    }
    m.tube([[s*x,y,a],[s*x,y+.027,a+.16],[s*x,y+.029,b-.15],[s*x,y,b]],.021,c.accent,'paint')
  }
  for(const deck of [nose,stern]){
    m.grid(deck.map(z=>[[-spine(z),top(z),z],[0,top(z)+.049,z],[spine(z),top(z),z]]),c.hull)
    for(const s of [-1,1]){
      m.grid(deck.map(z=>[[spine(z)*s*.14,top(z)+.052,z],[spine(z)*s*.291,top(z)+.044,z]]),c.stripe)
    }
  }
  for(const z of [start,a,b,tail]){
    const w=z===a||z===b?spine(z):edge(z)
    m.quad([-w,base,z],[w,base,z],[w,top(z),z],[-w,top(z),z],c.hull)
  }
  if(cat){
    // A shallow tunnel remains visible under the wing between the bows.
    const q=Math.max(start+.144,mix(p.bow,p.stern,.153))
    m.grid(nose.map(z=>[[-edge(z)*.93,base,z],[edge(z)*.93,base,z]]),c.bottom,'flat')
    for(const s of [-1,1]){
      const pts=p.sections.slice(0,6).map(r=>{
        const w=Math.max(.039,r.x-p.beam*.131)
        return [s*w,r.y+.019,r.z+.04]
      })
      m.tube(pts,.019,c.accent,'paint')
      m.beam([s*p.beam*.289,base,q],[s*p.beam*.349,base,q+.154],.042,c.rub)
    }
  }
  const gap=tail-b
  const broad=p.details.includes('aero')||p.key==='tunnel'
  if(record)jetHood(m,c,top(tail-.533)+.018,tail-.488)
  else{
    const w=Math.min(p.beam*(p.equipment.fit==='Intake scoop'?.244:.209),.584)
    const d=Math.min(1.33,gap*.763)
    for(const s of [-1,1]){
      const q=s*clamp(x*.59,.219,.586)
      duct(m,c,q,top(b+d*.51)+.026,b+.087,w,d)
      if(m.near){
        const vents=p.equipment.fit==='Vent hood'||p.equipment.fit==='Fairing vents'?7:4
        for(let j=0;j<vents;j++){
          const z=mix(b,tail,.67+j*.261/vents),h=top(z)
          m.box([q,h+.041,z],w*.58,.03,.058,ink.iron,'metal',.013)
          if(m.fine)m.box([q,h+.027,z+.02],w*.61,.025,.067,c.rail,'metal')
        }
      }
    }
  }
  const fins=broad||p.equipment.fit==='Sprint tips'||p.equipment.fit==='Tail plane'
  if(fins)tailPlane(m,c,Math.min(p.beam*.48,edge(tail)*1.15),top(tail),tail-.16)
  if(m.near){
    for(const s of [-1,1]){
      const z=mix(start,a,.621)
      const x=s*spine(z)*.557
      m.box([x,top(z)+.041,z],.117,.032,.168,ink.iron,'metal',.018)
      m.box([x,top(z)+.059,z],.092,.019,.147,c.rail,'metal',.014)
    }
  }
}
