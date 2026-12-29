import * as xb from 'xrblocks';
import { HorrorGame } from './game/HorrorGame';

document.addEventListener('DOMContentLoaded', () => {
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
