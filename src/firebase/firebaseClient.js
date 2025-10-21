import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getAnalytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY,
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID,
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.REACT_APP_FIREBASE_APP_ID,
  measurementId: process.env.REACT_APP_FIREBASE_MEASUREMENT_ID,
};

const requiredFirebaseConfigKeys = [
  'apiKey',
  'authDomain',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
];

const missingFirebaseConfigKeys = requiredFirebaseConfigKeys.filter(
  (key) => !firebaseConfig[key]
);

const shouldInitialiseFirebase = missingFirebaseConfigKeys.length === 0;

let appInstance;
let authInstance;
let dbInstance;
let googleAuthProviderInstance;
let analyticsInstance;

if (shouldInitialiseFirebase) {
  appInstance = getApps().length ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  dbInstance = getFirestore(appInstance);
  googleAuthProviderInstance = new GoogleAuthProvider();
  googleAuthProviderInstance.setCustomParameters({ prompt: 'select_account' });
  if (firebaseConfig.measurementId && typeof window !== 'undefined') {
    try {
      analyticsInstance = getAnalytics(appInstance);
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.warn('Firebase Analytics could not be initialised.', error);
      }
    }
  }
} else {
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.warn(
      [
        'Firebase configuration is incomplete.',
        'Add the required env vars to enable Google sign-in:',
        ...missingFirebaseConfigKeys.map((key) => `- ${key}`),
      ].join('\n')
    );
  }
}

const signInWithGoogle = () => {
  if (!authInstance || !googleAuthProviderInstance) {
    return Promise.reject(
      new Error(
        'Firebase has not been initialised. Check your Firebase environment variables.'
      )
    );
  }

  return signInWithPopup(authInstance, googleAuthProviderInstance);
};

const signOut = () => {
  if (!authInstance) {
    return Promise.resolve();
  }

  return firebaseSignOut(authInstance);
};

export {
  appInstance as firebaseApp,
  authInstance as auth,
  dbInstance as firestore,
  analyticsInstance as analytics,
  googleAuthProviderInstance as googleAuthProvider,
  signInWithGoogle,
  signOut,
  missingFirebaseConfigKeys,
  shouldInitialiseFirebase as isFirebaseConfigured,
};
