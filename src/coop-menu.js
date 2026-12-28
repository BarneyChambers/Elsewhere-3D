import {keyName} from './key-bindings.js'
import {button,esc,icon,identifier} from './icons.js'
import {outfits} from './survivor.js'
import {MAX_SURVIVOR_CODE_LENGTH,survivorCode} from './wardrobe/identity.js'

const label=(title,field)=>'<label><span>'+title+'</span>'+field+'</label>'
const action=(...buttons)=>'<div class="actions">'+buttons.join('')+'</div>'
const note=text=>'<p class="note">'+esc(text)+'</p>'
const modeInfo={
  explore:['Exploration','Roam together without infected or lethal needs.'],
  survival:['Survival','Scavenge together and face nearby infected.']
}
const modeName=game=>modeInfo[game.mode][0]
const invitation=mode=>'<p><strong>'+modeInfo[mode][0]+'</strong> · '+modeInfo[mode][1]+'</p>'
const problem=session=>'<p id="crewProblem" role="alert">'+esc(session?.problem)+'</p>'
function worldList(worlds){
  return '<div class="crewWorlds">'+worlds.map(({game,updated,online,name},index)=>{
    const date=new Date(updated).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
    return `<button class="crewWorld" data-do="openRoom:${index}">
      ${icon(game.mode==='survival'?'camp':'compass',26)}
      <span><strong>${identifier(game.seed)}</strong><small>${modeName(game)} · ${identifier(name)} · ${identifier(date)}</small></span>
      <span>${online?'<small class="crewHere">'+online+' online</small>':''}Play ${icon('play',16)}</span></button>`
  }).join('')+'</div>'
}

export function roomInfo(session){
  const local=!session.inviteOrigin&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  const copy=session.host&&session.state==='online'
  const group=copy&&session.invites?.length>1
  const next=group&&session.invites.findIndex((_,i)=>!session.guestNames?.[i])
  const picker=group?'<select id="crewLink" translate="no" dir="ltr" aria-label="Private guest invitation">'+session.invites.map((_,i)=>
    `<option value="${esc(session.inviteFor(i))}" ${i===next?'selected':''}>Guest ${i+1} · ${esc(session.guestNames?.[i]||'Unclaimed')}</option>`
  ).join('')+'</select>':`<input type="text" id="crewLink" translate="no" dir="ltr" aria-label="Private invite link" readonly value="${esc(session.invite)}">`
  return `<div class="crewStrip">${icon('crew',23)}<strong id="crewStatus" role="status">${esc(session.status)}</strong>
    <span id="crewPing">${session.state==='online'&&session.rtt!=null?session.rtt+' ms':''}</span></div>`+(copy?
    `<div class="crewLink">${picker}
      ${button('copyInvite','Copy invite','copy')}</div>
    <p id="copyResult" class="note" role="status">${local?'This address works on this computer only. ':''}${group?
      'Choose a separate guest number for each friend. Each link gives access to that character and pack.':
      session.durable?'Only share this link with your guest. They can return with it while you’re offline.':'Only send this link to your guest.'}</p>`:'')
}

export function lobby(app){
  const session=app.online
  if(location.protocol==='file:')return `<p>The offline file is for solo play. Co-op runs in your browser through a server.</p>
    <p><strong>Join a friend</strong> · Ask the host for their private guest link from <b>Copy invite</b>. Open the full address, including <code>#join=…</code>, in your browser.</p>
    <p><strong>Host a world</strong> · Use the multiplayer server to create a room, then send your friend the guest link. Keep your host link private.</p>
    <details class="dataGuide crewSetup"><summary>Set up a two-player room</summary>
      <p>Install Git, Node.js 24 and pnpm. Add <code>cloudflared</code> except on Windows x64.</p>
      <pre>git clone --recurse-submodules https://github.com/BarneyChambers/Elsewhere-3D.git
cd Elsewhere-3D
pnpm install --frozen-lockfile
pnpm build
pnpm host</pre>
      <p>This starts a temporary public page through Cloudflare. Open the private host link in the terminal. Choose <b>Create room</b>, <b>Copy invite</b> and <b>Enter world</b>. Keep the terminal open.</p>
      <p>For a persistent world, see <code>docs/Multiplayer.md</code> in the project.</p>
    </details>`+action(button('close','Back','back'))
  if(session?.room&&session.state!=='closed'){
    const mode=modeName(session.settings)
    return roomInfo(session)+`<div class="crewDetails"><strong>${mode}</strong><span>${identifier(session.settings.seed)}</span></div>`+
      note('You can set out now. Press '+keyName('back')+' in the world to copy an invite again.')+
      action(button('close',session.durable?'Back':'Close room','back'),session.state==='online'?button('setOut','Enter world','play','primary'):'')
  }
  const d=app.data,join=!!d.room
  if(d.checking)return note(join?'Checking your invite…':'Checking saved worlds…')+action(button('close','Back','back'))
  if(d.error||join&&!['explore','survival'].includes(d.mode))return note(d.error||'Could not confirm the game mode. Ask the host for a new invite.')+action(button('close','Back','back'),button('reloadWorlds','Try again','arrow'))
  if(d.pick)return note('Choose a world to continue where you left off.')+worldList(d.worlds)+problem(session)+
    action(button('close','Back','back'),button('newWorld','New world','globe','primary'))
  if(d.returning){
    const {game}=d.worlds[0]
    return `<div class="crewDetails"><strong>${modeName(game)}</strong><span>${identifier(game.seed)}</span></div>`+
      note(modeInfo[game.mode][1])+'<p class="note">Welcome back, '+identifier(d.name)+'. You can play even when the owner is offline.</p>'+problem(session)+
      action(button('close','Back','back'),button('openRoom','Join world','play','primary'))
  }
  const tabs=join?'':`<div class="crewModes">
    <label><input type="radio" name="crewMode" value="explore" ${d.mode==='explore'?'checked':''}><span>${icon('compass',23)}Exploration</span><small>${modeInfo.explore[1]}</small></label>
    <label><input type="radio" name="crewMode" value="survival" ${d.mode==='survival'?'checked':''}><span>${icon('camp',23)}Survival</span><small>${modeInfo.survival[1]}</small></label>
    </div>`
  return `<div class="crewForm">
    ${join?invitation(d.mode):''}
    <div class="crewPair">
      ${label('Your name','<input id="crewName" translate="no" dir="auto" spellcheck="false" autocapitalize="off" type="text" autocomplete="off" maxlength="24" value="'+esc(d.name)+'">')}
      ${label('Outfit','<select id="crewOutfit">'+Object.entries(outfits).map(([id,text])=>'<option value="'+id+'" '+(id===d.outfit?'selected':'')+'>'+text+'</option>').join('')+'</select>')}
    </div>
    <div>${label('Survivor code (optional)','<input type="text" id="crewDNA" aria-describedby="crewCodeError" translate="no" dir="ltr" spellcheck="false" autocapitalize="off" maxlength="'+MAX_SURVIVOR_CODE_LENGTH+'" placeholder="Paste from Survivor studio" value="'+esc(survivorCode({dna:d.dna,human:d.human}))+'">')}
      <p id="crewCodeError" role="alert"></p></div>
    ${tabs}
    ${join?'':label('World seed','<input id="crewSeed" translate="no" dir="auto" spellcheck="false" autocapitalize="off" type="text" maxlength="64" value="'+esc(d.seed)+'" autocomplete="off">')}
    ${note(d.worlds?'The server saves your position and pack separately. You can come back at any time.':
      'Your pack and progress are personal. This server has no autosave. Use Export save to keep a solo copy.')}
    ${problem(session)}</div>`+
    action(button(!join&&d.worlds?.length?'myWorlds':'close','Back','back'),
      button('openRoom',join?'Join world':d.worlds?'Create world':'Create room','crew','primary'))
}

export function leaveWorldPrompt(exportStatus){
  return '<p>This room doesn’t autosave. Leaving now frees your place and discards your progress here.</p>'+
    note('Export a solo copy to keep your current survivor. You’ll stay connected until you choose Leave.')+
    exportStatus+action(button('close','Cancel','back','primary'),button('export','Export save','load'),button('quit','Leave','back'))
}

export function roomPause(session,g){
  const regroup=g.peer&&!g.peer.dead&&!g.driving&&!g.passenger&&!g.flight&&!g.pilot&&!g.helm&&!g.peer.car&&!g.swimming
  const guest=!session.host
  return roomInfo(session)+
    `<p class="note" role="status" id="saveStatus">${session.durable?esc(session.saveStatus):'Co-op doesn’t autosave. Export a solo copy before leaving.'}</p>
    ${session.dedicated?note('The world keeps running in menus. Press '+keyName('ride')+' beside a stopped car to ride with your friend.'):''}
    <div class="stack">${button('resume','Resume','play','primary')+
      (regroup?button('regroup','Meet near '+session.partnerName(g.peer),'pin'):'')+
      button('atlas','World atlas','map')+button('guide','Field guide','book')+
      button('recovery','Stuck?','pin')+
      button('settings','Settings','settings')+button('export','Export save','load')+
      (session.durable?button('home','Save and leave','save'):guest?button('leaveWorld','Leave world','back'):button('quit','End session','back'))}</div>`
}
