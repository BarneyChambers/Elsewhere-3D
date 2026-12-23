import {beans,bottle,bowl,jar,plate,round,stack} from './servings.js'
import {packetFor} from '../food/garden.js'

const stalks=['pine','M31 25L26 16Q13 19 14 5Q29 3 30 15L33 21Q30 6 45 4Q51 16 38 18L35 26Z',
  'M21 10L27 16M35 18L43 10','M17 8L22 8M38 12L42 8']
const cap=['leaf','M25 20L17 16L24 12L32 14L33 6L39 7L37 14L47 14L42 20L48 24L36 24L32 30L27 23L16 26Z',
  'M32 19L36 15M29 20L26 17']
const crown=['sage','M27 40L25 52Q33 59 41 51L37 36L48 25L41 22L32 34L20 23L15 30Z','M31 37L32 53M35 39L37 51']
const florets='M16 34C3 33 3 18 15 17Q14 6 26 10Q35 0 43 11Q54 8 53 21Q64 31 49 36Q44 45 33 39Q19 45 16 34Z'
const veining='M16 34Q14 25 21 27M15 17L20 20M26 10Q33 11 32 18M42 11Q38 14 42 18M53 21L47 23M28 28Q32 21 39 25M49 36L44 32'
const gloss='M10 25L13 21M20 15L24 13M32 10L37 10'
const shoot=['leaf','M35 20Q48 13 46 5L53 6L52 15L59 20L47 22Z','M40 18L48 13']
const cropArt={
  beetroot:['wine','M28 19Q10 16 9 32Q10 46 27 49L36 58L36 49Q55 47 54 32Q55 20 36 19Z',
    'M15 39L25 42M41 43L48 40M22 30Q33 34 44 29','M15 31Q16 25 21 25',[stalks],{turn:10}],
  radish:['rose','M31 18Q14 16 12 31Q10 44 28 50L36 58L34 48Q50 44 50 30Q48 16 31 18Z','','M17 29L20 24',[
    ['scarlet','M12 31Q12 17 31 18Q50 15 50 30L45 38L34 36L23 40L15 37Z'],stalks],{turn:25}],
  parsnip:['cream','M9 54L18 33Q19 17 34 15Q44 16 47 26Q50 39 29 42Z',
    'M18 33L27 35M26 22L31 25M32 41L31 36M18 43L22 44','M24 30L29 22',[
      ['pine','M35 16Q32 6 37 4L43 14L48 6L56 7L48 18L58 17L58 23L46 26Z','M41 17L46 21L52 12']
    ]],
  leek:['paper','M7 47L29 21L35 6L42 7L41 18L52 7L56 12L48 24L58 21L58 29L40 33L19 56L11 54Z',
    'M9 47L18 53M12 53L9 57M18 54L15 59M12 46L23 34','M14 41L25 27',[
      ['leaf','M22 29L29 21L35 6L42 7L41 18L51 7L56 12L48 24L58 21L58 29L40 33L28 40Z',
        'M41 18L28 30M48 24L34 31','M36 10L33 19']
    ]],
  cabbage:['plum','M6 33Q6 17 18 14Q30 1 43 11Q57 12 57 30Q63 44 46 51Q32 63 16 52Q4 47 6 33Z',
    'M19 14Q34 14 35 32Q42 19 54 21M24 22Q30 26 28 34M36 12L41 19','M11 30L14 21M24 13L31 10',[
      ['berry','M8 28Q26 26 33 43Q44 26 57 27Q60 48 39 54Q11 59 8 28Z',
        'M16 34L33 49L52 34M25 32L27 43M42 44L46 33','M15 31L20 33M40 39L48 33']
    ]],
  spinach:['pine','M28 52Q11 49 9 32Q1 25 11 17Q23 13 27 26Q18 5 34 5Q47 3 45 21Q60 10 58 28Q56 45 36 49L36 58L27 57Z',
    'M9 24L26 44M37 11L31 38M45 21L38 31M51 27L42 38','M12 20L18 20M29 13L34 9',[
      ['leaf','M32 51Q13 37 23 24Q32 15 40 25Q49 37 32 51Z','M32 27V53M25 32L32 38L40 31','M26 27L30 24']
    ]],
  cauliflower:['leaf','M6 30L13 27L26 31L38 31L58 23Q58 51 34 57Q9 52 6 30Z',
    'M11 34L34 52L54 33M33 51L31 37','M15 43L22 48',[['ivory',florets,veining,gloss]]],
  broccoli:['sage','M26 53L24 40L8 28L18 16L34 13L53 19L53 31L38 39L41 52L34 56Z',
    'M27 36L34 49L43 33','M28 42L29 50',[crown,['pine',florets,veining,gloss]],{turn:12}],
  cucumber:['pine','M12 38Q28 29 39 11Q47 1 56 13Q64 26 34 48Q12 66 6 49Q4 43 12 38Z',
    'M13 43L15 43M22 38H24M38 32H40M30 45H32M48 20H50M51 29H52','M12 42Q32 31 42 15',[
      ['lime','M8 40Q18 32 24 45Q27 54 16 57Q2 54 8 40Z','M15 41V53M9 46L20 49M18 43L11 51']
    ]],
  aubergine:['plum','M38 12Q50 9 53 23L45 44Q41 59 20 56Q4 54 7 38Q12 26 24 25Z',
    'M14 46Q22 55 33 49M40 41L46 27','M14 37L19 32L28 30',[
      ['pine','M31 19L40 13L47 14L53 5L57 8L52 17L56 26L46 24L39 30L38 22L27 23Z','M42 19L48 18']
    ]],
  courgette:['leaf','M9 37Q27 21 41 15L49 10L56 19L49 31L28 53Q8 62 6 46Z',
    'M13 47Q23 36 44 22M20 51L48 26M9 40Q9 51 21 55','M14 37L34 23',[shoot]],
  pepper:['scarlet','M11 24Q12 13 27 16Q36 11 41 18Q56 14 55 30Q53 57 42 53Q34 62 24 53Q10 54 11 24Z',
    'M23 25Q19 39 24 53M41 25Q46 34 41 52','M15 32L16 24M28 27L28 37',[cap]],
  chilli:['scarlet','M7 53Q31 40 32 21Q35 9 47 14Q57 20 49 33Q33 56 7 53Z',
    'M21 49Q37 41 45 26','M28 41L36 26',[
      ['leaf','M32 19L40 13L46 12L50 5L56 6L50 15L51 25L44 19L40 22Z']
    ]],
  pumpkin:['orange','M5 32Q8 17 19 18Q26 11 34 16Q44 12 48 18Q62 21 58 37Q58 55 43 54Q34 59 24 54Q6 57 5 32Z',
    'M20 18Q4 39 20 53M25 52Q17 30 30 19M38 19Q47 34 40 54M47 19Q58 33 47 52','M10 30L14 22M19 25L24 20M28 30L30 23',[
      ['sage','M26 16L31 12L30 6L37 4L40 11L38 17L43 20L31 21Z','M35 9V15']
    ]],
  runner:['leaf','M7 51Q22 27 29 24L40 7L48 11Q46 26 32 33Q26 47 7 51Z',
    'M14 46L31 29L44 13','M19 38L24 33',[
      ['pine','M14 57Q39 34 43 12L50 7L55 10L50 14Q54 45 14 57Z',
        'M22 52Q48 36 47 18M33 43L37 46M43 30L48 32','M33 42L41 33']
    ]],
  strawberry:['scarlet','M9 28Q10 15 25 15L40 14Q59 18 54 34Q50 47 30 58Q15 47 9 28Z',
    'M18 29V31M25 34V36M40 27V29M35 37V39M46 35V37M31 46V48','M15 25L17 32',[cap]]
}
const wrappers=['wine','rust','wheat','pine','plum','leaf','sage','pine','sea','plum','leaf','sky','scarlet','orange','pine','rose']
const packets=Object.fromEntries(Object.entries(cropArt).map(([id,art],i)=>{
  const [tone,shape,,,fields]=art
  const colour=wrappers[i]
  // Keep the emblem simple at belt size. Use the real crop silhouette
  // with its coloured leaves or stem, leaving out the fine veins.
  return [packetFor(id),[colour,'M12 6H52V57H12Z',
    'M12 14H52M12 49H52M16 51V54M21 51V54M26 51V54M31 51V54M36 51V54M41 51V54M46 51V54','M16 10H38',[
      ['paper','M15 16L49 16V47H15Z'],[tone,shape,'','',2.7,.51],
      ...(fields||[]).map(([dye,part])=>[dye,part,'','',2.3,.51])
    ],{turn:i%2===0?6:-6}]]
}))
export const gardenArt={...cropArt,...packets,
  slaw:bowl('sea','ivory',[
    ['plum','M14 19L18 16L26 26L23 29ZM21 17L25 14L42 28L36 30ZM33 24L46 17L49 21L39 28Z'],
    beans('rose',[[20,28,4],[40,19,4],[48,26,4]])],false),
  beetPickle:jar('wine','pine',['rose',round(31,38,11),'M24 35Q31 27 38 37Q36 49 28 44Q23 38 29 36L34 39']),
  radishToast:['wheat','M8 27L32 10L55 19L56 35L35 54L9 42Z','M9 34L34 46L55 27M34 46V54','M12 28L30 15',[
    ['cream','M11 28L31 13L51 20L33 39Z'],
    beans('rose',[[22,27,7],[32,19,6],[42,23,6],[33,31,6]]),beans('ivory',[[22,27,4],[32,19,3],[42,23,3],[33,31,3]],.6)
  ]],
  gazpacho:bowl('navy','scarlet',[
    ['pine','M18 23L22 17L27 22L23 26ZM35 25L43 15L48 20L43 27Z'],beans('cream',[[31,20,3],[16,28,2],[35,28,3]])],false),
  gardenSalad:bowl('wheat','leaf',[
    ['pine','M18 29Q7 24 16 11Q27 13 26 26Q24 10 38 11Q40 20 32 26L34 28Q43 15 51 22L46 31Z','M20 27L18 19M31 18L30 24'],
    beans('lime',[[39,23,6],[25,28,5],[48,18,5]])],false),
  berryCream:bowl('rose','ivory',[
    ['scarlet','M13 21Q19 13 26 19L21 29ZM26 19Q34 10 40 19L33 26ZM36 24Q45 15 52 24L43 32Z',
     'M20 21L20 23M33 18V20M43 24V26'],['leaf','M13 15L20 18L23 14L25 20L17 21ZM41 16L45 20L51 16L47 23L41 21Z']],false),
  borscht:bowl('sea','wine',[
    ['rose','M14 21L24 16L29 22L21 26ZM29 26L36 16L42 19L37 28ZM42 29L50 21L53 26L46 32Z'],
    ['paper','M19 24Q31 15 41 22Q44 28 32 29L35 24L26 26Z'],
    ['cream','M14 41Q32 49 50 41L45 47Q32 54 19 47Z','M22 46H24M32 48H34M41 45H43']]),
  soupLeek:bowl('sage','cream',[
    beans('lime',[[17,23,5],[26,27,4],[34,19,5],[45,24,5]]),beans('paper',[[17,23,2],[34,19,2],[45,24,2]],.9)]),
  brocSoup:bowl('paper','sage',[
    ['pine','M14 26Q9 19 17 18Q20 12 24 18Q33 16 30 24L25 26L26 31L20 30L20 25ZM33 23Q34 16 39 19Q47 13 49 21L53 25L45 25L43 31L39 30V25Z']]),
  gratin:plate('sky','M10 23L35 14L54 22L50 37L30 45L12 38Z','wheat',[
    ['cream','M13 23Q13 16 22 17Q26 11 33 15Q39 9 46 18Q56 18 51 25Q32 41 13 23Z','M20 24Q20 19 26 22M31 25Q32 19 39 23M41 17L44 22'],
    ['gold','M11 28L30 36L52 27L49 33L30 42L12 34Z']
  ]),
  dipSpinach:bowl('sky','pine',[
    ['sage','M12 26Q16 12 28 19L24 29ZM28 27Q32 14 40 17L38 27ZM39 31Q42 19 52 22L49 28Z'],
    ['ivory','M20 23Q30 17 42 23L41 27L32 24L20 28Z']]),
  roastRoots:plate('sea','M14 37L20 18L43 15L50 30L43 41L23 44Z','copper',[
    ['orange','M12 32L33 17L37 22L17 39ZM22 39L45 23L49 29L31 43Z'],['cream','M18 21L24 18L46 38L38 42Z']
  ]),
  rolls:plate('leaf','M12 21L38 17L54 32L27 45L12 36Z','plum',[
    ['berry','M11 24Q13 17 22 18L32 36Q31 45 20 42ZM23 18Q28 12 34 15L45 36Q41 43 34 40ZM37 18L44 16L54 30L49 36Z','M16 30L27 25M30 30L39 24M42 27L48 24'],
    beans('cream',[[26,39,4],[39,37,4],[50,32,3]])]),
  stuffedPeppers:plate('enamel','M13 21Q30 10 49 19Q59 42 34 43Q12 52 13 21Z','scarlet',[
    ['rust','M31 22Q48 11 53 21Q55 41 41 42Q28 40 31 22Z','M40 27V38'],
    ['paper','M12 21Q18 10 29 20Q26 29 12 21ZM31 21Q39 10 52 18Q48 26 31 21Z','M19 18L22 22M37 18L42 21M47 17H49']
  ]),
  beanChilli:bowl('navy','rust',[
    beans('cream',[[15,24,3],[24,21,4],[33,28,3],[41,21,4],[47,27,4]]),
    ['scarlet','M20 28Q34 25 40 16L45 19Q37 33 20 28Z']]),
  chilliOil:bottle('rust','bark',['scarlet','M22 45Q34 40 35 33L41 34Q36 46 22 45Z','M40 34L43 29','M29 42L34 38'],-9),
  charredEggplant:plate('pine','M13 28L41 14L53 25L43 43L21 45Z','plum',[
    ['wheat','M14 32Q12 18 27 18L35 32Q32 49 14 32ZM30 29Q27 12 43 17Q61 28 44 39Z','M18 25L28 33M22 21L31 29M34 21L45 31M40 20L49 26']
  ]),
  ratatouille:bowl('wheat','rust',[beans('plum',[[17,22,5],[32,20,5],[47,23,5]]),
    beans('leaf',[[24,24,5],[40,20,5]]),beans('scarlet',[[33,27,5]])]),
  courgetteCake:stack('wheat','copper','M15 20L20 25M22 18L29 21M36 25L43 19M30 28L34 24M44 26L49 23'),
  hotBeans:plate('scarlet','M12 28L30 15L51 20L46 39L24 42Z','pine',[
    ['leaf','M13 24Q27 28 43 15L46 19Q31 34 14 29ZM18 35Q35 37 49 22L52 26Q35 42 19 39ZM28 41L46 34L49 38L31 45Z'],
    beans('rust',[[22,26,3],[38,30,3],[34,40,3]])
  ]),
  soupPumpkin:bowl('paper','orange',[
    ['cream','M15 23Q26 14 42 20Q49 24 35 28Q24 28 30 23L36 25L39 23L24 22L18 27Z'],
    ['leaf','M41 21L46 13L48 19L52 18L48 26Z']]),
  pumpkinPie:['wheat','M7 35L24 9Q50 8 57 29L55 44L10 54Z',
    'M7 35L57 29M9 47L55 37','M11 37L13 48',[
      ['orange','M8 34L25 12Q45 10 54 28Z'],['cream','M19 28Q18 23 25 22Q27 14 32 22Q42 24 34 29Z'],
      ['copper','M22 11L26 7L32 10L38 9L43 14L48 14L51 20L56 22L56 30L50 29Q43 14 22 14Z']
    ]],
  jamBerry:jar('scarlet','paper',['rose','M19 36Q27 25 32 31Q40 24 45 35L32 49Z','M26 34V36M32 40V42M37 34V36','M23 34L26 31'])
}
