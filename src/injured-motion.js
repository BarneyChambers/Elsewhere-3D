import {Vector3 as V} from 'three'
import {clamp,TAU} from './geo.js'
import {arms,leftArm,leftLeg,legs,crawling,disarmed} from './injury.js'

// Reuse the measured lengths of each of the four skeletons. A two-link
// chain allows a planted wrist or ankle to drive the rest of the pose.
function chain(rest,out,i,target,pole,tip){
  const base=out[i],a=rest[i].distanceTo(rest[i+1]),b=rest[i+1].distanceTo(rest[i+2])
  const axis=target.clone().sub(base),d=clamp(axis.length(),Math.abs(a-b)+.012,a+b-.004)
  axis.normalize()
  const x=(d*d+a*a-b*b)/(2*d)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  out[i+1].copy(base).addScaledVector(axis,x).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-x*x)))
  out[i+2].copy(base).addScaledVector(axis,d)
  out[i+3].copy(out[i+2]).addScaledVector(tip.normalize(),rest[i+2].distanceTo(rest[i+3]))
}

export function lowPosture(src,phase=0,drive=1,bite=0,down=0){
  const p=src.map(v=>v.clone())
  const c=Math.cos(phase),s=Math.sin(phase),pull=s*drive,reach=c*drive
  const w=src[11].distanceTo(src[15])*.5,torso=src[0].distanceTo(src[1]),neck=src[1].distanceTo(src[2])
  const lift=(.077+.068*c*c+.118*bite)*drive*(1-down)
  p[0].set(pull*.049,.176+.025*reach,-.22+.072*pull*reach+.1*bite)
  p[1].set(-.047*pull,.185+lift+.044*(1-down),p[0].z+torso-.034*drive)
  p[2].set(p[1].x-.051*reach+down*.13,.17+(1-down)*(.192+lift*.73+.071*bite),p[1].z+neck*.892)
  for(const side of [1,-1]){
    const leg=side===1?3:7,arm=side===1?11:15
    p[leg].copy(p[0]).add(new V(.104*side,-.015,-.08))
    for(let j=1;j<=3;j++)p[leg+j].copy(p[leg]).add(new V(.024*side*j,-.019*j,-.28*j))
    p[arm].copy(p[1]).add(new V(w*side,.017*side*pull,.067*side*reach))
    const wrist=new V((w+.104+.056*down)*side,.092+Math.max(0,side*pull)*.13,p[1].z+.111+.23*side*reach+.108*bite)
    chain(src,p,arm,wrist,new V(side*.73,-.88,-.69),new V(-side*.13,-.365,1))
  }
  return p
}

function easy(f){
  const k=clamp(f)
  return k*k*(3-2*k)
}
function lurch(src,f,side,swing=0){
  const p=src.map(v=>v.clone()),lean=Math.sin(f*TAU),bob=Math.sin(f*TAU*2)
  const forward=swing*.263+.067+.043*bob
  for(let j=1;j<19;j++){
    if(j>=3&&j<=10)continue
    const shift=j===1?.55:1
    p[j].x+=shift*(.033*lean-side*.054)
    p[j].y-=shift*((.048+.032*lean)+swing*.157)
    p[j].z+=shift*forward
  }
  // The remaining arm crosses the torso for balance, or reaches during
  // contact. With both arms lost, the bite is led by head and shoulders.
  if(side){
    const arm=side>0?15:11
    const wrist=new V(-side*(.227-.134*swing),1.01+.119*lean+swing*.085,.309+.124*lean+.524*swing)
    chain(src,p,arm,wrist,new V(-side*.32,-1,-.7),new V(side*.12,-.44,1))
  }
  return p
}
function hobble(src,f,side){
  const p=src.map(v=>v.clone()),angle=f*TAU,s=Math.sin(angle),c=Math.cos(angle)
  const hop=Math.max(0,-c),weight=(1+c)*.5
  const good=side>0?7:3
  const x=side*(.066+.054*weight),h=.856+.089*hop-.07*weight
  const dy=h-src[0].y,dz=-.123-src[0].z
  for(let i=0;i<p.length;i++){
    p[i].x+=x;p[i].y+=dy;p[i].z+=dz
    if(i===1||i===2||i>=11){
      p[i].x+=side*(.033-.108*weight)
      p[i].z+=.092+.06*weight
      p[i].y-=.055*weight
    }
  }
  const stride=.137*s
  chain(src,p,good,new V(-.04*side,.13+.145*hop,-.057-stride),new V(-.07*side,.39,1),new V(-.12*side,-.52,1))
  for(const d of [1,-1]){
    const arm=d===1?11:15
    const target=new V(d*(.33+.115*hop),.742+.17*weight+.17*d*side,.243+.223*d*side*s)
    chain(src,p,arm,target,new V(d*.43,-1,-.77),new V(-d*.08,-.78,.5))
  }
  return p
}

// Brace on the sill, pull the chest through, tuck one knee at a time
// and recover on the inside. The root travels with the collision capsule.
// The middle of the clip is low enough for a shop window or a home sash.
export function windowPosture(src,f,side=1){
  const p=src.map(v=>v.clone())
  const tuck=easy((f-.035)/.291)*(1-easy((f-.656)/.31))
  const haul=Math.sin((f-.17)*TAU*2)*tuck*side
  const waist=src[0],spine=waist.distanceTo(src[1]),neck=src[1].distanceTo(src[2])
  const lean=tuck*1.317
  const width=src[11].distanceTo(src[15])*.5
  p[0].set(.038*haul,waist.y*(1-tuck)+(.221+.028*haul)*tuck,-.057*tuck)
  p[1].copy(p[0]).add(new V(-.079*haul,spine*Math.cos(lean),spine*Math.sin(lean)))
  p[2].copy(p[1]).add(new V(.044*haul,neck*Math.cos(lean*.81),neck*Math.sin(lean*.81)))
  for(const s of [1,-1]){
    const leg=s===1?3:7,arm=s===1?11:15,delay=s===side?.047:-.047
    const knee=easy((f-.295-delay)/.175)*(1-easy((f-.56-delay)/.22))
    p[leg].copy(p[0]).add(new V(.102*s,-.021,-.029))
    const ankle=new V(.123*s,.114-tuck*(1-knee)*.48,-.092-.615*tuck-.085*knee)
    chain(src,p,leg,ankle,new V(s*.286,.118,1),new V(0,-.378,1))
    p[arm].copy(p[1]).add(new V(s*width,.031*s*haul,.024*s*haul))
    const grip=easy((f-.005+delay*.44)/.235)*(1-easy((f-.66+delay)/.236))
    const palm=new V(s*(width+.079),.109+.099*Math.max(0,s*haul),.612-.53*(f-.26)+.129*s*haul)
    const wrist=new V(.317*s,.897,.347).lerp(palm,grip)
    chain(src,p,arm,wrist,new V(.656*s,-.612,-.834),new V(-.121*s,-.261,1))
  }
  return p
}

// A second bank, after the uninjured library. All rows are shared by
// instances. No inverse kinematics or limb matrices are baked per tick.
const names=['crawl','rest','snap','expire','hopL','hopR','armL','armR','arms','bite','swingL','swingR','window']
export const sampleCount=24
const length=sampleCount+1
export const injuredRows=names.length*length
export function injuryRow(base,model,name){
  return base+model*injuredRows+names.indexOf(name)*length
}
export function bakeInjuries(atlas,base,steps){
  for(let model=0;model<atlas.rigs.length;model++){
    const z={model:model+1},idle=atlas.capture(z,true)
    for(const name of names){
      const start=injuryRow(base,model,name)
      for(let i=0;i<=sampleCount;i++){
        const f=i/sampleCount,phase=f*TAU,swing=easy((f-.23)/.31)*(1-easy((f-.58)/.39))
        const arm=name.startsWith('arm'),side=name.endsWith('L')?1:name.endsWith('R')?-1:0
        const source=arm?atlas.capture(z,false,model*atlas.rows+steps+Math.round(f*(steps-1))):idle
        const src=source.points
        let p
        if(name==='window')p=windowPosture(src,f,model%2?1:-1)
        else if(name==='crawl')p=lowPosture(src,phase)
        else if(name==='rest')p=lowPosture(src,phase,.28)
        else if(name==='snap')p=lowPosture(src,0,.82,swing)
        else if(name==='expire')p=lowPosture(src,0,.32,0,easy(f*1.61))
        else if(name.startsWith('hop'))p=hobble(src,f,side)
        else p=lurch(src,f,side,arm?0:swing)
        atlas.storePose(source,p,start+i)
      }
    }
  }
}

export function injuryClip(z,clip,time){
  if(z.ingress&&z.hp>0)return ['window',z.ingress.progress]
  if(!z.missing||z.vault||z.descent)return
  if(crawling(z)){
    if(z.hp<=0)return ['expire',z.fall]
    if(z.attack>0)return ['snap',1-z.attack]
    if(z.speed<.064)return ['rest',time*.39%1]
    return ['crawl',z.phase/TAU]
  }
  if(z.hp<=0||z.press||clip===5)return
  if(z.attack>0&&(z.missing&arms)){
    return [disarmed(z)?'bite':z.missing&leftArm?'swingL':'swingR',1-z.attack]
  }
  if(z.missing&legs)return [z.missing&leftLeg?'hopL':'hopR',z.speed<.1?.06:z.phase/TAU]
  if(z.speed>.1&&z.missing&arms)return [disarmed(z)?'arms':z.missing&leftArm?'armL':'armR',z.phase/TAU]
}
