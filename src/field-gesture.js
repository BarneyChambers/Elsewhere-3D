import {dist} from './geo.js'

// CSS zoom scales pointer offsets in some browsers, but canvas.clientWidth
// and the map projection stay in layout pixels. Take one rectangle at the
// start of the gesture and apply the same transform to every contact.
export function fieldPoint(e,rect,w,h){
  if(!rect?.width||!rect.height||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))
    return [e.offsetX,e.offsetY]
  return [(e.clientX-rect.left)*w/rect.width,(e.clientY-rect.top)*h/rect.height]
}

const midpoint=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
const delta=(p,origin,k)=>[(p[0]-origin[0])/k,(p[1]-origin[1])/k]

export function bindFieldGesture(map,canvas,schedule){
  const held=new Map()
  let anchor,rect,moved
  const begin=()=>{
    const [a,b]=held.values()
    anchor={p:b?midpoint(a,b):a,span:b?Math.max(1,dist(a,b)):0,zoom:map.zoom,k:map.k,
      center:map.center,w:map.w,h:map.h,floor:map.onFloor}
  }
  const cancel=()=>{held.clear();anchor=rect=null}
  const point=e=>fieldPoint(e,rect,map.w,map.h)
  const invalid=()=>anchor.w!==map.w||anchor.h!==map.h||anchor.floor!==map.onFloor
  canvas.onpointerdown=e=>{
    if(e.button!=null&&e.button!==0||held.has(e.pointerId)||held.size>=2)return
    if(!held.size){rect=canvas.getBoundingClientRect?.();moved=false}
    else moved=true
    held.set(e.pointerId,point(e))
    canvas.setPointerCapture(e.pointerId)
    begin()
  }
  canvas.onpointermove=e=>{
    if(!held.has(e.pointerId))return
    if(invalid())return cancel()
    const pos=point(e)
    held.set(e.pointerId,pos)
    if(!moved&&dist(pos,anchor.p)<5)return
    moved=true
    map.controls.cancelPreview()
    if(held.size===1){
      const [dx,dy]=delta(pos,anchor.p,anchor.k)
      map.center=[anchor.center[0]-dx,anchor.center[1]-dy]
    }else{
      // Preserve the ground point between the fingers while translating
      // and zooming. Lifting either finger continues the pan without a pin.
      const [a,b]=held.values(),centre=[map.w/2,map.h/2]
      const initial=delta(anchor.p,centre,anchor.k)
      map.controls.zoom(anchor.zoom*dist(a,b)/anchor.span)
      const current=delta(midpoint(a,b),centre,map.k)
      map.center=initial.map((d,i)=>anchor.center[i]+d-current[i])
    }
    schedule()
  }
  canvas.onpointerup=e=>{
    if(!held.has(e.pointerId))return
    if(invalid())return cancel()
    const p=point(e)
    held.delete(e.pointerId)
    if(held.size){begin();return}
    const tap=!moved&&dist(p,anchor.p)<5&&p[0]>=0&&p[0]<=map.w&&p[1]>=0&&p[1]<=map.h
    cancel()
    if(!tap){map.controls.announce(map.controls.position(),240);return}
    if(map.onFloor)map.floorView.tap(p)
    else map.pin([map.center[0]+(p[0]-map.w/2)/map.k,map.center[1]+(p[1]-map.h/2)/map.k])
  }
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(e?.pointerId==null||held.has(e.pointerId))cancel()
  }
  canvas.onwheel=e=>{
    if(e.ctrlKey||e.metaKey)return
    e.preventDefault()
    cancel()
    map.controls.zoom(map.zoom*Math.exp(-e.deltaY*.0013))
  }
  return cancel
}
