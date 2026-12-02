// RepTrack — Firebase Firestore sync
// All gym data lives in: reptrack-gym / gyms / {gymId} / data (single document)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDYniGF_tMDAIou4nmT4Z0M4RdZ_0mzcOQ",
  authDomain: "reptrack-gym.firebaseapp.com",
  projectId: "reptrack-gym",
  storageBucket: "reptrack-gym.firebasestorage.app",
  messagingSenderId: "126356470420",
  appId: "1:126356470420:web:bba2ea5945c17fc9379281"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// gymId: stored in localStorage so each gym has its own Firestore doc.
// First-time setup: a new random ID is created and saved.
function getGymId() {
  try {
    let id = localStorage.getItem('reptrack-gymid');
    if (!id) {
      id = 'gym-' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem('reptrack-gymid', id);
    }
    return id;
  } catch (_) {
    return 'gym-default';
  }
}

const GYM_ID = getGymId();
const dataRef = () => doc(db, 'gyms', GYM_ID, 'data', 'state');

// Save full state to Firestore (debounced by caller)
export async function saveToCloud(state) {
  try {
    // Strip screenshots before cloud save (Firestore 1MB doc limit)
    const stripped = JSON.parse(JSON.stringify(state));
    if (stripped.paymentProofs) {
      stripped.paymentProofs.forEach(p => {
        if (p.screenshot && p.screenshot.length > 10000) delete p.screenshot;
      });
    }
    await setDoc(dataRef(), { state: stripped, updatedAt: Date.now() });
  } catch (e) {
    console.warn('Cloud save failed:', e.message);
  }
}

// Load state once from Firestore
export async function loadFromCloud() {
  try {
    const snap = await getDoc(dataRef());
    if (snap.exists()) return snap.data().state || null;
  } catch (e) {
    console.warn('Cloud load failed:', e.message);
  }
  return null;
}

// Real-time listener — calls cb(state) whenever another device saves
export function subscribeCloud(cb) {
  return onSnapshot(dataRef(), (snap) => {
    if (snap.exists()) {
      const s = snap.data().state;
      if (s) cb(s);
    }
  }, (e) => console.warn('Snapshot error:', e.message));
}

export { GYM_ID };
