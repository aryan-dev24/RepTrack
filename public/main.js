// RepTrack — Vite entry point
// lib.js runs as a UMD IIFE and sets window.GL before the inline <script> runs.
// This module loads Firebase, bootstraps state from Firestore, then hands off.

import './lib.js'; // sets window.GL via IIFE
import { saveToCloud, loadFromCloud, subscribeCloud, GYM_ID } from './firebase.js';

window.GYM_ID = GYM_ID;

// Expose cloud save (called by save() in inline script after debounce)
window._cloudSave = async (state) => {
  try {
    await saveToCloud(state);
    window._showSyncStatus?.('☁️ Saved', '#10b981');
  } catch (e) {
    window._showSyncStatus?.('⚠️ Save failed', '#ef4444');
  }
};

// Bootstrap: load from Firestore, then start real-time sync
async function bootstrap() {
  let loaded = false;

  try {
    const cloudState = await loadFromCloud();
    if (cloudState) {
      const norm = GL.normalize(cloudState);
      if (!norm.paymentProofs) norm.paymentProofs = [];
      if (!norm.settings.offers) norm.settings.offers = [];
      // Overwrite S (declared in inline script but not yet used at this point)
      window.S = norm;
      try { localStorage.setItem('reptrack', JSON.stringify(norm)); } catch(_){}
      loaded = true;
    }
  } catch (e) {
    console.warn('Cloud bootstrap failed, using localStorage:', e.message);
  }

  if (!loaded) {
    // Migrate plateline → reptrack
    try {
      const old = localStorage.getItem('plateline');
      if (old && !localStorage.getItem('reptrack')) {
        localStorage.setItem('reptrack', old);
        localStorage.removeItem('plateline');
      }
    } catch(_){}
    // Load localStorage
    try {
      const r = localStorage.getItem('reptrack');
      if (r) {
        const norm = GL.normalize(JSON.parse(r));
        if (!norm.paymentProofs) norm.paymentProofs = [];
        if (!norm.settings.offers) norm.settings.offers = [];
        window.S = norm;
        // Push to cloud on first time
        saveToCloud(norm).catch(() => {});
      }
    } catch(_){}
  }

  // Real-time listener — another device saved
  subscribeCloud((remote) => {
    try {
      const norm = GL.normalize(remote);
      if (!norm.paymentProofs) norm.paymentProofs = [];
      if (!norm.settings.offers) norm.settings.offers = [];
      window.S = norm;
      try { localStorage.setItem('reptrack', JSON.stringify(norm)); } catch(_){}
      if (typeof renderAll === 'function') renderAll();
      window._showSyncStatus?.('🔄 Synced from cloud', '#3b82f6');
    } catch(e) { console.warn('Sync apply failed:', e); }
  });
}

// Run before DOM scripts fire (module is deferred by default)
// The inline <script> at bottom of body also runs after modules settle.
bootstrap().catch(console.error);
