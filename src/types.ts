export enum GameMode {
  EASY = 'EASY',
  NORMAL = 'NORMAL',
  HARD = 'HARD',
  EXTREME = 'EXTREME',
  IMPOSSIBLE = 'IMPOSSIBLE',
  PRACTICE = 'PRACTICE',
  NIGHTMARE = 'NIGHTMARE',
}

export enum GamePhase {
  TITLE = 'TITLE',
  OPTIONS = 'OPTIONS',
  WAKE_UP = 'WAKE_UP',
  PLAYING = 'PLAYING',
  JUMPSCARE = 'JUMPSCARE',
  DAY_TRANSITION = 'DAY_TRANSITION',
  PAUSED = 'PAUSED',
  ESCAPED = 'ESCAPED',
  GAME_OVER = 'GAME_OVER',
}

export type GameTheme = 'default' | 'bloody' | 'sewer' | 'dark_night';
export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export type JoystickPosition = 'left' | 'right';
export type JoystickSize = 'small' | 'medium' | 'large';
export type JoystickMode = 'fixed' | 'floating';
export type JumpscareType = 'eye_lunge' | 'teeth_bite' | 'spider_pounce' | 'bat_swing';

export interface GameSettings {
  theme: GameTheme;
  quality: QualityLevel;
  darker: boolean;
  extraLocks: boolean;
  lamp: boolean;
  music: boolean;
  sfx: boolean;
  vibration: boolean;
  startWithShotgun: boolean;
  joystickPosition: JoystickPosition;
  joystickSize: JoystickSize;
  joystickOpacity: number;
  joystickDeadzone: number;
  joystickMode: JoystickMode;
  lookSensitivity: number;
  invertY: boolean;
}

export enum GrannyState {
  PATROL = 'PATROL',
  INVESTIGATE = 'INVESTIGATE',
  CHASE = 'CHASE',
  STUNNED = 'STUNNED',
  DEFEATED = 'DEFEATED',
  CRAWL_JUMPSCARE = 'CRAWL_JUMPSCARE',
}

export enum EscapeRoute {
  MAIN_DOOR = 'MAIN_DOOR',
  CAR = 'CAR',
  BOAT = 'BOAT',
  TRUE_ENDING = 'TRUE_ENDING',
}

export type ItemId =
  | 'master_key'
  | 'cogwheel'
  | 'padlock_code'
  | 'car_battery'
  | 'gas_can'
  | 'car_key'
  | 'fuse'
  | 'tunnel_valve'
  | 'hammer'
  | 'screwdriver'
  | 'shotgun_weapon'
  | 'shotgun_ammo'
  | 'pepper_spray'
  | 'bird_seed'
  | 'bloody_letter'
  | 'spirit_urn';

export interface ActiveNoteModal {
  title: string;
  subtitle: string;
  imageUrl?: string;
  bodyText: string;
}

export interface ItemMeta {
  id: ItemId;
  label: string;
  shortTag: string;
  color: string;
  consumableAmmo?: number;
  isWeapon?: boolean;
  isSpray?: boolean;
  isNote?: boolean;
  hint: string;
}

export interface DifficultyConfig {
  mode: GameMode;
  label: string;
  subtitle: string;
  description: string;
  grannySpeed: number;
  grannyPatrolSpeed: number;
  detectRange: number;
  stunDuration: number;
  respawnTimerSec: number;
  startingAmmo: number;
  grannyActive: boolean;
  fogDensity: number;
  spiderScale: number;
}

export interface AABBCollider {
  id?: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  active: boolean;
}

export interface InteractableHint {
  id: string;
  label: string;
  action: string;
  lockedReason?: string;
}

export interface EscapeProgress {
  doorKey: boolean;
  doorCogwheel: boolean;
  doorCode: boolean;
  doorPlanks: boolean;
  carBattery: boolean;
  carGas: boolean;
  carKey: boolean;
  sewerFuse: boolean;
  sewerValve: boolean;
  bossHits: number;
  bossWeakened: boolean;
  spiritUrnCollected: boolean;
  ritualPlaced: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  settings: GameSettings;
  startWithShotgun: boolean;
  hasShotgun: boolean;
  pepperSprayUses: number;
  grannyFreezeSec: number;
  grannyRespawnSec: number;
  grannyIsSpider: boolean;
  freezeIconUrl?: string;
  bloodSplatterUrl?: string;
  activeNote: ActiveNoteModal | null;
  jumpscareType: JumpscareType | null;
  wakeProgress: number;
  day: number;
  maxDays: number;
  ammo: number;
  maxAmmo: number;
  crouching: boolean;
  sprinting: boolean;
  flashlightOn: boolean;
  muted: boolean;
  inventory: ItemId[];
  maxInventory: number;
  selectedSlot: number;
  hint: InteractableHint | null;
  objectiveText: string;
  toastText: string | null;
  grannyDistance: number;
  grannyState: GrannyState;
  bossHits: number;
  bossRequired: number;
  escapeRoute: EscapeRoute | null;
  escapeTimeSec: number;
  isMobileTouch: boolean;
  inUnderground: boolean;
  aimingAtGranny: boolean;
  progress: EscapeProgress;
}
