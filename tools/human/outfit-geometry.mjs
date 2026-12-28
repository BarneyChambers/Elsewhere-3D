import {weightUnit,offsetUnit,bodyCount,sourceCount} from '../../src/human/outfit-pack.js'

function check(ok,msg){
  if(!ok)throw Error('Outfit compiler: '+msg)
}

const vec=s=>s.trim().split(/\s+/).map(Number)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const q=(x,unit)=>{
  const v=Math.round(x*unit)
  check(Number.isFinite(v)&&v>=-32768&&v<=32767,'unrepresentable attachment '+x)
  return v
}

export function parseObj(text){
  const coords=[],uv=[],faces=[]
  for(const line of text.split(/\r?\n/)){
    if(line.startsWith('v '))coords.push(vec(line.slice(2)))
    if(line.startsWith('vt '))uv.push(vec(line.slice(3)))
    if(line.startsWith('f ')){
      const face=line.slice(2).trim().split(/\s+/).map(s=>s.split('/').slice(0,2).map(x=>Number(x)-1))
      check(face.length===3||face.length===4,'expected triangles or quads')
      for(const [v,t] of face)check(coords[v]&&uv[t],'missing vertex or UV')
      faces.push(face)
    }
  }
  check(coords.length&&faces.length,'empty mesh')
  return {coords,uv,faces}
}

export function directive(text,key){
  const value=new RegExp('^'+key+'\\s+([^\\r\\n]+)','m').exec(text)?.[1]?.trim()
  check(value,'missing '+key)
  return value
}

export function parseBinding(text,count){
  check(directive(text,'basemesh')==='hm08','expected HM08')
  const scale=['x','y','z'].flatMap(axis=>{
    const [a,b,span]=vec(directive(text,axis+'_scale'))
    return [a,b,span*.1]
  })
  const [head,mask='']=text.split(/^delete_verts\s*$/m)
  const rows=head.split(/^verts\s+0\s*$/m)[1]?.split(/\r?\n/).filter(l=>/^\s*\d/.test(l)).map(l=>{
    const line=vec(l)
    check(line.length===1||line.length===9,'invalid binding')
    if(line.length===1)return [line[0],line[0],line[0],1,0,0,0,0,0]
    check(Math.abs(line[3]+line[4]+line[5]-1)<.002,'non-unit barycentrics')
    return line
  })
  check(rows?.length===count,'binding count '+rows?.length+' expected '+count)
  const hide=[]
  for(const m of mask.matchAll(/(\d+)(?:\s*-\s*(\d+))?/g)){
    const last=Number(m[2]??m[1])
    check(last<sourceCount,'invalid hidden region')
    for(let v=Number(m[1]);v<=last;v++)if(v<bodyCount)hide.push(v)
  }
  return {scale,rows,hide}
}

// The source OBJ was sculpted over a particular shape. Neutral landmarks must
// instead be reconstructed from the same attachment cage used during play.
export function fitted(base,shape){
  const {scale:s}=shape
  const factor=[0,1,2].map(i=>Math.abs(base[s[i*3]][i]-base[s[i*3+1]][i])*.1/s[i*3+2])
  return shape.rows.map(([a,b,c,u,v,w,x,y,z])=>[x,y,z].map((d,j)=>
    u*base[a][j]+v*base[b][j]+w*base[c][j]+d*factor[j]))
}

// Resolve helper attachments to real skin weights once, in the neutral bind
// pose. A shared nearest reference keeps adjacent pieces together at seams.
export function anchorTable(base){
  check(base.length===sourceCount,'HM08 topology changed')
  const out=new Uint16Array(sourceCount-bodyCount)
  for(let j=bodyCount;j<sourceCount;j++){
    const [x,y,z]=base[j]
    let best=Infinity
    for(let i=0;i<bodyCount;i++){
      const v=base[i],d=(x-v[0])**2+(y-v[1])**2+(z-v[2])**2
      if(d<best){best=d;out[j-bodyCount]=i}
    }
  }
  return out
}

export function compileItem({id,slot,map,shape,obj,tile=[0,0,1,1],select=()=>true,zone=()=>0,hidden=()=>true},base){
  const ref=[],blend=[],delta=[],uv=[],zones=[],index=[],vertices=new Map()
  const positions=fitted(base,shape)
  for(const face of obj.faces){
    if(!select(face[0][0],face,positions))continue
    const corners=face.map(([v,t])=>{
      const key=v*65536+t
      if(vertices.has(key))return vertices.get(key)
      const n=vertices.size
      vertices.set(key,n)
      const [a,b,c,u,v2,,x,y,z]=shape.rows[v]
      ref.push(a,b,c)
      blend.push(q(u,weightUnit),q(v2,weightUnit))
      delta.push(q(x*.1,offsetUnit),q(y*.1,offsetUnit),q(z*.1,offsetUnit))
      const [s,r]=obj.uv[t]
      const [left,top,width,height]=Array.isArray(obj.uv[t][2])?obj.uv[t][2]:tile
      // short04 has a few UVs at 1.0031, just beyond the edge texel.
      check(s>=-.004&&s<=1.004&&r>=-.004&&r<=1.004,'UV outside texture '+id)
      uv.push(Math.round((left+clamp(s,0,1)*width)*65535),Math.round((1-top-(1-clamp(r,0,1))*height)*65535))
      zones.push(zone(v,positions[v],shape.rows[v]))
      return n
    })
    index.push(corners[0],corners[1],corners[2])
    if(corners.length===4)index.push(corners[0],corners[2],corners[3])
  }
  check(vertices.size>0&&vertices.size<65536,'empty or oversized '+id)
  const mask=shape.hide.filter(v=>hidden(base[v]))
  return {info:{id,slot,map,scale:shape.scale,vertices:vertices.size,indices:index.length,hidden:mask.length},
    arrays:[new Uint16Array(ref),new Int16Array(blend),new Int16Array(delta),new Uint16Array(uv),
      new Uint8Array(zones),new Uint16Array(index),new Uint16Array(mask)]}
}
