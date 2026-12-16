import {button,esc,icon} from './icons.js'
import {outfits} from './survivor.js'

const label=(title,field)=>'<label><span>'+title+'</span>'+field+'</label>'
const action=(...buttons)=>'<div class="actions">'+buttons.join('')+'</div>'
const note=text=>'<p class="note">'+esc(text)+'</p>'

export function roomInfo(session){
  const local=!session.inviteOrigin&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  const copy=session.host&&session.state==='online'
  return `<div class="crewStrip">${icon('crew',23)}<strong id="crewStatus" role="status">${esc(session.status)}</strong>
    <span id="crewPing">${session.state==='online'&&session.rtt!=null?session.rtt+' ms':''}</span></div>`+(copy?
    `<div class="crewLink"><input type="text" id="crewLink" aria-label="Private invite link" readonly value="${esc(session.invite)}">
      ${button('copyInvite','Copy invite','copy')}</div>
    <p id="copyResult" class="note" role="status">${local?'This address works on this computer only. Use your public game URL to invite someone online.':'Only send this link to your guest.'}</p>`:'')
}

export function lobby(app){
  const session=app.online
  if(location.protocol==='file:')return note('To play together, open the game from the multiplayer server. The offline file supports solo play.')+
    action(button('close','Back','back'))
  if(session?.room&&session.state!=='closed'){
    const mode=session.settings.mode==='survival'?'Survival':'Exploration'
    return roomInfo(session)+`<div class="crewDetails"><strong>${mode}</strong><span>${esc(session.settings.seed)}</span></div>`+
      note('You can set out before your guest arrives. Press Esc in the world to copy the invite again.')+
      action(button('close','Close room','back'),session.state==='online'?button('setOut','Enter world','play','primary'):'')
  }
  const d=app.data,join=!!d.room
  const tabs=join?'':`<div class="crewModes">
    <label><input type="radio" name="crewMode" value="explore" ${d.mode==='explore'?'checked':''}><span>${icon('compass',23)}Exploration</span><small>Roam together without infected or lethal needs.</small></label>
    <label><input type="radio" name="crewMode" value="survival" ${d.mode==='survival'?'checked':''}><span>${icon('camp',23)}Survival</span><small>Scavenge together and face nearby infected.</small></label>
    </div>`
  return `<div class="crewForm">
    ${join?'<p>You’ve been invited to a private world. Pick a name and outfit to join the host.</p>':''}
    <div class="crewPair">
      ${label('Your name','<input id="crewName" type="text" autocomplete="off" maxlength="24" value="'+esc(d.name)+'">')}
      ${label('Outfit','<select id="crewOutfit">'+Object.entries(outfits).map(([id,text])=>'<option value="'+id+'" '+(id===d.outfit?'selected':'')+'>'+text+'</option>').join('')+'</select>')}
    </div>
    ${tabs}
    ${join?'':label('World seed','<input id="crewSeed" type="text" maxlength="64" value="'+esc(d.seed)+'" autocomplete="off">')}
    ${note('Your pack and progress are personal. Co-op runs do not autosave. Use Export save to keep a solo copy.')}
    <p id="crewProblem" role="alert">${esc(session?.problem)}</p></div>`+
    action(button('close','Back','back'),button('openRoom',join?'Join world':'Create room','crew','primary'))
}

export function roomPause(session,g){
  const regroup=g.peer&&!g.peer.dead&&!g.driving&&!g.flight&&!g.pilot&&!g.peer.car&&!g.swimming
  const guest=!session.host
  return roomInfo(session)+
    `<p class="note" id="saveStatus">Co-op doesn’t autosave. Export a solo copy before leaving.</p>
    <div class="stack">${button('resume','Resume','play','primary')+
      (regroup?button('regroup','Meet near '+g.peer.name,'pin'):'')+
      button('atlas','World atlas','globe')+button('guide','Field guide','book')+
      button('settings','Settings','settings')+button('export','Export save','load')+
      button('quit',guest?'Leave world':'End session','back')}</div>`
}
