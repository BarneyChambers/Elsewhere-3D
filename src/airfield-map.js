import {airframes} from './airframes.js'
import {dist,lerp,width} from './geo.js'

// Keep runway ends square and taxiways readable at both street-map scales.
export function mapAirfield(c,fs,shape,k,label){
  c.save()
  for(const runway of [false,true]){
    for(const f of fs){
      const t=f.tags,kind=t.aeroway
      if(f.kind!=='line'||!kind||(kind==='runway')!==runway)continue
      const path=shape(f.p),parking=kind==='parking_position'
      c.lineCap=runway?'butt':'round'
      const w=Math.max(width(t)*k,1)
      if(kind==='jet_bridge'){
        c.strokeStyle='#354d58';c.lineWidth=w+1.4;c.stroke(path)
        c.strokeStyle='#dce9e9';c.lineWidth=w;c.stroke(path)
        continue
      }
      if(!parking){
        c.strokeStyle=runway?'#a5afa8':'#565d58'
        c.lineWidth=w;c.stroke(path)
        if(runway){
          c.strokeStyle='#424c50';c.lineWidth=Math.max(1,w-2);c.stroke(path)
          c.setLineDash([k*8,k*6])
        }
      }
      c.strokeStyle=runway?'#dadfd9':'#e3b44e'
      c.lineWidth=runway?1.4:1;c.stroke(path)
      c.setLineDash([])
      if(runway&&t.ref&&dist(f.p[0],f.p.at(-1))*k>110)label(lerp(f.p[0],f.p.at(-1),.5),'RWY '+t.ref,'#ebece6',1)
    }
  }
  c.restore()
}

export function mapAircraft(c,g,point,k,label){
  for(const v of g.planes.values()){
    if(v===g.pilot)continue
    const [x,y]=point(v.p),d=airframes[v.type]
    const w=Math.max(14,k*d.span),l=Math.max(14,k*d.length)
    c.save()
    c.translate(x,y);c.rotate(v.yaw)
    if(d.rotor){
      c.lineWidth=1.5
      c.beginPath();c.arc(0,0,w*.5,0,Math.PI*2)
      c.fillStyle='#112822bb';c.fill();c.strokeStyle='#ffcf76';c.stroke()
      c.beginPath();c.moveTo(-w*.11,l*.422);c.lineTo(w*.11,l*.422)
      c.moveTo(0,l*.48);c.lineTo(0,0);c.stroke()
      c.beginPath();c.moveTo(0,-l*.32)
      for(const [a,b] of [[.114,-.212],[.114,.148],[0,.23],[-.114,.148],[-.114,-.212]])c.lineTo(a*w,b*l)
      c.closePath();c.fillStyle='#ffcf76';c.fill()
      for(const side of [-1,1]){
        c.beginPath();c.moveTo(w*.316*side,-w*.316);c.lineTo(-w*.316*side,w*.316);c.stroke()
      }
    }else{
      c.beginPath();c.moveTo(0,-.5*l)
      for(const side of [1,-1]){
        const outline=[[.056,-.38],[.065,-.12],[.5,.094],[.5,.16],[.056,.064],[.032,.34],[.16,.422],[.16,.49],[0,.45]]
        for(const [a,b] of side>0?outline:outline.reverse())c.lineTo(a*side*w,b*l)
      }
      c.closePath();c.fillStyle='#adeee8';c.strokeStyle='#1c322d';c.lineWidth=1.45;c.stroke();c.fill()
    }
    c.restore()
    if(k>1.48&&(!g.marker||dist(g.marker,v.p)>3))label(v.p,d.name,d.rotor?'#ffdb92':'#c7faf5',2)
  }
}
