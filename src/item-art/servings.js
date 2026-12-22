// Reusable enamelware, jars and garnishes for the kitchen.
export const jar=(colour,lid,seal)=>[colour,'M16 8Q32 4 48 8V17L46 20Q54 24 53 30V51Q53 59 43 58H21Q11 59 11 51V30Q11 24 18 20L16 17Z',
  'M12 27Q33 32 52 27M11 49Q32 55 53 49','M17 25L21 22M16 31V44',[
    [lid,'M15 8Q31 4 49 8V16Q32 20 15 16Z','M20 11V16M25 11V16M38 11V16M44 11V16','M21 10H34'],seal]]
export const round=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`
export const beans=(colour,points,stroke=1.3)=>[colour,points.map(p=>round(...p)).join(''),'','',stroke]
export const bottle=(colour,cork,mark,turn)=>[colour,'M24 6H40V13L38 16V23Q51 27 51 34V51Q51 58 44 58H20Q13 58 13 51V34Q13 27 26 23V16L24 13Z',
  'M25 17H39M18 32Q32 36 46 32M14 50Q32 55 50 50','M30 17V24L23 28M18 35V47',[
    [cork,'M23 6Q32 4 41 6V14H23Z','M35 8V12M38 8V12','M26 9H31'],mark],{turn}]
export function bowl(glaze,filling,toppings,hot=true){
  return [glaze,'M5 24C6 7 57 7 59 24Q57 43 45 49L43 55Q33 59 21 55L19 49Q6 42 5 24Z',
    'M18 48Q30 54 46 48M8 35Q32 49 56 35','M11 34Q14 41 19 43',[
      ['paper','M5 24C6 8 57 8 59 24C58 42 6 42 5 24Z'],
      [filling,'M9 25C10 13 54 13 55 25C51 37 13 37 9 25Z'],...toppings,
      ...(hot?[['ivory','M19 15C23 13 14 10 21 4C17 11 28 10 19 15ZM35 12Q39 10 34 6Q43 11 35 12Z','','',1.1]]:[])
    ]]
}
export function cup(glaze,filling,toppings){
  return [glaze,'M7 20Q6 12 26 12Q45 12 46 21V25Q60 21 59 34Q58 46 43 46Q42 56 28 57Q11 58 10 49Z',
    'M10 46Q25 54 43 46M45 27L43 46','M13 31L15 43',[
      ['ink','M45 32Q54 28 53 35Q52 39 44 40Z'],
      ['ivory','M7 21C7 10 45 10 46 21C46 34 7 34 7 21Z'],
      [filling,'M11 23C12 17 41 17 42 23C41 31 12 31 11 23Z'],
      ['paper','M19 15Q23 13 18 9Q16 7 21 4Q18 8 23 10Q25 14 19 15Z','','',1.1],...toppings
    ]]
}
export function plate(glaze,shape,tone,toppings){
  return [glaze,'M5 31Q6 11 32 11Q58 11 59 31Q58 53 32 54Q6 53 5 31Z',
    'M9 31Q11 16 32 16Q55 16 55 31Q53 49 32 49Q11 49 9 31Z','M9 25L13 20',[[tone,shape],...toppings]]
}
export function stack(glaze,edge,detail){
  return [edge,'M6 23Q7 11 32 11Q57 11 58 23L56 30L59 36L55 42Q54 54 31 54Q9 54 8 42L5 36L8 30Z',
    'M8 30Q29 44 56 30M5 36Q31 51 59 36M8 42Q32 56 55 42','M11 35L17 38',[
      [glaze,'M6 23Q7 11 32 11Q57 11 58 23Q53 35 32 35Q10 35 6 23Z',detail,'M12 22L18 17']
    ]]
}
