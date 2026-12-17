import {washroomFit} from '../Elsewhere/src/installation.js'
import {basis,hash,normal,random} from './geo.js'
import {item,overlap} from './interior-space.js'
import {fitKitchen} from './interior-services.js'
import {framedOpening} from './pocket-doors.js'

const t=.105,gap=framedOpening
const reverse=u=>[-u[0],-u[1]]
const sleeping={tatami:'futon',carved:'charpai',zellij:'divan',cane:'woven',clay:'platform',
  log:'pine',lattice:'platform',reed:'mat'}
const frames={tatami:'shoji',lattice:'lattice',carved:'jali',zellij:'mashrabiya',cane:'woven',clay:'adobe'}

// The outside wall is z=0. The public corridor is beyond z=d.
// Assign at least one real window to every bedroom and to the living area.
// Drop a separating wall if a pier is too thin or an aisle too narrow.
function bedroomLines(splits,w,d,rooms){
  if(rooms<2||d<6.58)return []
  const spans=splits.filter(x=>w-x>3.84)
  if(rooms>2)for(const x of spans){
    if(x<2.52||x>4.54)continue
    const y=spans.find(y=>y-x>=2.52&&y-x<4.49)
    if(y)return [x,y]
  }
  const split=spans.find(x=>x>=2.52&&x<5.54)
  return split?[split]:[]
}

// Keep lounge seating against a solid bedroom return, the dining seats in
// the unbroken space between service runs and the work aisle at the hob.
// Each optional group can be dropped independently if the flood rejects it.
function livingGroup(z,put,v,left,deep,cook,pass,rooms,r){
  const {brief:b,w,d,unit}=z,avail=w-left-t
  const run=cook.w
  const media=['gaming','records','collecting'].includes(b.activity)
  const width=Math.min(deep-.46,r(2.152,2.489))
  const at=.22+width/2,back=left+.493
  const cushion={group:'living',pair:true,seat:r(.443,.483),slatted:b.activity==='music'}
  const couch=put('couch',back,at,reverse(v),width,.921,.949,cushion)
  if(media||b.activity==='graphics'||r()<.27){
    const n=media?3:2,rows=b.activity==='gaming'?2:1
    const a=Math.min(.688,(width-.18)/n-.068)
    couch.gallery=Array.from({length:n*rows},(_,i)=>({
      x:(i%n-(n-1)*.5)*(a+.068),b:rows>1?1.136+Math.floor(i/n)*.766:1.324,
      w:a,h:rows>1?.694:.875,motif:r.int(0,11)
    }))
  }
  const open=d-run-2.519
  const place=media&&open>2.175&&avail>3.872
  if(place){
    const c=Math.min(at,open-1.013)
    const tv=put('television',w-.459,c,v,1.791,.529,1.282,{group:'living',crt:b.activity==='records'||b.fittingsYear<1999})
    couch.facing=true
    if(pass===0&&open>c+1.935)
      put('bookcase',w-.404,c+1.438,v,.856,.473,1.952,{activity:b.activity,group:'collection'})
    tv.activity=b.activity
  }else if(avail>4.67&&open>1.223){
    put('armchair',w-.667,Math.min(at,open-.563),v,.964,.907,.932,{...cushion,contrast:true})
    rooms.push({role:'conversation',owner:unit,p:couch.p,u:couch.u,w:width,d:avail})
  }
  const offset=Math.max(2.331,Math.min((avail-.067)/2,2.523))
  const tableDepth=Math.min(.502,avail-3.835)
  if(tableDepth>.348)put('coffeeTable',left+offset,at,reverse(v),1.175,tableDepth,.419,{group:'living',pair:true})
  if(pass>=2)return
  if(!pass&&z.letter==='A'&&avail>4.43&&b.people<=3&&
    (b.activity==='cooking'||b.renovated||r()<.52)){
    const span=Math.min(run*.942,Math.max(1.823,Math.min(2.36,d-4.688)))
    const depth=r(.863,1.044),aisle=r(1.116,1.347),total=depth+.566
    const stools=span>=2.181?3:2
    put('island',w-.823-aisle-total/2,d-1.55-span/2,v,span,total,.946,
      {group:'kitchen',counterDepth:depth,stools,pendants:stools})
    cook.island=true
    return
  }
  const count=b.people>4&&d>8.07?6:4
  const widthAtTable=count===6?2.239:r(1.51,1.632)
  const x=(2.361+w-.867)/2
  const position=d-1.281-widthAtTable*.5
  if(position-widthAtTable*.5<at+.986||x<4.13)return
  const meal=put('table',x,position,v,widthAtTable,1.776,.799,{group:'dining',chairs:count})
  rooms.push({role:'dining',owner:unit,p:meal.p,u:v,w:meal.w,d:meal.d})
}

// A compact studio can still have a purpose. Place a work surface in
// daylight, a deep listening rack on a solid return or a reading corner
// with its own chair. Keep the chair landing independent of the wet cell.
function breakfastBar(z,put,v,cook,r){
  const span=Math.min(cook.w*.82,r(1.768,2.34)),depth=r(.847,1.043),aisle=r(1.128,1.319)
  const total=depth+.558,stools=span>2.19?3:2
  put('island',z.w-.823-aisle-total/2,z.d-1.686-cook.w/2,v,span,total,.939,
    {group:'kitchen',counterDepth:depth,stools,pendants:stools})
  cook.island=true
}

function studioGroup(z,put,u,v,back,cook,pass,rooms,r){
  const {brief:b,w,d,unit}=z,activity=b.activity
  const run=cook.w
  const media=['records','gaming','collecting','ceramics'].includes(activity)
  const music=activity==='music',width=music?r(2.342,2.511):r(1.425,1.769)
  const work=music||['study','graphics','writing','photography','textiles','repair'].includes(activity)
  const params={activity,group:'work'}
  const chair=(x,y,axis)=>put('armchair',x,y,axis,.956,.869,.948,{seat:.459,group:'living'})
  const open=d-run-2.52
  if(media||activity==='reading'){
    const deep=back-2.61
    if(deep<1.423&&open<1.624)return false
    const span=Math.min(1.73,Math.max(deep,open)-.157)
    if(deep>span+.076){
      const y=2.526+span/2
      put('bookcase',.403,y,reverse(v),span,.489,1.978,params)
      chair(Math.min(3.623,w-2.207),y,v)
      if(!pass)put('coffeeTable',1.969,y,reverse(v),.958,.46,.452,{group:'living'})
      if(!pass&&open>1.007)put('plant',w-.613,.643,u,.493,.491,1.205)
    }else{
      put('bookcase',w-.421,.182+span/2,v,span,.489,1.954,params)
      chair(3.001,.843,reverse(v))
    }
    return true
  }
  if(work&&w>width+3.023){
    const x=Math.min(w-width/2-1.065,Math.max(2.449+width/2,w*.593))
    const desk=put('desk',x,.954,u,width,1.362,1.346,{...params,chair:true,zone:'work'})
    if(music&&!pass&&open>1.013&&x+width/2+.884<w)
      put('amplifier',x+width/2+.362,.555,u,.586,.478,1.031,params)
    if(!pass&&!music&&back>4.33)put('bookcase',.386,3.372,reverse(v),1.491,.447,1.812,params)
    if(!pass&&w>8.41&&d>=6.12&&cook.type==='kitchen'){
      breakfastBar(z,put,v,cook,r)
      chair(4.065,d-.841,reverse(u))
    }else if((pass||music)&&back>3.872)chair(.693,3.178,reverse(v))
    else chair(Math.max(3.987,w-2.413),d-.909,reverse(u))
    rooms.push({role:'work',owner:unit,p:desk.p,u,w:width,d:desk.d})
    return true
  }
  if(activity==='garden'&&open>1.217){
    put('plant',w-.762,.624,u,.725,.712,r(1.18,1.62))
    put('plant',w-1.512,.507,u,.543,.541,r(.69,.95))
    chair(3.113,.904,u)
    put('coffeeTable',3.718,2.653,u,1.194,.566,.428,{group:'living'})
    return true
  }
  return false
}

export function flatFittings(z,splits,ceiling,pass){
  const {w,d,p,u,unit,brief:b}=z,v=normal(u),frame=basis(p,u)
  const pos=(x,y)=>frame(x-w/2,y-d/2)
  const minimum=pass>=2
  const r=random(hash('family/'+pass,minimum?b.stack:b.seed)),stack=random(b.stack)
  const rooms=[],parts=[],trim=frames[b.craft]||'stud'
  const put=(type,x,y,axis,width,depth,h,more)=>{
    const f=item(type,pos(x,y),axis,width,depth,h,more)
    parts.push(f)
    return f
  }
  const partition=(x,y,axis,width,kind,info)=>put('partition',x,y,axis,width,t,ceiling,{kind,...info})
  // A refit can change the bedstead without spending a dimension draw.
  const upholstered=random(hash('bedstead',b.seed))()<.53
  const sleep=sleeping[b.craft]||(b.fittingsYear>1991&&upholstered?'upholstered':'slatted')
  const lines=bedroomLines(splits,w,d,b.rooms)
  b.rooms=1+lines.length
  z.role=lines.length?'apartment':'studioApartment'
  // Decorative screens subdivide a home. Adjacent tenants share solid
  // party walls even when the bedroom partitions are paper or lattice.
  z.kind=trim==='adobe'?trim:'stud'
  // Full-height dividing wall and a washroom attached to the common
  // landing. Its shaft and the kitchen supply use the building seed.
  const wc=stack(2.24,2.37),wet=stack(2.322,2.391),back=d-wet
  const returnWidth=wet-gap-1.5*t
  const bath=put('bath',.605,d-wet/2,reverse(v),1.93,.737,1.988,{group:'bathroom',stack:b.stack})
  // Shower over a flush drain. It shares the tiled wall and the bath's
  // ID, without adding an obstacle between the vanity and the door.
  bath.shower=item('shower',pos(wc-.665,back+t),u,.85,t,2.25,{levelEntry:true,fit:washroomFit(b,.85,.916),stack:b.stack,wing:unit,entrance:pos(wc-.665,back+.81)})
  partition((wc+t)/2,back,u,wc-t,'tile')
  partition(wc-t/2,back+(t+returnWidth)/2,v,returnWidth,'tile',{frame:'bathroom'})
  rooms.push({role:'bathroom',unit,p:pos((wc+t)/2,d-wet/2),u,w:wc-t,d:wet-t,gate:v,kind:'tile',
    door:pos(wc-t/2,d-t-gap/2),opening:gap})
  z.shaft=pos(.175,d-.226)
  const full=z.letter==='A'||lines.length&&w*d>64&&stack()<.46
  const run=Math.min(d-3.09,full?stack(2.376,3.251):stack(1.96,2.328)),end=d-1.686
  const cook=put(full?'kitchen':'kitchenette',w-.497,end-run/2,v,run,.652,.913,{zone:'kitchen',stack:b.stack})
  fitKitchen(cook,{...b,seed:b.stack})
  put('fridge',w-.51,end-run-.447,v,.706,.63,1.785)
  if(!minimum&&pass>=0&&end-run>1.727&&r()<.21+.38*b.wet+.046*b.people)
    put('airer',w-.69,.491,u,.79,.4,.82,{laundry:b.seed})
  const height=sleep==='futon'?.16:sleep==='charpai'?.52:r(.448,.56)
  const night=(x,y,axis)=>put('nightstand',x,y,axis,.414,.51,.53,{lamp:true})
  let left=t,deep
  if(lines.length){
    deep=Math.min(back-1.157,stack(3.49,4.36))
    for(const [i,split] of lines.entries()){
      const right=split-t/2,width=right-left
      const children=!minimum&&i>0&&b.people>3&&deep>3.31
      const bedWidth=children?1.02:Math.min(width-1.21,r(i?1.01:1.31,i?1.35:1.78))
      const length=children?2.084:Math.min(deep-1.204,minimum?1.925:r(1.958,2.108))
      if(length<1.893)return
      put('bed',left+.16+bedWidth/2,.121+length/2,u,bedWidth,length,children?1.685:height,
        {head:true,group:'sleep',zone:'bedroom',sleep,berth:children})
      if(width>bedWidth+1.315&&!minimum)night(left+.493+bedWidth,.536,u)
      if(!pass&&width-bedWidth>2.03&&deep>3.48)
        put('wardrobe',right-.342,1.236,v,1.551,.583,2.121,{builtIn:true})
      partition(split,(deep+t/2)/2,v,deep+t/2,trim)
      partition(left+(width-gap)/2,deep,u,width-gap,trim,{frame:'bedroom',chamber:i+1})
      rooms.push({role:'bedroom',unit,p:pos((left+right)/2,deep/2),u,w:width,d:deep,gate:u,kind:trim,
        door:pos(right-gap/2,deep),opening:gap})
      left=split+t/2
    }
  }else{
    const across=minimum?pass===3:r()<.5
    const width=minimum?1.16:r(1.18,1.612),length=minimum?1.922:r(1.94,2.081)
    put('bed',across?.201+length/2:.266+width/2,across?.267+width/2:.21+length/2,
      across?reverse(v):u,width,length,height,{head:true,group:'sleep',zone:'bedroom',sleep})
    if(across)night(.559,width+.548,reverse(v))
    else night(width+.566,.558,u)
    left=2.365
  }
  const avail=w-left-t
  const study=pass===0&&avail>3.56&&r()<.63
  const centre=left+(avail-.96)*.48
  z.living=pos(centre,d*.414)
  if(pass<0&&!lines.length){
    if(!studioGroup(z,put,u,v,back,cook,-pass-1,rooms,r))return
  }else if(!pass&&!lines.length&&full&&w>6.956&&d>5.96){
    // Sink and island face one another. The full stool sweep is part
    // of the occupied footprint, with a clear aisle behind the stools.
    breakfastBar(z,put,v,cook,r)
    put('armchair',centre,.745,u,.977,.89,.935,{seat:.453})
  }else if(pass<0){
    livingGroup(z,put,v,left,deep,cook,-pass-1,rooms,r)
  }else if(study){
    const music=b.activity==='music'&&avail>4.38
    const job=music?'music':['graphics','writing','gaming'].includes(b.activity)?b.activity:'study'
    put('desk',centre,.963,u,music?2.401:r(1.47,1.867),1.37,1.365,{activity:job,chair:true,zone:'work'})
    put('armchair',Math.max(wc+1.184,w-2.786),d-.845,reverse(u),.962,.86,.935,{seat:.452})
  }else{
    put('armchair',centre,.74,u,.971,.877,.946,{seat:.461})
    if(pass<2)put('coffeeTable',centre,2.79,u,.954,.51,.45)
    if(!pass&&w>6.65)put('wardrobe',w-2.821,d-.47,reverse(u),1.415,.58,2.15,{builtIn:true})
  }
  partition((w-gap)/2,d-t/2,u,w-2*t-gap,z.kind,{frame:z.role,letter:z.letter})
  partition(t/2,d/2,v,d,z.kind)
  partition(w-t/2,d/2,v,d,z.kind)
  for(let i=1;i<parts.length;i++)for(let j=0;j<i;j++)if(overlap(parts[i],parts[j],-.001))return
  return {parts,rooms}
}
