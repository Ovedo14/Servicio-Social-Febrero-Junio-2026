import { app } from '../firebase/firebase.js';
import { getAuth, onIdTokenChanged, signOut } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, getDocs, getDoc, doc } from 'firebase/firestore';
import { normalizar, filtrar } from './modelo.js';

export const auth = getAuth(app);
export const db = getFirestore(app);
export async function exigirAdministrador() {
  const user = auth.currentUser;
  if (!user || (await user.getIdTokenResult()).claims.admin !== true) throw new Error('Se requiere una cuenta de administrador.');
}
export function observarSesion(callback, onError) { return onIdTokenChanged(auth, callback, onError); }
export function salir() { return signOut(auth); }
export function observarParticipantes(onData, onError) {
  return onSnapshot(collection(db, 'participantes'), {includeMetadataChanges:true}, snapshot => {
    if (snapshot.metadata.fromCache) return; // No mostrar un caché vacío como lectura confirmada.
    onData(snapshot.docs.map(d => normalizar(d.id, d.data())));
  }, onError);
}
export async function obtenerParticipantes(filtros = {}) {
  await exigirAdministrador();
  const snapshot = await getDocs(collection(db, 'participantes'));
  return filtrar(snapshot.docs.map(d => normalizar(d.id, d.data())), filtros);
}
export async function obtenerParticipante(id) {
  await exigirAdministrador();
  const snapshot = await getDoc(doc(db, 'participantes', id));
  return snapshot.exists() ? normalizar(snapshot.id, snapshot.data()) : undefined;
}
