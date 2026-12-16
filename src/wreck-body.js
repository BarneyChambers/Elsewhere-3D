import {clamp} from './geo.js'

// Salvage chassis only, in original GLB order. The collision roof samples
// this same deformation as the artwork, including the walkable pickup bed.
const crush=[.186,.343,.079,.304]
const crease=[1.58,1.355,1.49,1.83]
const glass=[
  // Sill, top, back edge, front pillar at sill and roof, screen half-width.
  [.854,1.122,-1.134,.814,.526,.535],
  [1.174,1.598,-1.924,.97,.537,.716],
  [1.267,1.622,-.34,.848,.63,.56],
  [1.364,1.829,.603,1.708,1.399,.68]
]
export function wreckHeight(k,x,y,z){
  const side=k%2?z:-z
  const drop=(k===2?.011:.027)+.112*clamp((x+.86)*.423)
  const ridge=clamp(1-Math.abs(x-crease[k]-side*.263)*3.38)
  const brow=clamp((x-1.69)*3.15)
  const bonnet=((.119+side*.103)*ridge-.147*brow)*clamp((y-.453)*2.69)
  const corner=clamp(1-Math.abs(x-.152-side*.295)*.989)
  const roof=clamp((y-glass[k][0])*2.5)*corner*(crush[k]+side*.153)
  return Math.max(-.015,y-drop-roof+bonnet)
}

// Bend both detail levels once during import. The hot area and broken
// glass masks use the original panels before the pillars fold inwards.
// Far meshes bake the tint directly into the existing vertex colours.
export function crushWreck(geo,k){
  const {position:p,color}=geo.attributes
  const mask=color?null:new Uint8Array(p.count*2)
  const [sill,top,rear,base,upper,width]=glass[k]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=Math.abs(z)
    const side=k%2?z:-z
    const hit=clamp((x-1.42)*1.32)*(.65+side*.36)
    const bow=clamp((y-sill)*2.56)*clamp(1-Math.abs(x-.214)*1.15)
    const rim=clamp((.37-y)*3.2)*clamp((x-.78)*2)
    p.setXYZ(i,x-hit*.291-bow*.146,wreckHeight(k,x,y,z),
      z+Math.sign(z)*clamp(w*1.65)*(rim*.08-bow*.139-hit*.108))
    const front=base+(upper-base)*clamp((y-sill)/(top-sill))
    const pane=Math.min(y-sill,top-y,Math.max(
      Math.min(width-w,x-front+.082,base+.105-x),
      Math.min(w-.436,x-rear,front-.181-x,k<2?Math.abs(x+.372)-.069:1)))
    const hole=clamp(.5+pane*4.14)
    const ash=clamp(.185+(x+.42)*.372+side*.209+bow*.354+hole*.39)
    if(color){
      const shade=(1-ash*.723)*(1-hole*.65)
      color.setXYZ(i,color.getX(i)*shade,color.getY(i)*shade*.904,color.getZ(i)*shade*.833)
    }else{
      mask[i*2]=Math.round(ash*255)
      mask[i*2+1]=Math.round(hole*255)
    }
  }
  geo.computeVertexNormals()
  return mask
}
