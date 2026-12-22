import {TAU,width} from './geo.js'

export function harbourMark(f){
  return f.kind==='line'&&f.tags.man_made==='breakwater'||f.kind==='point'&&f.tags.man_made==='lighthouse'
}

// The minimap works in metres, the field map in screen pixels. Use the
// width checked by boatClearance and keep each wall an open polyline.
export function drawHarbourMark(c,f,point,k=1){
  const p=point(f.p[0])
  c.save()
  c.beginPath()
  c.strokeStyle='#0a202a'
  if(f.kind==='point'){
    c.arc(...p,Math.max(3.4,k*2.3),0,TAU)
    c.fillStyle='#ffda77';c.fill()
    c.lineWidth=1.4;c.stroke()
  }else{
    c.moveTo(...p)
    for(let i=1;i<f.p.length;i++)c.lineTo(...point(f.p[i]))
    const w=Math.max(2.3,width(f.tags)*k)
    c.lineCap=c.lineJoin='round'
    c.lineWidth=w+1.5;c.stroke()
    c.strokeStyle='#cec5b0';c.lineWidth=w;c.stroke()
  }
  c.restore()
}
