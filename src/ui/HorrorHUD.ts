import { DEFAULT_GAME_SETTINGS, DIFFICULTY_PRESETS, ITEM_METADATA } from '../constants';
import {
  EscapeRoute,
  GameMode,
  GamePhase,
  GameSettings,
  GameTheme,
  HudSnapshot,
  JoystickMode,
  JoystickPosition,
  JoystickSize,
  QualityLevel,
} from '../types';
import {
  canPromptInstall,
  getShareableUrl,
  isInstalled,
  isIOS,
  isOnline,
  promptInstall,
  subscribePWA,
} from '../pwa';

export interface HUDCallbacks {
  onOpenOptions: () => void;
  onBackToMenu: () => void;
  onContinuePlay: (mode: GameMode, settings: GameSettings) => void;
  onSelectMode: (mode: GameMode) => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onResume: () => void;
  onPause: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onInteract: () => void;
  onFireShotgun: () => void;
  onSprayPepper: () => void;
  onCloseNote: () => void;
  onToggleCrouch: () => void;
  onToggleSprint: (active: boolean) => void;
  onToggleFlashlight: () => void;
  onToggleMute: () => void;
  onSelectSlot: (idx: number) => void;
  onDropSelected: () => void;
  onJoystickMove: (x: number, y: number) => void;
  onLookDrag: (dx: number, dy: number) => void;
  onEnterVR?: () => void;
}

const MODE_ORDER: GameMode[] = [
  GameMode.EASY,
  GameMode.NORMAL,
  GameMode.HARD,
  GameMode.EXTREME,
  GameMode.IMPOSSIBLE,
  GameMode.PRACTICE,
  GameMode.NIGHTMARE,
];

const THEME_OPTIONS: Array<{ value: GameTheme; label: string }> = [
  { value: 'default', label: 'Default' },
  { value: 'bloody', label: 'Bloody' },
  { value: 'sewer', label: 'Sewer' },
  { value: 'dark_night', label: 'Dark Night' },
];

const QUALITY_OPTIONS: Array<{ value: QualityLevel; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'ultra', label: 'Ultra' },
];

export class HorrorHUD {
  readonly root: HTMLDivElement;
  private titleEl: HTMLDivElement;
  private optionsEl: HTMLDivElement;
  private hudEl: HTMLDivElement;
  private wakeOverlayEl: HTMLDivElement;
  private eyelidTopEl: HTMLDivElement;
  private eyelidBotEl: HTMLDivElement;
  private bloodSplatterEl: HTMLDivElement;

  private dayBadgeEl: HTMLSpanElement;
  private modeBadgeEl: HTMLSpanElement;
  private respawnBadgeEl: HTMLSpanElement;
  private ammoEl: HTMLSpanElement;
  private bossBarWrap: HTMLDivElement;
  private bossBarFill: HTMLDivElement;
  private objectiveEl: HTMLDivElement;
  private invBarEl: HTMLDivElement;
  private crosshairEl: HTMLDivElement;
  private promptEl: HTMLDivElement;
  private toastEl: HTMLDivElement;
  private vignetteEl: HTMLDivElement;
  private damageFlashEl: HTMLDivElement;
  private overlayEndEl: HTMLDivElement;
  private dayTransEl: HTMLDivElement;
  private pauseEl: HTMLDivElement;
  private infoModalEl: HTMLDivElement;
  private infoTitleEl: HTMLHeadingElement;
  private infoBodyEl: HTMLParagraphElement;
  private installBtnEl!: HTMLButtonElement;
  private pauseInstallBtnEl!: HTMLButtonElement;
  private installModalEl!: HTMLDivElement;
  private installModalBodyEl!: HTMLDivElement;
  private offlineBannerEl!: HTMLDivElement;
  private unsubscribePWA?: () => void;

  private touchControlsEl: HTMLDivElement;
  private crouchBtn: HTMLButtonElement;
  private flashBtn: HTMLButtonElement;
  private muteBtn: HTMLButtonElement;
  private fireBtnEl!: HTMLButtonElement;
  private sprayBtnEl!: HTMLButtonElement;
  private freezeBadgeEl!: HTMLDivElement;
  private freezeIconEl!: HTMLImageElement;
  private freezeTextEl!: HTMLSpanElement;
  private noteModalEl!: HTMLDivElement;
  private noteTitleEl!: HTMLHeadingElement;
  private noteSubtitleEl!: HTMLDivElement;
  private noteImgWrapEl!: HTMLDivElement;
  private noteImgEl!: HTMLImageElement;
  private noteBodyEl!: HTMLParagraphElement;
  private joystickBase: HTMLDivElement;
  private joystickKnob: HTMLDivElement;
  private actionPadEl: HTMLDivElement;

  // Options controls
  private optDiffSelect!: HTMLSelectElement;
  private optThemeSelect!: HTMLSelectElement;
  private optQualitySelect!: HTMLSelectElement;
  private optDarkerChk!: HTMLInputElement;
  private optExtraLocksChk!: HTMLInputElement;
  private optLampChk!: HTMLInputElement;
  private optMusicChk!: HTMLInputElement;
  private optShotgunChk!: HTMLInputElement;
  private optDescBox!: HTMLDivElement;

  // Pause controls synced with settings
  private pauseJoyPos!: HTMLSelectElement;
  private pauseJoySize!: HTMLSelectElement;
  private pauseJoyMode!: HTMLSelectElement;
  private pauseJoyOpacity!: HTMLInputElement;
  private pauseJoyDeadzone!: HTMLInputElement;
  private pauseSens!: HTMLInputElement;
  private pauseInvertY!: HTMLInputElement;
  private pauseQuality!: HTMLSelectElement;
  private pauseDarker!: HTMLInputElement;
  private pauseMusic!: HTMLInputElement;
  private pauseSfx!: HTMLInputElement;
  private pauseVib!: HTMLInputElement;

  private joyPointerId: number | null = null;
  private joyOriginX = 0;
  private joyOriginY = 0;
  private lookPointerId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;
  private lastPhase: GamePhase | null = null;
  private lastInvSig = '';
  private lastNoteSig = '';
  private selectedMode: GameMode = GameMode.NORMAL;
  private settings: GameSettings = { ...DEFAULT_GAME_SETTINGS };
  private callbacks: HUDCallbacks;

  constructor(container: HTMLElement, callbacks: HUDCallbacks, vrSupported: boolean) {
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'horror-ui-root';
    container.appendChild(this.root);

    // Vignette, blood splatter jumpscare layer, film grain, damage flash
    this.vignetteEl = this.el('div', 'horror-vignette');
    this.bloodSplatterEl = this.el('div', 'horror-blood-splatter hidden');
    this.damageFlashEl = this.el('div', 'horror-damage-flash');
    const grainEl = this.el('div', 'horror-film-grain');
    this.root.append(this.vignetteEl, grainEl, this.bloodSplatterEl, this.damageFlashEl);

    // Bed Wake-Up eyelid overlay
    this.wakeOverlayEl = this.el('div', 'horror-wake-overlay hidden');
    this.eyelidTopEl = this.el('div', 'eyelid eyelid-top');
    this.eyelidBotEl = this.el('div', 'eyelid eyelid-bot');
    this.wakeOverlayEl.append(this.eyelidTopEl, this.eyelidBotEl);
    this.root.appendChild(this.wakeOverlayEl);

    // =========================================================================
    // 1. EXACT MAIN MENU UI (Granny-style: Left Vertical Buttons, Right Title, Center 3D Granny)
    // =========================================================================
    this.titleEl = this.el('div', 'granny-main-menu');

    const menuLeft = this.el('div', 'granny-menu-left');
    const playBtn = this.btn('granny-menu-btn', 'Play', () => {
      this.callbacks.onOpenOptions();
    });
    const optBtn = this.btn('granny-menu-btn', 'Options', () => {
      this.callbacks.onOpenOptions();
    });
    const moreBtn = this.btn('granny-menu-btn', 'More Games', () => {
      this.openInfoModal(
        'MORE HORROR ESCAPES',
        'Explore the Basement Sewer, Garage Car, Main Exit Door, and Underground Ritual Lair inside Granny: Spirit of the Underground. Collect the Spirit Urn for the True Ending!',
      );
    });
    const quitBtn = this.btn('granny-menu-btn', 'Quit', () => {
      this.openInfoModal(
        'LEAVE THE HOUSE?',
        'In a browser, you can close this tab anytime. Press CLOSE to return to the dark hallway.',
      );
    });
    this.installBtnEl = this.btn('granny-menu-btn install', 'Install App', () => {
      void this.handleInstallClick();
    });
    menuLeft.append(playBtn, this.installBtnEl, optBtn, moreBtn, quitBtn);
    if (vrSupported && callbacks.onEnterVR) {
      menuLeft.appendChild(
        this.btn('granny-menu-btn subtle', 'Enter VR', () => callbacks.onEnterVR?.()),
      );
    }

    const menuRight = this.el('div', 'granny-menu-right');
    const logo = this.el('h1', 'granny-stencil-title', 'GRANNY');
    const sublogo = this.el('div', 'granny-stencil-sub', 'Spirit of the Underground');
    menuRight.append(logo, sublogo);

    this.titleEl.append(menuLeft, menuRight);
    this.root.appendChild(this.titleEl);

    // =========================================================================
    // 2. EXACT OPTIONS / PLAY SETUP MENU (Matching uploaded Image 1!)
    // =========================================================================
    this.optionsEl = this.el('div', 'granny-options-screen hidden');
    const optPanel = this.el('div', 'granny-options-panel');

    const optHeader = this.el('div', 'granny-options-header');
    const optTitle = this.el('h2', 'granny-options-title', 'Options');
    const emblem = this.el('div', 'granny-emblem', '!');
    emblem.title = 'Beware the dark halls';
    optHeader.append(optTitle, emblem);

    const optGrid = this.el('div', 'granny-options-grid');

    // Left column: Difficulty dropdown
    const colLeft = this.el('div', 'opt-col');
    colLeft.appendChild(this.el('label', 'opt-label', 'Difficulty'));
    this.optDiffSelect = document.createElement('select');
    this.optDiffSelect.className = 'granny-select';
    for (const m of MODE_ORDER) {
      const opt = document.createElement('option');
      opt.value = m;
      opt.textContent = DIFFICULTY_PRESETS[m].label;
      if (m === this.selectedMode) opt.selected = true;
      this.optDiffSelect.appendChild(opt);
    }
    this.optDiffSelect.addEventListener('change', () => {
      this.selectedMode = this.optDiffSelect.value as GameMode;
      this.callbacks.onSelectMode(this.selectedMode);
      this.refreshOptionsDescription();
    });
    colLeft.appendChild(this.optDiffSelect);

    // Center column: Game Theme + checkboxes (Darker, Extra locks, Lamp, Music, Shotgun)
    const colCenter = this.el('div', 'opt-col');
    colCenter.appendChild(this.el('label', 'opt-label', 'Game Theme'));
    this.optThemeSelect = document.createElement('select');
    this.optThemeSelect.className = 'granny-select';
    for (const t of THEME_OPTIONS) {
      const opt = document.createElement('option');
      opt.value = t.value;
      opt.textContent = t.label;
      this.optThemeSelect.appendChild(opt);
    }
    this.optThemeSelect.addEventListener('change', () => {
      this.updateSetting({ theme: this.optThemeSelect.value as GameTheme });
    });
    colCenter.appendChild(this.optThemeSelect);

    const chkList = this.el('div', 'opt-check-list');
    this.optDarkerChk = this.makeCheckbox(chkList, 'Darker', this.settings.darker, (v) =>
      this.updateSetting({ darker: v }),
    );
    this.optExtraLocksChk = this.makeCheckbox(
      chkList,
      'Extra locks',
      this.settings.extraLocks,
      (v) => this.updateSetting({ extraLocks: v }),
    );
    this.optLampChk = this.makeCheckbox(chkList, 'Lamp', this.settings.lamp, (v) =>
      this.updateSetting({ lamp: v }),
    );
    this.optMusicChk = this.makeCheckbox(chkList, 'Music', this.settings.music, (v) =>
      this.updateSetting({ music: v }),
    );
    this.optShotgunChk = this.makeCheckbox(
      chkList,
      'Start Shotgun (HA)',
      this.settings.startWithShotgun,
      (v) => this.updateSetting({ startWithShotgun: v }),
    );
    colCenter.appendChild(chkList);

    // Right column: Quality dropdown
    const colRight = this.el('div', 'opt-col');
    colRight.appendChild(this.el('label', 'opt-label', 'Quality'));
    this.optQualitySelect = document.createElement('select');
    this.optQualitySelect.className = 'granny-select';
    for (const q of QUALITY_OPTIONS) {
      const opt = document.createElement('option');
      opt.value = q.value;
      opt.textContent = q.label;
      if (q.value === this.settings.quality) opt.selected = true;
      this.optQualitySelect.appendChild(opt);
    }
    this.optQualitySelect.addEventListener('change', () => {
      this.updateSetting({ quality: this.optQualitySelect.value as QualityLevel });
    });
    colRight.appendChild(this.optQualitySelect);

    optGrid.append(colLeft, colCenter, colRight);

    // Center white-bordered description box
    this.optDescBox = this.el('div', 'granny-desc-box');
    this.refreshOptionsDescription();

    // Bottom navigation row (< Back | Privacy policy | Continue >)
    const optFooter = this.el('div', 'granny-options-footer');
    const backBtn = this.btn('granny-nav-btn', '< Back', () => {
      this.callbacks.onBackToMenu();
    });
    const privacyBtn = this.btn('granny-privacy-link', 'Privacy policy', () => {
      this.openInfoModal(
        'PRIVACY POLICY',
        'All game preferences (difficulty, joystick layout, sensitivity, and graphics quality) are stored locally in your browser via localStorage. No personal data is collected or sent anywhere.',
      );
    });
    const contBtn = this.btn('granny-nav-btn primary', 'Continue >', () => {
      this.callbacks.onContinuePlay(this.selectedMode, { ...this.settings });
    });
    optFooter.append(backBtn, privacyBtn, contBtn);

    optPanel.append(optHeader, optGrid, this.optDescBox, optFooter);
    this.optionsEl.appendChild(optPanel);
    this.root.appendChild(this.optionsEl);

    // =========================================================================
    // 3. IN-GAME HUD
    // =========================================================================
    this.hudEl = this.el('div', 'horror-hud hidden');
    this.root.appendChild(this.hudEl);

    const topLeft = this.el('div', 'hud-top-left');
    const metaRow = this.el('div', 'hud-meta-row');
    this.dayBadgeEl = this.el('span', 'hud-day-badge', 'DAY 1 / 5');
    this.modeBadgeEl = this.el('span', 'hud-mode-badge', 'NORMAL');
    this.respawnBadgeEl = this.el('span', 'hud-respawn-badge hidden', '');
    metaRow.append(this.dayBadgeEl, this.modeBadgeEl, this.respawnBadgeEl);

    this.invBarEl = this.el('div', 'hud-inv-bar');

    this.freezeBadgeEl = this.el('div', 'hud-freeze-badge hidden');
    this.freezeIconEl = document.createElement('img');
    this.freezeIconEl.className = 'freeze-icon';
    this.freezeIconEl.alt = 'Frozen';
    this.freezeTextEl = this.el('span', 'freeze-text', 'BLINDED 5.0s');
    this.freezeBadgeEl.append(this.freezeIconEl, this.freezeTextEl);

    this.bossBarWrap = this.el('div', 'hud-boss-wrap hidden');
    const bossLabel = this.el('div', 'hud-boss-label', 'CURSED SPIRIT SHIELD');
    const bossTrack = this.el('div', 'hud-boss-track');
    this.bossBarFill = this.el('div', 'hud-boss-fill');
    bossTrack.appendChild(this.bossBarFill);
    this.bossBarWrap.append(bossLabel, bossTrack);

    topLeft.append(metaRow, this.invBarEl, this.freezeBadgeEl, this.bossBarWrap);

    this.objectiveEl = this.el('div', 'hud-objective', '');

    const topRight = this.el('div', 'hud-top-right');
    this.ammoEl = this.el('span', 'hud-ammo-badge', 'SHELLS 6');
    this.flashBtn = this.btn('hud-util-btn active', 'LIGHT', () => this.callbacks.onToggleFlashlight());
    this.muteBtn = this.btn('hud-util-btn', 'SFX', () => this.callbacks.onToggleMute());
    const pauseBtn = this.btn('hud-util-btn', 'MENU', () => this.callbacks.onPause());
    topRight.append(this.ammoEl, this.flashBtn, this.muteBtn, pauseBtn);

    this.crosshairEl = this.el('div', 'hud-crosshair');
    this.promptEl = this.el('div', 'hud-prompt hidden');
    this.toastEl = this.el('div', 'hud-toast hidden');

    // Touch / Mobile Controls Layer
    this.touchControlsEl = this.el('div', 'hud-touch-layer');
    const lookZone = this.el('div', 'hud-look-zone');
    this.attachLookDrag(lookZone);

    this.joystickBase = this.el('div', 'hud-joy-base');
    this.joystickKnob = this.el('div', 'hud-joy-knob');
    this.joystickBase.appendChild(this.joystickKnob);
    this.attachJoystick(this.joystickBase);

    this.actionPadEl = this.el('div', 'hud-action-pad');
    this.sprayBtnEl = this.btn('hud-action-btn spray empty', 'SPRAY', () => this.callbacks.onSprayPepper());
    this.fireBtnEl = this.btn('hud-action-btn fire', 'FIRE', () => this.callbacks.onFireShotgun());
    const interactBtn = this.btn('hud-action-btn interact', 'USE', () => this.callbacks.onInteract());
    this.crouchBtn = this.btn('hud-action-btn small', 'CROUCH', () => this.callbacks.onToggleCrouch());
    const sprintBtn = this.btn('hud-action-btn small', 'RUN', () => {});
    sprintBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.callbacks.onToggleSprint(true);
    });
    const stopSprint = () => this.callbacks.onToggleSprint(false);
    sprintBtn.addEventListener('pointerup', stopSprint);
    sprintBtn.addEventListener('pointercancel', stopSprint);
    sprintBtn.addEventListener('pointerleave', stopSprint);
    const dropBtn = this.btn('hud-action-btn small', 'DROP', () => this.callbacks.onDropSelected());

    this.actionPadEl.append(
      this.crouchBtn,
      sprintBtn,
      dropBtn,
      this.sprayBtnEl,
      interactBtn,
      this.fireBtnEl,
    );
    this.touchControlsEl.append(lookZone, this.joystickBase, this.actionPadEl);

    this.hudEl.append(
      topLeft,
      this.objectiveEl,
      topRight,
      this.crosshairEl,
      this.promptEl,
      this.toastEl,
      this.touchControlsEl,
    );

    // =========================================================================
    // 4. DAY TRANSITION
    // =========================================================================
    this.dayTransEl = this.el('div', 'horror-modal hidden');
    this.root.appendChild(this.dayTransEl);

    // =========================================================================
    // 5. PAUSE / CONTROL SETTINGS MENU (Exact same dark grunge style!)
    // =========================================================================
    this.pauseEl = this.el('div', 'horror-modal hidden');
    const pauseCard = this.el('div', 'granny-options-panel pause-panel');
    pauseCard.appendChild(this.el('h2', 'granny-options-title', 'Paused & Controls'));

    const pGrid = this.el('div', 'pause-settings-grid');

    // Joystick settings
    const pJoy = this.el('div', 'opt-col');
    pJoy.appendChild(this.el('label', 'opt-label', 'Joystick'));
    this.pauseJoyPos = this.makeSelect(
      pJoy,
      'Position',
      [
        { value: 'left', label: 'Left' },
        { value: 'right', label: 'Right' },
      ],
      this.settings.joystickPosition,
      (v) => this.updateSetting({ joystickPosition: v as JoystickPosition }),
    );
    this.pauseJoySize = this.makeSelect(
      pJoy,
      'Size',
      [
        { value: 'small', label: 'Small' },
        { value: 'medium', label: 'Medium' },
        { value: 'large', label: 'Large' },
      ],
      this.settings.joystickSize,
      (v) => this.updateSetting({ joystickSize: v as JoystickSize }),
    );
    this.pauseJoyMode = this.makeSelect(
      pJoy,
      'Mode',
      [
        { value: 'fixed', label: 'Fixed' },
        { value: 'floating', label: 'Floating' },
      ],
      this.settings.joystickMode,
      (v) => this.updateSetting({ joystickMode: v as JoystickMode }),
    );
    this.pauseJoyOpacity = this.makeRange(
      pJoy,
      'Opacity',
      0.3,
      1.0,
      0.05,
      this.settings.joystickOpacity,
      (v) => this.updateSetting({ joystickOpacity: v }),
    );
    this.pauseJoyDeadzone = this.makeRange(
      pJoy,
      'Deadzone',
      0.02,
      0.35,
      0.02,
      this.settings.joystickDeadzone,
      (v) => this.updateSetting({ joystickDeadzone: v }),
    );

    // Camera / Look & Audio/Graphics
    const pCam = this.el('div', 'opt-col');
    pCam.appendChild(this.el('label', 'opt-label', 'Camera & Graphics'));
    this.pauseSens = this.makeRange(
      pCam,
      'Look Sensitivity',
      0.4,
      2.2,
      0.1,
      this.settings.lookSensitivity,
      (v) => this.updateSetting({ lookSensitivity: v }),
    );
    this.pauseQuality = this.makeSelect(
      pCam,
      'Quality',
      QUALITY_OPTIONS,
      this.settings.quality,
      (v) => this.updateSetting({ quality: v as QualityLevel }),
    );
    const pChks = this.el('div', 'opt-check-list compact');
    this.pauseInvertY = this.makeCheckbox(pChks, 'Invert Y', this.settings.invertY, (v) =>
      this.updateSetting({ invertY: v }),
    );
    this.pauseDarker = this.makeCheckbox(pChks, 'Darker', this.settings.darker, (v) =>
      this.updateSetting({ darker: v }),
    );
    this.pauseMusic = this.makeCheckbox(pChks, 'Music', this.settings.music, (v) =>
      this.updateSetting({ music: v }),
    );
    this.pauseSfx = this.makeCheckbox(pChks, 'SFX', this.settings.sfx, (v) =>
      this.updateSetting({ sfx: v }),
    );
    this.pauseVib = this.makeCheckbox(pChks, 'Vibration', this.settings.vibration, (v) =>
      this.updateSetting({ vibration: v }),
    );
    pCam.appendChild(pChks);

    pGrid.append(pJoy, pCam);

    const pActions = this.el('div', 'pause-actions');
    this.pauseInstallBtnEl = this.btn('granny-nav-btn install', 'Install App', () => {
      void this.handleInstallClick();
    });
    pActions.append(
      this.btn('granny-nav-btn primary', 'Resume', () => this.callbacks.onResume()),
      this.pauseInstallBtnEl,
      this.btn('granny-nav-btn', 'Restart', () => this.callbacks.onRestart()),
      this.btn('granny-nav-btn', 'Main Menu', () => this.callbacks.onMainMenu()),
    );
    pauseCard.append(pGrid, pActions);
    this.pauseEl.appendChild(pauseCard);
    this.root.appendChild(this.pauseEl);

    // =========================================================================
    // 6. READABLE CLUE NOTE MODAL
    // =========================================================================
    this.noteModalEl = this.el('div', 'horror-modal hidden');
    this.noteModalEl.addEventListener('click', (e) => {
      if (e.target === this.noteModalEl) this.callbacks.onCloseNote();
    });
    const noteCard = this.el('div', 'horror-modal-card horror-note-card');
    this.noteSubtitleEl = this.el('div', 'horror-note-kicker', 'CLUE NOTE');
    this.noteTitleEl = this.el('h2', 'horror-modal-title', '');
    this.noteImgWrapEl = this.el('div', 'horror-note-img-wrap hidden');
    this.noteImgEl = document.createElement('img');
    this.noteImgEl.className = 'horror-note-img';
    this.noteImgEl.alt = 'Clue Note';
    this.noteImgWrapEl.appendChild(this.noteImgEl);
    this.noteBodyEl = this.el('p', 'horror-note-body', '');
    noteCard.append(
      this.noteSubtitleEl,
      this.noteTitleEl,
      this.noteImgWrapEl,
      this.noteBodyEl,
      this.btn('horror-play-btn', 'CLOSE [E / ESC]', () => this.callbacks.onCloseNote()),
    );
    this.noteModalEl.appendChild(noteCard);
    this.root.appendChild(this.noteModalEl);

    // Info Modal (More Games / Quit / Privacy)
    this.infoModalEl = this.el('div', 'horror-modal hidden');
    const infoCard = this.el('div', 'horror-modal-card');
    this.infoTitleEl = this.el('h2', 'horror-modal-title', '');
    this.infoBodyEl = this.el('p', 'horror-modal-desc', '');
    infoCard.append(
      this.infoTitleEl,
      this.infoBodyEl,
      this.btn('granny-nav-btn primary', 'Close', () => this.infoModalEl.classList.add('hidden')),
    );
    this.infoModalEl.appendChild(infoCard);
    this.root.appendChild(this.infoModalEl);

    // End Screen (Escape / Game Over)
    this.overlayEndEl = this.el('div', 'horror-modal hidden');
    this.root.appendChild(this.overlayEndEl);

    // PWA Install Guide Modal (Android / iOS / Copy Direct Link)
    this.installModalEl = this.el('div', 'horror-modal hidden');
    this.installModalEl.addEventListener('click', (e) => {
      if (e.target === this.installModalEl) this.installModalEl.classList.add('hidden');
    });
    const installCard = this.el('div', 'horror-modal-card horror-install-card');
    installCard.appendChild(this.el('div', 'horror-note-kicker', 'ANDROID & MOBILE APP'));
    installCard.appendChild(this.el('h2', 'horror-modal-title', 'Install Sasti Granny'));
    this.installModalBodyEl = this.el('div', 'install-guide-body');
    const installActions = this.el('div', 'granny-modal-actions');
    const copyBtn = this.btn('granny-nav-btn primary', 'Copy Game Link', () => {
      const url = getShareableUrl();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(url)
          .then(() => {
            copyBtn.textContent = 'Link Copied!';
            window.setTimeout(() => (copyBtn.textContent = 'Copy Game Link'), 2200);
          })
          .catch(() => {
            copyBtn.textContent = 'Select Link Above';
          });
      }
    });
    const closeInstallBtn = this.btn('granny-nav-btn', 'Close', () => {
      this.installModalEl.classList.add('hidden');
    });
    installActions.append(copyBtn, closeInstallBtn);
    installCard.append(this.installModalBodyEl, installActions);
    this.installModalEl.appendChild(installCard);
    this.root.appendChild(this.installModalEl);

    // Subtle Offline Mode Indicator (no pulsing dots)
    this.offlineBannerEl = this.el(
      'div',
      'hud-offline-banner hidden',
      'Offline Mode — Cached game data active',
    );
    this.root.appendChild(this.offlineBannerEl);

    this.syncPWAState();
    this.unsubscribePWA = subscribePWA(() => this.syncPWAState());
  }

  private syncPWAState(): void {
    const hideInstall = isInstalled();
    this.installBtnEl.classList.toggle('hidden', hideInstall);
    this.pauseInstallBtnEl.classList.toggle('hidden', hideInstall);
    this.offlineBannerEl.classList.toggle('hidden', isOnline());
  }

  private async handleInstallClick(): Promise<void> {
    if (canPromptInstall()) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        this.syncPWAState();
        return;
      }
    }
    this.openInstallGuide();
  }

  private openInstallGuide(): void {
    const url = getShareableUrl();
    const ios = isIOS();
    this.installModalBodyEl.innerHTML = '';

    const intro = this.el(
      'p',
      'horror-modal-desc',
      ios
        ? 'Add this game straight to your iPhone / iPad Home Screen for fullscreen play:'
        : 'Install Sasti Granny directly on your Android phone (no laptop or APK sideload needed):',
    );
    const list = this.el('ol', 'install-steps-list');
    const steps = ios
      ? [
          'Open the game link below directly in Safari.',
          'Tap the Share icon at the bottom of Safari.',
          'Tap "Add to Home Screen", then press Add.',
        ]
      : [
          'Open the game link below directly in Google Chrome (not inside preview).',
          'Tap the 3-dots menu (⋮) in the top-right corner.',
          'Tap "Install app" or "Add to Home screen" to install the icon on your phone.',
        ];
    for (const s of steps) {
      const li = document.createElement('li');
      li.textContent = s;
      list.appendChild(li);
    }

    const linkBox = this.el('div', 'install-link-box', url);
    const apkNote = this.el(
      'p',
      'install-apk-note',
      'Need a standalone sastigranny.apk file? After pushing this repo to GitHub, open the Releases tab (latest-apk) to download the auto-built APK.',
    );
    this.installModalBodyEl.append(intro, list, linkBox, apkNote);
    this.installModalEl.classList.remove('hidden');
  }

  private openInfoModal(title: string, body: string): void {
    this.infoTitleEl.textContent = title;
    this.infoBodyEl.textContent = body;
    this.infoModalEl.classList.remove('hidden');
  }

  private makeCheckbox(
    parent: HTMLElement,
    label: string,
    checked: boolean,
    onChange: (val: boolean) => void,
  ): HTMLInputElement {
    const row = document.createElement('label');
    row.className = 'granny-check-row';
    const inp = document.createElement('input');
    inp.type = 'checkbox';
    inp.checked = checked;
    inp.addEventListener('change', () => onChange(inp.checked));
    const span = document.createElement('span');
    span.textContent = label;
    row.append(inp, span);
    parent.appendChild(row);
    return inp;
  }

  private makeSelect(
    parent: HTMLElement,
    label: string,
    options: Array<{ value: string; label: string }>,
    current: string,
    onChange: (v: string) => void,
  ): HTMLSelectElement {
    const wrap = this.el('div', 'mini-field');
    wrap.appendChild(this.el('span', 'mini-label', label));
    const sel = document.createElement('select');
    sel.className = 'granny-select compact';
    for (const o of options) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      if (o.value === current) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => onChange(sel.value));
    wrap.appendChild(sel);
    parent.appendChild(wrap);
    return sel;
  }

  private makeRange(
    parent: HTMLElement,
    label: string,
    min: number,
    max: number,
    step: number,
    val: number,
    onChange: (v: number) => void,
  ): HTMLInputElement {
    const wrap = this.el('div', 'mini-field');
    wrap.appendChild(this.el('span', 'mini-label', label));
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.className = 'granny-range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(val);
    inp.addEventListener('input', () => onChange(parseFloat(inp.value)));
    wrap.appendChild(inp);
    parent.appendChild(wrap);
    return inp;
  }

  private updateSetting(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    this.applyTouchLayout();
    this.callbacks.onUpdateSettings(partial);
  }

  private refreshOptionsDescription(): void {
    const cfg = DIFFICULTY_PRESETS[this.selectedMode];
    this.optDescBox.innerHTML = `<div class="desc-head">Difficulty: ${cfg.label}</div><div class="desc-body">${cfg.description.replace(/\n/g, '<br/>')}</div>`;
  }

  private syncSettingsUI(s: GameSettings, mode: GameMode): void {
    this.settings = { ...s };
    this.selectedMode = mode;
    this.optDiffSelect.value = mode;
    this.optThemeSelect.value = s.theme;
    this.optQualitySelect.value = s.quality;
    this.optDarkerChk.checked = s.darker;
    this.optExtraLocksChk.checked = s.extraLocks;
    this.optLampChk.checked = s.lamp;
    this.optMusicChk.checked = s.music;
    this.optShotgunChk.checked = s.startWithShotgun;

    this.pauseJoyPos.value = s.joystickPosition;
    this.pauseJoySize.value = s.joystickSize;
    this.pauseJoyMode.value = s.joystickMode;
    this.pauseJoyOpacity.value = String(s.joystickOpacity);
    this.pauseJoyDeadzone.value = String(s.joystickDeadzone);
    this.pauseSens.value = String(s.lookSensitivity);
    this.pauseInvertY.checked = s.invertY;
    this.pauseQuality.value = s.quality;
    this.pauseDarker.checked = s.darker;
    this.pauseMusic.checked = s.music;
    this.pauseSfx.checked = s.sfx;
    this.pauseVib.checked = s.vibration;

    this.applyTouchLayout();
    this.refreshOptionsDescription();
  }

  private applyTouchLayout(): void {
    const sizePx =
      this.settings.joystickSize === 'small'
        ? 90
        : this.settings.joystickSize === 'large'
          ? 136
          : 112;
    this.joystickBase.style.width = `${sizePx}px`;
    this.joystickBase.style.height = `${sizePx}px`;
    this.joystickBase.style.opacity = String(this.settings.joystickOpacity);

    const onRight = this.settings.joystickPosition === 'right';
    this.joystickBase.style.left = onRight ? 'auto' : '22px';
    this.joystickBase.style.right = onRight ? '22px' : 'auto';
    this.actionPadEl.style.right = onRight ? 'auto' : '18px';
    this.actionPadEl.style.left = onRight ? '18px' : 'auto';
  }

  private attachJoystick(base: HTMLDivElement): void {
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      base.setPointerCapture(e.pointerId);
      const rect = base.getBoundingClientRect();
      this.joyOriginX = rect.left + rect.width / 2;
      this.joyOriginY = rect.top + rect.height / 2;
      this.updateJoystick(e.clientX, e.clientY);
    });
    base.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      this.updateJoystick(e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joystickKnob.style.transform = 'translate(0px, 0px)';
      this.callbacks.onJoystickMove(0, 0);
    };
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
  }

  private updateJoystick(cx: number, cy: number): void {
    const maxR = Math.max(28, this.joystickBase.clientWidth * 0.36);
    let dx = cx - this.joyOriginX;
    let dy = cy - this.joyOriginY;
    const len = Math.hypot(dx, dy);
    if (len > maxR) {
      dx = (dx / len) * maxR;
      dy = (dy / len) * maxR;
    }
    this.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    let nx = dx / maxR;
    let ny = dy / maxR;
    const dz = this.settings.joystickDeadzone;
    if (Math.hypot(nx, ny) < dz) {
      nx = 0;
      ny = 0;
    }
    this.callbacks.onJoystickMove(nx, ny);
  }

  private attachLookDrag(zone: HTMLDivElement): void {
    zone.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      this.lookPointerId = e.pointerId;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookPointerId) return;
      const dx = (e.clientX - this.lookLastX) * this.settings.lookSensitivity;
      const dyRaw = (e.clientY - this.lookLastY) * this.settings.lookSensitivity;
      const dy = this.settings.invertY ? -dyRaw : dyRaw;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      this.callbacks.onLookDrag(dx * 1.85, dy * 1.85);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.lookPointerId) return;
      this.lookPointerId = null;
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }

  flashDamage(intensity = 0.85): void {
    this.damageFlashEl.style.opacity = String(intensity);
    window.setTimeout(() => {
      this.damageFlashEl.style.opacity = '0';
    }, 200);
  }

  update(snap: HudSnapshot): void {
    if (this.lastPhase !== snap.phase) {
      this.lastPhase = snap.phase;
      this.titleEl.classList.toggle('hidden', snap.phase !== GamePhase.TITLE);
      this.optionsEl.classList.toggle('hidden', snap.phase !== GamePhase.OPTIONS);
      this.hudEl.classList.toggle(
        'hidden',
        snap.phase !== GamePhase.PLAYING && snap.phase !== GamePhase.JUMPSCARE,
      );
      this.wakeOverlayEl.classList.toggle('hidden', snap.phase !== GamePhase.WAKE_UP);
      this.pauseEl.classList.toggle('hidden', snap.phase !== GamePhase.PAUSED);
      this.dayTransEl.classList.toggle('hidden', snap.phase !== GamePhase.DAY_TRANSITION);
      this.overlayEndEl.classList.toggle(
        'hidden',
        snap.phase !== GamePhase.ESCAPED && snap.phase !== GamePhase.GAME_OVER,
      );

      if (snap.phase === GamePhase.OPTIONS || snap.phase === GamePhase.PAUSED) {
        this.syncSettingsUI(snap.settings, snap.mode);
      }

      if (snap.phase === GamePhase.DAY_TRANSITION) {
        this.dayTransEl.innerHTML = `
          <div class="horror-modal-card minimal">
            <div class="day-big">DAY ${snap.day}</div>
            <div class="day-sub">${snap.day === snap.maxDays ? 'FINAL DAY — ESCAPE OR PERISH' : 'SHE FOUND YOU. WAKE UP.'}</div>
          </div>
        `;
      }

      if (snap.phase === GamePhase.ESCAPED) {
        this.renderEscapeModal(snap.escapeRoute, snap.escapeTimeSec, snap.day);
      } else if (snap.phase === GamePhase.GAME_OVER) {
        this.overlayEndEl.innerHTML = '';
        const card = this.el('div', 'horror-modal-card');
        card.append(
          this.el('div', 'end-kicker danger', 'DAY 5 ENDED'),
          this.el('h2', 'horror-modal-title', 'TRAPPED FOREVER'),
          this.el(
            'p',
            'horror-modal-desc',
            "Granny's mutated spirit claimed your soul inside the dark underground.",
          ),
          this.btn('granny-nav-btn primary', 'Try Again', () => this.callbacks.onRestart()),
          this.btn('granny-nav-btn', 'Main Menu', () => this.callbacks.onMainMenu()),
        );
        this.overlayEndEl.appendChild(card);
      }
    }

    // Bed Wake-Up blinking eyelid animation
    if (snap.phase === GamePhase.WAKE_UP) {
      const p = snap.wakeProgress;
      // Open partially, blink briefly, then open wide!
      const openFrac =
        p < 0.25 ? p * 2.1 : p < 0.4 ? 0.52 - (p - 0.25) * 2.4 : Math.min(1, 0.16 + (p - 0.4) * 1.45);
      const lidH = Math.max(0, (1 - openFrac) * 52);
      this.eyelidTopEl.style.height = `${lidH}%`;
      this.eyelidBotEl.style.height = `${lidH}%`;
    }

    // Red blood splatter overlay during bat swing / jumpscare (real uploaded splatter!)
    const showSplatter =
      snap.phase === GamePhase.JUMPSCARE &&
      (snap.jumpscareType === 'bat_swing' || snap.jumpscareType === 'teeth_bite');
    if (showSplatter && snap.bloodSplatterUrl && !this.bloodSplatterEl.dataset.realApplied) {
      this.bloodSplatterEl.style.backgroundImage = `url("${snap.bloodSplatterUrl}")`;
      this.bloodSplatterEl.style.backgroundSize = 'cover';
      this.bloodSplatterEl.style.backgroundPosition = 'center';
      this.bloodSplatterEl.dataset.realApplied = '1';
    }
    this.bloodSplatterEl.classList.toggle('hidden', !showSplatter);

    // Dynamic proximity horror vignette
    const dread =
      snap.phase === GamePhase.JUMPSCARE
        ? 0.94
        : snap.grannyDistance < 14
          ? Math.max(0.18, (1 - snap.grannyDistance / 14) * 0.72)
          : 0.2;
    this.vignetteEl.style.background = `radial-gradient(circle at center, transparent 42%, rgba(${snap.grannyDistance < 7.5 || snap.phase === GamePhase.JUMPSCARE ? '110, 8, 8' : '0, 0, 0'}, ${dread.toFixed(2)}) 100%)`;

    if (snap.phase !== GamePhase.PLAYING) return;

    this.dayBadgeEl.textContent = `DAY ${snap.day} / ${snap.maxDays}`;
    this.modeBadgeEl.textContent = DIFFICULTY_PRESETS[snap.mode].label.toUpperCase();
    this.ammoEl.textContent = snap.hasShotgun ? `SHELLS ${snap.ammo}` : 'NO SHOTGUN';
    this.fireBtnEl.textContent = snap.hasShotgun ? 'FIRE' : 'NO GUN';
    this.fireBtnEl.classList.toggle('unarmed', !snap.hasShotgun);
    this.sprayBtnEl.textContent = snap.pepperSprayUses > 0 ? `SPRAY ${snap.pepperSprayUses}` : 'SPRAY';
    this.sprayBtnEl.classList.toggle('empty', snap.pepperSprayUses <= 0);
    this.objectiveEl.textContent = snap.objectiveText;

    // Mode-wise Granny Respawn countdown badge
    const respawning = snap.grannyRespawnSec > 0.1;
    this.respawnBadgeEl.classList.toggle('hidden', !respawning);
    if (respawning) {
      this.respawnBadgeEl.textContent = `GRANNY GONE ${Math.ceil(snap.grannyRespawnSec)}s`;
    }

    // Freeze / Pepper Spray status badge
    const frozen = snap.grannyFreezeSec > 0.05;
    this.freezeBadgeEl.classList.toggle('hidden', !frozen);
    if (frozen) {
      if (snap.freezeIconUrl && this.freezeIconEl.src !== snap.freezeIconUrl) {
        this.freezeIconEl.src = snap.freezeIconUrl;
      }
      this.freezeIconEl.classList.toggle('hidden', !snap.freezeIconUrl);
      this.freezeTextEl.textContent = `BLINDED ${snap.grannyFreezeSec.toFixed(1)}s`;
    }

    // Readable clue note modal
    const noteSig = snap.activeNote ? `${snap.activeNote.title}|${snap.activeNote.imageUrl ?? ''}` : '';
    if (noteSig !== this.lastNoteSig) {
      this.lastNoteSig = noteSig;
      if (snap.activeNote) {
        this.noteSubtitleEl.textContent = snap.activeNote.subtitle;
        this.noteTitleEl.textContent = snap.activeNote.title;
        this.noteBodyEl.textContent = snap.activeNote.bodyText;
        if (snap.activeNote.imageUrl) {
          this.noteImgEl.src = snap.activeNote.imageUrl;
          this.noteImgWrapEl.classList.remove('hidden');
        } else {
          this.noteImgWrapEl.classList.add('hidden');
        }
        this.noteModalEl.classList.remove('hidden');
      } else {
        this.noteModalEl.classList.add('hidden');
      }
    }

    this.crouchBtn.classList.toggle('active', snap.crouching);
    this.flashBtn.classList.toggle('active', snap.flashlightOn);
    this.muteBtn.classList.toggle('active', !snap.muted);
    this.muteBtn.textContent = snap.muted ? 'MUTE' : 'SFX';

    const showBoss = snap.inUnderground || snap.bossHits > 0;
    this.bossBarWrap.classList.toggle('hidden', !showBoss || snap.progress.bossWeakened);
    const pct = Math.max(0, 1 - snap.bossHits / snap.bossRequired) * 100;
    this.bossBarFill.style.width = `${pct}%`;

    const readingNote = !!snap.activeNote;
    this.crosshairEl.classList.toggle('hidden', readingNote);
    this.crosshairEl.classList.toggle('interact', !readingNote && !!snap.hint);
    this.crosshairEl.classList.toggle('enemy', !readingNote && snap.aimingAtGranny);

    if (!readingNote && snap.hint) {
      this.promptEl.classList.remove('hidden');
      this.promptEl.innerHTML = snap.hint.lockedReason
        ? `<strong>${snap.hint.label}</strong><span class="p-sub locked">${snap.hint.lockedReason}</span>`
        : `<strong>[E] ${snap.hint.action}</strong><span class="p-sub">${snap.hint.label}</span>`;
    } else {
      this.promptEl.classList.add('hidden');
    }

    if (snap.toastText) {
      this.toastEl.classList.remove('hidden');
      this.toastEl.textContent = snap.toastText;
    } else {
      this.toastEl.classList.add('hidden');
    }

    const invSig = `${snap.selectedSlot}:${snap.inventory.join(',')}`;
    if (invSig !== this.lastInvSig) {
      this.lastInvSig = invSig;
      this.invBarEl.innerHTML = '';
      for (let i = 0; i < snap.maxInventory; i++) {
        const itemId = snap.inventory[i];
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = `hud-inv-slot${i === snap.selectedSlot ? ' selected' : ''}`;
        if (itemId) {
          const meta = ITEM_METADATA[itemId];
          slot.innerHTML = `<span class="inv-dot" style="background:${meta.color}"></span><span class="inv-tag">${meta.shortTag}</span><span class="inv-lbl">${meta.label}</span>`;
        } else {
          slot.innerHTML = `<span class="inv-empty">${i + 1}</span>`;
        }
        slot.addEventListener('click', () => this.callbacks.onSelectSlot(i));
        this.invBarEl.appendChild(slot);
      }
    }
  }

  private renderEscapeModal(route: EscapeRoute | null, sec: number, day: number): void {
    const mins = Math.floor(sec / 60);
    const rem = Math.floor(sec % 60);
    const timeStr = `${mins}:${rem.toString().padStart(2, '0')}`;
    const titles: Record<EscapeRoute, { k: string; t: string; d: string }> = {
      [EscapeRoute.MAIN_DOOR]: {
        k: 'MAIN DOOR ESCAPE',
        t: 'YOU SURVIVED THE HOUSE',
        d: `You broke the planks, unlocked the Master Lock, Cogwheel, and keypad code in ${timeStr} on Day ${day}.`,
      },
      [EscapeRoute.CAR]: {
        k: 'GARAGE CAR ESCAPE',
        t: 'ROARING OUT OF THE DARK',
        d: `With battery, gas, and key installed, you rammed through the fog and escaped in ${timeStr} on Day ${day}.`,
      },
      [EscapeRoute.BOAT]: {
        k: 'RIVER BOAT ESCAPE',
        t: 'ADRIFT IN THE MIST',
        d: `You descended the sewer tunnel and escaped across the dark river in ${timeStr} on Day ${day}.`,
      },
      [EscapeRoute.TRUE_ENDING]: {
        k: 'TRUE ENDING • SPIRIT RESCUED',
        t: 'CURSE BROKEN',
        d: `You weakened Mutated Granny underground, claimed her Spirit Urn, and freed her soul on the river boat in ${timeStr} (Day ${day}).`,
      },
    };
    const info = titles[route ?? EscapeRoute.MAIN_DOOR];
    this.overlayEndEl.innerHTML = '';
    const card = this.el('div', 'horror-modal-card');
    card.append(
      this.el('div', 'end-kicker win', info.k),
      this.el('h2', 'horror-modal-title', info.t),
      this.el('p', 'horror-modal-desc', info.d),
      this.btn('granny-nav-btn primary', 'Play Again', () => this.callbacks.onRestart()),
      this.btn('granny-nav-btn', 'Main Menu', () => this.callbacks.onMainMenu()),
    );
    this.overlayEndEl.appendChild(card);
  }

  private el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string,
  ): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  private btn(className: string, text: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = text;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  }

  dispose(): void {
    this.unsubscribePWA?.();
    this.root.remove();
  }
}
