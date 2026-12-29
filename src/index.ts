import * as xb from 'xrblocks';
import { HorrorGame } from './game/HorrorGame';
import { initPWA } from './pwa';

document.addEventListener('DOMContentLoaded', () => {
  initPWA();

  const options = new xb.Options();
  options.enableVR();
  options.xrButton.enabled = false;
  options.simulator.simulatorSettingsPanel.enabled = false;
  options.simulator.instructions.enabled = false;
  options.simulator.handPosePanel.enabled = false;

  xb.add(new HorrorGame());
  xb.init(options).catch((err) => {
    console.error('Failed to initialize XR Blocks horror game:', err);
  });
});
