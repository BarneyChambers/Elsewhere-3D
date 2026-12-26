import {T} from '../mesh.js'
import {fittingFrame} from '../fitting-tools.js'

const wheat=0xdeb47a,beech=0xab6b34,iron=0x474746,steel=0xa7a499,cream=0xf7ebd1,red=0x9d3325

function mixer(g,x){
  const {box,pole,rod,disc,face}=g,{reduced,ink,edge}=g.m.bakehouse
  box(x,0,0,.488,.039,.376,ink,T.enamel)
  box(x+.157,-.01,.037,.143,.378,.212,ink,T.enamel)
  box(x-.025,0,.348,.517,.111,.231,ink,T.enamel)
  rod(x-.262,0,.451,x+.209,0,.451,.115,ink,T.enamel,12,.115,true)
  pole(x-.081,0,.039,.179,.086,steel,T.metal,12,.161)
  pole(x-.081,0,.217,.014,.172,cream,T.enamel,12)
  pole(x-.081,0,.232,.011,.156,iron,T.metal,12)
  pole(x-.081,0,.237,.131,.013,steel,T.metal,8)
  if(reduced)return
  for(const k of [-1,1]){
    rod(x-.081,0,.315,x-.081+k*.069,0,.245,.008,steel)
    rod(x-.081+k*.069,0,.244,x-.081+k*.032,0,.215,.008,steel)
  }
  face(x-.02,.118,.404,.484,.029,edge,T.brass)
  disc(x+.15,.124,.436,.049,cream,T.enamel)
  disc(x+.15,.126,.436,.035,iron,T.enamel)
  rod(x+.15,.13,.435,x+.129,.13,.456,.004,cream)
  for(const k of [-1,1])box(x+.144+k*.038,.105,.254,.039,.021,.026,k<0?red:cream,T.enamel)
}

function pastryBoard(g,cx,w){
  const {box,flat,rod,pole,inset}=g,{reduced,ink}=g.m.bakehouse
  const span=w*.356
  box(cx,.021,0,w,.039,.576,wheat,T.boards)
  box(cx,-.239,.038,w,.058,.055,beech,T.wood)
  box(cx,.287,-.094,w,.122,.047,beech,T.wood)
  const x=cx+.022
  rod(x-span,-.028,.108,x+span,-.093,.108,.067,beech,T.wood,12,.067,true)
  for(const k of [-1,1]){
    const a=x+span*k,z=-.06-k*.033
    rod(a,z,.108,a+k*.084,z-k*.01,.108,.028,ink,T.enamel,9,.034,true)
  }
  // Flour, the fluted ring of a cutter and a short steel bench scraper.
  if(reduced)return
  for(let i=0;i<8;i++){
    const a=cx+Math.cos(i*2.39)*.137,z=Math.sin(i*2.39)*.073+.085
    inset(a,z,.04+i*.0003,i%2?.083:.042,cream,T.slab,9)
  }
  for(let j=0;j<2;j++){
    const x=cx+span*.741-j*.119
    pole(x,.153,.042,.053,.055,steel,T.metal,12)
    pole(x,.153,.095,.002,.05,wheat,T.wood,12)
  }
  flat(cx-span*.598,.16,.047,.159,.108,steel,T.metal,.158)
  rod(cx-span*.598-.08,.092,.059,cx-span*.598+.08,.117,.059,.016,beech,T.wood,8,.016,true)
}

// The pickup already owns the top of some very small counters. Keep
// that real portion and its weighing scales and use the lower rack only.
export function kneadingBench(m,f,y,occupied){
  const g=fittingFrame(m,f,y),{box,flat}=g
  const w=f.w-.346,pan=w*.372
  box(0,0,.232,w,.051,f.d-.239,iron,T.metal)
  for(let i=0;i<(m.bakehouse.reduced?2:4);i++){
    const x=-w*.244,b=.286+i*.052
    box(x,.03,b,pan,.041,.406,steel,T.metal)
    flat(x,.03,b+.042,pan-.044,.362,iron,T.treadPlate)
  }
  for(let j=0;j<3;j++){
    const x=w*.243,b=.284+j*.067
    box(x,.026,b,pan,.065,.421,j===1?m.bakehouse.ink:cream,T.cloth)
    if(j!==1)for(const k of [-1,1])box(x+pan*.347+k*.019,.228,b,.013,.066,.021,red,T.cloth)
  }
  if(occupied)return
  const top=g.subframe(0,0,f.h)
  if(f.w>1.68){
    mixer(top,f.w*.317)
    pastryBoard(top,-f.w*.151,f.w*.583)
  }else pastryBoard(top,0,f.w*.81)
}
