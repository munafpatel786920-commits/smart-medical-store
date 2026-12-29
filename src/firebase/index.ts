
'use client';

import { useMemo } from 'react';
import { firebaseApp, auth, firestore } from './config';
import { errorEmitter } from './error-emitter';
import { FirestorePermissionError, type SecurityRuleContext } from './errors';
import { useCollection } from './firestore/use-collection';

export function getFirebase() {
  return { app: firebaseApp, auth, firestore };
}

// Utility to stabilize Firebase references in effects
export function useMemoFirebase<T>(factory: () => T, deps: any[]): T {
  return useMemo(factory, deps);
}

export { 
  errorEmitter, 
  FirestorePermissionError, 
  useCollection,
  firebaseApp,
  auth,
  firestore
};

export { FirebaseClientProvider } from './client-provider';
export { useFirestore, useAuth, useFirebaseApp, useSession } from './provider';

export type { SecurityRuleContext };
