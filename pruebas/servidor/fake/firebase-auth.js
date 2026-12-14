const cbs = [];
const leer = () => JSON.parse(localStorage.getItem('fakeUser') || 'null');
export const indexedDBLocalPersistence = {}, browserLocalPersistence = {};
export function initializeAuth() { return { get currentUser() { return leer(); }, authStateReady: async () => {}, onAuthStateChanged(cb) { cbs.push(cb); setTimeout(() => cb(leer())); } }; }
export async function signInWithEmailAndPassword(au, mail, clave) {
  if (clave !== 'bien') throw Object.assign(new Error('x'), { code: 'auth/invalid-credential' });
  localStorage.setItem('fakeUser', JSON.stringify({ uid: 'u1', email: mail })); cbs.forEach(c => c(leer()));
}
export async function signOut() { localStorage.removeItem('fakeUser'); cbs.forEach(c => c(null)); }
export async function updateProfile(u, { displayName }) { const x = leer(); x.displayName = displayName; localStorage.setItem('fakeUser', JSON.stringify(x)); Object.assign(u, x); }
export async function sendPasswordResetEmail(au, mail) { localStorage.setItem('fakeReset', mail); }
