'use strict';

/**
 * BBC Cluster v0.8.1 - MGU App Kit entry point (apps/bbc_cluster/main.js)
 * Safe, non-invasive M-inspired overlay state manager for iDrive 7 RHMI/canvas.
 * Does NOT alter native BMW firmware or Live Cockpit OS.
 */

const { OnlineApp, RhmiApplication } = require('oap-sdk');

const THEMES = ['blue_red', 'm_tricolour', 'ice_white', 'night_amber', 'off'];
const HUD_MODES = ['standard', 'directional', 'reduced'];

function createDefaultState(overrides = {}) {
  return {
    version: '0.8.1',
    theme: 'blue_red',
    hudMode: 'reduced',
    driveMode: 'ROAD', // ROAD | M1 | M2 | TRACK
    mModeActive: false,
    wheelMenuGateOk: false,
    wheelMenuEnabled: true,
    trackShounki: true,
    showMediaCard: true,
    showSetupPanel: true,
    media: {
      title: 'Roughrider',
      artist: 'Sultaan, Panther & Gminxr'
    },
    ...overrides
  };
}

function getWheelMenuLine(state) {
  if (!state.wheelMenuEnabled) return 'Wheel menu: disabled';
  return state.wheelMenuGateOk
    ? 'Wheel menu: active (BC switches pages)'
    : 'Wheel menu: needs newer Controller gate (BC still changes pages)';
}

function getShounkiStatus(state) {
  return state.trackShounki && state.driveMode === 'TRACK' ? 'SHOUNKI: ON' : 'SHOUNKI: hidden';
}

function formatSummary(state) {
  if (state.theme === 'off') {
    return 'BMW OEM CLUSTER | Off active';
  }
  return [
    `BBC ${state.version}`,
    `Theme: ${state.theme}`,
    `HUD: ${state.hudMode}`,
    `Drive: ${state.driveMode}`,
    getShounkiStatus(state),
    state.showMediaCard ? `Media: ${state.media.title}` : 'Media: off'
  ].join(' | ');
}

function createApp(mgu) {
  const state = createDefaultState();

  function render() {
    if (!mgu || typeof mgu.setText !== 'function') return;
    mgu.setText('BBC_CLUSTER_GFX', formatSummary(state));
    mgu.setText('WHEEL_MENU_STATUS', getWheelMenuLine(state));
  }

  return {
    onStart() {
      render();
    },
    onSettingChanged(key, value) {
      if (key === 'theme' && THEMES.includes(value)) {
        state.theme = value;
      } else if (key === 'hudMode' && HUD_MODES.includes(value)) {
        state.hudMode = value;
      } else if (key in state) {
        state[key] = value;
      }
      render();
    },
    onAction(actionId) {
      switch (actionId) {
        case 'BTN_OFF':
          state.theme = 'off';
          state.mModeActive = false;
          state.driveMode = 'ROAD';
          break;
        case 'BTN_THEME': {
          const i = THEMES.indexOf(state.theme);
          state.theme = THEMES[(i + 1) % THEMES.length];
          break;
        }
        case 'BTN_HUD': {
          const i = HUD_MODES.indexOf(state.hudMode);
          state.hudMode = HUD_MODES[(i + 1) % HUD_MODES.length];
          break;
        }
        case 'BTN_MEDIA':
          state.showMediaCard = !state.showMediaCard;
          break;
        case 'THEME_BLUE_RED':
          state.theme = 'blue_red';
          break;
        case 'THEME_M_TRICOLOUR':
          state.theme = 'm_tricolour';
          break;
        case 'THEME_ICE_WHITE':
          state.theme = 'ice_white';
          break;
        case 'THEME_NIGHT_AMBER':
          state.theme = 'night_amber';
          break;
        case 'THEME_OFF':
          state.theme = 'off';
          break;
        case 'M1_PRESS':
          state.mModeActive = true;
          state.driveMode = 'M1';
          break;
        case 'M2_PRESS':
          state.mModeActive = true;
          state.driveMode = 'TRACK';
          break;
        case 'M_OFF':
          state.mModeActive = false;
          state.driveMode = 'ROAD';
          break;
        default:
          break;
      }
      render();
    },
    getState() {
      return Object.assign({}, state);
    }
  };
}

if (typeof OnlineApp === 'function' && typeof RhmiApplication === 'function') {
  try {
    const appSpec = require('./kit/app-spec.json');
    const app = createApp({
      setText(id, text) {
        if (process && process.stdout) process.stdout.write(`[${id}] ${text}\n`);
      }
    });
    if (appSpec && app.onStart) app.onStart();
  } catch (_) {
    // Harness / runtime load
  }
}

module.exports = {
  THEMES,
  HUD_MODES,
  createApp,
  createDefaultState,
  getWheelMenuLine,
  getShounkiStatus,
  formatSummary
};
