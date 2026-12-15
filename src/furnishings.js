// World metres [width, height, depth]. The converter and the worker use
// the same dimensions, so a shelf always fits the collider it was given.
export const furniture={
  market:[2.26,1.61,0.79],
  till:[1.49,1.01,1.07],
  industrial:[2.13,1.86,0.72],
  cabinet:[1.24,0.98,0.56],
  bed:[2.22,0.97,1.42],
  couch:[2.48,1.04,0.95],
  dining:[2.14,1.24,1.83],
  wardrobe:[1.57,2.12,0.72],
  counter:[2.46,1.15,0.879],
  armchair:[1.09,0.94,0.971],
  bookcase:[1.11,2.12,0.44],
  barber:[0.84,1.12,1.054],
  lamp:[0.421,1.61,0.423],
  files:[0.69,1.33,0.75],
  clothing:[1.67,1.93,0.704],
  sofa:[2.48,0.954,0.95]
}

// Measured bearing surfaces in scenery.glb, including Scenery.sync's 13 mm
// lift. The model height often measures a chair back, register or trim.
export const surfaces={
  cabinet:.98,dining:1.176,files:1.327,till:.344,counter:.804,
  industrial:[.341,.836,1.375],bookcase:[.136,.558,.953,1.34,1.75]
}

