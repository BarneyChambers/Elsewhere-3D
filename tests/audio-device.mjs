// Record automation, source lifetime and graph routing without a device.
export function device(){
  const callbacks=new Set()
  const param=()=>({value:0,targets:[],setTargetAtTime(v,t,tau){
    this.value=v;this.targets.push({v,t,tau})
  },cancelScheduledValues(){}})
  const node=()=>({gain:param(),outputs:[],connect(to){this.outputs.push(to);return to},disconnect(){this.detached=true}})
  return {state:'running',sampleRate:32000,currentTime:0,destination:{},callbacks,
    addEventListener(_,cb){callbacks.add(cb)},removeEventListener(_,cb){callbacks.delete(cb)},
    change(state){this.state=state;for(const cb of callbacks)cb()},
    async resume(){this.change('running')},async suspend(){this.change('suspended')},
    createGain:node,createWaveShaper:node,createConvolver:node,
    createStereoPanner:()=>({...node(),pan:param()}),
    createBiquadFilter:()=>({...node(),frequency:param(),Q:param()}),
    createBuffer:(c,n)=>({getChannelData:()=>new Float32Array(n)}),
    createBufferSource:()=>({...node(),playbackRate:param(),start(t,offset){this.at=t;this.offset=offset},stop(t){this.stopped=t;this.onended?.()}}),
    createDynamicsCompressor:()=>({...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()}),
    async decodeAudioData(){return {sampleRate:32000,duration:160,getChannelData:()=>new Float32Array(11000)}}}
}
