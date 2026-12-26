import {basis,sub} from './geo.js'
import {militarySurvey} from './military-plan.js'

const gold='#ffd17b',khaki='#d6ca95',charcoal='#252f2a'

// Small-scale silhouettes distinguish the tent rows, bunker, cargo yard
// and helipad. Front marks point at the open side, away from the fence.
function pad(c,lot,point,k){
  const {type,u,p}=lot,at=basis(p,u)
  function block(x,z,w,d,colour){
    const [a,b]=point(at(x-w/2,z-d/2))
    c.fillStyle=colour
    c.fillRect(a,b,(u[0]*w-u[1]*d)*k,(u[1]*w+u[0]*d)*k)
  }
  block(0,0,41,41,'#66685a')
  if(type==='landing'){
    block(0,0,30,30,'#3b4845')
    for(const s of [-1,1])block(5*s,0,2.8,15,gold)
    block(0,0,10,2.8,gold)
  }else if(type==='shelter'||type==='triage'){
    for(const x of [-10,0,10]){
      block(x,-3,7,15,type==='triage'?'#ddaa84':'#b7b58b')
      block(x,-3,1.3,15,'#898764')
    }
  }else if(type==='freight'||type==='motor'){
    for(const x of [-9,9])block(x,-5,8,11,'#b18461')
    block(0,-12,9,3,'#b18461')
  }else{
    const bunker=type==='bunker',hangar=type==='hangar'
    const depth=hangar?22:bunker?20:12
    block(0,-2,hangar?28:bunker?23:14,depth,bunker?'#e2ac54':'#a3aca2')
    block(0,depth/2-2,6,2.6,charcoal)
  }
}

function station(c,camp,point,k,label,focus){
  const [x,z]=point(camp.p),main=camp.kind==='command',accent=main?gold:khaki
  c.fillStyle=main?'#786044':'#555644'
  c.fillRect(x-49.5*k,z-49.5*k,99*k,99*k)
  for(const lot of camp.lots)pad(c,lot,point,k)
  c.beginPath()
  for(const i of [-1,1])for(const j of [-1,1]){
    c.moveTo(x+i*5.4*k,z+j*49.5*k)
    c.lineTo(x+i*49.5*k,z+j*49.5*k)
    c.lineTo(x+i*49.5*k,z+j*5.4*k)
  }
  c.strokeStyle=accent;c.lineWidth=label?1.2:.84;c.stroke()
  if(label){
    const name=camp.code+' · '+camp.name,short=k<(focus ? .6 : 1.1)
    // Keep the expanded, pinnable name in Nearby places at every zoom.
    label(camp.p,name,accent,3,short)
    if(short)label(camp.p,camp.code,accent,2)
    if(main&&k>2.14){
      const lot=camp.lots.find(l=>l.type==='bunker')
      if(lot)label(basis(lot.p,lot.u)(0,11),'Bunker',gold,1)
    }
  }else{
    // The player arrow occupies the junction. Print the callsign on the
    // north fence once, on the cached sector sheet.
    c.fillStyle=charcoal;c.fillRect(x-37,z-55,17,11)
    c.fillStyle=accent;c.textAlign='center';c.font='bold 9px monospace'
    c.fillText(camp.code,x-28.5,z-46.5)
  }
}

export function militaryChart(c,f,point,k,label,available,focus=false){
  const {lanes,camps}=militarySurvey(f)
  c.save()
  c.beginPath();c.moveTo(...point(f.militaryRing[0]))
  for(let i=1;i<f.militaryRing.length;i++)c.lineTo(...point(f.militaryRing[i]))
  c.closePath()
  c.lineWidth=label?1.6:1;c.strokeStyle='#e9ae69'
  c.setLineDash(label?[8,5]:[5,3]);c.stroke();c.setLineDash([])
  c.lineCap='butt'
  c.beginPath()
  for(const {a,b} of lanes){c.moveTo(...point(a));c.lineTo(...point(b))}
  c.lineWidth=8.6*k+1.4;c.strokeStyle=charcoal;c.stroke()
  c.lineWidth=8.6*k;c.strokeStyle='#a29e85';c.stroke()
  c.lineWidth=label?1:.55;c.strokeStyle='#ffe7aa'
  c.setLineDash([4*k,5*k]);c.stroke();c.setLineDash([])
  for(const camp of camps)if(available(camp.p))station(c,camp,point,k,label,focus)
  c.restore()
}

export function militaryTile(c,d,f){
  militaryChart(c,f,p=>sub(p,d.origin),1,null,
    p=>p[0]===d.origin[0]&&p[1]===d.origin[1]&&d.garrison?.id===f.id)
}
