import {turn,dist} from './geo.js'
import {facingText,relativePlace} from './map-bearing.js'
import {esc} from './icons.js'

// A north-up pocket sketch of the actual foot path. Keep a little space
// behind the start arrow, around the final flag and for the compass rose.
export function groundSketch(g,{p,points,yaw,site,metres,precise,traverse},camp=false){
  const all=[...points,site.p]
  const axis=i=>{
    const values=all.map(v=>v[i]),a=Math.min(...values),b=Math.max(...values)
    return {mid:(a+b)*.5,span:Math.max(b-a,2.75)}
  }
  const x=axis(0),z=axis(1)
  const scale=Math.min(214/x.span,100/z.span)
  const at=q=>[128+Math.round((q[0]-x.mid)*scale),74+Math.round((q[1]-z.mid)*scale)]
  const start=points[0],centre=at(p)
  const course=points.map(at).join(' ')
  const angle=Math.round(turn(g.camYaw,yaw)*180/Math.PI)
  const trip=metres>dist(g.p,p)+2?Math.ceil(metres)+' m on foot · Goal ':'Walk '
  const next=metres?trip+relativePlace(g.p,p):
    !angle?'Stay where you are':'Turn '+Math.abs(angle)+'° '+(angle>0?'right':'left')
  const stand=metres?'<circle cx="'+centre[0]+'" cy="'+centre[1]+'" r="5" fill="#093e42" stroke="#fff4d1" stroke-width="2"/>':''
  const line=traverse===undefined?'':'Follow the bends'+(traverse?' · '+Math.abs(traverse)+' m '+(traverse<0?'down':'up'):'')+'. '
  const scope=precise?'Tight fit. Stand at the dot and check again.':metres?'Stand at the dot. Check the ground again on arrival.':camp?
    'Your kit goes two metres ahead.':'The pennant sits just to the right of your view.'
  const stake=at(site.p)
  const mark=camp?'<path d="M-10 3L0-12 10 3Z" fill="#a13e21"/><path d="M-3 3L0-3 3 3Z" fill="#ffe1a2"/>':
    '<path d="M0 0V-18" stroke="#493f2c" stroke-width="2"/><path d="M1-18h14l-4 5 4 4H1Z" fill="#aa3519"/>'
  return '<figure class="groundSketch"><svg viewBox="0 0 280 148" width="280" height="148" aria-hidden="true">'+
    '<path d="M0 37H280M0 74H280M0 111H280M35 0V148M70 0V148M105 0V148M140 0V148M175 0V148M210 0V148M245 0V148" stroke="#2c514b" opacity=".19"/>'+
    '<path d="M261 25l6-15 6 15-6-4zM263 40V29l8 11V29" stroke="#143f3d" stroke-width="1.8" fill="none"/>'+
    '<polyline points="'+course+'" stroke="#086766" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'+
    '<path d="M'+centre+'L'+stake+'" stroke="#942c18" stroke-width="2" stroke-dasharray="3 2"/>'+
    '<g transform="translate('+stake+')">'+mark+'</g>'+stand+
    '<path d="M0-11 8 9 0 6-8 9Z" transform="translate('+at(start)+') rotate('+g.camYaw*180/Math.PI+')" fill="#ffb84c" stroke="#253d40" stroke-width="2"/>'+
    '</svg><figcaption><strong>'+esc(next)+'</strong><br>'+esc(line+facingText(yaw))+' · '+esc(scope)+'</figcaption></figure>'
}
