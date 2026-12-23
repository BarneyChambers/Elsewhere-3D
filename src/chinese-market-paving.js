import {dist,TAU} from './geo.js'

const slabs={
  stall:[6.08,5.48],pergola:[5.68,4.03],garden:[5.24,2.98],island:[2.96,2.98]
}

// Keep the medallion clear of the irregularly spaced traders' pads.
// The nearest corner can belong to a differently oriented side aisle.
function clearRadius({p,nodes},outer){
  let r=outer
  for(const node of nodes){
    if(node===nodes[0])continue
    const extent=node.type==='cafe'?3.15:Math.hypot(...(slabs[node.type]||slabs.island))*.5
    r=Math.min(r,dist(p,node.p)-extent-.212)
  }
  return Math.max(.1,r)
}

// The polygon clip and both local transforms belong to squarePaving.
// Work entirely in its paving colours. Partial coverage at the edge of
// a stone retains the same ground material, including on sloping sites.
export function marketInlay(ctx,tradition,plan,{band,ring,warm,slate,red,jade,grey}){
  const accent=tradition==='wharf'?jade:tradition==='lane'?red:plan.theme%2?red:jade
  const sides=[-1,1]
  function plum(r){
    ring(.879*r,grey)
    for(let i=0;i<5;i++){
      ctx.save()
      ctx.translate(.567*r,0)
      ring(.281*r,slate);ring(.241*r,warm);ring(.189*r,accent)
      band(-.095*r,0,.183*r,.035*r,warm)
      ring(.043*r,warm)
      ctx.restore()
      ctx.rotate(TAU/5)
    }
    ring(.449*r,slate);ring(.411*r,warm);ring(.372*r,grey)
  }
  function ripples(r){
    for(let row=0;row<2;row++){
      const x=row?.476:.618,w=row?.177:.231
      for(let i=0;i<8;i++){
        ctx.save()
        ctx.translate(x*r,0)
        ring(w*r,slate);ring((w-.038)*r,warm)
        ring((w-.084)*r,accent);ring((w-.124)*r,warm)
        ctx.restore()
        ctx.rotate(TAU/8)
      }
      ring(x*r,slate)
      ctx.rotate(TAU/16)
    }
    ring(.438*r,warm);ring(.397*r,grey)
  }
  function fret(r){
    ring(.862*r,warm)
    for(let i=0;i<12;i++){
      const x=r*.676,tone=i%3?slate:accent
      band(x,0,r*.296,r*.296,tone)
      band(x,0,r*.217,r*.217,warm)
      band(x,0,r*.134,r*.134,tone)
      band(x,0,r*.061,r*.061,warm)
      ctx.rotate(TAU/12)
    }
    ring(.492*r,slate);ring(.457*r,accent);ring(.419*r,grey)
  }
  return {
    centre(outer){
      const r=clearRadius(plan,outer)
      ring(r,slate);ring(.963*r,warm);ring(.916*r,accent);ring(.885*r,slate)
      if(tradition==='wharf')ripples(r)
      else if(tradition==='lane')plum(r)
      else fret(r)
    },
    pad(type){
      if(type==='cafe'){
        ring(3.15,slate);ring(2.919,warm);ring(2.654,accent);ring(2.437,grey)
        return
      }
      const [w,d]=slabs[type]||slabs.island
      band(0,0,w,d,slate);band(0,0,w-.384,d-.384,warm);band(0,0,w-.814,d-.814,grey)
      for(const x of sides)for(const z of sides)band(x*(w-.617)/2,z*(d-.617)/2,.496,.496,accent)
    }
  }
}
