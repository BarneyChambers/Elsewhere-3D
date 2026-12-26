// A command is the stable code consumed by simulation and network handlers.
// Its shortcuts are local to the player and apply in the listed contexts.
// Two actions may share a key when they can never be active together.
export const contextNames={
  foot:'On foot',armed:'Carrying a gun',aim:'Aiming',car:'Driving',boat:'At the helm',plane:'Aircraft',flight:'Noclip',
  train:'Train',passenger:'Passenger',place:'Placing camp gear',glass:'Field glasses',
  menu:'Menus',pack:'Backpack',model:'Backpack model',loot:'Supplies',garage:'Workshop',
  garageModel:'Workshop model',craft:'Crafting',journal:'Journal',cars:'Motor book',carModel:'Motor book model',
  tapes:'Road tapes',map:'Local map',mapFocus:'Map canvas',atlas:'Atlas',inspect:'Inspect',
  armoury:'Armoury',weaponModel:'Inspect 3D models',optics:'Optics',photo:'Photo mode'
}
const foot='foot armed aim',ground=foot+' car',ordinary=ground+' flight'
const free=ordinary+' plane boat',play=free+' glass train passenger place'
const pack='pack model',garage='garage garageModel',cars='cars carModel',journal='journal tapes '+cars
const menus=Object.keys(contextNames).filter(k=>!play.split(' ').includes(k)).join(' ')
export const menuContexts=new Set(menus.split(' '))
const all=play+' '+menus
export const controlGroups=[]
export const controlActions=new Map()
export const slotCodes=['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','KeyG']

function group(title,base,rows){
  const actions=[]
  for(const [id,name,command,contexts=base,alternate] of rows){
    const shifted=command.startsWith('Shift+')
    const code=shifted?command.slice(6):command
    const shortcuts=alternate?[command,alternate]:[command]
    const item={id,name,title,contexts:contexts.split(' '),code,shifted,shortcuts}
    controlActions.set(id,item)
    actions.push(item)
  }
  controlGroups.push({title,actions})
}
group('Menus and navigation',menus,[
  ['back','Pause, go back or cancel','Escape',all],
  ['next','Focus next control','Tab'],['previous','Focus previous control','Shift+Tab'],
  ['confirm','Activate focused control','Enter',menus.replace('mapFocus ','')],
  ['modelLeft','Turn model left','ArrowLeft','model garageModel carModel weaponModel'],
  ['modelRight','Turn model right','ArrowRight','model garageModel carModel weaponModel'],
  ['modelUp','Tilt model up','ArrowUp','weaponModel'],['modelDown','Tilt model down','ArrowDown','weaponModel'],
  ['modelNear','Zoom in on model','Equal','weaponModel','NumpadAdd'],['modelFar','Zoom out from model','Minus','weaponModel','NumpadSubtract'],
  ['opticLeft','Previous optic','ArrowLeft','optics'],['opticRight','Next optic','ArrowRight','optics'],
  ['previousGun','Previous weapon','ArrowUp','armoury optics'],['nextGun','Next weapon','ArrowDown','armoury optics']
])
group('Movement and view',foot,[
  ['forward','Move forward','KeyW',foot+' glass place'],['backward','Move back','KeyS',foot+' glass place'],
  ['left','Step left','KeyA',foot+' glass place'],['right','Step right','KeyD',foot+' glass place'],
  ['sprint','Sprint','ShiftLeft','foot armed'],['walk','Walk slowly','KeyZ'],
  ['crouch','Crouch or stand','KeyC'],['jump','Jump, vault or dodge while guarding','Space'],
  ['shoulder','Change shoulder','KeyV'],['eye','Eye level in Exploration','Shift+KeyK'],
  ...['Left','Right','Up','Down'].map(d=>['look'+d,'Look '+d.toLowerCase(),'Arrow'+d,free+' glass place photo'])
])
group('Field actions',ground,[
  ['shiftList','Shift shortcut list','Insert',ground+' boat flight place '+pack+' loot'],
  ['use','Interact or board','KeyE',foot],['before','Previous nearby target','BracketLeft',foot],
  ['after','Next nearby target','BracketRight',foot],['torch','Torch','KeyF',foot+' flight'],
  ['lantern','Place or craft a watch lantern','Shift+KeyF',foot],
  ['call','Call out','KeyQ',foot],['boot','Vehicle storage','KeyO',ground+' loot'],
  ['glasses','Raise field glasses','Shift+KeyB',foot],
  ['peephole','Look through a door viewer','Shift+KeyL',foot],
  ['pack','Backpack','KeyI',ground+' glass loot '+pack],['quickPack','Backpack shortcut','Tab',ground+' glass'],
  ['takeAll','Take all','KeyF',pack+' loot'],
  ['craft','Craft or build','KeyB',ground+' craft '+pack],
  ['journal','Journal','KeyJ',ground+' glass place '+pack+' '+journal],
  ['inspect','Inspect location','KeyL',ordinary+' inspect'],
  ['map','Local map','KeyM',free+' passenger glass map mapFocus'],
  ['atlas','World atlas','KeyN',free+' passenger atlas'],
  ['photo','Photo mode','KeyK',ordinary+' boat glass photo'],
  ['motors','Motor book and Boat Yard','Shift+KeyV',ordinary+' boat '+cars],
  ['tapes','Road tapes','Shift+KeyJ',ground+' tapes'],
  ['music','Play or pause tape','Slash',play.replace('flight ','')+' tapes'],
  ['previousTape','Previous tape','Semicolon',play.replace('flight ','')+' tapes'],
  ['nextTape','Next tape','Quote',play.replace('flight ','')+' tapes']
])
group('Combat and first aid',foot,[
  ['attack','Attack or fire','KeyT'],['guard','Guard','KeyY','foot'],['shove','Shove','Backslash','foot'],
  ['dodge','Dodge','Backquote'],['hands','Hands or last item','KeyX',foot+' '+pack],
  ['aim','Aim','KeyY','armed aim'],['sight','Toggle first person','End','armed aim'],
  ['shoulderAim','Toggle shoulder aim','PageDown','armed aim'],['steady','Steady aim','ShiftLeft','aim'],
  ['reload','Reload','KeyR','armed aim'],['dress','Dress wound with hands free','KeyR','foot'],
  ['heal','Use first aid','Shift+KeyR',ground],['lure','Throw lure','Shift+KeyG']
])
group('Action bar',ground+' '+pack,[
  ...slotCodes.map((key,i)=>['slot'+(i+1),'Use or assign slot '+(i+1),key,(key==='KeyG'?foot:ground)+' '+pack]),
  ...slotCodes.map((key,i)=>['clear'+(i+1),'Clear slot '+(i+1),'Shift+'+key,pack])
])
group('Driving and riding','car',[
  ['gas','Accelerate or pedal','KeyW'],['reverse','Brake then reverse','KeyS'],
  ['steerLeft','Steer left','KeyA'],['steerRight','Steer right','KeyD'],
  ['handbrake','Handbrake','Space'],['burnout','Burnout','Backquote'],['creep','Creep','KeyZ'],
  ['pedal','Sprint on a bicycle','ShiftLeft'],['rear','Look back','KeyC'],['cockpit','Driver or chase view','KeyV'],
  ['exit','Get out or dismount','KeyE'],['stand','Use left door or park bike upright','Shift+KeyE'],
  ['sleep','Sleep in a stopped car','Shift+KeyO','car loot'],['horn','Horn or bell','KeyQ'],
  ['lights','Headlights','KeyF'],['beam','High beams','Shift+KeyF'],
  ['hazards','Hazard lights','KeyG'],['signalLeft','Signal left','Comma'],['signalRight','Signal right','Period'],
  ['gearbox','Manual or automatic','KeyX'],['downshift','Shift down','BracketLeft'],['upshift','Shift up','BracketRight'],
  ['pace','Road pace on or off','Shift+KeyX'],
  ['workshop','Workshop at a pump or hitch at rest','KeyT','car '+garage],
  ['hitch','Hitch or unhitch at a pump','Shift+KeyT'],['detach','Detach trailer at rest','Backspace'],
  ['recover','Recover vehicle or use first aid','KeyR'],['loads','Wheel loads','Shift+KeyP']
])
group('Mounted weapons','car plane',[
  ['mountSight','Gunner sight','KeyY'],['mountFire','Fire mounted gun','Enter'],
  ['mountHeavy','Launch grenade or rocket','Backslash'],['mountLock','Track next infected','Home'],
  ['mountZoom','Change sight magnification','PageUp'],['mountLoad','Rearm while stopped','End']
])
group('Co-op and trains','train',[
  ['ride','Wheel a bike, pack gear or ride with a driver','Shift+KeyE',foot],['leave','Leave passenger seat','KeyE','passenger'],
  ['monitor','Connection monitor','F8',all],
  ['finish','Finish trip','Space'],['tripView','Change train view','KeyV'],['tripRate','Change journey speed','KeyR']
])
group('Boats','boat',[
  ['ahead','Ahead','KeyW'],['astern','Slow and go astern','KeyS'],
  ['port','Steer to port','KeyA'],['starboard','Steer to starboard','KeyD'],
  ['boatBrake','Brake to a stop','Space'],['harbour','Harbour speed','KeyZ'],
  ['boatRear','Look astern','KeyC'],['navLights','Navigation lights','KeyF'],
  ['boatHorn','Sound horn','KeyQ'],['helmView','Helm or chase view','KeyV'],
  ['marineFuel','Refuel or fit a battery','KeyR'],['marineRepair','Repair boat','Shift+KeyR'],
  ['leaveHelm','Leave boat at rest','KeyE']
])
group('Aircraft','plane',[
  ['thrust','Full power or fly forward','KeyW'],['brake','Brake or fly backward','KeyS'],['taxiReverse','Reverse or hold hover','KeyZ'],
  ['bankLeft','Steer, bank or yaw left','KeyA'],['bankRight','Steer, bank or yaw right','KeyD'],
  ['climb','Pitch up or rise','Space'],['descend','Pitch down or descend','KeyC'],
  ['powerUp','Raise cruise power','Equal','plane','NumpadAdd'],['powerDown','Lower cruise power','Minus','plane','NumpadSubtract'],
  ['taxi','Taxi assist or helicopter landing','KeyT'],['centre','Centre controls','KeyR'],
  ['nose','Nose or chase view','KeyV'],['disembark','Exit aircraft','KeyE']
])
group('Noclip flight','flight',[
  ['flight','Take off or land','KeyU',ordinary],['flyForward','Fly forward','KeyW'],['flyBack','Fly back','KeyS'],
  ['flyLeft','Fly left','KeyA'],['flyRight','Fly right','KeyD'],
  ['rise','Fly up','Space','flight','KeyE'],['sink','Fly down','KeyC','flight','KeyQ'],
  ['fast','Fly fast','ShiftLeft'],['slow','Fly slowly','KeyZ'],
  ['faster','Raise flight speed','Equal','flight','NumpadAdd'],['slower','Lower flight speed','Minus','flight','NumpadSubtract'],
  ['level','Level flight','KeyR'],['return','Return to takeoff','Home'],['share','Share flight link','KeyV']
])
group('Local map','mapFocus',[
  ['north','Pan north','ArrowUp'],['south','Pan south','ArrowDown'],['east','Pan east','ArrowRight'],['west','Pan west','ArrowLeft'],
  ['zoomIn','Zoom in','Equal','mapFocus','NumpadAdd'],['zoomOut','Zoom out','Minus','mapFocus','NumpadSubtract'],
  ['home','Centre on survivor','Home'],['pin','Pin centre','Enter','mapFocus','NumpadEnter'],['unpin','Clear pin','Delete']
])
group('Field glasses and camp','glass',[
  ['zoomLens','Zoom in','Equal'],['wideLens','Zoom out','Minus'],
  ['mark','Mark what you see','KeyE'],['lower','Lower glasses','KeyX'],
  ['turn','Rotate clockwise','KeyR','place'],['turnBack','Rotate anticlockwise','Shift+KeyR','place'],
  ['place','Place camp item','KeyE','place','Enter'],['cancel','Cancel placement','Tab','place']
])
group('Display',free+' passenger glass',[
  ['photoIn','Zoom photo in','Equal','photo','NumpadAdd'],['photoOut','Zoom photo out','Minus','photo','NumpadSubtract'],
  ['hud','Show or hide display','KeyH',free+' passenger glass train photo'],['fps','Show frame rate','KeyP']
])
