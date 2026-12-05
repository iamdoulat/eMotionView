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
  const [permissions, setPermissions] = useState<string[] | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const hasMounted = useHasMounted();

  const fetchUserAccess = async (
    firebaseUser: FirebaseUser
  ): Promise<{ role?: UserRole; permissions?: string[] }> => {
    try {
      const token = await firebaseUser.getIdToken();
      const resMe = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resMe.ok) {
        const data = await resMe.json();
        return {
          role: data.role as UserRole | undefined,
          permissions: Array.isArray(data.permissions) ? (data.permissions as string[]) : undefined,
        };
      }
    } catch {}
    return {};
  };

  useEffect(() => {
    if (!hasMounted) return;

    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const access = await fetchUserAccess(firebaseUser);
        setUser(firebaseUser);
        setRole(access.role);
        setPermissions(access.permissions);
      } else {
        setUser(null);
        setRole(undefined);
        setPermissions(undefined);
      }
      setIsLoading(false);
    });

    return () => unsubscribe();
  }, [hasMounted]);

  return { user, role, permissions, isLoading: isLoading || !hasMounted };
}
