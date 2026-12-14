import {clamp, mix, noise, GRID, HALF, SIZE} from './geo.js'
import {climatePoint} from '../Elsewhere/src/relief.js'

// Reconstruct the atlas elevation field as a continuous cubic spline. Streets
// share its surface, with a gentler grade in the lowlands for playable doorways.
const step=64
function smooth(a,b,c,d,t){
  const s=1-t
  return (a*s*s*s+b*(4+t*t*(3*t-6))+c*(4+s*s*(3*s-6))+d*t*t*t)/6
}
export class Relief {
  constructor(w){this.w=w;this.rows=new Map()}
  sample(i,j){
    let row=this.rows.get(j)
    if(!row){
      if(this.rows.size>96)this.rows.delete(this.rows.keys().next().value)
      this.rows.set(j,row=new Map())
    }
    if(row.has(i))return row.get(i)
    if(row.size>128)row.delete(row.keys().next().value)
    const t=this.w.terrainAt(i*step,j*step)
    const h=t.elevation
    // Retain the silhouette of steep ranges and the river/shore drainage field.
    const value=h*.105 + Math.max(0,h-600)*.27
    row.set(i,value)
    return value
  }
  row(i,j,f){return smooth(this.sample(i-1,j),this.sample(i,j),this.sample(i+1,j),this.sample(i+2,j),f)}
  height(x,z){
    const a=x/step,b=z/step,i=Math.floor(a),j=Math.floor(b),t=a-i
    return smooth(this.row(i,j-1,t),this.row(i,j,t),this.row(i,j+1,t),this.row(i,j+2,t),b-j)
  }
  grid(p){
    const heights=new Float32Array((GRID+1)**2)
    for(let z=0,k=0;z<=GRID;z++)for(let x=0;x<=GRID;x++)
      heights[k++]=this.height(p[0]-HALF+x*SIZE/GRID,p[1]-HALF+z*SIZE/GRID)
    return heights
  }
}

