import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  isFirebaseConfigured,
  missingFirebaseConfigKeys,
  signInWithGoogle,
  signOut as signOutFromFirebase,
} from '../firebase/firebaseClient';
import { ensureUserDocument } from '../firebase/userRepository';

const AuthContext = createContext({
  user: null,
  loading: false,
  error: null,
  signIn: async () => {},
  signOut: async () => {},
  isConfigured: false,
  missingConfig: [],
});

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return () => {};
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
      if (nextUser) {
        ensureUserDocument(nextUser);
      }
    });

    return unsubscribe;
  }, [auth, isFirebaseConfigured]);

  const signIn = useCallback(async () => {
    setError(null);

    if (!isFirebaseConfigured) {
      setError(
        new Error('Firebase is not configured. Add environment variables first.')
      );
      return;
    }

    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err);
    }
  }, [isFirebaseConfigured]);

  const signOut = useCallback(async () => {
    setError(null);

    if (!isFirebaseConfigured) {
      return;
    }

    try {
      await signOutFromFirebase();
    } catch (err) {
      setError(err);
    }
  }, [isFirebaseConfigured]);

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      signIn,
      signOut,
      isConfigured: isFirebaseConfigured,
      missingConfig: missingFirebaseConfigKeys,
    }),
    [
      user,
      loading,
      error,
      signIn,
      signOut,
      isFirebaseConfigured,
      missingFirebaseConfigKeys,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

const useAuth = () => useContext(AuthContext);

export { AuthProvider, useAuth };
