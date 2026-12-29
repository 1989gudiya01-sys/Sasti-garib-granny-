import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';
import { HorrorAudio, SurfaceType } from '../audio/HorrorAudio';
import {
  BOSS_HITS_REQUIRED,
  DEFAULT_GAME_SETTINGS,
  DIFFICULTY_PRESETS,
  FLOOR_2_Y,
  GRANNY_SPAWN,
  HOUSE_MIN_Z,
  ITEM_METADATA,
  LAIR_MIN_X,
  MAX_DAYS,
  MAX_INVENTORY,
  PLAYER_CROUCH_HEIGHT,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  RANDOM_ROOM_SPAWNS,
  SPAWN_POSITION,
  SPAWN_YAW,
} from '../constants';
import { loadRealAssetLibrary, RealAssetLibrary } from '../graphics/AssetTextures';
import { createProceduralPBRLibrary, PBRTextureLibrary } from '../graphics/ProceduralPBR';
import {
  ActiveNoteModal,
  EscapeProgress,
  EscapeRoute,
  GameMode,
  GamePhase,
  GameSettings,
  GrannyState,
  HudSnapshot,
  InteractableHint,
  ItemId,
  JumpscareType,
} from '../types';
import { HorrorHUD } from '../ui/HorrorHUD';
import { GrannyEntity } from './GrannyEntity';
import { ParticleSystem } from './ParticleSystem';
import { ViewModel } from './ViewModel';
import { buildHorrorWorld, BuiltWorld, WorldInteractable } from './WorldBuilder';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const SETTINGS_STORAGE_KEY = 'granny_v12_settings';
const JUMPSCARE_TYPES: JumpscareType[] = ['eye_lunge', 'teeth_bite', 'spider_pounce', 'bat_swing'];

export class HorrorGame extends xb.Script {
  private pbr?: PBRTextureLibrary;
  private realAssets?: RealAssetLibrary;
  private disposed = false;
  private world?: BuiltWorld;
  private granny?: GrannyEntity;
  private viewModel?: ViewModel;
  private particles?: ParticleSystem;
  private audio = new HorrorAudio();
  private hud?: HorrorHUD;
  private raycaster = new THREE.Raycaster();
  private clock = new THREE.Clock();
  private webglRef: THREE.WebGLRenderer | null = null;
  private hemiLight?: THREE.HemisphereLight;
  private moonLight?: THREE.DirectionalLight;

  private phase: GamePhase = GamePhase.TITLE;
  private mode: GameMode = GameMode.NORMAL;
  private settings: GameSettings = this.loadSettings();
  private startWithShotgun = true;
  private hasShotgun = true;
  private pepperSprayUses = 0;
  private shotgunCooldown = 0;
  private sprayCooldown = 0;
  private sewerPanelUnscrewed = false;
  private wakeProgress = 0;
  private activeJumpscare: JumpscareType | null = null;
  private pendingStartToast = '';
  private activeNote: ActiveNoteModal | null = null;
  private day = 1;
  private ammo = 6;
  private maxAmmo = 16;
  private crouching = false;
  private sprintHeld = false;
  private touchSprint = false;
  private flashlightOn = true;
  private inventory: ItemId[] = [];
  private selectedSlot = 0;
  private escapeRoute: EscapeRoute | null = null;
  private elapsedRun = 0;
  private phaseTimer = 0;
  private screenShake = 0;
  private stepTimer = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private grannyDist = 999;
  private aimingAtGranny = false;
  private currentHint: InteractableHint | null = null;
  private currentTarget: WorldInteractable | null = null;

  private playerPos = new THREE.Vector3(SPAWN_POSITION.x, 0, SPAWN_POSITION.z);
  private playerFloorY = 0;
  private ambientCreakTimer = 14;
  private playerEyeY = PLAYER_EYE_HEIGHT;
  private yaw = SPAWN_YAW;
  private pitch = 0;
  private joyX = 0;
  private joyY = 0;
  private keys = new Set<string>();
  private mouseDragging = false;
  private dragMoved = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private envTex: THREE.Texture | null = null;

  private progress: EscapeProgress = this.createEmptyProgress();
  private boundKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
  private boundKeyUp = (e: KeyboardEvent) => this.handleKeyUp(e);
  private boundMouseDown = (e: MouseEvent) => this.onMouseDown(e);
  private boundMouseMove = (e: MouseEvent) => this.onMouseMove(e);
  private boundMouseUp = () => this.onMouseUp();
  private boundResize = () => this.updateCameraAspectAndFov();
  private boundPointerLockChange = () => {};

  init(): void {
    const renderer = xb.core.renderer;
    const webgl = renderer instanceof THREE.WebGLRenderer ? renderer : null;
    const scene = xb.core.scene;
    const camera = xb.core.camera;

    this.startWithShotgun = this.settings.startWithShotgun;

    // Color & tone mapping tuned for realistic dark survival horror
    this.webglRef = webgl;
    if (webgl) {
      webgl.outputColorSpace = THREE.SRGBColorSpace;
      webgl.toneMapping = THREE.ACESFilmicToneMapping;
      webgl.toneMappingExposure = 1.18;

      // Procedural PMREM studio environment so blued steel, wet blood, puddles & brass gleam realistically
      const pmrem = new THREE.PMREMGenerator(webgl);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = this.envTex;
      scene.environmentIntensity = 0.28;
      pmrem.dispose();
    }

    // Horizon fog matching gloomy night interior/exterior tone
    scene.background = new THREE.Color(0x090b0c);
    scene.fog = new THREE.FogExp2(0x0d1012, DIFFICULTY_PRESETS[this.mode].fogDensity);

    // Balanced cool/warm fill (never pitch-black unreadable walls)
    this.hemiLight = new THREE.HemisphereLight(0x627380, 0x2a1f18, 0.85);
    this.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0x7ca2c4, 0.55);
    this.moonLight.position.set(-18, 22, -26);
    this.add(this.moonLight);

    this.applyEnvironmentSettings();

    // Build Procedural PBR Maps (Sobel normals + roughness + AO)
    this.pbr = createProceduralPBRLibrary(webgl);

    // Build World, Dual-Form Granny, Particles, First-Person Shotgun ViewModel
    this.world = buildHorrorWorld(this.pbr);
    this.add(this.world.group);

    this.granny = new GrannyEntity(this.pbr);
    this.granny.onScuttleStep = (dist) => this.audio.playSpiderScuttle(dist);
    this.granny.onTriggerJumpscare = () => this.triggerJumpscare();
    this.granny.onRespawnNeeded = () => this.respawnGrannyFar();
    this.add(this.granny.root);

    this.particles = new ParticleSystem(this.pbr.dustSprite);
    this.add(this.particles.group);

    this.viewModel = new ViewModel(this.pbr);
    camera.add(this.viewModel.root);
    if (!camera.parent) {
      scene.add(camera);
    }
    this.viewModel.setVisible(false);

    // Hot-load real uploaded scanned PBR textures, portrait paintings, clue notes, and spray puff sprite
    loadRealAssetLibrary(webgl)
      .then((assets) => {
        if (this.disposed) {
          assets.dispose();
          return;
        }
        this.realAssets = assets;
        this.world?.applyRealAssets(assets);
        this.granny?.applyRealTextures(assets.rawFlesh, assets.driftwood, assets.grannyCloth, {
          eyeTex: assets.grannyEyeTex,
          batWood: assets.grannyBatWood,
          dressCloth: assets.grannyDressCloth,
          faceSkin: assets.grannyFaceSkin,
          armSkin: assets.grannyArmSkin,
          legSet: assets.grannyLegSet,
          upperTeeth: assets.upperTeethSet,
          hairTex: assets.grannyHairTex,
          hairNormal: assets.grannyHairNormal,
          bloodTex: assets.bloodSplatterTex,
          bloodNormal: assets.bloodSplatterNormal,
        });
        this.viewModel?.applyRealTextures(
          assets.shotgunBarrel,
          assets.shotgunWood,
          assets.flashlightCookie,
        );
        if (assets.smokePuffSprite) {
          this.particles?.setSmokeSprite(assets.smokePuffSprite);
        }
      })
      .catch(() => {});

    // Check WebXR VR support gracefully
    let vrSupported = false;
    const isMobileTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
      navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
        vrSupported = ok;
      }).catch(() => {});
    }

    // Mount Granny-style Horror HUD & Menus
    this.hud = new HorrorHUD(
      document.body,
      {
        onOpenOptions: () => {
          this.audio.unlock();
          this.setPhase(GamePhase.OPTIONS);
        },
        onBackToMenu: () => {
          this.setPhase(GamePhase.TITLE);
        },
        onContinuePlay: (mode, settings) => {
          this.settings = { ...settings };
          this.startWithShotgun = settings.startWithShotgun;
          this.saveSettings();
          this.applyEnvironmentSettings();
          this.startGame(mode, settings.startWithShotgun);
        },
        onSelectMode: (mode) => {
          this.mode = mode;
          this.applyEnvironmentSettings();
        },
        onUpdateSettings: (partial) => {
          this.settings = { ...this.settings, ...partial };
          if (partial.startWithShotgun !== undefined) {
            this.startWithShotgun = partial.startWithShotgun;
          }
          if (partial.lamp !== undefined) {
            this.flashlightOn = partial.lamp;
            this.viewModel?.setFlashlight(this.flashlightOn);
          }
          this.saveSettings();
          this.applyEnvironmentSettings();
        },
        onResume: () => this.setPhase(GamePhase.PLAYING),
        onPause: () => {
          if (this.phase === GamePhase.PLAYING) {
            document.exitPointerLock?.();
            this.setPhase(GamePhase.PAUSED);
          }
        },
        onRestart: () => this.startGame(this.mode, this.settings.startWithShotgun),
        onMainMenu: () => {
          document.exitPointerLock?.();
          this.activeNote = null;
          this.activeJumpscare = null;
          this.setPhase(GamePhase.TITLE);
        },
        onInteract: () => this.performInteract(),
        onFireShotgun: () => this.fireShotgun(),
        onSprayPepper: () => this.usePepperSpray(),
        onCloseNote: () => this.closeActiveNote(),
        onToggleCrouch: () => {
          this.crouching = !this.crouching;
        },
        onToggleSprint: (active) => {
          this.touchSprint = active;
        },
        onToggleFlashlight: () => {
          this.flashlightOn = !this.flashlightOn;
          this.viewModel?.setFlashlight(this.flashlightOn);
        },
        onToggleMute: () => {
          this.audio.unlock();
          const muted = this.audio.toggleMute();
          this.settings.sfx = !muted;
          this.saveSettings();
        },
        onSelectSlot: (idx) => {
          this.selectedSlot = idx;
        },
        onDropSelected: () => this.dropSelectedItem(),
        onJoystickMove: (x, y) => {
          this.joyX = x;
          this.joyY = y;
        },
        onLookDrag: (dx, dy) => {
          // HorrorHUD.attachLookDrag already applies lookSensitivity and invertY
          this.yaw -= dx * 0.0032;
          this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0032, -1.25, 1.25);
          this.viewModel?.addLookSway(dx, dy);
        },
        onEnterVR: vrSupported
          ? () => {
              this.audio.unlock();
              xb.core.renderer.xr.enabled = true;
            }
          : undefined,
      },
      vrSupported,
    );

    // Input listeners (desktop parity + touch handled in HUD)
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    renderer.domElement?.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mousemove', this.boundMouseMove);
    window.addEventListener('mouseup', this.boundMouseUp);
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundResize);
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    this.updateCameraAspectAndFov();

    // Flag touch indicator if needed
    void isMobileTouch;
    this.clock.start();
  }

  private updateCameraAspectAndFov(): void {
    const cam = xb.core.camera;
    if (!(cam instanceof THREE.PerspectiveCamera)) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    // Widen vertical FOV naturally on portrait mobile so vertical play feels spacious!
    cam.fov = aspect < 0.85 ? 84 : aspect < 1.15 ? 74 : 64;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }

  private createEmptyProgress(): EscapeProgress {
    return {
      doorKey: false,
      doorCogwheel: false,
      doorCode: false,
      doorPlanks: false,
      carBattery: false,
      carGas: false,
      carKey: false,
      sewerFuse: false,
      sewerValve: false,
      bossHits: 0,
      bossWeakened: false,
      spiritUrnCollected: false,
      ritualPlaced: false,
    };
  }

  private loadSettings(): GameSettings {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_GAME_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
      }
    } catch {
      // Ignore storage access errors
    }
    return { ...DEFAULT_GAME_SETTINGS };
  }

  private saveSettings(): void {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota errors
    }
  }

  private applyEnvironmentSettings(): void {
    const scene = xb.core.scene;
    const cfg = DIFFICULTY_PRESETS[this.mode];
    const themeMap: Record<
      GameSettings['theme'],
      { bg: number; fog: number; hemiSky: number; hemiGnd: number; moon: number; densityMult: number; exp: number }
    > = {
      default: { bg: 0x090b0c, fog: 0x0d1012, hemiSky: 0x627380, hemiGnd: 0x2a1f18, moon: 0x7ca2c4, densityMult: 1.0, exp: 1.18 },
      bloody: { bg: 0x160606, fog: 0x200808, hemiSky: 0x8a4242, hemiGnd: 0x331010, moon: 0xb8524a, densityMult: 1.16, exp: 1.08 },
      sewer: { bg: 0x06100d, fog: 0x0a1a14, hemiSky: 0x487366, hemiGnd: 0x16241d, moon: 0x5d9c86, densityMult: 1.2, exp: 1.05 },
      dark_night: { bg: 0x030406, fog: 0x05070a, hemiSky: 0x344152, hemiGnd: 0x121417, moon: 0x466280, densityMult: 1.38, exp: 0.92 },
    };
    const t = themeMap[this.settings.theme] ?? themeMap.default;
    const darkMult = this.settings.darker ? 0.62 : 1.0;

    if (scene) {
      scene.background = new THREE.Color(t.bg);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(t.fog);
        scene.fog.density = cfg.fogDensity * t.densityMult * (this.settings.darker ? 1.28 : 1.0);
      }
    }
    if (this.hemiLight) {
      this.hemiLight.color.setHex(t.hemiSky);
      this.hemiLight.groundColor.setHex(t.hemiGnd);
      this.hemiLight.intensity = 0.85 * darkMult;
    }
    if (this.moonLight) {
      this.moonLight.color.setHex(t.moon);
      this.moonLight.intensity = 0.55 * darkMult;
    }
    if (this.webglRef) {
      this.webglRef.toneMappingExposure = t.exp * (this.settings.darker ? 0.8 : 1.0);
      const maxDpr =
        this.settings.quality === 'low'
          ? 0.85
          : this.settings.quality === 'medium'
            ? 1.15
            : this.settings.quality === 'high'
              ? 1.5
              : 2.0;
      this.webglRef.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    }

    this.audio.setMusicEnabled(this.settings.music);
    this.audio.setMuted(!this.settings.sfx);
  }

  private pickFarGrannySpawn(): { x: number; y: number; z: number } {
    const scored = [...RANDOM_ROOM_SPAWNS].sort((a, b) => {
      const da = Math.hypot(a.x - this.playerPos.x, a.z - this.playerPos.z);
      const db = Math.hypot(b.x - this.playerPos.x, b.z - this.playerPos.z);
      return db - da;
    });
    const top = scored.slice(0, Math.min(3, scored.length));
    return top[Math.floor(Math.random() * top.length)] ?? GRANNY_SPAWN;
  }

  private respawnGrannyFar(): void {
    if (!this.granny) return;
    const cfg = DIFFICULTY_PRESETS[this.mode];
    const pos = this.pickFarGrannySpawn();
    this.granny.reset(pos, cfg.spiderScale, cfg.grannyActive);
    this.audio.playDistantScream();
    this.showToast('She has returned... listen closely.', 3.6);
  }

  private startGame(mode: GameMode, startWithShotgun = this.settings.startWithShotgun): void {
    this.audio.unlock();
    this.mode = mode;
    this.startWithShotgun = startWithShotgun;
    this.settings.startWithShotgun = startWithShotgun;
    this.hasShotgun = startWithShotgun;
    const cfg = DIFFICULTY_PRESETS[mode];
    this.applyEnvironmentSettings();

    this.day = 1;
    this.ammo = startWithShotgun ? cfg.startingAmmo : 2;
    this.pepperSprayUses = 0;
    this.shotgunCooldown = 0;
    this.sprayCooldown = 0;
    this.sewerPanelUnscrewed = false;
    this.activeJumpscare = null;
    this.activeNote = null;
    this.inventory = [];
    this.selectedSlot = 0;
    this.escapeRoute = null;
    this.elapsedRun = 0;
    this.crouching = false;
    this.flashlightOn = this.settings.lamp;
    this.progress = this.createEmptyProgress();

    // Reset pickups, randomize item locations across all rooms, & reset doors
    if (this.world) {
      this.world.randomizeItemPositions(startWithShotgun);
      for (const p of this.world.pickups) {
        if (p.itemId === 'shotgun_weapon') {
          p.collected = startWithShotgun;
          p.mesh.visible = !startWithShotgun;
        } else {
          p.collected = false;
          p.mesh.visible = true;
        }
      }
      for (const it of this.world.interactables) {
        if (it.kind === 'decor_door') {
          it.open = it.id === 'bedroom_door';
        }
      }
      this.world.sewerGateCollider.active = true;
    }

    this.respawnPlayer();
    const spawn = startWithShotgun ? GRANNY_SPAWN : this.pickFarGrannySpawn();
    this.granny?.reset(spawn, cfg.spiderScale, cfg.grannyActive);
    this.viewModel?.setVisible(false);
    this.viewModel?.setFlashlight(this.flashlightOn);
    this.pendingStartToast = startWithShotgun
      ? 'Shotgun ready — Items randomized across all rooms & 2nd floor!'
      : 'Unarmed — Granny prowls the Kitchen. Find the Shotgun & keys!';
    this.wakeProgress = 0;
    this.setPhase(GamePhase.WAKE_UP);
  }

  private respawnPlayer(): void {
    this.playerPos.set(SPAWN_POSITION.x, 0, SPAWN_POSITION.z);
    this.playerFloorY = 0;
    this.yaw = SPAWN_YAW;
    this.pitch = 0;
    this.playerEyeY = PLAYER_EYE_HEIGHT;
    this.crouching = false;
  }

  private setPhase(p: GamePhase): void {
    this.phase = p;
    if (p === GamePhase.PLAYING) {
      this.viewModel?.setVisible(this.hasShotgun);
      this.viewModel?.setFlashlight(this.flashlightOn);
    } else if (p === GamePhase.TITLE || p === GamePhase.OPTIONS || p === GamePhase.WAKE_UP) {
      this.viewModel?.setVisible(false);
    }
  }

  private showToast(msg: string, dur = 3.2): void {
    this.toastText = msg;
    this.toastTimer = dur;
  }

  private triggerJumpscare(): void {
    if (this.phase !== GamePhase.PLAYING || !this.granny) return;
    const kind = JUMPSCARE_TYPES[Math.floor(Math.random() * JUMPSCARE_TYPES.length)];
    this.activeJumpscare = kind;
    this.phase = GamePhase.JUMPSCARE;
    this.phaseTimer = 1.45;
    this.screenShake = kind === 'bat_swing' ? 0.34 : 0.25;
    this.hud?.flashDamage(0.95);
    if (kind === 'bat_swing') {
      this.audio.playBatSwing();
    } else {
      this.audio.playJumpscare();
    }
    if (this.settings.vibration && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([120, 60, 220]);
      } catch {
        // Ignore unsupported vibration
      }
    }
    this.granny.positionForJumpscare(xb.core.camera, kind);
    this.viewModel?.setVisible(false);
    document.exitPointerLock?.();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.phase === GamePhase.TITLE) {
      if (e.code === 'Enter' || e.code === 'Space') {
        this.audio.unlock();
        this.setPhase(GamePhase.OPTIONS);
      }
      return;
    }

    if (this.phase === GamePhase.OPTIONS) {
      if (e.code === 'Escape') this.setPhase(GamePhase.TITLE);
      else if (e.code === 'Enter') this.startGame(this.mode, this.settings.startWithShotgun);
      return;
    }

    if (this.phase === GamePhase.WAKE_UP) return;

    if (this.activeNote) {
      if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.closeActiveNote();
      }
      return;
    }

    if (e.code === 'Escape') {
      if (this.phase === GamePhase.PLAYING) this.setPhase(GamePhase.PAUSED);
      else if (this.phase === GamePhase.PAUSED) this.setPhase(GamePhase.PLAYING);
      return;
    }

    this.keys.add(e.code);

    if (this.phase !== GamePhase.PLAYING) return;
    if (e.code === 'KeyE') this.performInteract();
    if (e.code === 'Space') {
      e.preventDefault();
      this.fireShotgun();
    }
    if (e.code === 'KeyR' || e.code === 'KeyB') this.usePepperSpray();
    if (e.code === 'KeyF') {
      this.flashlightOn = !this.flashlightOn;
      this.viewModel?.setFlashlight(this.flashlightOn);
    }
    if (e.code === 'KeyC') this.crouching = !this.crouching;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.sprintHeld = true;
    if (e.code === 'KeyG' || e.code === 'KeyQ') this.dropSelectedItem();
    if (e.code === 'Digit1') this.selectedSlot = 0;
    if (e.code === 'Digit2') this.selectedSlot = 1;
    if (e.code === 'Digit3') this.selectedSlot = 2;
    if (e.code === 'Digit4') this.selectedSlot = 3;
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.sprintHeld = false;
  }

  private onMouseDown(e: MouseEvent): void {
    if (this.phase !== GamePhase.PLAYING || this.activeNote) return;
    this.audio.unlock();
    if (e.button === 0) {
      this.mouseDragging = true;
      this.dragMoved = false;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.phase !== GamePhase.PLAYING || this.activeNote) return;
    const sens = this.settings.lookSensitivity;
    const ySign = this.settings.invertY ? -1 : 1;
    if (document.pointerLockElement) {
      const dx = e.movementX * sens;
      const dy = e.movementY * sens * ySign;
      this.yaw -= dx * 0.0024;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0024, -1.25, 1.25);
      this.viewModel?.addLookSway(dx, dy);
    } else if (this.mouseDragging) {
      const dx = (e.clientX - this.lastMouseX) * sens;
      const dy = (e.clientY - this.lastMouseY) * sens * ySign;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (Math.hypot(dx, dy) > 2) this.dragMoved = true;
      this.yaw -= dx * 0.0038;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0038, -1.25, 1.25);
      this.viewModel?.addLookSway(dx, dy);
    }
  }

  private onMouseUp(): void {
    if (this.phase === GamePhase.PLAYING && !this.activeNote && this.mouseDragging && !this.dragMoved) {
      // Quick click interacts if looking right at a close item/door, otherwise fires shotgun
      if (this.currentTarget && this.currentTarget.kind === 'pickup') {
        this.performInteract();
      } else {
        this.fireShotgun();
      }
    }
    this.mouseDragging = false;
  }

  private closeActiveNote(): void {
    if (!this.activeNote) return;
    this.activeNote = null;
    this.audio.playPaperRustle();
  }

  private usePepperSpray(): void {
    if (this.phase !== GamePhase.PLAYING || this.activeNote) return;
    this.audio.unlock();
    if (this.sprayCooldown > 0) return;
    if (this.pepperSprayUses <= 0) {
      this.audio.playEmptyClick();
      this.showToast('No Pepper Spray! Find the yellow canister in the house.', 2.6);
      return;
    }

    this.pepperSprayUses--;
    this.sprayCooldown = 0.7;
    this.audio.playPepperSpray();

    const cam = xb.core.camera;
    _rayOrigin.setFromMatrixPosition(cam.matrixWorld);
    _rayDir.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
    const sprayOrigin = _rayOrigin.clone().addScaledVector(_rayDir, 0.55);
    sprayOrigin.y -= 0.12;
    this.particles?.spawnSprayCloud(sprayOrigin, _rayDir, 24);

    if (this.granny && this.granny.root.visible) {
      const toGranny = this.granny.root.position.clone();
      toGranny.y += 1.05;
      toGranny.sub(_rayOrigin);
      const dist = toGranny.length();
      if (dist < 6.8) {
        toGranny.normalize();
        const dot = toGranny.dot(_rayDir);
        if (dot > 0.35) {
          this.granny.onPepperSprayHit(5.0);
          this.showToast('Granny blinded & frozen for 5s!', 3.2);
          return;
        }
      }
    }
    this.showToast(`Pepper Spray released (${this.pepperSprayUses} left)`, 2.0);
  }

  private fireShotgun(): void {
    if (this.phase !== GamePhase.PLAYING || this.activeNote) return;
    if (this.shotgunCooldown > 0) return;
    this.audio.unlock();
    if (!this.hasShotgun) {
      this.audio.playEmptyClick();
      this.showToast('No shotgun yet! Find it on the East Garage workbench.', 2.6);
      return;
    }
    if (this.ammo <= 0) {
      this.audio.playEmptyClick();
      this.showToast('Out of shells! Search the Bedroom, Garage, or Lair.', 2.2);
      return;
    }

    this.ammo--;
    this.shotgunCooldown = 0.65;
    this.audio.playShotgun();
    this.viewModel?.triggerFire();
    this.screenShake = Math.max(this.screenShake, 0.09);

    // Noise attracts Granny!
    this.granny?.alertToNoise(this.playerPos);

    // Check raycast hit against Mutated Spider Granny
    if (this.granny && this.granny.root.visible) {
      const cam = xb.core.camera;
      _rayOrigin.setFromMatrixPosition(cam.matrixWorld);
      _rayDir.set(0, 0, -1).applyQuaternion(cam.quaternion);
      this.raycaster.set(_rayOrigin, _rayDir);
      this.raycaster.far = 22;
      const hits = this.raycaster.intersectObject(this.granny.hitCollider, false);
      if (hits.length > 0) {
        const hitPt = hits[0].point;
        this.particles?.spawnBloodBurst(hitPt, 28);
        this.particles?.spawnSparks(hitPt, 12);
        this.audio.playGrannyHit();
        this.progress.bossHits++;
        const defeated = this.progress.bossHits >= BOSS_HITS_REQUIRED;
        const respawnDelay = DIFFICULTY_PRESETS[this.mode].respawnTimerSec;
        if (defeated && !this.progress.bossWeakened) {
          this.progress.bossWeakened = true;
          this.audio.playSpiritChime();
          this.showToast(
            `Granny knocked out! Returns in ${respawnDelay}s — grab the Spirit Urn!`,
            4.5,
          );
        } else if (defeated) {
          this.showToast(`Granny knocked out! She returns in ${respawnDelay}s!`, 3.6);
        } else {
          this.showToast(
            `Granny stunned! (${Math.min(this.progress.bossHits, BOSS_HITS_REQUIRED)}/${BOSS_HITS_REQUIRED} hits to break Urn seal)`,
            3.0,
          );
        }
        this.granny.onShotgunHit(DIFFICULTY_PRESETS[this.mode].stunDuration, defeated, respawnDelay);
      }
    }
  }

  private performInteract(): void {
    if (this.phase !== GamePhase.PLAYING || !this.currentTarget || !this.world) return;
    this.audio.unlock();
    const t = this.currentTarget;

    if (t.kind === 'pickup' && t.pickup && !t.pickup.collected) {
      this.viewModel?.triggerHandOpen();
      this.audio.playHandReach();
      const id = t.pickup.itemId;
      const meta = ITEM_METADATA[id];
      if (meta.isWeapon) {
        this.hasShotgun = true;
        this.ammo = Math.max(this.ammo, DIFFICULTY_PRESETS[this.mode].startingAmmo);
        this.viewModel?.setVisible(true);
        t.pickup.collected = true;
        t.pickup.mesh.visible = false;
        this.audio.playUnlock();
        this.showToast('Picked up Pump Shotgun! Press Space/Click/FIRE to stun Granny!', 3.6);
        return;
      }
      if (meta.isSpray) {
        this.pepperSprayUses += 3;
        t.pickup.collected = true;
        t.pickup.mesh.visible = false;
        this.audio.playPickup();
        this.showToast('Picked up Pepper Spray (+3 blasts)! Press R or SPRAY to blind Granny!', 3.6);
        return;
      }
      if (id === 'bloody_letter') {
        t.pickup.collected = true;
        t.pickup.mesh.visible = false;
        this.audio.playPaperRustle();
        document.exitPointerLock?.();
        this.activeNote = {
          subtitle: 'FOUND IN THE BEDROOM',
          title: 'BLOOD-STAINED LETTER',
          imageUrl: this.realAssets?.bloodyLetterUrl,
          bodyText:
            '"This is my fifth day in this house. She chases me wherever I go. I\'m quite injured and my body hurts. The only thing I remember before I woke up in this house is that I was driving when my car suddenly broke down. I went out to see what the problem was when someone suddenly hit me in the head. I have managed to open a pair of locks on the front door but that\'s all. Why does she do this? I hope no one will experience the same thing as I do. If I do not survive this and if someone finds this message, I have noticed that she sometimes hides things inside fruits."',
        };
        return;
      }
      if (meta.consumableAmmo) {
        this.ammo = Math.min(this.maxAmmo, this.ammo + meta.consumableAmmo);
        t.pickup.collected = true;
        t.pickup.mesh.visible = false;
        this.audio.playPickup();
        this.showToast(`Picked up ${meta.label} (+${meta.consumableAmmo})`);
        return;
      }
      if (this.inventory.length >= MAX_INVENTORY) {
        this.showToast('Inventory full! Drop an item (G) or use one first.', 2.5);
        return;
      }
      this.inventory.push(id);
      this.selectedSlot = this.inventory.length - 1;
      t.pickup.collected = true;
      t.pickup.mesh.visible = false;
      if (id === 'padlock_code') {
        this.audio.playPaperRustle();
        document.exitPointerLock?.();
        this.activeNote = {
          subtitle: 'MAIN DOOR CLUE',
          title: 'HANDWRITTEN CODE NOTE',
          imageUrl: this.realAssets?.codeNoteUrl,
          bodyText: 'Keypad Code: 4 - 8 - 1 - 9\nTake this note to the Main Exit Door keypad to unlock one of its four seals.',
        };
      } else {
        this.audio.playPickup();
        this.showToast(`Picked up ${meta.label} — ${meta.hint}`, 3.5);
      }
      return;
    }

    if (t.kind === 'decor_door') {
      const wasOpen = !!t.open;
      t.open = !wasOpen;
      this.viewModel?.triggerHandOpen();
      this.audio.playHandReach();
      if (wasOpen) {
        this.audio.playDoorClose();
      } else {
        this.audio.playDoorCreak();
      }
      return;
    }

    if (t.kind === 'main_door') {
      if (this.tryUseItem('hammer', () => { this.progress.doorPlanks = true; }, 'Planks pried off!')) return;
      if (this.tryUseItem('master_key', () => { this.progress.doorKey = true; }, 'Master Lock unlocked!')) return;
      if (this.tryUseItem('cogwheel', () => { this.progress.doorCogwheel = true; }, 'Cogwheel engaged!')) return;
      if (this.tryUseItem('padlock_code', () => { this.progress.doorCode = true; }, 'Keypad code accepted!')) return;

      if (
        this.progress.doorPlanks &&
        this.progress.doorKey &&
        this.progress.doorCogwheel &&
        this.progress.doorCode
      ) {
        this.winGame(EscapeRoute.MAIN_DOOR);
      } else {
        this.showToast(this.getMainDoorMissingText(), 3.0);
      }
      return;
    }

    if (t.kind === 'car') {
      if (this.tryUseItem('car_battery', () => { this.progress.carBattery = true; }, 'Car Battery installed!')) return;
      if (this.tryUseItem('gas_can', () => { this.progress.carGas = true; }, 'Gas tank filled!')) return;
      if (this.progress.carBattery && this.progress.carGas && this.hasItem('car_key')) {
        this.winGame(EscapeRoute.CAR);
      } else {
        const miss: string[] = [];
        if (!this.progress.carBattery) miss.push('Car Battery');
        if (!this.progress.carGas) miss.push('Gas Can');
        if (!this.hasItem('car_key')) miss.push('Car Key');
        this.showToast(`Car needs: ${miss.join(', ')}`, 3.0);
      }
      return;
    }

    if (t.kind === 'sewer_gate') {
      if (this.settings.extraLocks && !this.sewerPanelUnscrewed) {
        if (this.tryUseItem('screwdriver', () => { this.sewerPanelUnscrewed = true; }, 'Extra lock panel unscrewed!')) {
          return;
        }
        this.showToast('Extra lock active: Use the Screwdriver first to open the Fuse Box!', 3.2);
        return;
      }
      if (this.tryUseItem('fuse', () => { this.progress.sewerFuse = true; }, 'High-Volt Fuse installed!')) {
        this.particles?.spawnSparks(new THREE.Vector3(2.1, 1.4, -7.8), 16);
        return;
      }
      if (this.tryUseItem('tunnel_valve', () => { this.progress.sewerValve = true; }, 'Tunnel Valve turned!')) return;
      if (this.progress.sewerFuse && this.progress.sewerValve) {
        this.world.sewerGateCollider.active = false;
        this.audio.playDoorCreak();
        this.showToast('Sewer Tunnel Gate opened — enter the Underground Lair!');
      } else {
        const miss: string[] = [];
        if (this.settings.extraLocks && !this.sewerPanelUnscrewed) miss.push('Screwdriver');
        if (!this.progress.sewerFuse) miss.push('High-Volt Fuse');
        if (!this.progress.sewerValve) miss.push('Tunnel Valve');
        this.showToast(`Sewer Gate needs: ${miss.join(', ')}`, 3.0);
      }
      return;
    }

    if (t.kind === 'spirit_urn') {
      if (!this.progress.bossWeakened) {
        this.showToast(
          `Sealed! Hit Mutated Granny with your Shotgun (${this.progress.bossHits}/${BOSS_HITS_REQUIRED}) to break the seal.`,
          3.4,
        );
        return;
      }
      if (!this.progress.spiritUrnCollected) {
        this.progress.spiritUrnCollected = true;
        this.audio.playSpiritChime();
        this.showToast("Granny's Spirit Urn claimed! Escape via the River Boat for the True Ending!", 4.5);
      }
      return;
    }

    if (t.kind === 'boat') {
      if (this.progress.spiritUrnCollected) {
        this.winGame(EscapeRoute.TRUE_ENDING);
      } else {
        this.winGame(EscapeRoute.BOAT);
      }
    }
  }

  private hasItem(id: ItemId): boolean {
    return this.inventory.includes(id);
  }

  private tryUseItem(id: ItemId, apply: () => void, successMsg: string): boolean {
    const idx = this.inventory.indexOf(id);
    if (idx === -1) return false;
    apply();
    this.inventory.splice(idx, 1);
    this.selectedSlot = Math.max(0, Math.min(this.selectedSlot, this.inventory.length - 1));
    this.audio.playUnlock();
    this.showToast(successMsg, 3.0);
    // Check sewer auto-unlock
    if (this.world && this.progress.sewerFuse && this.progress.sewerValve) {
      this.world.sewerGateCollider.active = false;
      this.audio.playDoorCreak();
    }
    return true;
  }

  private dropSelectedItem(): void {
    if (this.inventory.length === 0 || !this.world) return;
    const idx = Math.min(this.selectedSlot, this.inventory.length - 1);
    const id = this.inventory.splice(idx, 1)[0];
    this.selectedSlot = Math.max(0, this.selectedSlot - 1);
    const p = this.world.pickups.find((x) => x.itemId === id && x.collected);
    if (p) {
      const fwd = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      p.mesh.position.set(
        this.playerPos.x + fwd.x * 0.9,
        this.playerFloorY + 0.35,
        this.playerPos.z + fwd.z * 0.9,
      );
      p.baseY = this.playerFloorY + 0.35;
      p.collected = false;
      p.mesh.visible = true;
      this.audio.playItemDrop();
      this.granny?.alertToNoise(p.mesh.position);
      if (id === 'bird_seed') {
        this.showToast('Bird seed scattered! Granny heard the distraction.', 3.0);
      } else {
        this.showToast(`Dropped ${ITEM_METADATA[id].label}`);
      }
    }
  }

  private winGame(route: EscapeRoute): void {
    this.escapeRoute = route;
    this.audio.playSpiritChime();
    document.exitPointerLock?.();
    this.setPhase(GamePhase.ESCAPED);
  }

  private getMainDoorMissingText(): string {
    const miss: string[] = [];
    if (!this.progress.doorPlanks) miss.push('Hammer');
    if (!this.progress.doorKey) miss.push('Master Key');
    if (!this.progress.doorCogwheel) miss.push('Cogwheel');
    if (!this.progress.doorCode) miss.push('Padlock Code');
    return `Main Door needs: ${miss.join(', ')}`;
  }

  private getObjectiveText(): string {
    if (this.progress.spiritUrnCollected) {
      return "Rescue Granny's Spirit at the West River Boat (True Ending)";
    }
    if (this.progress.bossWeakened) {
      return "Claim Granny's Spirit Urn at the Underground Ritual Altar";
    }
    if (this.playerPos.z < -23.5) {
      return `Underground Lair — Stun Mutated Granny (${this.progress.bossHits}/${BOSS_HITS_REQUIRED}) to unseal the Urn`;
    }
    if (this.progress.sewerFuse && this.progress.sewerValve) {
      return 'Sewer Gate open — head North to the Underground Lair';
    }
    return 'Escape via Main Door, Garage Car, or unlock the Sewer Tunnel Gate';
  }

  private resolveCollisions(nx: number, nz: number, floorY = this.playerFloorY): { x: number; z: number } {
    let x = nx;
    let z = nz;
    if (!this.world) return { x, z };
    for (const c of this.world.colliders) {
      if (!c.active) continue;
      // Vertically filter colliders so Ground Floor & 2nd Floor never block each other!
      if (c.minY > floorY + this.playerEyeY + 0.1 || c.maxY < floorY + 0.15) continue;
      const closestX = Math.max(c.minX, Math.min(x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = PLAYER_RADIUS - dist;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        } else {
          const dLeft = Math.abs(x - c.minX);
          const dRight = Math.abs(c.maxX - x);
          const dTop = Math.abs(z - c.minZ);
          const dBot = Math.abs(c.maxZ - z);
          const minD = Math.min(dLeft, dRight, dTop, dBot);
          if (minD === dLeft) x = c.minX - PLAYER_RADIUS;
          else if (minD === dRight) x = c.maxX + PLAYER_RADIUS;
          else if (minD === dTop) z = c.minZ - PLAYER_RADIUS;
          else z = c.maxZ + PLAYER_RADIUS;
        }
      }
    }
    return { x, z };
  }

  private updateRaycastTarget(): void {
    this.currentTarget = null;
    this.currentHint = null;
    this.aimingAtGranny = false;
    if (!this.world) return;

    const cam = xb.core.camera;
    _rayOrigin.setFromMatrixPosition(cam.matrixWorld);
    _rayDir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this.raycaster.set(_rayOrigin, _rayDir);

    // Check Granny aim highlight (long range for shotgun)
    if (this.granny && this.granny.root.visible) {
      this.raycaster.far = 20;
      const gHits = this.raycaster.intersectObject(this.granny.hitCollider, false);
      this.aimingAtGranny = gHits.length > 0;
    }

    // Check interactive props/pickups (short reach)
    this.raycaster.far = 3.2;
    const hits = this.raycaster.intersectObjects(this.world.raycastTargets, false);
    for (const h of hits) {
      const id = h.object.userData?.interactableId as string | undefined;
      if (!id) continue;
      const it = this.world.interactables.find((x) => x.id === id);
      if (!it) continue;
      if (it.kind === 'pickup' && it.pickup?.collected) continue;
      if (it.kind === 'spirit_urn' && this.progress.spiritUrnCollected) continue;
      this.currentTarget = it;

      if (it.kind === 'pickup' && it.pickup) {
        this.currentHint = {
          id,
          label: ITEM_METADATA[it.pickup.itemId].label,
          action: 'PICK UP',
        };
      } else if (it.kind === 'main_door') {
        const done =
          this.progress.doorPlanks &&
          this.progress.doorKey &&
          this.progress.doorCogwheel &&
          this.progress.doorCode;
        this.currentHint = {
          id,
          label: 'Main Exit Door',
          action: done ? 'ESCAPE' : 'USE ITEM',
          lockedReason: done ? undefined : this.getMainDoorMissingText(),
        };
      } else if (it.kind === 'car') {
        const ready = this.progress.carBattery && this.progress.carGas && this.hasItem('car_key');
        this.currentHint = {
          id,
          label: 'Vintage Escape Car',
          action: ready ? 'ESCAPE' : 'INSTALL PART',
        };
      } else if (it.kind === 'sewer_gate') {
        const needsScrewdriver = this.settings.extraLocks && !this.sewerPanelUnscrewed;
        const open = this.progress.sewerFuse && this.progress.sewerValve;
        this.currentHint = {
          id,
          label: 'Sewer Tunnel Gate',
          action: open ? 'OPEN GATE' : needsScrewdriver ? 'UNSCREW PANEL' : 'USE FUSE / VALVE',
          lockedReason: needsScrewdriver ? 'Extra Lock: Needs Screwdriver' : undefined,
        };
      } else if (it.kind === 'spirit_urn') {
        this.currentHint = {
          id,
          label: "Granny's Spirit Urn",
          action: this.progress.bossWeakened ? 'CLAIM SPIRIT' : 'SEALED',
          lockedReason: this.progress.bossWeakened
            ? undefined
            : `Stun Granny (${this.progress.bossHits}/${BOSS_HITS_REQUIRED}) to break seal`,
        };
      } else if (it.kind === 'boat') {
        this.currentHint = {
          id,
          label: this.progress.spiritUrnCollected ? 'Escape Boat (True Ending)' : 'Escape Boat',
          action: 'ESCAPE',
        };
      } else {
        this.currentHint = { id, label: it.baseLabel, action: it.open ? 'CLOSE' : 'OPEN' };
      }
      break;
    }
  }

  update(): void {
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const cam = xb.core.camera;

    // Update ambient world & particles in every phase so Title Screen is alive!
    this.world?.update(elapsed, dt, this.progress);
    this.particles?.update(dt, elapsed);

    if (this.phase === GamePhase.TITLE || this.phase === GamePhase.OPTIONS) {
      // Exact Granny-style hallway framing: upright animated Granny standing dead-center
      const swayX = Math.sin(elapsed * 0.25) * 0.08;
      const swayY = Math.sin(elapsed * 0.38) * 0.03;
      cam.position.set(0.35 + swayX, 1.55 + swayY, 6.2);
      cam.lookAt(-0.15, 1.15, 2.8);
      this.granny?.updateMenuIdle(dt, elapsed);
      this.hud?.update(this.buildSnapshot());
      return;
    }

    if (this.phase === GamePhase.WAKE_UP) {
      this.wakeProgress = Math.min(1, this.wakeProgress + dt / 2.25);
      const t = this.wakeProgress;
      const ease = t * t * (3 - 2 * t);
      // Camera lies on bedroom bed (-14.8, 1.04, 10.6), lifts eyes up, turns to doorway, stands at SPAWN_POSITION
      const cx = THREE.MathUtils.lerp(-14.8, SPAWN_POSITION.x, ease);
      const cy = THREE.MathUtils.lerp(1.04, PLAYER_EYE_HEIGHT, ease);
      const cz = THREE.MathUtils.lerp(10.6, SPAWN_POSITION.z, ease);
      const startPitch = 0.55;
      const cPitch = THREE.MathUtils.lerp(startPitch, 0, Math.min(1, ease * 1.15));
      const cYaw = THREE.MathUtils.lerp(-0.9, SPAWN_YAW, ease);
      const roll = Math.sin(ease * Math.PI) * 0.08;
      cam.position.set(cx, cy, cz);
      _euler.set(cPitch, cYaw, roll, 'YXZ');
      cam.quaternion.setFromEuler(_euler);
      if (this.wakeProgress >= 1) {
        this.setPhase(GamePhase.PLAYING);
        if (this.pendingStartToast) {
          this.showToast(this.pendingStartToast, 4.2);
          this.pendingStartToast = '';
        }
      }
      this.hud?.update(this.buildSnapshot());
      return;
    }

    if (this.phase === GamePhase.JUMPSCARE) {
      this.phaseTimer -= dt;
      this.screenShake = Math.max(0.06, this.screenShake * 0.96);
      this.granny?.update(
        dt,
        elapsed,
        cam.position,
        false,
        DIFFICULTY_PRESETS[this.mode],
        this.world?.colliders ?? [],
      );
      cam.position.set(
        this.playerPos.x + (Math.random() - 0.5) * this.screenShake,
        this.playerEyeY + (Math.random() - 0.5) * this.screenShake,
        this.playerPos.z + (Math.random() - 0.5) * this.screenShake,
      );
      if (this.phaseTimer <= 0) {
        this.activeJumpscare = null;
        if (this.day >= MAX_DAYS) {
          this.setPhase(GamePhase.GAME_OVER);
        } else {
          this.day++;
          this.phase = GamePhase.DAY_TRANSITION;
          this.phaseTimer = 2.0;
        }
      }
      this.hud?.update(this.buildSnapshot());
      return;
    }

    if (this.phase === GamePhase.DAY_TRANSITION) {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.respawnPlayer();
        const cfg = DIFFICULTY_PRESETS[this.mode];
        const spawn = this.startWithShotgun ? GRANNY_SPAWN : this.pickFarGrannySpawn();
        this.granny?.reset(spawn, cfg.spiderScale, cfg.grannyActive);
        this.pendingStartToast =
          this.day === MAX_DAYS
            ? 'FINAL DAY — Escape before Granny catches you!'
            : `Day ${this.day} — You woke up in the bedroom.`;
        this.wakeProgress = 0;
        this.setPhase(GamePhase.WAKE_UP);
      }
      this.hud?.update(this.buildSnapshot());
      return;
    }

    if (this.phase !== GamePhase.PLAYING) {
      this.hud?.update(this.buildSnapshot());
      return;
    }

    this.shotgunCooldown = Math.max(0, this.shotgunCooldown - dt);
    this.sprayCooldown = Math.max(0, this.sprayCooldown - dt);

    if (this.activeNote) {
      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) this.toastText = null;
      }
      this.hud?.update(this.buildSnapshot());
      return;
    }

    this.elapsedRun += dt;

    // Movement input combining keyboard WASD + mobile virtual joystick
    let moveFwd = -this.joyY;
    let moveStrafe = this.joyX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveStrafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveStrafe -= 1;

    const mag = Math.hypot(moveFwd, moveStrafe);
    const moving = mag > 0.08;
    const sprinting = moving && !this.crouching && (this.sprintHeld || this.touchSprint);
    const speed = this.crouching ? 1.85 : sprinting ? 4.85 : 3.25;

    if (moving) {
      moveFwd /= Math.max(1, mag);
      moveStrafe /= Math.max(1, mag);
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      _move.set(0, 0, 0).addScaledVector(_forward, moveFwd).addScaledVector(_right, moveStrafe);
      const next = this.resolveCollisions(
        this.playerPos.x + _move.x * speed * dt,
        this.playerPos.z + _move.z * speed * dt,
        this.playerFloorY,
      );
      this.playerPos.x = next.x;
      this.playerPos.z = next.z;

      // Update floor elevation smoothly across Ground Floor, Staircase Ramp & 2nd Floor Balcony
      const targetFloor =
        this.world?.getFloorHeightAt(this.playerPos.x, this.playerPos.z, this.playerFloorY) ?? 0;
      this.playerFloorY = THREE.MathUtils.damp(this.playerFloorY, targetFloor, 14, dt);

      // Realistic surface-aware footsteps (with loud creaking staircase boards!)
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = this.crouching ? 0.62 : sprinting ? 0.31 : 0.46;
        const onStairs = this.playerFloorY > 0.14 && this.playerFloorY < FLOOR_2_Y - 0.14;
        if (onStairs) {
          this.audio.playStairStep(sprinting);
        } else {
          const surface: SurfaceType =
            this.playerPos.x < LAIR_MIN_X
              ? 'dock'
              : this.playerPos.z < HOUSE_MIN_Z
                ? 'concrete'
                : 'wood';
          this.audio.playFootstep(surface, sprinting, this.crouching);
        }
        if (sprinting) this.granny?.alertToNoise(this.playerPos);
      }
    } else {
      const targetFloor =
        this.world?.getFloorHeightAt(this.playerPos.x, this.playerPos.z, this.playerFloorY) ?? 0;
      this.playerFloorY = THREE.MathUtils.damp(this.playerFloorY, targetFloor, 14, dt);
    }

    // Smooth crouch height & screen shake
    const targetEye = this.crouching ? PLAYER_CROUCH_HEIGHT : PLAYER_EYE_HEIGHT;
    this.playerEyeY = THREE.MathUtils.damp(this.playerEyeY, targetEye, 10, dt);
    this.screenShake = Math.max(0, this.screenShake - dt * 0.42);
    const headBob = moving ? Math.sin(elapsed * (sprinting ? 13 : 8)) * 0.032 : 0;

    cam.position.set(
      this.playerPos.x + (Math.random() - 0.5) * this.screenShake,
      this.playerFloorY + this.playerEyeY + headBob + (Math.random() - 0.5) * this.screenShake,
      this.playerPos.z + (Math.random() - 0.5) * this.screenShake,
    );
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    cam.quaternion.setFromEuler(_euler);

    // Periodic eerie house creaking SFX
    this.ambientCreakTimer -= dt;
    if (this.ambientCreakTimer <= 0) {
      this.ambientCreakTimer = 11 + Math.random() * 12;
      this.audio.playAmbientHouseCreak();
    }

    // Toast fade
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    // Update Granny AI with strict wall colliders & interior bounds
    const cfg = DIFFICULTY_PRESETS[this.mode];
    if (this.granny) {
      this.grannyDist = this.granny.update(
        dt,
        elapsed,
        this.playerPos,
        this.crouching,
        cfg,
        this.world?.colliders ?? [],
      );
      // Granny automatically reaches out & opens closed room doors with creak SFX!
      if (this.world && this.granny.root.visible && this.granny.state !== GrannyState.DEFEATED && this.granny.state !== GrannyState.STUNNED) {
        const gx = this.granny.root.position.x;
        const gy = this.granny.root.position.y;
        const gz = this.granny.root.position.z;
        for (const it of this.world.interactables) {
          if (it.kind !== 'decor_door' || it.open || !it.hinge) continue;
          if (Math.abs((it.floorY ?? 0) - gy) > 1.2) continue;
          const d = Math.hypot(it.hinge.position.x - gx, it.hinge.position.z - gz);
          if (d < 2.35) {
            it.open = true;
            this.granny.triggerDoorOpen();
            this.audio.playDoorCreak();
          }
        }
      }
    }
    this.audio.updateAtmosphere(dt, this.grannyDist, cfg.grannyActive, this.playerPos.z < HOUSE_MIN_Z);

    // Update viewmodel weapon & flashlight
    this.viewModel?.update(dt, elapsed, moving, sprinting, this.crouching, this.grannyDist);

    // Raycast for interactive target + Granny aim highlight
    this.updateRaycastTarget();

    // Sync HUD
    this.hud?.update(this.buildSnapshot());
  }

  private buildSnapshot(): HudSnapshot {
    return {
      phase: this.phase,
      mode: this.mode,
      settings: { ...this.settings },
      startWithShotgun: this.startWithShotgun,
      hasShotgun: this.hasShotgun,
      pepperSprayUses: this.pepperSprayUses,
      grannyFreezeSec: this.granny?.freezeTimer ?? 0,
      grannyRespawnSec: this.granny?.respawnTimer ?? 0,
      grannyIsSpider: this.granny?.isSpiderForm ?? false,
      freezeIconUrl: this.realAssets?.freezeIconUrl,
      bloodSplatterUrl: this.realAssets?.bloodSplatterUrl,
      activeNote: this.activeNote,
      jumpscareType: this.activeJumpscare,
      wakeProgress: this.wakeProgress,
      day: this.day,
      maxDays: MAX_DAYS,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
      crouching: this.crouching,
      sprinting: this.sprintHeld || this.touchSprint,
      flashlightOn: this.flashlightOn,
      muted: this.audio.isMuted(),
      inventory: this.inventory,
      maxInventory: MAX_INVENTORY,
      selectedSlot: this.selectedSlot,
      hint: this.currentHint,
      objectiveText: this.getObjectiveText(),
      toastText: this.toastText,
      grannyDistance: this.grannyDist,
      grannyState: this.granny?.state ?? GrannyState.PATROL,
      bossHits: this.progress.bossHits,
      bossRequired: BOSS_HITS_REQUIRED,
      escapeRoute: this.escapeRoute,
      escapeTimeSec: this.elapsedRun,
      isMobileTouch: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
      inUnderground: this.playerPos.z < -23.5,
      aimingAtGranny: this.aimingAtGranny,
      progress: this.progress,
    };
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    xb.core.renderer.domElement?.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mousemove', this.boundMouseMove);
    window.removeEventListener('mouseup', this.boundMouseUp);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundResize);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    this.audio.dispose();
    this.hud?.dispose();
    this.world?.dispose();
    this.granny?.dispose();
    if (this.viewModel) {
      xb.core.camera.remove(this.viewModel.root);
      this.viewModel.dispose();
    }
    this.particles?.dispose();
    this.realAssets?.dispose();
    this.pbr?.dispose();
    this.envTex?.dispose();
  }
}
