// Game balance and silhouettes for a fictional set of vintage props.
// Shared ammo is an inventory currency. It has no real-world equivalents.
export const guns={
  courier:{name:'Courier pistol',mass:.65,period:.29,power:78,weight:.74,limit:1,size:10,reload:1.36,kick:.056,
    note:'A worn blue finish, a little brass bird and a folded note from the last postman. Quick single hits.'},
  warden:{name:'Warden rifle',mass:1.15,period:.64,power:148,weight:1,limit:1,size:6,reload:1.78,kick:.086,
    note:'Walnut and sun-bleached canvas. The district crest is almost worn away. Heavy single hits.'},
  grouse:{name:'Grouse shotgun',mass:1.21,period:.91,power:115,weight:1.28,limit:3,size:4,reload:2.12,kick:.116,
    note:'Two stripes of ivory paint mark this piece from the hunting lodge. Can hit a group in one beat.'},
  burst:{name:'Kestrel SMG',mass:1.02,period:.108,power:39,weight:.81,limit:1,size:18,reload:1.45,kick:.058,
    note:'A submachine gun from the mail train, with teal enamel and a little kestrel on the side. Hold for a rapid stream of light hits.'},
  falcon:{name:'Falcon assault rifle',mass:1.38,period:.171,power:63,weight:.92,limit:1,size:21,reload:1.94,kick:.068,
    note:'Red lacquer, dark steel and a yellow diamond from the old border patrol. Hold for steady, heavier hits.'},
  comet:{name:'Comet rocket launcher',mass:2.38,period:1.19,power:196,weight:1.43,limit:1,size:1,reload:2.52,kick:.131,
    note:'A faded comet on a battered olive case. Sends a smoking projectile across the scene. The explosion can hurt you, too.'}
}
export const gunIds=Object.keys(guns)
export const rack={burst:1,falcon:1,comet:1,sword:1,grenade:5}
export const quickCode={courier:'Digit6',warden:'Digit7',grouse:'Digit8',burst:'Digit9',falcon:'Digit0',comet:'Minus',sword:'Equal',grenade:'KeyG'}
const slots=Object.fromEntries(Object.entries(quickCode).map(([id,code])=>[code,id]))
export const quickLabel=id=>({Minus:'−',Equal:'='})[quickCode[id]]||quickCode[id]?.at(-1)
export const handKey=key=>key==='KeyX'||key!=='KeyG'&&Object.hasOwn(slots,key)
export const equipped=g=>g.equip.gun||g.equip.blade

// Save the version so dropping a piece or using the last consumable sticks.
function issueRack(g){
  g.kitRevision=2
  for(const [id,n] of Object.entries(rack))g.bag[id]=Math.max(n,g.bag[id]||0)
}

export const startingAmmo=360
export const hordeAmmo=540
export function grantKit(g){
  for(const id of gunIds)g.bag[id]=1
  g.bag.ammo=Math.max(g.bag.ammo||0,startingAmmo)
  issueRack(g)
}
// Upgrade inventory in place when loading older saves, including companion,
// car and dropped loot. Never refill ammo or reset a player's chosen kit.
export function upgradeKit(g){
  for(const bag of [g.bag,...Object.values(g.cache),g.partner?.bag]){
    if(!bag)continue
    if(bag.pulse){bag.warden=(bag.warden||0)+bag.pulse;delete bag.pulse}
    if(bag.spark){bag.ammo=(bag.ammo||0)+bag.spark;delete bag.spark}
  }
  if(g.equip.pulse){g.equip.gun='warden';delete g.equip.pulse}
  if(!gunIds.includes(g.equip.gun)||!g.bag[g.equip.gun])delete g.equip.gun
  if(g.equip.gun||g.equip.blade!=='sword'||!g.bag.sword)delete g.equip.blade
  if(g.testKit&&!(g.kitRevision>=2))issueRack(g)
}
export function switchGun(g,key){
  if(g.driving||g.board||g.flight||g.dead||!handKey(key))return
  const id=key==='KeyX'?equipped(g)||[g.lastGun,...gunIds,'sword'].find(id=>(gunIds.includes(id)||id==='sword')&&g.bag[id]):slots[key]
  if(!id||!g.bag[id]){g.message('Find '+(id?'the '+(guns[id]?.name||'sword'):'equipment')+' in supplies');return}
  g.use(id)
}
