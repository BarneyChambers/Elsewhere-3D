import {boatCode,boatIndex} from '../../src/boats/catalogue.js'
import {boatEquipment} from '../../src/boats/equipment.js'
import {boatColours} from '../../src/boats/finish.js'
import {icon} from '../motor-pool/icons.js'
import {knots,metres,title} from './library.js'

export function bookmark(button,name,held,shortcut=false){
  button.title=(held?'Remove '+name+' from Saved':'Save '+name)+(shortcut?' (S)':'')
  button.setAttribute('aria-label',button.title)
  button.setAttribute('aria-pressed',String(held))
}

const span=(name,text)=>{
  const el=document.createElement('span')
  el.className=name
  if(text)el.textContent=text
  return el
}

// Render on approach to the viewport, one card per frame. Keep a bounded
// cache of flat canvases, never a live model or a WebGL context per card.
export class Gallery{
  images=new Map()
  pending=new Set()
  frame=0
  constructor(studio,choose,toggle){
    this.studio=studio
    this.choose=choose
    this.toggle=toggle
    this.observer=new IntersectionObserver(entries=>{
      for(const {target,isIntersecting} of entries){
        if(isIntersecting&&target.isConnected)this.pending.add(target)
        else this.pending.delete(target)
      }
      this.queue()
    },{rootMargin:'120px'})
  }
  picture(order){
    const code=boatCode(order)
    let image=this.images.get(code)
    if(!image)image=this.studio.portrait(order)
    else this.images.delete(code)
    this.images.set(code,image)
    if(this.images.size>72)this.images.delete(this.images.keys().next().value)
    return image
  }
  queue(){
    if(this.frame||!this.pending.size)return
    this.frame=requestAnimationFrame(()=>{
      this.frame=0
      const node=this.pending.values().next().value
      if(!node)return
      this.pending.delete(node)
      this.observer.unobserve(node)
      if(node.isConnected&&node.offsetWidth){
        const source=this.picture(node.order)
        node.width=source.width;node.height=source.height
        node.getContext('2d').drawImage(source,0,0)
      }else if(node.isConnected)this.observer.observe(node)
      this.queue()
    })
  }
  show(parent,orders,saved){
    const compact=parent.id==='strip'
    for(const old of parent.querySelectorAll('canvas')){
      this.observer.unobserve(old)
      this.pending.delete(old)
    }
    parent.replaceChildren()
    for(const order of orders){
      const code=boatCode(order),type=boatIndex.get(order.key)
      const card=document.createElement('article')
      card.className='card'
      const button=document.createElement('button')
      button.className='browse'
      button.addEventListener('click',()=>this.choose(order))
      button.title=boatColours[order.scheme].name+' · '+boatEquipment(order).fit+' · '+code
      const wrapper=span('portrait'),caption=span('caption')
      if(this.studio){
        const image=document.createElement('canvas')
        image.setAttribute('aria-hidden','true')
        image.order=order
        wrapper.append(image)
        this.observer.observe(image)
      }
      const name=document.createElement('strong')
      name.textContent=type.name
      const rarity=span('tier',title(type.tier))
      rarity.dataset.tier=type.tier
      caption.append(rarity,name)
      if(!compact){
        const line=document.createElement('small')
        line.textContent=metres(type.length)+' · '+knots(type.speed)+' · '+boatColours[order.scheme].name
        caption.append(line)
      }
      button.append(wrapper,caption)
      card.append(button)
      if(!compact){
        const pin=document.createElement('button')
        pin.className='bookmark square'
        pin.innerHTML=icon('bookmark')
        pin.dataset.code=code
        pin.dataset.name=type.name
        bookmark(pin,type.name,saved.has(code))
        pin.addEventListener('click',()=>this.toggle(order))
        card.append(pin)
      }
      parent.append(card)
    }
  }
}
