
'use client';

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { FirebaseApp } from 'firebase/app';
import { 
  Firestore, 
  doc, 
  onSnapshot, 
  DocumentData, 
} from 'firebase/firestore';
import { Auth, User, onAuthStateChanged } from 'firebase/auth';
import { 
  DEMO_STORE_ID, 
  DEMO_STORE_DATA, 
  DEMO_PROFILE, 
  DEMO_MODE_STORAGE_KEY, 
  STORE_ID_KEY, 
  ADMIN_OVERRIDE_KEY,
  activateDemoMode,
  deactivateDemoMode
} from '@/lib/demo-data';

interface FirebaseContextProps {
  firebaseApp: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
  user: User | null;
  profile: DocumentData | null;
  storeData: DocumentData | null;
  isLoadingSession: boolean;
  adminOverrideStoreId: string | null;
  setAdminOverrideStoreId: (id: string | null) => void;
  stableStoreId: string | null;
  isDemo: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
}

const FirebaseContext = createContext<FirebaseContextProps | undefined>(undefined);

export const FirebaseProvider: React.FC<{
  firebaseApp: FirebaseApp,
  firestore: Firestore,
  auth: Auth,
  children: React.ReactNode
}> = ({ firebaseApp, firestore, auth, children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DocumentData | null>(null);
  const [storeData, setStoreData] = useState<DocumentData | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  
  const [localStoreId, setLocalStoreId] = useState<string | null>(null);
  const [adminOverrideStoreId, setAdminOverrideStoreIdState] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(STORE_ID_KEY);
      const override = localStorage.getItem(ADMIN_OVERRIDE_KEY);
      const demoStored = localStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true';

      setIsDemoMode(demoStored);
      
      if (stored && !stored.includes('"') && !stored.includes('@')) {
        setLocalStoreId(stored);
      }
      if (override && !override.includes('"') && !override.includes('@')) {
        setAdminOverrideStoreIdState(override);
      }
    }
  }, []);

  const enterDemoMode = useCallback(() => {
    activateDemoMode();
    setLocalStoreId(null);
    setAdminOverrideStoreIdState(null);
    setIsDemoMode(true);
  }, []);

  const exitDemoMode = useCallback(() => {
    deactivateDemoMode();
    setLocalStoreId(null);
    setAdminOverrideStoreIdState(null);
    setIsDemoMode(false);
  }, []);

  const isDemo = !user && isDemoMode;

  const stableStoreId = useMemo(() => {
    if (isDemo) return DEMO_STORE_ID;
    const id = adminOverrideStoreId || profile?.storeId || localStoreId;
    if (!id || id === 'null' || id === 'undefined' || id.includes('"') || id.includes('@')) {
      return null;
    }
    return id;
  }, [isDemo, adminOverrideStoreId, profile?.storeId, localStoreId]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser && typeof window !== 'undefined') {
        localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
        setIsDemoMode(false);
      }
      setIsAuthChecking(false);
    });
    return () => unsubscribe();
  }, [auth]);

  useEffect(() => {
    if (isDemo) {
      setProfile(DEMO_PROFILE);
      return;
    }
    if (!user) {
      setProfile(null);
      return;
    }
    const profileRef = doc(firestore, "users", user.uid);
    const unsubProfile = onSnapshot(profileRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setProfile(data);
        if (data.storeId && typeof window !== 'undefined') {
          const sid = String(data.storeId);
          if (!sid.includes('"') && !sid.includes('@')) {
            localStorage.setItem(STORE_ID_KEY, sid);
            setLocalStoreId(sid);
          }
        }
      }
    }, (err) => {
      console.error("Profile sync error:", err);
    });
    return () => unsubProfile();
  }, [firestore, user, isDemo]);

  useEffect(() => {
    if (isDemo) {
      setStoreData(DEMO_STORE_DATA);
      return;
    }
    if (!stableStoreId || !user) {
      setStoreData(null);
      return;
    }
    
    try {
      const storeRef = doc(firestore, "stores", stableStoreId);
      const unsubStore = onSnapshot(storeRef, (snap) => {
        if (snap.exists()) {
          setStoreData({ ...snap.data(), id: snap.id });
        }
      }, (err) => {
        console.warn("Provider Store Sync Warning:", err.message);
      }); 
      return () => unsubStore();
    } catch (e) {
      console.error("Provider Reference Error:", e);
    }
  }, [firestore, stableStoreId, user, isDemo]);

  const setAdminOverrideStoreId = (id: string | null) => {
    if (typeof window !== 'undefined') {
      if (id && !id.includes('"') && !id.includes('@')) {
        localStorage.setItem(ADMIN_OVERRIDE_KEY, id);
        setAdminOverrideStoreIdState(id);
      } else {
        localStorage.removeItem(ADMIN_OVERRIDE_KEY);
        setAdminOverrideStoreIdState(null);
      }
    }
  };

  const value = useMemo(() => ({ 
    firebaseApp, firestore, auth, user, profile, storeData, 
    isLoadingSession: isAuthChecking,
    adminOverrideStoreId, setAdminOverrideStoreId, stableStoreId,
    isDemo, enterDemoMode, exitDemoMode
  }), [firebaseApp, firestore, auth, user, profile, storeData, isAuthChecking, adminOverrideStoreId, stableStoreId, isDemo, enterDemoMode, exitDemoMode]);

  return (
    <FirebaseContext.Provider value={value}>
      {children}
    </FirebaseContext.Provider>
  );
};

export const useFirebase = () => {
  const context = useContext(FirebaseContext);
  if (!context) throw new Error('useFirebase context error');
  return context;
};

export const useFirestore = () => useFirebase().firestore;
export const useAuth = () => useFirebase().auth;
export const useFirebaseApp = () => useFirebase().firebaseApp;

export const useSession = () => {
  const session = useFirebase();
  const isDemo = session?.isDemo ?? false;
  const user = session?.user ?? null;
  const profile = session?.profile ?? null;

  const isSuperAdmin = !isDemo && (user?.email?.toLowerCase() === "patelmunaf90@gmail.com" || profile?.role === 'super-admin');

  return { 
    user, 
    profile, 
    isLoadingSession: session?.isLoadingSession ?? false, 
    storeId: session?.stableStoreId ?? null, 
    storeData: session?.storeData ?? null,
    isAuthenticated: !!user || isDemo, 
    isSuperAdmin, 
    isDemo,
    enterDemoMode: typeof session?.enterDemoMode === 'function' ? session.enterDemoMode : activateDemoMode,
    exitDemoMode: typeof session?.exitDemoMode === 'function' ? session.exitDemoMode : deactivateDemoMode,
    adminOverrideStoreId: session?.adminOverrideStoreId ?? null, 
    setAdminOverrideStoreId: session?.setAdminOverrideStoreId ?? (() => {})
  };
};
