import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { firestore } from './firebaseClient';

const ensureUserDocument = async (authUser) => {
  if (!firestore || !authUser || !authUser.uid) {
    return;
  }

  const userRef = doc(firestore, 'users', authUser.uid);
  let alreadyExists = false;

  try {
    const existingSnapshot = await getDoc(userRef);
    alreadyExists = existingSnapshot.exists();
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.warn('Unable to read user document from Firestore.', error);
    }
  }

  const providerIds =
    authUser.providerData?.map((provider) => provider?.providerId).filter(Boolean) || [];

  const userPayload = {
    displayName: authUser.displayName || null,
    email: authUser.email || null,
    photoURL: authUser.photoURL || null,
    providerIds,
    lastLoginAt: serverTimestamp(),
  };

  if (!alreadyExists) {
    userPayload.createdAt = serverTimestamp();
  }

  try {
    await setDoc(userRef, userPayload, { merge: true });
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.warn('Unable to upsert user document in Firestore.', error);
    }
  }
};

export { ensureUserDocument };
