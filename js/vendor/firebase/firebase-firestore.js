export const getFirestore = () => ({}); export const collection = () => ({}); export const doc = () => ({});
export const where = () => ({}); export const query = () => ({}); export const Timestamp = { fromMillis: (ms) => ({ ms }) };
export const serverTimestamp = () => 0;
export async function getDocs() { return { docs: [] }; }
export function writeBatch() { return { set() {}, commit: async () => {} }; }
export function onSnapshot() { return () => {}; }
