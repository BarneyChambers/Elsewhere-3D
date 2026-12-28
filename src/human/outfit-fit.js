import {sourceCount,bodyCount,weightUnit,offsetUnit} from './outfit-pack.js'
import {outfitDetail} from './outfit-lod.js'

const clamp=(n,a,b)=>Math.min(b,Math.max(a,n))

// Signed barycentric coefficients extrapolate the *shape* of a sleeve or
// curl. Skin weights must stay nonnegative. Merge equal joint influences
// before taking the largest four, then renormalize the survivors.
export function transferWeights(anchors,item,{indices,weights}){
  const ids=new Uint16Array(item.vertices*4),values=new Float32Array(item.vertices*4)
  const bones=new Uint16Array(12),sums=new Float32Array(12)
  for(let i=0;i<item.vertices;i++){
    if(item.id==='skirt'&&item.zone[i]>=128){
      // Hem panels follow both thighs near the centre seam. The original
      // helpers under the pleat are attached to the pelvis and stay behind
      // when both thighs swing forward in a deep crouch.
      ids[i*4]=indices[4510*4]
      ids[i*4+1]=indices[11128*4]
      values[i*4+1]=(item.zone[i]-128)/127
      values[i*4]=1-values[i*4+1]
      continue
    }
    const u=item.blend[2*i]/weightUnit,v=item.blend[2*i+1]/weightUnit
    let count=0
    for(let k=0;k<3;k++){
      const factor=k===0?u:k===1?v:1-u-v
      if(factor<=0)continue
      const ref=item.ref[3*i+k]
      const vertex=ref*4<weights.length?ref:anchors[ref-bodyCount]
      for(let j=vertex*4;j<vertex*4+4;j++){
        const weight=factor*weights[j]
        if(weight<=0)continue
        const joint=indices[j]
        let slot=0
        while(slot<count&&bones[slot]!==joint)slot++
        if(slot===count){bones[slot]=joint;sums[slot]=0;count++}
        sums[slot]+=weight
      }
    }
    const start=i*4
    let total=0
    for(let j=0;j<4&&count;j++){
      let best=0
      for(let k=1;k<count;k++)if(sums[k]>sums[best])best=k
      ids[start+j]=bones[best]
      values[start+j]=sums[best];total+=sums[best]
      count--;bones[best]=bones[count];sums[best]=sums[count]
    }
    if(!(total>0))throw Error('Missing clothing joint weights at '+item.id+'/'+i)
    for(let j=start;j<start+4;j++)values[j]/=total
  }
  return {indices:ids,weights:values}
}

export function outfitLayers(pack,style,state,{lod=0,helmet=false,faceCover=false,headwear=false,openCrown=false,fullFace=false,backpack=false}={}){
  const {items}=pack
  const pick=(slot,id)=>Object.hasOwn(items,id)&&items[id].slot===slot?items[id]:null
  const outer=pick('outer',style.outer),hat=helmet||headwear?null:pick('hat',style.hat)
  // No shared code, save or missing asset can take away the foundation.
  // A jacket's inset shirt is sewn into that piece and inherits the top dye.
  const top=outer??pick('top',style.top)??items.undershirt
  const bottom=pick('bottom',style.bottom)??items.briefs
  const clothes=[top,bottom.id==='skirt'&&items.briefs,bottom,pick('feet',style.feet),hat].filter(Boolean)
  const selected=style.beard??'none'
  const beard=selected==='none'&&style.stubble>0&&state.beardGrowth>.1?'stubble':selected
  // Lay the shorter facial fibres down before the translucent fringe.
  // Otherwise even a faint temple card cuts a hole in both sideburns.
  const hair=[!faceCover&&beard!=='none'&&items.beard,!fullFace&&pick('brows',style.brows),
    !fullFace&&lod<1&&pick('lashes',style.lashes),!helmet&&pick('hair',style.hair)].filter(Boolean)
  const layers={cloth:clothes,hair,eyes:!fullFace?[items.eyes]:[],
    mouth:lod<1&&!faceCover?[items.teeth,items.tongue]:[]}
  for(const batch in layers)layers[batch]=layers[batch].map(item=>{
    // On sparse, layered cuts the final simplification can trade nearly
    // the entire scalp for the larger rear locks. Keep that cap intact.
    const preserve=lod===3&&item.slot==='hair'&&
      ['ponytail01','short03','short04','afro01','braid01'].includes(item.id)
    return outfitDetail(item,preserve?2:lod,beard)
  })
  const cover=openCrown==='visor'?'visor':!!hat||headwear&&!openCrown
  const gather=backpack&&!helmet&&['long01','braid01','ponytail01'].includes(style.hair)?style.hair:''
  return {layers,hat:cover,beard,lod,gather}
}

function partScale(shape,i,p){
  const j=3*i
  const d=Math.abs(p[3*shape[j]+i]-p[3*shape[j+1]+i])
  // Protect the offset term against collapsed landmarks. The dominant
  // displacement comes from the cage and remains responsive even at limits.
  return clamp(d/shape[j+2],.35,2.6)/offsetUnit
}

export function writeFit(target,start,item,p,style,state,cut){
  const {scale,delta,blend,ref,vertices:n,slot,zone}=item
  const dx=partScale(scale,0,p),dy=partScale(scale,1,p),dz=partScale(scale,2,p)
  const top=p[881*3+1],chin=p[791*3+1],head=top-chin
  const mid=(p[5399*3]+p[11998*3])*.5,depth=(p[962*3+2]+p[5320*3+2])*.5
  const neckY=p[17916*3+1],neckZ=p[17921*3+2]-head*.26
  const beard=(cut.beard==='stubble'?.21:.45+(style.beardLength??.5)*1.27)+(state.beardGrowth||0)*.85
  const breadth=Math.sqrt(Math.min(1,beard))
  const tucked=slot==='hair'&&['short01','short02','short03','short04','braid01','ponytail01'].includes(item.id)
  // The bob has an inflated lower shelf. Its last row must turn in
  // towards the sideburn before reaching the tips in front of the ears.
  const sideEase=item.id==='short02'?.119:item.id==='short01'||item.id==='short03'?.068:.042
  const fringe=cut.hat&&['bob01','bob02','braid01','short03'].includes(item.id)
  const visor=cut.hat==='visor'
  const bandX=Math.max(.001,Math.abs(p[5399*3]-p[11998*3])*.584)
  const bandZ=Math.max(.001,Math.abs(p[962*3+2]-p[5320*3+2])*.536)
  const length=(style.hairLength??.5)-.5,volume=(style.hairVolume??.5)-.5
  for(let i=0,j=0,out=start*3;i<n;i++,j+=3,out+=3){
    const u=blend[i*2]/weightUnit,v=blend[i*2+1]/weightUnit,w=1-u-v
    const a=3*ref[j],b=3*ref[j+1],c=3*ref[j+2]
    let x=u*p[a]+v*p[b]+w*p[c]+delta[j]*dx
    let y=u*p[a+1]+v*p[b+1]+w*p[c+1]+delta[j+1]*dy
    let z=u*p[a+2]+v*p[b+2]+w*p[c+2]+delta[j+2]*dz
    if(slot==='hair'){
      const h=(top-y)/head
      const end=(zone[i]&63)/63,root=clamp((.69-h)*4,0,1)
      const temple=tucked?clamp((Math.abs(x-mid)/head-.17)*9,0,1)*
        clamp((h-.206)*6.6,0,1)*clamp((.66-h)*8,0,1):0
      const room=1+.14*volume+root*(.021-.096*Math.min(0,volume))-temple*(sideEase+.082*Math.max(0,volume))
      let volumeScale=room
      if(item.id==='afro01'&&!cut.hat){
        // Let the expanded curl shell meet the forehead and temples
        // before the outer curl planes taper off.
        const front=clamp(((z-depth)/head+.03)*4.7,0,1)
        const edge=clamp((h-.09)*6.6,0,1)*clamp((.62-h)*6.3,0,1)
        volumeScale-=front*edge*(.099+.076*Math.max(0,volume))
      }
      // Low volume can thin the outer locks. Keep the root over the
      // rounded occiput, especially along chords of the reduced scalp.
      if(!cut.hat&&h>.12&&h<.70&&z<depth&&(tucked||item.id==='afro01')){
        const back=clamp((depth-z)/head*5,0,1)
        const slope=clamp((h-.12)*3.25,0,1)*clamp((.70-h)*9,0,1)
        const margin=(item.id==='ponytail01'?.096:.052)-.123*Math.min(0,volume)
        volumeScale+=margin*back*slope
      }
      if(visor&&h>.09&&h<.59){
        // Tuck large styles just inside the open band, retaining the
        // strand volume above its rim and behind the neck.
        const reach=Math.hypot((x-mid)/bandX,(z-depth)/bandZ)
        const pressure=clamp((h-.09)*10,0,1)*clamp((.59-h)*7,0,1)
        if(reach*room>1)volumeScale+=pressure*(1/reach-room)
      }
      x=mid+(x-mid)*volumeScale
      z=depth+(z-depth)*volumeScale
      // The first part of a lock keeps its root on the scalp. Long tips
      // change length more than short layers. Keep the cap silhouette clear.
      y+=head*((.019+volume*.043)*clamp(1-h*2,0,1)-length*end*clamp((h-.38)*.41,.06,.66))
      if(cut.lod>=2&&!cut.hat){
        const back=clamp((depth-z)/head*5,0,1)*clamp((.31-h)*8,0,1)
        const margin=root*(cut.lod===3?.043:.018+.036*back)
        x+=(x-mid)*margin
        z+=(z-depth)*margin
        y+=head*margin*.43*clamp(1-h*2.5,0,1)
      }
      if(cut.hat&&!visor){
        // Compress only hair that reaches the lining. A constant factor
        // lets a broad part through the crown and buries close cuts in
        // the scalp. Keep the free locks below the brim at full volume.
        y=Math.min(y,top-head*.09)
        const drop=(top-y)/head
        if(fringe&&drop>.235&&drop<.76&&z>depth){
          // Sweep the part towards the ear as it emerges from the
          // band. Turn in the same ellipse so the root stays seated.
          const u=(x-mid)/bandX,v=(z-depth)/bandZ
          const band=clamp((drop-.235)*8,0,1)*clamp((.76-drop)*3.8,0,1)
          const tan=clamp(u*3.6,-1,1)*clamp((v-.15)*1.45,0,1)*band*.46
          const cos=1/Math.sqrt(1+tan*tan)
          x=mid+bandX*cos*(u+tan*v)
          z=depth+bandZ*cos*(v-tan*u)
        }
        if(drop<.59){
          const u=(x-mid)/bandX,v=(z-depth)/bandZ
          const reach=Math.sqrt(u*u+v*v)
          // Allow for longer chords in the simplified crown.
          const slack=clamp((drop-.268)/.322,0,1)
          const radius=Math.min(.92,.566+1.19*drop)-(cut.lod===3?.13:cut.lod===2?.058:0)
          if(reach>radius){
            const ratio=radius/reach
            const tuck=ratio+(1-ratio)*slack*slack*(3-2*slack)
            x=mid+(x-mid)*tuck
            z=depth+(z-depth)*tuck
          }
        }
      }
      if(cut.gather===item.id){
        // A loose tail would enter the case. Retain the fringe and its
        // roots, then take up the length behind the nape. Use the head
        // span so this stays above the harness across stature changes.
        const drop=(top-y)/head
        if(item.id==='ponytail01'){
          if(drop>.6){
            const tail=drop-.6
            y=top-head*(.6+.48*tail/(tail+.36))
            z+=head*.09*tail*tail
          }
        }else if(drop>.61){
          const plait=item.id==='braid01',tie=plait?.96:1.23
          const t=clamp((drop-.61)/(tie-.61),0,1),u=t*t*(3-2*t)
          const turn=Math.max(0,drop-tie)*(plait?3.87:3.36)
          const close=clamp(turn/6.6,0,1)
          const radius=.143-.085*close+((x-mid)/head-.015)*(plait?.45:.185)
          const rear=-.498-.083*close+.75*clamp((z-depth)/head+.6,-.14,.14)
          x+=(mid+head*radius*Math.sin(turn+.16)-x)*u
          y+=(top-head*(.733+radius*Math.cos(turn+.16))-y)*u
          z+=(depth+head*rear-z)*u
        }
      }
    }else if(slot==='top'||slot==='outer'){
      if(slot==='top'&&item.id!=='longshirt'){
        // Raise both sides of the neckline together, including the
        // original tee and its duplicate stitch rings at the UV seam.
        const size=item.id==='shirt'?1:.57
        const rim=size*clamp((y-neckY+.032)*26,0,1)*clamp((.54*head-Math.abs(x-mid))*19,0,1)
        x+=(x-mid)*.088*rim
        z+=(z-neckZ)*.118*rim
        y+=.0035*rim
      }
      if(style.bottom==='skirt'){
        const flare=.107*clamp((.211-y)*8,0,1)*clamp((.31-Math.abs(x))*12,0,1)
        x*=1+flare
        z+=(z-.022)*flare
      }
      if(cut.lod>=2){
        // A coarser chest triangle becomes an inscribed chord. Restore its
        // small loss of clearance on the two lowest clothing levels.
        const ease=(cut.lod===3?.006:.003)*clamp((.29-Math.abs(x))*14,0,1)*
          clamp((.56-y)*18,0,1)*clamp((y-.15)*6,0,1)
        z+=Math.sign(z-.022)*ease
        x+=x*ease*4
        if(item.id==='vest'){
          // The sleeve opening follows the displaced shoulder, even
          // when the top of a tall back lies above the neutral chest.
          const drop=(neckY-y)/head
          const rim=clamp((drop+.05)*4.5,0,1)*clamp((1.38-drop)*2,0,1)
          const back=clamp((neckZ+.035-z)*18,0,1)
          z-=rim*back*.009
          x*=1+.036*clamp(drop*3,0,1)
        }
      }
    }else if((item.id==='shorts'||item.id==='briefs'&&style.bottom!=='skirt')&&cut.lod===3){
      // Restore the small hem lost to long chords across the bent thigh.
      // Keep the waist anchored and retain the visible leg below the edge.
      const hem=clamp((p[4374*3+1]+.116-y)*10,0,1)
      y-=.019*hem
      z+=.009*hem*clamp((z-.04)*20,0,1)
    }else if(item.id==='briefs'&&style.bottom==='skirt'){
      x*=.965
      z-=(z-.022)*.047
    }else if(slot==='hat'){
      // Headgear anchors lie on the scalp itself. Add a lining allowance
      // around the fitted temples and crown, including the cap's folded rim.
      if(item.id==='fedora'){
        x=mid+(x-mid)*1.105
        y+=.018*head
        z=depth+(z-depth)*1.103
      }
    }else if(slot==='beard'){
      // Shorten the width as well as the length of stubble. Keep long
      // growth concentrated at the jaw, clear of the lip and ear.
      const k=(beard-1)*(beard>1&&zone[i]<=2?.37:1)
      x+=delta[j]*dx*(breadth-1)
      y+=delta[j+1]*dy*k
      z+=delta[j+2]*dz*(breadth-1+Math.max(0,k)*.36)
    }
    target[out]=x;target[out+1]=y;target[out+2]=z
  }
}

export function validateBody({positions,indices,weights}){
  if(positions?.length!==sourceCount*3)throw Error('Expected all HM08 body and helper coordinates')
  if(indices||weights){
    if(!indices||!weights||indices.length!==weights.length||
      indices.length!==bodyCount*4&&indices.length!==sourceCount*4)throw Error('Expected four HM08 joint influences')
  }
}
