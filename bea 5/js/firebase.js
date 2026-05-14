// Firebase ESM imports — using v10 modular SDK from gstatic CDN.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js"
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js"
import {
  getDatabase,
  ref,
  get,
  set,
  update,
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-database.js"

const firebaseConfig = {
  apiKey: "AIzaSyDjmcE7CiKrNpSnu20gFB2cG620HU36Zqg",
  authDomain: "gen-lang-client-0836251512.firebaseapp.com",
  databaseURL: "https://gen-lang-client-0836251512-default-rtdb.firebaseio.com",
  projectId: "gen-lang-client-0836251512",
  storageBucket: "gen-lang-client-0836251512.firebasestorage.app",
  messagingSenderId: "811711024905",
  appId: "1:811711024905:web:b805531d56342ba41b8dd8",
  measurementId: "G-CEGJCJ914Y",
}

const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getDatabase(app)
export const GOOGLE_SERVICE_SCOPES = {
  gmail: [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send',
  ],
  calendar: [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/calendar.events',
  ],
  tasks: [
    'https://www.googleapis.com/auth/tasks',
  ],
  drive: [
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/drive.file',
  ],
  sheets: [
    'https://www.googleapis.com/auth/spreadsheets',
  ],
  slides: [
    'https://www.googleapis.com/auth/presentations',
  ],
}

export function createGoogleProviderForScopes(serviceNames = []) {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'consent select_account' })

  const requested = Array.isArray(serviceNames) && serviceNames.length
    ? serviceNames
    : Object.keys(GOOGLE_SERVICE_SCOPES)

  const seen = new Set()
  requested.forEach((service) => {
    ;(GOOGLE_SERVICE_SCOPES[service] || []).forEach((scope) => {
      if (seen.has(scope)) return
      seen.add(scope)
      provider.addScope(scope)
    })
  })

  return provider
}

// Default provider kept for older code paths. New auth flow builds this from selected checkboxes.
export const googleProvider = createGoogleProviderForScopes(Object.keys(GOOGLE_SERVICE_SCOPES))

export {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  ref,
  get,
  set,
  update,
}
