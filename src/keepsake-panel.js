import {collections,souvenirIds} from './souvenirs.js'
import {venues} from './venues/sites.js'
import {clockText} from './finds.js'
import {dist,readableDistance} from './geo.js'
import {esc,button,icon} from './icons.js'
import {stamp} from './inventory-art.js'

const titles=new Map(venues.map(v=>[v.id,v.title]))
const found=(book,set)=>set.pieces.filter(({id})=>book[id]).length
const complete=(book,set)=>found(book,set)===set.pieces.length
const pad=n=>String(n).padStart(2,'0')

function recent(book){
  let id,time=-1
  for(const [k,entry] of Object.entries(book)){
    if(!souvenirIds.has(k))continue
    if(!id||entry.minute>=time){
      id=k
      time=entry.minute??-1
    }
  }
  return id
}

function pageTab(set,i,current,book){
  const piece=set===current.set?current.item:set.pieces.find(p=>book[p.id])??set.pieces[0]
  const count=found(book,set)
  return `<button type="button" data-do="keepSet:${piece.id}" class="keepTab" aria-pressed="${set===current.set}">
    <small>${pad(i+1)}</small><span>${esc(set.title)}</span>
    <b aria-label="${count} of ${set.pieces.length}">${count===set.pieces.length?icon('check',17):count+' / '+set.pieces.length}</b></button>`
}

function tile(item,active,book){
  const {id,name}=item
  return `<button type="button" data-do="keepsake:${id}" class="keepTile" aria-pressed="${item===active}"
    aria-label="${esc(name)} · ${book[id]?'Collected':'Missing'}">
    ${book[id]?icon('check',16):''}${stamp(id)}<span>${esc(name)}</span></button>`
}

function detail(g,item,entry){
  const {venue,name,note,id}=item
  const place=titles.get(venue),container=venue==='bunker'?'expedition reserve':'main shelf'
  const state=!entry?'Not found':g.bag[id]?'In your pack':'Collected'
  const memory=entry?.p?`<p><b>First found</b> · Day ${1+Math.floor(entry.minute/1440)} at ${clockText(entry.minute)}
     ${entry.where?' · '+esc(entry.where):''}</p>`:
    entry?'<p>Already in your pack when your record began.</p>':''
  const map=entry?.p?button('journalMap:k'+id,'First find · '+readableDistance(dist(g.p,entry.p)),'map'):''
  return `<article class="keepCard" aria-live="polite">
    <div class="keepPlate">${stamp(id)}<b>${state}</b></div>
    <div><small>${esc(place)} · ${container}</small><h4>${esc(name)}</h4>
    <p>${esc(note)}</p>${memory}<div class="keepActions">
      ${button('findGoods:'+id,'Find item','compass')}${map}</div></div></article>`
}

export function keepsakePanel(g,choose){
  const book=g.keepsakes??{}
  const wanted=souvenirIds.has(choose)?choose:recent(book)
  const set=collections.find(c=>c.pieces.some(({id})=>id===wanted))??collections[0]
  const item=set.pieces.find(p=>p.id===wanted)??set.pieces[0]
  const n=Object.keys(book).length,total=souvenirIds.size
  const sets=collections.filter(c=>complete(book,c)).length
  return `<section class="keepBook" aria-label="Keepsake collections">
    <div class="keepScore"><strong>${n} <span>/ ${total} collected</span></strong>
      <progress value="${n}" max="${total}" aria-label="Keepsakes collected"></progress>
      <b>${sets} / ${collections.length} sets complete</b></div>
    <nav class="keepSeries" aria-label="Browse sets">${collections.map((c,i)=>pageTab(c,i,{set,item},book)).join('')}</nav>
    <div class="keepPage"><div class="keepTitle"><h3>${esc(set.title)}</h3>
      <span>${found(book,set)} / ${set.pieces.length}</span></div>
      <div class="keepPieces">${set.pieces.map(p=>tile(p,item,book)).join('')}</div>
      ${detail(g,item,book[item.id])}
      <p class="keepHint">Take a keepsake to record it here. The entry stays with you after a sale or trade.</p>
    </div>
  </section>`
}
