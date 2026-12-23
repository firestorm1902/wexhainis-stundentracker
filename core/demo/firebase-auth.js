/* Übungsmodus: Anmeldung ist vorgegeben (kein echtes Konto) */
import { ME, ready } from './store.js';
const user = { uid: ME, email: 'du@uebung.example', isAnonymous: false, emailVerified: true, metadata: {}, providerData: [], getIdToken: async () => 'uebung', reload: async () => {} };
const AUTH = { get currentUser() { return user; } };
const bye = async () => { dispatchEvent(new Event('demo-exit')); };
const no = async () => { throw Object.assign(new Error('In der Übung nicht möglich.'), { code: 'auth/operation-not-allowed' }); };
export const getAuth = () => AUTH;
export const onAuthStateChanged = (a, cb) => { ready.then(() => cb(user)); return () => {}; };
export const signOut = bye, signInWithEmailAndPassword = async () => ({ user }), createUserWithEmailAndPassword = no, sendPasswordResetEmail = async () => {}, updatePassword = async () => {}, reauthenticateWithCredential = async () => {}, deleteUser = no;
export const EmailAuthProvider = { credential: (email, pw) => ({ email, pw }) };
