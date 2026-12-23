import {T} from './surfaces.js'
import {poster} from './frontage.js'

const river=0x548280,teal=0x225551,gold=0xdcb06b,ink=0x233f40

// Keep the illustrated Chinese film and drink adverts on the commercial
// faces. Each print uses the existing title atlas and its original aspect.
function adverts({m,q,u,level,seed},s){
  for(const a of [-1,1]){
    const x=a*.584
    m.panel(q(x,.54+s*.021),u,level+.326,1.113,1.632,ink,T.enamel)
    poster(m,q(x,.54+s*.027),u,level+.368,1.031,(seed+(a===1?1:0))%4,s)
  }
}

// A ceramic screen print on a pair of laminated sheets. Both faces have
// their own opaque ground. Leave glazing visible above and below the ink.
export function busGlass(site,s){
  const {m,n,pt,wings,old,seed}=site
  if(!old&&m.edition?.lang==='zh'&&(s>0?seed&4:!wings&&seed%3===1))return adverts(site,s)
  const scale=old?.935:1.188,turn=seed&1?1:-1
  const p=(x,h,z)=>pt(x*scale*s*turn,.54+s*z,h)
  const panel=(x,b,w,h,z,c,batch=m,t=T.solid)=>{
    batch.quad(p(x,b,z),p(x+w,b,z),p(x+w,b+h,z),p(x,b+h,z),c,t)
  }
  const disc=(x,h,r,z,c)=>{
    const count=r>.15?16:8
    const rim=i=>p(x+Math.cos(i*Math.PI*2/count)*r/scale,h+Math.sin(i*Math.PI*2/count)*r,z)
    for(let i=1;i<count-1;i+=2)m.quad(rim(0),rim(i),rim(i+1),rim(i+2),c,T.solid)
  }
  panel(-1,.811,2,1.207,.016,wings?0x99c3c2:old?0xecdcb7:0xd4decc)
  disc(-.416,1.746,.163,.02,wings?0xf7ce73:0xcd5035)

  if(wings){
    // A jade office skyline, with two sky bridges and a lookout mast.
    for(const [x,w,top] of [[-.999,.182,1.49],[-.805,.103,1.634],[-.699,.243,1.383],
      [-.45,.114,1.471],[-.32,.218,1.323],[-.095,.141,1.554],[.057,.194,1.368],
      [.273,.118,1.731],[.436,.092,1.669],[.541,.168,1.415],[.728,.124,1.519],[.86,.14,1.634]]){
      panel(x,1.202,w,top-1.202,.024,teal)
      for(let b=1.263;b<top-.061;b+=.105)panel(x+.018,b,w*.46,.024,.028,gold,n)
    }
    panel(.382,1.527,.065,.057,.03,teal)
    panel(.382,1.364,.065,.037,.03,teal)
    panel(-.188,1.204,.032,.72,.031,ink)
    disc(-.172,1.685,.094,.034,ink)
    disc(-.172,1.83,.051,.034,ink)
  }else{
    // Two ranges recede behind a junk on the river. Change both ridges
    // with the stop so adjacent streets never share a single stencil.
    const ridge=(heights,z,c)=>{
      for(let i=1;i<heights.length;i++){
        const a=(i-1)*2/(heights.length-1)-1,b=i*2/(heights.length-1)-1
        m.quad(p(a,1.201,z),p(b,1.201,z),p(b,heights[i],z),p(a,heights[i-1],z),c,T.solid)
      }
    }
    ridge(seed&2?[1.412,1.649,1.414,1.457,1.618,1.521,1.753,1.869,1.691]:
      [1.362,1.475,1.423,1.576,1.388,1.701,1.857,1.63,1.562],.024,0x86a797)
    ridge(seed&4?[1.573,1.452,1.348,1.262,1.318,1.267,1.356,1.544,1.683]:
      [1.514,1.557,1.375,1.332,1.272,1.437,1.368,1.552,1.443],.028,teal)
  }
  panel(-1,.811,2,.398,.036,wings?ink:river)
  for(let i=0;i<6;i++)panel(-.881+i%2*.238,.87+i*.051,.493-i%3*.127,.012,.04,gold,n)
  m.quad(p(.046,1.139,.041),p(.611,1.133,.041),p(.504,1.077,.041),p(.16,1.077,.041),ink,T.solid)
  panel(.312,1.129,.019,.374,.044,ink)
  m.tri(p(.293,1.47,.044),p(.293,1.165,.044),p(.087,1.161,.044),0xf4e6bd,T.solid)
  m.tri(p(.352,1.404,.044),p(.359,1.152,.044),p(.548,1.163,.044),wings?gold:0xb74732,T.solid)
  for(const [x,h] of [[-.743,1.768],[-.586,1.852],[-.255,1.891]]){
    for(const d of [-1,1])n.tri(p(x,h,.044),p(x+d*.027,h+.04,.044),p(x+d*.102,h+.068,.044),ink,T.solid)
  }
  panel(.856,1.812,.083,.136,.042,0xb03922,n,T.screen)
}
