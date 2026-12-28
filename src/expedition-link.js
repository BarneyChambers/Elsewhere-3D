import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {humanContract} from './dna-format.mjs'

// Manual, non-trickle signalling. Never accept an ICE server, an audio
// track or a video track from an invitation. Only the local player can
// choose an address-discovery service, and the default uses none.
const protocol='elsewhere/team-1'
export const codeLimit=65536
export function readDescription(text,seed,room){
  let a
  try{if(typeof text==='string'&&text.length<=codeLimit)a=JSON.parse(text)}catch{}
  if(a?.protocol!==protocol||typeof a.room!=='string'||!/^[a-f0-9]{32}$/.test(a.room)||
    typeof a.sdp!=='string'||!a.sdp.startsWith('v=0')||a.sdp.split(/[\n\r]+/).filter(line=>line.startsWith('m=')).length!==1||
    !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(a.sdp))
    throw Error('Paste a complete Elsewhere team code.')
  if(a.seed!==seed)throw Error('Different world. Start from the host’s location link first.')
  if(a.generator!==GENERATOR_ID)throw Error('Different atlas version. Use matching builds.')
  if(a.type!==(room?'answer':'offer'))throw Error(room?'Paste the guest’s answer.':'Paste the host’s invitation.')
  if(room&&a.room!==room)throw Error('That answer belongs to another invitation.')
  return {type:a.type,room:a.room,sdp:a.sdp,wardrobe:a.wardrobe===1,survivor:a.survivor===1,
    ...a.survivor===1&&a.humanContract===humanContract&&{human:true,...a.humanLayers===1&&{humanLayers:true}}}
}
function servers(address){
  if(!address)return []
  if(!/^[a-z0-9](?:[a-z0-9.-]{0,250}[a-z0-9])?:[1-9]\d{0,4}$/i.test(address)||Number(address.split(':')[1])>65535)
    throw Error('Use a trusted STUN host and port, or leave the box empty.')
  return [{urls:'stun:'+address}]
}

export class ExpeditionLink {
  constructor(seed,address,offer,notify,receive,heartbeat){
    const iceServers=servers(address)
    this.seed=seed
    this.host=!offer
    this.room=offer?.room||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
    this.notify=notify
    this.open=false
    const peer=this.peer=new RTCPeerConnection({iceServers})
    this.closed=false
    // Both browsers open the same negotiated channel. There is no
    // handler that executes peer-selected actions or loads remote files.
    peer.ondatachannel=e=>e.channel.close()
    peer.onconnectionstatechange=()=>{
      if(['failed','closed'].includes(peer.connectionState))this.close('Direct connection failed. Try a fresh invitation.')
    }
    let channel
    try{
      channel=this.channel=peer.createDataChannel(protocol,{negotiated:true,id:0,ordered:true})
    }catch(error){peer.close();throw error}
    this.deadline=Date.now()+300000
    this.pulse=setInterval(()=>{
      if(Date.now()>this.deadline)this.close(this.open?'Teammate timed out.':'Invitation expired. Please reconnect.')
      else if(this.open)heartbeat()
    },2500)
    this.pulse.unref?.()
    channel.onopen=()=>{
      this.deadline=Date.now()+20000
      this.send([protocol,this.room,GENERATOR_ID,seed,this.host])
    }
    let start=0,count=0
    channel.onmessage=({data})=>{
      if(this.closed)return
      const now=Date.now()
      if(now-start>=1000){start=now;count=0}
      try{
        const max=this.open&&typeof data==='string'?
          data.startsWith('["wardrobe",')?16384:this.human&&data.startsWith('["human",')?2048:1024:1024
        if(typeof data!=='string'||data.length>max||++count>80)throw Error()
        const m=JSON.parse(data)
        if(!Array.isArray(m))throw Error()
        if(!this.open){
          if(m.length!==5||m[0]!==protocol||m[1]!==this.room||m[2]!==GENERATOR_ID||
            m[3]!==seed||m[4]!==!this.host)throw Error()
          this.open=true
          this.notify('connected')
          heartbeat()
        }else if(!receive(m))throw Error()
        this.deadline=now+45000
      }catch{this.close('Unrecognised peer data. Team disconnected.')}
    }
    channel.onclose=()=>this.close('Teammate disconnected.')
    channel.onerror=()=>this.close('Connection interrupted.')
  }
  send(message){
    const ch=this.channel
    if(this.closed||ch.readyState!=='open'||ch.bufferedAmount>32768)return false
    try{ch.send(JSON.stringify(message));return true}
    catch{this.close('Connection interrupted.');return false}
  }
  async describe(offer){
    const peer=this.peer
    if(offer){
      this.wardrobe=offer.wardrobe
      this.survivor=offer.survivor
      this.human=!!offer.human
      this.humanLayers=!!offer.humanLayers
      await peer.setRemoteDescription({type:'offer',sdp:offer.sdp})
    }
    await peer.setLocalDescription(offer?await peer.createAnswer():await peer.createOffer())
    if(!this.closed&&peer.iceGatheringState!=='complete')await new Promise(resolve=>{
      const finish=this.finishGathering=()=>{
        clearTimeout(timer)
        this.finishGathering=peer.onicegatheringstatechange=null
        resolve()
      }
      const timer=setTimeout(finish,12000)
      peer.onicegatheringstatechange=()=>{if(peer.iceGatheringState==='complete')finish()}
    })
    if(this.closed)return
    const {type,sdp}=peer.localDescription
    if(!/^a=candidate:/m.test(sdp))throw Error('No network candidates')
    const code=JSON.stringify({protocol,room:this.room,generator:GENERATOR_ID,seed:this.seed,type,sdp,wardrobe:1,survivor:1,
      ...(!offer||this.human)&&{humanContract},...(!offer||this.humanLayers)&&{humanLayers:1}})
    if(code.length>codeLimit)throw Error('Oversized invitation')
    return code
  }
  async accept(answer){
    this.wardrobe=answer.wardrobe
    this.survivor=answer.survivor
    this.human=!!answer.human
    this.humanLayers=!!answer.humanLayers
    await this.peer.setRemoteDescription({type:'answer',sdp:answer.sdp})
    if(!this.open)this.deadline=Date.now()+45000
  }
  close(message){
    if(this.closed)return
    this.closed=true;this.open=false
    clearInterval(this.pulse)
    this.finishGathering?.()
    this.channel.onopen=this.channel.onclose=this.channel.onmessage=this.channel.onerror=null
    this.peer.onconnectionstatechange=this.peer.ondatachannel=null
    this.channel.close();this.peer.close()
    if(message)this.notify(message)
  }
}
