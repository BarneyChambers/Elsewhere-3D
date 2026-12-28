// One compact set of mouth poses serves the editor, procedural dialogue
// and timestamped speech. MPFB calls its forward lip target "protusion".
export const visemes={
  A:{'mouth-open':.47,'mouth-part-later':.19},
  E:{'mouth-open':.18,'mouth-retraction':.48,'mouth-part-later':.21},
  I:{'mouth-open':.075,'mouth-retraction':.61,'mouth-elevation':.22},
  O:{'mouth-open':.25,'mouth-protusion':.42,'mouth-pursing':.17},
  U:{'mouth-open':.1,'mouth-pursing':.86,'mouth-protusion':.08},
  M:{'mouth-compression':.47,'mouth-depression':.43,'mouth-eversion':.08},
  F:{'mouth-elevation':.51,'mouth-eversion':.18,'mouth-parling':.13},
  L:{'mouth-parling':.41,'mouth-open':.23,'mouth-elevation':.24},
  S:{'mouth-retraction':.34,'mouth-parling':.43,'mouth-open':.053},
  TH:{'mouth-elevation':.32,'mouth-part-later':.13,'mouth-open':.135},
  CH:{'mouth-pursing':.53,'mouth-parling':.41,'mouth-open':.12}
}

const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const tongue={L:1,TH:.75,S:.24,I:.18,CH:.23}

// Cues use seconds on the caller's playback clock. Half of each transition
// anticipates the next cue. Limit the blend at either end of a short sound
// to leave a definite hold, particularly for a closed M/B/P.
export class SpeechTrack{
  constructor(cues,{blend=.04,loop=false,duration}={}){
    if(!Array.isArray(cues)||!cues.length||!Number.isFinite(blend)||blend<0)
      throw Error('Expected timed speech cues and a nonnegative blend time')
    let at=0
    this.cues=cues.map(({start,end,viseme,strength=1})=>{
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<at||end<=start||
        !Number.isFinite(strength)||strength<0||strength>1||!Object.hasOwn(visemes,viseme))
        throw Error('Expected ordered non-overlapping speech cues with a known viseme')
      at=end
      const fade=Math.min(blend,(end-start)*.33)
      return {start,end,viseme,strength,fade}
    })
    this.duration=duration??at
    if(!Number.isFinite(this.duration)||this.duration<at)throw Error('Speech duration ends before its last cue')
    this.loop=loop
    const n=this.cues.length
    for(let i=0;i<n;i++){
      const cue=this.cues[i]
      cue.enter=Math.min(cue.fade,i||loop?this.cues[(i+n-1)%n].fade:cue.start)
      cue.exit=Math.min(cue.fade,i<n-1||loop?this.cues[(i+1)%n].fade:this.duration-cue.end)
    }
  }
  // Caller supplies reusable output, so many speakers may share one track.
  sample(time,out={}){
    const {cues,loop,duration}=this
    out.first=out.second=null
    out.a=out.b=0
    if(!Number.isFinite(time)||time<0||(!loop&&time>=duration))return out
    const t=loop?time%duration:time
    let lo=0,hi=cues.length
    while(lo<hi){
      const i=(lo+hi)>>>1
      if(cues[i].start<=t)lo=i+1
      else hi=i
    }
    const current=cues[lo-1]
    // Outgoing cue before the midpoint, incoming after it. A gap of
    // silence is allowed and fades back to the underlying expression.
    const index=current&&t<current.start+current.enter?lo-2:lo-1
    for(let i=index;i<=index+1;i++){
      if(!loop&&(i<0||i>=cues.length))continue
      const n=cues.length,c=cues[(i+n)%n]
      const local=t+(i<0?duration:i>=n?-duration:0)
      const enter=c.enter?smooth(.5+.5*(local-c.start)/c.enter):+(local>=c.start)
      const exit=c.exit?smooth(.5+.5*(c.end-local)/c.exit):+(local<c.end)
      const v=enter*exit
      if(!v)continue
      if(!out.first){out.first=c.viseme;out.a=v*c.strength}
      else{out.second=c.viseme;out.b=v*c.strength}
    }
    const total=out.a+out.b
    if(total>1){out.a/=total;out.b/=total}
    return out
  }
}

// A silent editor demonstration with a closure, vowel transitions and a
// breathing pause. Gameplay is driven by the real conversation envelope.
const demo=new SpeechTrack([
  {start:0,end:.14,viseme:'M'},{start:.14,end:.32,viseme:'E'},
  {start:.32,end:.49,viseme:'L'},{start:.49,end:.68,viseme:'O'},
  {start:.68,end:.82,viseme:'S'},{start:1.03,end:1.18,viseme:'TH'},
  {start:1.18,end:1.35,viseme:'I'},{start:1.35,end:1.51,viseme:'F'},
  {start:1.51,end:1.75,viseme:'A'},{start:1.75,end:1.9,viseme:'M'}
],{loop:true,duration:2.24})

function apply(weights,id,amount){
  if(!amount)return 0
  const values=visemes[id]
  for(const key in values)weights[key]=(weights[key]||0)+amount*values[key]
  return (tongue[id]||0)*amount
}
export function articulate(weights,input,time,frame){
  const sequence=input.viseme==='Sequence'
  const track=sequence&&!input.reducedMotion?demo:input.speechTrack
  if(track)track.sample(input.speechTime??time,frame)
  else{
    const id=sequence?'E':input.viseme
    if(!Object.hasOwn(visemes,id))return 0
    frame.first=id
    frame.a=1
    frame.b=0
  }
  const gain=Number.isFinite(input.speech)?Math.min(1,Math.max(0,input.speech)):1
  const amount=(frame.a+frame.b)*gain
  if(!amount)return 0
  for(const key in weights)if(key.startsWith('mouth-'))weights[key]*=1-amount
  return apply(weights,frame.first,frame.a*gain)+apply(weights,frame.second,frame.b*gain)
}
