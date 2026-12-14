// Game balance and silhouettes for a fictional set of vintage props.
// Shared ammo is an inventory currency. It has no real-world equivalents.
export const guns={
  courier:{name:'Courier pistol',mass:.65,period:.29,power:78,weight:.74,limit:1,size:10,reload:1.36,kick:.056,
    note:'A worn blue finish, a little brass bird and a folded note from the last postman. Quick single hits.'},
  warden:{name:'Warden rifle',mass:1.15,period:.64,power:148,weight:1,limit:1,size:6,reload:1.78,kick:.086,
    note:'Walnut and sun-bleached canvas. The district crest is almost worn away. Heavy single hits.'},
  grouse:{name:'Grouse shotgun',mass:1.21,period:.91,power:115,weight:1.28,limit:3,size:4,reload:2.12,kick:.116,
    note:'Two stripes of ivory paint mark this piece from the hunting lodge. Can hit a group in one beat.'}
}
export const gunIds=Object.keys(guns)

export function grantKit(g){
  for(const id of gunIds)g.bag[id]=1
  g.bag.ammo=Math.max(g.bag.ammo||0,120)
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
}
export function switchGun(g,key){
  if(g.driving||g.board||g.flight||g.dead)return
  const id=key==='KeyX'?g.equip.gun||[g.lastGun,...gunIds].find(id=>gunIds.includes(id)&&g.bag[id]):gunIds[Number(key.slice(-1))-6]
  if(!id||!g.bag[id]){g.message('Find '+(id?'the '+guns[id].name:'a gun')+' in supplies');return}
  g.use(id)
}
