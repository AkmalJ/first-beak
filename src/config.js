// FIRST BEAK — every tuning number in one place, so the game's feel can be
// rebalanced without hunting through the logic files.

export const HOUSE = {
  // The farmstead (three.js coords: x east, z south; the buildings' front
  // walls stand at z=-7, the yard and porch at z<-7).
  turkeyStart: { x: 6.15, y: 3.45, z: -6.15 },   // inside its cage, master bedroom
  farmerStart: { x: 4.2, y: 0, z: 5.0 },       // the kitchen
  door: { x: 9.7, z: -6.0 },                   // front door interaction point
  escape: { x: 9.7, z: -9.0 },                 // past the porch with the door open = escaped
};

export const TURKEY = {
  eyeHeight: 0.55,      // camera height — the world towers over a turkey
  crouchEyeHeight: 0.33,
  walkSpeed: 6.0,
  strafeSpeed: 4.6,
  backSpeed: 3.2,
  crouchSpeed: 2.7,
  sprintSpeed: 9.5,
  sprintStaminaSeconds: 3.0,
  staminaRegenSeconds: 2.5,
  jumpVelocity: 4.4,
  gravity: 11.5,
  glideFallSpeed: 1.1,  // holding Space in the air glides on spread wings
  radius: 0.45,
  startFeathers: 3,
  invulnerableSeconds: 1.5,
  peckRange: 2.3,
  peckCooldownSeconds: 0.8,
  // How far the farmer hears each kind of movement (metres).
  noise: { still: 0, crouchMove: 0, walkMove: 3.5, sprintMove: 10 },
};

export const FARMER = {
  radius: 0.55,
  catchRadius: 1.15,
  speeds: { patrol: 2.0, investigate: 3.6, search: 3.9, chase: 5.7 },
  chaseRampPerCatch: 0.35,        // he learns: faster after every catch
  sightRange: 21,
  sightHalfAngle: 0.62,           // radians either side of his facing
  loseSightSeconds: 2.6,          // hidden this long and he drops to SEARCH
  searchSeconds: 6.0,
  investigateLookSeconds: 2.4,    // standing at a noise, turning his head
  searchSpotPauseSeconds: 1.6,    // peering into each hiding spot he checks
  peckStunSeconds: 1.2,
};

export const MISSION = {
  searchSeconds: 1.1,             // pecking a container open takes this long
  searchNoiseRadius: 15,          // the clatter carries across the house
  doorNoiseRadius: 13,
  itemScore: 250,
  cornScore: 25,
  nearMissScore: 25,
  gobbleScore: 15,
  featherBonus: 100,              // per feather left when you escape
  secondBonus: 2,                 // per second under par
  parSeconds: 300,
};

export const PALETTE = {
  skyDawn: 0x8fc3e8,
  skyNoon: 0x9fd0f0,
  skyDusk: 0xf2a65a,
  ground: 0x77512f,
  grass: 0x7a7d33,
  barnRed: 0xa63d2a,
  pumpkin: 0xe07b2a,
  cornYellow: 0xe8b93c,
  cornGreen: 0x7d8f3a,
  pine: 0x3f5a36,
  wood: 0x8a6844,
  woodDark: 0x5f452c,
  tile: 0xd8cfc0,
  ovenBody: 0x3a3a40,
  ovenFire: 0xff7a26,
  steel: 0xc9ccd4,
};
