"use client";

import { useState, useEffect } from 'react';
import { onIdTokenChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useHasMounted } from './use-has-mounted';

export type UserRole = 'Admin' | 'Manager' | 'Staff' | 'Customer';

export type AuthUser = FirebaseUser;

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [role, setRole] = useState<UserRole | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const hasMounted = useHasMounted();

  const fetchUserRole = async (firebaseUser: FirebaseUser): Promise<UserRole | undefined> => {
    try {
      const token = await firebaseUser.getIdToken();
      const resMe = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resMe.ok) {
        const data = await resMe.json();
        if (data.role) return data.role as UserRole;
      }
    } catch {}
    return undefined;
  };

  useEffect(() => {
    if (!hasMounted) return;

    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const resolvedRole = await fetchUserRole(firebaseUser);
        setUser(firebaseUser);
        setRole(resolvedRole);
      } else {
        setUser(null);
        setRole(undefined);
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [hasMounted]);

  return { user, role, isLoading: isLoading || !hasMounted };
}
