import {GRID,SIZE,tileKey} from './geo.js'
import {T} from './mesh.js'
import {bankDrift} from './water-current.js'

// The one-metre permanent-water survey is authoritative for navigation.
// Build a two-metre vertex view only in the renderer. Four wet cells of
// the same kind must meet before we move a vertex. A dry or tidal cell
// anchors it to the shoreline, including at the lip of a rock wall.
const cache=new WeakMap()
const stride=GRID+1
const pitch=SIZE/GRID
const kind=raw=>raw>>>14
const amount=raw=>raw&16383

export const surveyTag=128
export const columnDepth=raw=>amount(raw)/40
export const wetVertex=(columns,k)=>columns?.[columns.length===1?0:k]||0
export function waterTag(raw){
  // IDs 129..131 reserve a terrain-only tag. Division by a power of
  // two preserves the integer sounding exactly in the float attribute.
  return raw?surveyTag+kind(raw)+amount(raw)/32768:T.grass
}

// The terrain's first colour byte remains ground cover. The other two
// are free outside alpine blends, including on the surveyed floodplain.
export function currentTag(d,i,j,raw,colour){
  if(!d.waterCurrent||d.cover?.length>stride*stride||kind(raw)===2)return colour
  return (colour&0xff0000)|(raw?bankDrift(d.waterCurrent,i/GRID,j/GRID,amount(raw)):0)
}

function read(d,i,j){
  const cells=d.waterColumns
  if(!cells)return 0
  if(cells.length===1)return cells[0]
  const x=i*pitch,z=j*pitch
  const left=Math.max(0,x-1),right=Math.min(SIZE-1,x)
  const north=Math.max(0,z-1)*SIZE,south=Math.min(SIZE-1,z)*SIZE
  const a=cells[north+left],b=cells[north+right],c=cells[south+left],e=cells[south+right]
  if(!a||kind(a)!==kind(b)||kind(a)!==kind(c)||kind(a)!==kind(e))return 0
  if(kind(a)===1&&Math.abs(d.heights[j*stride+i])>.07)return 0
  return Math.round((a+b+c+e)*.25)
}

export function vertexColumns(d){
  if(!d.waterColumns)return
  const old=cache.get(d)
  if(old)return old
  // Empty shelf tiles stay a single word until a neighbouring shore
  // actually changes one of the perimeter soundings.
  if(d.waterColumns.length===1)return d.waterColumns
  const cells=new Uint16Array(stride*stride)
  for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++)cells[j*stride+i]=read(d,i,j)
  cache.set(d,cells)
  return cells
}

// At an edge the missing half-cell belongs to a neighbouring packet.
// Derive the joint sounding from the original surveys in all loaded
// quadrants. Never average previously joined values: the result must be
// identical for a different worker completion order or a revisited shore.
export function joinWater(tiles,d,underwater){
  const x=d.origin[0]/SIZE,z=d.origin[1]/SIZE
  if(!d.waterColumns){
    let wet=false
    for(let i=-1;i<=1&&!wet;i++)for(let j=-1;j<=1;j++){
      if((i||j)&&tiles.get(tileKey(x+i,z+j))?.d.waterColumns){wet=true;break}
    }
    if(!wet)return
  }
  const neighbours=new Map()
  const at=(i,j)=>{
    const index=i+3*j
    if(!neighbours.has(index))neighbours.set(index,tiles.get(tileKey(x+i,z+j)))
    return neighbours.get(index)
  }
  const centre=at(0,0)
  if(!centre)return
  const dirty=new Set()
  const write=(tile,i,j,value)=>{
    if(!tile?.d.waterColumns)return
    const k=i+j*stride
    let columns=vertexColumns(tile.d)
    if(wetVertex(columns,k)===value)return
    if(columns.length===1){
      columns=new Uint16Array(stride*stride).fill(columns[0])
      cache.set(tile.d,columns)
    }
    columns[k]=value
    const attr=tile.floor.geometry.attributes.surfaceData
    attr.setX(k,waterTag(value))
    if(tile.d.waterCurrent)attr.setY(k,currentTag(tile.d,i,j,value,attr.getY(k)))
    dirty.add(tile)
  }
  const join=(i,j)=>{
    const dx=i===0?-1:i===GRID?1:0,dz=j===0?-1:j===GRID?1:0
    const a=dx?at(dx,0):null,b=dz?at(0,dz):null,c=dx&&dz?at(dx,dz):null
    if(!a&&!b&&!c)return
    const own=read(d,i,j),others=[own]
    if(a)others.push(read(a.d,GRID-i,j))
    if(b)others.push(read(b.d,i,GRID-j))
    if(c)others.push(read(c.d,GRID-i,GRID-j))
    let sum=0
    for(const value of others){
      if(kind(value)!==kind(own)){sum=0;break}
      sum+=value
    }
    const shared=Math.round(sum/others.length)
    write(centre,i,j,shared)
    write(a,GRID-i,j,shared)
    write(b,i,GRID-j,shared)
    write(c,GRID-i,GRID-j,shared)
  }
  for(let i=0;i<=GRID;i++){
    join(0,i);join(GRID,i)
    if(i&&i!==GRID){join(i,0);join(i,GRID)}
  }
  for(const tile of dirty){
    tile.floor.geometry.attributes.surfaceData.needsUpdate=true
    underwater?.drop(tile.d)
  }
}
