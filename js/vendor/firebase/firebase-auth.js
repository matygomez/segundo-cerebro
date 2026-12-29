const u = { uid: 'demo', email: 'tu@mail.com', displayName: 'Matías' };
export const indexedDBLocalPersistence = {}, browserLocalPersistence = {};
export function initializeAuth() { return { currentUser: u, authStateReady: async () => {}, onAuthStateChanged(cb) { setTimeout(() => cb(u)); } }; }
export async function signInWithEmailAndPassword() {}
export async function signOut() {}
export async function updateProfile() {}
export async function sendPasswordResetEmail() {}
