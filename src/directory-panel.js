import {icon,esc,button} from './icons.js'
import {dist,readableDistance} from './geo.js'
import {bookRadius,directory} from './shopbook.js'
import {stamp} from './inventory-art.js'
import {items} from './items.js'
import {companies} from './companies.js'

const reach=readableDistance(bookRadius)
const bearings=['N','NE','E','SE','S','SW','W','NW']
function label(p,q){
  const direction=Math.round(Math.atan2(q[0]-p[0],p[1]-q[1])*4/Math.PI)
  return readableDistance(dist(p,q))+' '+bearings[(direction+8)%8]
}
export function openDirectory(g){
  return {rows:directory(g),page:{},status:''}
}

export async function extendDirectory(app,refresh){
  const g=app.game,book=app.shopBook
  if(!g.bag.roadbook||book.status==='searching'||book.status==='complete')return
  book.status='searching'
  refresh(app)
  try{
    const shops=await app.world.ask('directory',{p:g.p.slice()})
    book.rows=directory(g,shops)
    book.status='complete'
    book.page={}
  }catch{
    book.status='retry'
  }
  if(app.shopBook===book&&app.game===g&&app.panelId==='journal'&&app.group==='Shops')refresh(app)
}
export function shopPage(app,k,advance=false){
  const index=Number(k),book=app.shopBook
  if(app.panelId!=='journal'||app.group!=='Shops'||!book||!Number.isInteger(index))return
  const row=book.rows[index]
  if(!row?.length)return
  if(advance)book.page[index]=((book.page[index]||0)+1)%row.length
  const branch=row[book.page[index]||0]
  return {...branch,name:companies[index].name}
}

function card(g,c,book){
  const i=c.index,rows=book.rows[i],choice=book.page[i]||0,s=rows[choice]
  const seal=g.shopVisits[i]
  const next=rows.length>1?`<button class="another" data-do="shopNext:${i}" aria-label="Next ${esc(c.name)} branch">${choice+1}/${rows.length} ${icon('arrow',14)}</button>`:''
  const marked=seal?`<i class="stampDay">Visited · Day ${esc(seal.day)}</i>`:''
  const advert=`<div aria-hidden="true" class="adPanel" style="background-position:${i%2*100}% ${Math.floor(i/2)*100/3}%">${marked}</div>`
  const order=c.products.map(key=>'<div>'+stamp(key)+'<span>'+esc(items[key].name)+'</span></div>').join('')
  const address=s?'<b title="'+esc(s.address)+'">'+esc(s.address)+'</b>':'<span>No address nearby</span>'
  const route=s?`<button data-do="shopMap:${i}" aria-label="Mark ${esc(c.name)} at ${esc(s.address)}">${icon('map',16)} Mark · ${label(g.p,s.p)}</button>`:''
  return `<article class="tradeCard${s?'':' absent'}">${advert}
    <div class="tradeCopy"><h4>${esc(c.name)}</h4><div class="order">${order}</div>
    <div class="adAddress">${address}</div><div class="adFooter">${route+next}</div></div></article>`
}
export function directoryPanel(app,g){
  const book=app.shopBook??=openDirectory(g)
  const count=companies.filter(c=>g.shopVisits[c.index]).length
  const busy=book.status==='searching'
  const tools=book.status==='complete'?'<b>Road atlas · '+reach+'</b>':busy?'<span>Reading the atlas…</span>':
    g.bag.roadbook?button('searchShops',(book.status==='retry'?'Retry · ':'Search ')+reach,'map'):
    '<span>Carry a Sunray road atlas to see shops up to '+reach+' away.</span>'
  const summary=`<div class="shopSummary"><b>${count} of ${companies.length} visited</b>
    <div role="status">${tools}</div></div>`
  return summary+'<div class="tradeSheet">'+companies.map(c=>card(g,c,book)).join('')+'</div>'
}

