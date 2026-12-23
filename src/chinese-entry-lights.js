import {T} from './surfaces.js'

// Move the existing downlight onto the sheltered opening on some blocks.
// The diffuser is baked into the architecture. It neither casts a gameplay
// light nor occupies the doorway, its number plaque or shutter control.
export function entryLight(tile,a,w,width,depth,landing){
  const {q,u,mid,dw,y,door}=w,m=tile.base,n=tile.near
  const type=(a.seed>>>13)%4
  const place=door&&!door.fittedPortal&&!door.porch&&type>=2
  if(place&&landing){
    const {l,r}=landing,pair=r-l>4.5
    const x=pair?(l+r)*.5:type===2?l+.067:r-.067
    const d=pair?.336:.353,b=y+w.dy+.137
    const span=pair?.183:.081
    m.panel(q(x,d+.005),u,b-.039,span+.043,.434,0x353e3a,T.metal)
    m.panel(q(x,d+.013),u,b,span,.356,type===2?0xe9ae68:0xb4c9be,T.tube)
    for(const v of [.071,.266])n.panel(q(x,d+.018),u,b+v,span+.012,.019,0x41413e,T.metal)
    return
  }
  if(place&&a.quarter.form==='row'&&width>dw+.89&&depth>.69){
    // One shallow hexagonal lamp under the free end of the timber
    // lintel. Keep the opposite side free above the garage button.
    const hand=w.bay?-Math.sign(w.bay.offset):type===2?1:-1
    const p=q(mid+hand*(width*.5-.151),depth-.126)
    const metal=0x543b28
    m.pole(p,y+2.397,.118,.091,type===2?0xdb6b34:0xe7a14e,T.tube,6,.102,'base')
    m.pole(p,y+2.515,.056,.109,metal,T.metal,6,.069,false)
    n.pole(p,y+2.377,.021,.079,metal,T.metal,6,.093,'base')
    return
  }
  n.flat(q(mid,.65*depth),u,y+2.561,dw-.187,.086,0xffe0a1,T.tube)
}
