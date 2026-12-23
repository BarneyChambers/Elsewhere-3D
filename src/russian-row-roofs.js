import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {verges} from './russian-verges.js'

export const estateRow=q=>q?.region==='ru'&&q.district==='estate'&&q.form==='row'
export const timberWalkup=q=>q?.region==='ru'&&q.district==='timber'&&q.form==='walkup'

// Keep the projecting work on the street side of the eaves. A dormer,
// outlet, flue or rooftop service can already occupy the surveyed pitch.
// Where the ridge ends on the street the open pediment follows it exactly.
export function smallRoof(a,w){
  if(w.index||w.levels<2||w.gap<.74||w.len<4.13)return
  const walkup=timberWalkup(a.quarter)
  if(!walkup&&(!estateRow(a.quarter)||a.tex===T.siding))return
  const timber=a.tex===T.siding,brick=a.tex===T.brick
  const g=verges(w,w.roof,a)[0]
  const light=scale(a.trim,1.046),dark=scale(a.roof,.746)
  const finish=timber?T.woodwork:brick?T.brick:T.plaster
  const field=timber?a.ink:brick?a.c:scale(a.c,1.038)
  const style=(a.seed>>>9)%4
  const base={light,dark,finish,field,style}
  if(g)return {...base,kind:'pediment',g}
  const d=Math.min(w.gap*.432,walkup?.667:.428)
  if(walkup&&!w.roof?.rise&&!w.pitched){
    const width=w.stair?.width??Math.min(5.284,w.len*.547,(w.len/w.cols)*(w.cols%2?1.13:1.79))
    return {...base,kind:'landing',d:w.stair?.projection??d,width,h:1.174+style*.182}
  }
  // The overhanging coping returns on both terminal piers. Vary their
  // widths with the brick module, without closing the attic lights.
  const width=Math.min(w.len*.145,walkup?1.048:brick?.829:.674)
  const h=(walkup?1.362:.748)+style*.193
  return {...base,kind:'piers',d,width,h}
}

// The silhouette uses the same arrises in the street and atlas meshes.
// Only near the house do we need the undersides, backs and joints.
function edge(w,t,face,n){
  const {q,u,len,top}=w,{light,dark,field,finish,style}=t
  const p=(x,z,h)=>at(q(x,z),top+h)
  const strip=(x,z,h,r,d,b,height,col,tex)=>
    face(p(x,z,h),p(r,d,b),p(r,d,b+height),p(x,z,h+height),col,tex,Math.hypot(r-x,d-z),height)
  const cap=(l,r,z,h,b,d,tex=T.seam)=>
    face(p(l,d,h),p(r,d,b),p(r,z,b),p(l,z,h),dark,tex,Math.hypot(r-l,b-h),z-d)
  if(t.kind==='pediment'){
    const {mid,span,rise,depth:d}=t.g
    const lift=style===0?.473:.258
    const peak=rise+lift
    for(const s of [-1,1]){
      const x=mid+s*(span*.5-.042)
      strip(x,d,-.038,mid,d,rise-.038,lift+.038,light,T.slab)
      cap(x,mid,d,lift,peak,.008)
      if(!n)continue
      cap(x,mid,d,-.038,rise-.038,.008,T.slab)
      strip(x,d+.014,lift-.214,mid,d+.014,peak-.214,.059,dark,T.metal)
      strip(x,.021,-.038,x,d,-.038,lift+.038,field,finish)
    }
    strip(mid-span*.5+.042,d-.012,-.113,mid+span*.5-.042,d-.012,-.113,.329,field,finish)
    const h=peak+.136
    strip(mid-.117,d+.039,h-.531,mid+.117,d+.039,h-.531,.531,light,T.slab)
    if(n){
      n.box(q(mid,d*.5),top+h-.296,.228,.296,d,light,T.slab,u,true)
      n.box(q(mid,d*.5),top+h,.335,.092,d+.084,dark,T.seam,u,true)
      n.panel(q(mid,d+.052),u,top+h-.381,.138,.264,dark,T.louver)
    }
    return
  }
  const {d,width,h}=t
  if(t.kind==='landing'){
    const mid=len*.5,half=width*.5
    const delta=style%2?.569:.298
    // The louvred stair head starts on the original projecting landing.
    // Its roof is a folded zinc sheet, pitched back over the intake.
    const bottom=w.stair?.rise??-.113
    for(const s of [-1,1]){
      const x=mid+s*half
      face(p(x,d,bottom),p(mid,d,bottom),p(mid,d,h+delta),p(x,d,h),field,finish,half,h)
      strip(x,.01,bottom,x,d,bottom,h-bottom,dark,T.slab)
      cap(x,mid,d+.052,h+.035,h+delta+.035,.009)
      strip(x,d+.052,h-.123,mid,d+.052,h+delta-.123,.159,light,T.slab)
      if(n)face(p(x,.01,bottom),p(mid,.01,bottom),p(mid,.01,h+delta),p(x,.01,h),dark,T.slab)
    }
    if(n){
      const gap=width*.329
      for(const s of [-1,1]){
        const x=mid+s*gap*.539
        n.panel(q(x,d+.015),u,top+.79,gap,h-.898,dark,T.louver)
        n.panel(q(x+s*gap*.508,d+.027),u,top+.716,.076,h-.812,light,T.slab)
      }
    }
    return
  }
  for(const s of [-1,1]){
    if(style===1&&(s<0)!==!!(w.cols%2))continue
    const x=s<0?.118:len-.118
    const end=x-s*width,mid=(x+end)*.5
    const roof=style===3?h+.423:h+.089
    if(n){
      strip(x,.012,-.171,x,d,-.171,h+.171,dark,finish)
      strip(end,.012,-.171,end,d,-.171,h+.171,dark,finish)
    }
    for(const k of [x,end]){
      face(p(k,d,-.171),p(mid,d,-.171),p(mid,d,roof),p(k,d,h),field,finish,width*.5,h)
      if(!n)continue
      cap(k,mid,d+.064,h,roof,.008)
      strip(k,d+.064,h-.159,mid,d+.064,roof-.159,.159,light,T.slab)
      n.quad(p(k,.009,-.171),p(mid,.009,-.171),p(mid,.009,roof),p(k,.009,h),field,finish)
    }
    if(!n)continue
    n.panel(q(mid,d+.024),u,top+.139,width*.673,h-.344,light,T.slab)
    n.panel(q(mid,d+.039),u,top+.215,width*.449,h-.491,dark,T.louver)
    n.box(q(mid,d*.5),top-.117,width+.128,.212,d+.161,light,T.slab,u,true)
  }
}

export function lowRoofEdge(tile,a,w){
  const t=smallRoof(a,w)
  if(t)edge(w,t,(...args)=>tile.base.quad(...args),tile.near)
}

export function lowRoofOutline(a,w,origin,vertex,indices){
  const t=smallRoof(a,w)
  if(!t)return
  edge(w,t,(b,c,d,e,col)=>{
    const put=p=>vertex(p[0]-origin[0],p[1],p[2]-origin[1],col,78)
    const i=put(b),j=put(c),k=put(d),l=put(e)
    indices.push(i,j,k,k,l,i)
  })
}
