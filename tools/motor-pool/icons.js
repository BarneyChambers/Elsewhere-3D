const strokes={
  car:'M1 15v-4l3-1 4-4h7l4 4 3 1v4h-2m-5 0H8m-5 0H1m3-5h15M12 6v4m-4 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m12 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  motorbike:'M8 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0m15 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M4.5 16h7l4.5-6.5h-5l-2.5 2L2 9h4m13.5 7-4-11h-3m4.5 3h3m-9 8-2.5-4.5',
  bicycle:'M8 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0m15 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M4.5 16h7L17 9H8.3Zm15 0-3.9-11H19m-7.5 11L7 6M5 6h4',
  rider:'M3 21v-2a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v2M7.5 6.5a4.5 4.5 0 1 0 9 0 4.5 4.5 0 0 0-9 0Z',
  spin:'M12 3a9 9 0 1 1-8.7 6.8M12 6 8.5 3 12 .6M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M6 16l4.5-3M18 8l-4.5 3',
  cube:'M12 2 21 7v10l-9 5-9-5V7ZM3.4 7.2l8.6 5 8.6-5M12 12v10M7.7 4.5l8.7 5.1',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  bookmark:'M5.5 4a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5v17.5L12 17l-6.5 4.5Z',
  download:'M12 2.5v12m-5-5 5 5 5-5M3 15v4a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 19v-4',
  upload:'M12 15V3m-5 5 5-5 5 5M3 15v4a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 19v-4',
  down:'m5 9 7 7 7-7',arrow:'M3 12h17m-6-6 6 6-6 6',next:'m9 5 7 7-7 7',prev:'m15 5-7 7 7 7',
  dice:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM7.5 7.5h.3m8.4 0h.3M12 12h.3M7.5 16.5h.3m8.4 0h.3',
  shuffle:'M3 5h2c6 0 8 14 14 14h2m-3.5-3.5L21 19l-3.5 3.5M3 19h2c2 0 4-2 5.5-5M13 9c1.5-2 3-4 6-4h2m-3.5-3.5L21 5l-3.5 3.5',
  photo:'M3 3h18v18H3zM3 16l6-6 6 6m-3-3 3-3 6 6M17 7a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  archive:'M2 3h20v5H2zM4 8v13h16V8M9 12h6',
  poster:'M3 3h18v18H3zM3 9h18M9 9v12M15 9v12M3 15h18',
  moon:'M20.5 14.2A9 9 0 0 1 9.8 3.5a9.1 9.1 0 1 0 10.7 10.7Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2m-3-7-1.4 1.4M5 19l1.4-1.4M5 5l1.4 1.4M19 19l-1.4-1.4',
  expand:'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6',
  shrink:'M3 9h6V3m12 6h-6V3M3 15h6v6m12-6h-6v6',
  orbit:'M11.7 18c-5.6 0-10-2.6-10-6s4.4-6 10-6 10.6 2.6 10.6 6c0 2.2-2.3 4.1-5.3 5.1M9 15l3 3-3 3M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  play:'M6 3.5 20 12 6 20.5Z',pause:'M7.5 5v14m9-14v14',plus:'M4 12h16M12 4v16',minus:'M4 12h16',
  reset:'M3.5 4v6h6M4 10a8.5 8.5 0 1 1 1 7',
  lamp:'M10 7c5-4 12-1.5 12 5s-7 9-12 5ZM2 8h4m-4 4h4m-4 4h4',
  door:'M4 20V10l7-7h9v17ZM4 11h16M15 14h2M13 3v8',
  wheel:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M2.5 10c8-.3 8 3 9 11.5m10-11.5c-8-.3-8 3-9 11.5M3 13.5c5 .2 5.7 3 6 8m12-8c-5 .2-5.7 3-6 8',
  wire:'M5 4l15-1 2 15-17 3-3-9Zm0 0 10 9-10 8V4m15-1-5 10 7 5M2 12l13 1',
  copy:'M8 8h13v13H8zM16 5V3H3v13h2',
  help:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.6 2.6Q12 12.4 12 14m0 3v.1',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2 6 5 5',close:'M5 5l14 14M19 5 5 19',
  keyboard:'M2 5h20v14H2zM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8',
  check:'m4 12 5.5 5.5L20 7'
}
function drawing(name){
  return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+strokes[name]+'"/></svg>'
}
export const icon=name=>'<i data-icon="'+name+'">'+drawing(name)+'</i>'
export function printIcons(){
  for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=drawing(el.dataset.icon)
}
