import {clamp} from './geo.js'

// Kinds 0–6 already belong to rubber, ruts, water sources and gouges.
// A short tyre print on clean pavement drains over a few revolutions.
// Its paint stays in RoadEffects, separate from permanent body soiling.
const water={kind:7,reach:7.3,span:7,ink:.67}
const clay={kind:8,reach:14.2,span:22,ink:.96}
const grit={kind:9,reach:4.4,span:12,ink:.57}
const frost={kind:10,reach:6.7,span:16,ink:.76}

function compound(bed,deep,carried){
  if(deep)return water
  if(bed.name==='snow')return frost
  if(bed.name==='mud')return clay
  if(bed.name==='gravel'||bed.name==='sand')return grit
  // A shower shortens the dirt track without erasing it at the kerb.
  if(bed.name==='asphalt'&&bed.wet>.48&&(!carried||carried===water))return water
}

// One small, mutable contact per wet/dirty wheel. No per-frame snapshots
// and no work per simulation substep. Distance, not draw count, meters
// the deposition and keeps the tread repeat continuous through a turn.
export function tyreTransfer(state,i,p,bed,travel,now,step){
  let film=state.film?.[i]
  if(film&&Math.abs(film.height-bed.y)>.43)film=state.film[i]=null
  const deep=bed.flooded||bed.pool>.16
  const source=compound(bed,deep,film?.material)
  if(!film&&!source)return
  if(!film){
    const bank=state.film??=[]
    film=bank[i]={reserve:0}
  }
  const dt=Math.max(0,now-(film.time??now))
  film.time=now;film.height=bed.y;film.ink=0
  film.entry=deep&&!film.deep
  film.deep=deep
  if(source){
    if(source!==film.material)film.reserve=0
    film.material=source
    const amount=source===water?bed.wet:1
    film.reserve=Math.min(amount,film.reserve+step*(deep?1.62:.87))
    film.p=p;film.y=bed.y;film.travel=travel
    film.laying=false
  }else if(bed.name==='asphalt'&&film.reserve>0){
    const m=film.material
    film.first=!film.laying
    film.laying=true
    film.reserve-=step*(1+.96*bed.wet)/m.reach+dt/(m.span*1.7)
    film.ink=m.ink*clamp(film.reserve*1.54)*(1-bed.wet*.184)
  }else{
    state.film[i]=null
    return
  }
  return film
}

// The material is pulled into broken ribs by the tyre, unlike a smooth
// locked-wheel scuff. Reuse the ordinary tread UV and world noise.
export const transferFragment=`
 if(tread.w>6.5){
   float v=fract(y*5.6+abs(x)*.47);
   float rib=1.-smoothstep(.17,.29,abs(v-.5));
   float groove=1.-smoothstep(.042,.127,abs(abs(x)-.426));
   float centre=1.-smoothstep(.054,.129,abs(x));
   float grit=smoothstep(.156,.644,fleck);
   float alpha=tread.z*edge*visibility*(.47+.53*grit);
   vec3 colour;
   if(tread.w<7.5){
     float rim=smoothstep(.61,.87,abs(x))*(.55+.45*grit);
     colour=mix(vec3(.043,.075,.099),vec3(.496,.639,.706),rim);
     alpha*=.74-.256*rib-.22*groove;
   }else{
     float shoulder=smoothstep(.57,.76,abs(x));
     vec3 clay=mix(vec3(.192,.086,.034),vec3(.584,.349,.167),.56*shoulder+.32*grit);
     colour=tread.w<8.5?clay:tread.w<9.5?vec3(.563,.427,.266):vec3(.898,.938,.976);
     colour*=.64+.49*grit;
     alpha*=clamp(.57+.57*rib-.41*groove-.26*centre,0.,1.)*(1.-shoulder*(1.-grit));
   }
   gl_FragColor=vec4(colour*(.36+.64*day),alpha);
   return;
 }`
