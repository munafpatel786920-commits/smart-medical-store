
'use client';

import React, { useMemo } from 'react';
import { FirebaseProvider } from './provider';
import { firebaseApp, auth, firestore } from './config';

export const FirebaseClientProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const values = useMemo(() => ({
    firebaseApp,
    auth,
    firestore,
  }), []);

  return (
    <FirebaseProvider {...values}>
      {children}
    </FirebaseProvider>
  );
};
