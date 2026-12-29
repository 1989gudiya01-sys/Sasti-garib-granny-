import { DifficultyConfig, GameMode, GameSettings, ItemId, ItemMeta } from './types';

export const PLAYER_EYE_HEIGHT = 1.72;
export const PLAYER_CROUCH_HEIGHT = 1.02;
export const PLAYER_RADIUS = 0.4;
export const MAX_DAYS = 5;
export const MAX_INVENTORY = 4;
export const BOSS_HITS_REQUIRED = 3;

// Expanded multi-floor mansion dimensions (34m wide x 25m long x 6.4m tall with 2nd Floor balcony!)
export const HOUSE_MIN_X = -17.0;
export const HOUSE_MAX_X = 17.0;
export const HOUSE_MIN_Z = -12.0;
export const HOUSE_MAX_Z = 13.0;
export const HOUSE_HEIGHT = 6.4;
export const FLOOR_2_Y = 3.0;
export const DOORWAY_HEIGHT = 2.95;

// Underground lair bounds
export const LAIR_MIN_X = -11.0;
export const LAIR_MAX_X = 11.0;
export const LAIR_MIN_Z = -38.0;
export const LAIR_MAX_Z = -24.0;
export const LAIR_HEIGHT = 6.0;

// Player spawns comfortably inside the large West-South Bedroom facing the open doorway
export const SPAWN_POSITION = { x: -11.0, y: 0, z: 8.2 };
export const SPAWN_YAW = -Math.PI * 0.56;

// Granny spawns inside the East-North KITCHEN (X: 6..17, Z: -12..-3.5) as requested!
export const GRANNY_SPAWN = { x: 11.4, y: 0, z: -7.8 };

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  theme: 'default',
  quality: 'high',
  darker: false,
  extraLocks: false,
  lamp: true,
  music: true,
  sfx: true,
  vibration: true,
  startWithShotgun: true,
  joystickPosition: 'left',
  joystickSize: 'medium',
  joystickOpacity: 0.78,
  joystickDeadzone: 0.1,
  joystickMode: 'fixed',
  lookSensitivity: 1.0,
  invertY: false,
};

// Random valid interior room spawns far from player bedroom (Kitchen prioritized!)
export const RANDOM_ROOM_SPAWNS: Array<{ x: number; y: number; z: number }> = [
  { x: 11.4, y: 0, z: -7.8 },  // Kitchen Center
  { x: 0, y: 0, z: -8.5 },     // North Grand Hallway
  { x: 10.5, y: 0, z: 8.5 },   // East Garage South
  { x: -11.0, y: 0, z: -8.5 }, // Study North
  { x: -9.5, y: 0, z: -2.0 },  // Study Central
  { x: 1.5, y: 0, z: -4.0 },   // Hallway Mid-North
];

export const DIFFICULTY_PRESETS: Record<GameMode, DifficultyConfig> = {
  [GameMode.EASY]: {
    mode: GameMode.EASY,
    label: 'Easy',
    subtitle: 'Brighter house, 80s respawn, relaxed chase',
    description: '*Granny moves slower and hears less.\n*Respawns 80s after being knocked out.\n*Opportunity to get a bonus day.',
    grannySpeed: 2.45,
    grannyPatrolSpeed: 1.6,
    detectRange: 13,
    stunDuration: 12,
    respawnTimerSec: 80,
    startingAmmo: 8,
    grannyActive: true,
    fogDensity: 0.03,
    spiderScale: 1.05,
  },
  [GameMode.NORMAL]: {
    mode: GameMode.NORMAL,
    label: 'Normal',
    subtitle: 'Balanced dread, 60s respawn',
    description: '*Balanced Granny speed & hearing.\n*Respawns 60s after being knocked out.\n*Opportunity to get a bonus day.',
    grannySpeed: 3.15,
    grannyPatrolSpeed: 2.0,
    detectRange: 16,
    stunDuration: 8.5,
    respawnTimerSec: 60,
    startingAmmo: 6,
    grannyActive: true,
    fogDensity: 0.038,
    spiderScale: 1.1,
  },
  [GameMode.HARD]: {
    mode: GameMode.HARD,
    label: 'Hard',
    subtitle: 'Darker rooms, 50s respawn, extra locks',
    description: '*Granny moves faster and hears footsteps.\n*Respawns 50s after being knocked out.\n*Extra locks & darker corners.',
    grannySpeed: 3.75,
    grannyPatrolSpeed: 2.35,
    detectRange: 19,
    stunDuration: 6.0,
    respawnTimerSec: 50,
    startingAmmo: 5,
    grannyActive: true,
    fogDensity: 0.046,
    spiderScale: 1.14,
  },
  [GameMode.EXTREME]: {
    mode: GameMode.EXTREME,
    label: 'Extreme',
    subtitle: 'Faster than your walk, 30s respawn',
    description: '*Relentless chase faster than walking.\n*Respawns in 30s.\n*Thick darkness & flickering lights.',
    grannySpeed: 4.2,
    grannyPatrolSpeed: 2.7,
    detectRange: 22,
    stunDuration: 4.5,
    respawnTimerSec: 30,
    startingAmmo: 4,
    grannyActive: true,
    fogDensity: 0.054,
    spiderScale: 1.18,
  },
  [GameMode.IMPOSSIBLE]: {
    mode: GameMode.IMPOSSIBLE,
    label: 'Impossible',
    subtitle: 'Pitch-dark horror, 5s respawn',
    description: '*Extreme speed & keen hearing.\n*Granny respawns in ONLY 5 seconds!\n*Survive if you can.',
    grannySpeed: 4.65,
    grannyPatrolSpeed: 3.1,
    detectRange: 27,
    stunDuration: 3.5,
    respawnTimerSec: 5,
    startingAmmo: 6,
    grannyActive: true,
    fogDensity: 0.062,
    spiderScale: 1.24,
  },
  [GameMode.PRACTICE]: {
    mode: GameMode.PRACTICE,
    label: 'Practice',
    subtitle: 'Explore the house without Granny',
    description: '*Granny is not home.\n*Explore rooms, learn escape routes & read clues safely.',
    grannySpeed: 0,
    grannyPatrolSpeed: 0,
    detectRange: 0,
    stunDuration: 0,
    respawnTimerSec: 999,
    startingAmmo: 10,
    grannyActive: false,
    fogDensity: 0.025,
    spiderScale: 1.0,
  },
  [GameMode.NIGHTMARE]: {
    mode: GameMode.NIGHTMARE,
    label: 'Nightmare',
    subtitle: 'Blood fog, aggressive chase, 25s respawn',
    description: '*Heavy blood fog across every hall.\n*Respawns in 25s.\n*Maximum dread atmosphere.',
    grannySpeed: 4.55,
    grannyPatrolSpeed: 2.9,
    detectRange: 26,
    stunDuration: 4.0,
    respawnTimerSec: 25,
    startingAmmo: 5,
    grannyActive: true,
    fogDensity: 0.06,
    spiderScale: 1.22,
  },
};

export const ITEM_METADATA: Record<ItemId, ItemMeta> = {
  master_key: {
    id: 'master_key',
    label: 'Master Key',
    shortTag: 'KEY',
    color: '#d4af37',
    hint: 'Unlocks the Main Exit Door brass lock',
  },
  cogwheel: {
    id: 'cogwheel',
    label: 'Cogwheel',
    shortTag: 'GEAR',
    color: '#a36b43',
    hint: 'Fits the Main Exit Door gear box',
  },
  padlock_code: {
    id: 'padlock_code',
    label: 'Padlock Code',
    shortTag: '4819',
    color: '#d9cbb3',
    hint: 'Unlocks the Main Exit Door keypad',
  },
  hammer: {
    id: 'hammer',
    label: 'Rusty Hammer',
    shortTag: 'HMR',
    color: '#8f4f38',
    hint: 'Breaks the wooden planks on the Main Door',
  },
  screwdriver: {
    id: 'screwdriver',
    label: 'Screwdriver',
    shortTag: 'SCR',
    color: '#b04538',
    hint: 'Opens the Fuse Box panel in the Sewer',
  },
  car_battery: {
    id: 'car_battery',
    label: 'Car Battery',
    shortTag: 'BAT',
    color: '#3f76a8',
    hint: 'Powers the vintage car in the Garage',
  },
  gas_can: {
    id: 'gas_can',
    label: 'Gas Can',
    shortTag: 'GAS',
    color: '#b3342c',
    hint: 'Fuels the vintage car in the Garage',
  },
  car_key: {
    id: 'car_key',
    label: 'Car Key',
    shortTag: 'CAR',
    color: '#c8c8d4',
    hint: 'Starts the Garage Car escape',
  },
  fuse: {
    id: 'fuse',
    label: 'High-Volt Fuse',
    shortTag: 'FUSE',
    color: '#4ea88a',
    hint: 'Powers the Sewer Tunnel gate',
  },
  tunnel_valve: {
    id: 'tunnel_valve',
    label: 'Tunnel Valve',
    shortTag: 'VLV',
    color: '#c04434',
    hint: 'Drains the Sewer gate to the Underground Lair',
  },
  shotgun_weapon: {
    id: 'shotgun_weapon',
    label: 'Shotgun',
    shortTag: 'GUN',
    color: '#d98f4a',
    isWeapon: true,
    hint: 'Equips the Pump Shotgun so you can stun Granny',
  },
  shotgun_ammo: {
    id: 'shotgun_ammo',
    label: 'Shotgun Shells',
    shortTag: '+2',
    color: '#c9382b',
    consumableAmmo: 2,
    hint: 'Reloads your Shotgun',
  },
  pepper_spray: {
    id: 'pepper_spray',
    label: 'Pepper Spray',
    shortTag: 'SPR',
    color: '#d9c328',
    isSpray: true,
    hint: 'Press R or SPRAY to blind & freeze Granny for 5 seconds',
  },
  bird_seed: {
    id: 'bird_seed',
    label: 'Bird Seed Bag',
    shortTag: 'SEED',
    color: '#6ca35b',
    hint: 'Drop (G) to scatter noise & distract Granny away',
  },
  bloody_letter: {
    id: 'bloody_letter',
    label: 'Bloody Letter',
    shortTag: 'NOTE',
    color: '#b83c32',
    isNote: true,
    hint: 'Read the previous victim’s handwritten warning',
  },
  spirit_urn: {
    id: 'spirit_urn',
    label: 'Spirit Urn',
    shortTag: 'SOUL',
    color: '#63f2de',
    hint: "Granny's cursed soul — rescue it at the River Boat",
  },
};

// Carefully plotted waypoints strictly inside rooms & aligned through open/hinged doorway centers
export const PATROL_WAYPOINTS: Array<{ x: number; y: number; z: number }> = [
  { x: 11.4, y: 0, z: -7.8 },  // Kitchen Center
  { x: 7.8, y: 0, z: -7.8 },   // Kitchen -> Hallway Doorway
  { x: 0, y: 0, z: -7.8 },     // Main Hallway North
  { x: 0, y: 0, z: -2.0 },     // Main Hallway Center-North
  { x: 0, y: 0, z: 5.5 },      // Main Hallway South
  { x: 0, y: 0, z: 9.2 },      // Main Door check
  { x: 0, y: 0, z: 0.0 },      // Hallway Garage Approach
  { x: 3.5, y: 0, z: 0.0 },    // Garage Doorway West
  { x: 9.5, y: 0, z: 0.0 },    // Garage Entry
  { x: 10.2, y: 0, z: 8.0 },   // Garage South
  { x: 11.2, y: 0, z: -3.5 },  // Garage -> Kitchen Doorway
  { x: 11.4, y: 0, z: -7.8 },  // Inside Kitchen
  { x: 0, y: 0, z: -7.8 },     // Hallway North
  { x: -3.5, y: 0, z: -4.5 },  // Study Doorway approach
  { x: -9.5, y: 0, z: -4.5 },  // Inside Study
  { x: -11.5, y: 0, z: -8.5 }, // Deep Study
  { x: -3.5, y: 0, z: -4.5 },  // Study exit
  { x: 0, y: 0, z: 6.5 },      // Bedroom Doorway approach
  { x: -9.5, y: 0, z: 6.5 },   // Inside Bedroom
  { x: 0, y: 0, z: 6.5 },      // Bedroom exit
];
