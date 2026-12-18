import {esc,icon} from '../src/icons.js'
import {helpTopics,issueBody,limitations,topicBody} from '../src/player-help.js'

const styles=''+
  ':root{color-scheme:light;--ink:#122f39;--paper:#fbf8ee;--warm:#ffbe60;--link:#15516a;--line:#c5c4b8}'+
  '*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:1.08rem/1.58 system-ui,sans-serif}'+
  'header{background:#0a2732;color:#fff9e8;border-bottom:.3rem solid var(--warm)}'+
  'header>div,main,footer{max-width:74rem;margin:auto;padding:1.7rem clamp(1rem,4vw,3rem)}'+
  'header>div{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}'+
  '.brand{display:flex;align-items:center;gap:.7rem;color:var(--warm);font-weight:800;letter-spacing:.06em;text-transform:uppercase}'+
  'h1,h2{line-height:1.12;letter-spacing:-.024em}h1{font:700 clamp(2.2rem,4vw,3.25rem)/1.1 Georgia,serif;margin:.55rem 0 0}'+
  'a{color:var(--link);text-underline-offset:.22em}a:hover{text-decoration-thickness:.18em}'+
  'a:focus-visible{outline:3px solid #1474b3;outline-offset:.28rem}header a:focus-visible{outline-color:#fff}'+
  'header a{display:inline-block;padding:.8rem 1.1rem;border-radius:.2rem;background:var(--warm);color:#112f38;font-weight:800;text-decoration:none}'+
  'header a:hover{background:#ffd38b}header small{display:block;max-width:24rem;margin-top:.5rem}'+
  'main{display:grid;grid-template-columns:minmax(13rem,18rem) minmax(0,1fr);gap:clamp(1.2rem,4vw,3.5rem)}'+
  'nav{align-self:start;position:sticky;top:1rem;max-height:94vh;overflow:auto;border:1px solid var(--line);background:#f1eddd;padding:1rem 1.2rem}'+
  'nav b{color:#8a391f;letter-spacing:.06em;font-size:.88rem;text-transform:uppercase}nav ol{margin-bottom:0;padding-left:1.6rem}'+
  'nav a{display:block;font-weight:630}li{margin:.6rem 0;padding-left:.25rem}li::marker{color:#9a411f;font-weight:800}'+
  'article{padding-bottom:1.25rem;scroll-margin-top:1rem;overflow-wrap:anywhere}article+article{border-top:1px solid var(--line);padding-top:2rem}'+
  'article h2{margin:0;font-size:1.8rem}article ol{padding-left:1.6rem}article:target h2{color:#963812}'+
  'article strong{color:#083947}.note{border-left:.28rem solid #bd642d;background:#f2edda;padding:.75rem 1rem}'+
  'dt{font-weight:760;margin-top:1.2rem}dd{margin:.2rem 0 0}dd a{display:block;margin-top:.4rem}'+
  'footer{font-size:.92rem;border-top:2px solid var(--line);overflow-wrap:anywhere}footer p{margin:.3rem 0}'+
  '@media(max-width:49rem){main{grid-template-columns:minmax(0,1fr)}nav{position:static;max-height:none}article h2{font-size:1.55rem}}'+
  '@media print{header,.note{background:transparent;color:black}header a,header small,nav,article>a{display:none}.brand{color:black}main{display:block}h2,dt{break-after:avoid}li{break-inside:avoid}}'

export function playerGuide(release){
  const {version,label,build}=release
  const issues='limits-'+version.replaceAll('.','-')
  const topics=helpTopics.map(t=>'<li><a href="#'+t.id+'">'+esc(t.title)+'</a></li>').join('')
  const up='<a href="#contents">Back to topics</a>'
  const articles=helpTopics.map(t=>'<article id="'+t.id+'"><h2>'+esc(t.title)+'</h2>'+topicBody(t)+up+'</article>').join('')
  return '<!doctype html><html lang="en"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>Start here · Elsewhere 3D '+esc(version)+'</title><style>'+styles+'</style>'+
    '<header><div><div><div class="brand">'+icon('compass',34)+'Elsewhere 3D · '+esc(version)+'</div>'+
    '<h1>First game and recovery</h1></div><div>'+
    '<a href="./Elsewhere%203D.html?capture=off">Open game with drag controls</a>'+
    '<small>This link keeps mouse capture off. Keep both HTML files in the same folder.</small></div></div></header>'+
    '<main><nav id="contents" aria-label="Topics"><b>Player guide</b><ol>'+topics+
    '<li><a href="#'+esc(issues)+'">Known limitations · '+esc(version)+'</a></li></ol></nav>'+
    '<div>'+articles+'<article id="'+esc(issues)+'"><h2>Known limitations · '+esc(version)+'</h2>'+
    issueBody(version,true)+up+'</article></div></main>'+
    '<footer><strong>Keep this guide with its matching game</strong><p>'+esc(label)+'</p>'+
    '<p>Full build ID <code>'+esc(build)+'</code></p></footer></html>'
}

export function verifyPlayerGuide(release,html){
  if(!Object.hasOwn(limitations,release.version))throw Error('Review known limitations for game version '+release.version)
  if(html!==playerGuide(release))throw Error('Start here.html does not match the game release')
}
