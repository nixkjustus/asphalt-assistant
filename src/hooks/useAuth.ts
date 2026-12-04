import { useState, useEffect, useCallback } from 'react';
import type { User, UserRole, PermissionsMap, ModuleName } from '../types';
import { DEFAULT_PERMISSIONS } from '../types';
import { v4 as uuidv4 } from 'uuid';

const USERS_KEY = 'bg_users';
const SESSION_KEY = 'bg_session';

export async function hashPassword(password: string): Promise<string> {
  try {
    const enc = new TextEncoder().encode(password);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let hash = 0;
    for (let i = 0; i < password.length; i++) {
      const char = password.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(32, '0');
  }
}

function loadUsers(): User[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function saveUsers(users: User[]) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch (e) {
    console.warn('Failed to save users', e);
  }
}

function loadSession(): { userId: string } | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}

function saveSession(userId: string | null) {
  try {
    if (userId) localStorage.setItem(SESSION_KEY, JSON.stringify({ userId }));
    else localStorage.removeItem(SESSION_KEY);
    // Dispatch event so CompanyInfo and AppData know user changed and reload per-user data
    try {
      window.dispatchEvent(new CustomEvent('bg_session_changed', { detail: { userId } }));
      window.dispatchEvent(new Event('storage'));
    } catch {}
  } catch {}
}

function normalizeUserTenants(input: User[]): User[] {
  const admins = input.filter(u => u.role === 'admin');
  const legacyOwner = admins.find(u => u.email?.toLowerCase() === 'justusasphalt@gmail.com' || u.username?.toLowerCase() === 'admin');
  return input.map(u => {
    if (u.tenantId) return u;
    if (u.role === 'admin') return { ...u, tenantId: u.id };
    const createdByAdmin = admins.find(a => a.id === u.createdBy);
    const fallbackAdmin = admins.length === 1 ? admins[0] : legacyOwner;
    return { ...u, tenantId: createdByAdmin?.id || fallbackAdmin?.id || u.id };
  });
}

// Cloud sync helpers for users
async function cloudGetUsers(tenantId: string, actor: User): Promise<User[] | null> {
  try {
    if (!navigator.onLine || !tenantId) return null;
    const res = await fetch(`/.netlify/functions/users?tenantId=${encodeURIComponent(tenantId)}`, {
      method: 'GET',
      headers: { 'X-Actor-Id': actor.id, 'X-Actor-Password-Hash': actor.passwordHash },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data)) return data;
    return null;
  } catch {
    return null;
  }
}

async function cloudCreateUser(user: User, actor?: User): Promise<boolean> {
  try {
    if (!navigator.onLine) return false;
    const res = await fetch('/.netlify/functions/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'create', user, actorId: actor?.id, actorPasswordHash: actor?.passwordHash }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function cloudUpdateUser(user: User, actor?: User): Promise<boolean> {
  try {
    if (!navigator.onLine) return false;
    const res = await fetch('/.netlify/functions/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update', user, actorId: actor?.id, actorPasswordHash: actor?.passwordHash }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function cloudDeleteUser(userId: string, tenantId: string, actor?: User): Promise<boolean> {
  try {
    if (!navigator.onLine) return false;
    const res = await fetch('/.netlify/functions/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', tenantId, user: { id: userId, tenantId }, actorId: actor?.id, actorPasswordHash: actor?.passwordHash }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function cloudLogin(username: string, passwordHash: string): Promise<User | null> {
  try {
    if (!navigator.onLine) return null;
    const res = await fetch('/.netlify/functions/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', username, passwordHash }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.success && data.user) return data.user;
    return null;
  } catch {
    return null;
  }
}

export function useAuth() {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Load only the signed-in account's users from cloud. Never fetch the global user directory.
  useEffect(() => {
    const init = async () => {
      let loaded = normalizeUserTenants(loadUsers());
      const session = loadSession();
      let active = session ? loaded.find(u => u.id === session.userId && u.isActive) || null : null;

      // On a fresh install, resolve the platform's built-in admin from cloud first.
      // This avoids creating a different random admin identity on every device.
      if (loaded.length === 0) {
        const defaultHash = await hashPassword('BlackGold123');
        const cloudAdmin = navigator.onLine ? await cloudLogin('admin', defaultHash) : null;
        if (cloudAdmin) {
          const tenantId = cloudAdmin.tenantId || cloudAdmin.id;
          loaded = await cloudGetUsers(tenantId, cloudAdmin) || [cloudAdmin];
          loaded = normalizeUserTenants(loaded).filter(u => u.tenantId === tenantId);
          if (!loaded.some(u => u.id === cloudAdmin.id)) loaded.unshift({ ...cloudAdmin, tenantId });
          active = null;
        } else {
          const id = uuidv4();
          const admin: User = {
            id,
            tenantId: id,
            username: 'admin',
            passwordHash: defaultHash,
            displayName: 'Owner - Black Gold',
            email: 'justusasphalt@gmail.com',
            role: 'admin',
            permissions: DEFAULT_PERMISSIONS.admin,
            isActive: true,
            createdAt: new Date().toISOString(),
          };
          loaded = [admin];
          saveUsers(loaded);
          if (navigator.onLine) await cloudCreateUser(admin);
          console.log('Default admin initialized for this account.');
        }
      } else if (active) {
        const tenantId = active.tenantId || active.id;
        active = { ...active, tenantId };
        const localAccountUsers = loaded.filter(u => u.tenantId === tenantId).map(u => ({ ...u, tenantId }));
        if (navigator.onLine) {
          const cloudUsers = await cloudGetUsers(tenantId, active);
          if (cloudUsers) {
            const cloudIds = new Set(cloudUsers.map(u => u.id));
            // Migrate this account's pre-tenant local roster to its own scoped cloud list.
            for (const localUser of localAccountUsers) {
              if (!cloudIds.has(localUser.id)) {
                const selfRegisteringOwner = localUser.id === tenantId && localUser.role === 'admin' && localUser.id === active.id;
                await cloudCreateUser(localUser, selfRegisteringOwner ? undefined : active);
              }
            }
            const byId = new Map<string, User>();
            localAccountUsers.forEach(u => byId.set(u.id, u));
            cloudUsers.forEach(u => {
              if ((u.tenantId || tenantId) === tenantId) byId.set(u.id, { ...u, tenantId });
            });
            loaded = Array.from(byId.values());
          } else {
            loaded = localAccountUsers;
          }
        } else {
          loaded = localAccountUsers;
        }
        if (!loaded.some(u => u.id === active!.id)) loaded.unshift(active);
        saveUsers(loaded);
      }

      setUsers(loaded);
      const restored = active || (session ? loaded.find(u => u.id === session.userId && u.isActive) || null : null);
      if (restored) setCurrentUser(restored);
      setLoading(false);
    };
    init();
  }, []);

  // Persist users when changed
  useEffect(() => {
    if (!loading && users.length > 0) {
      saveUsers(users);
    }
  }, [users, loading]);

  const login = useCallback(async (username: string, password: string): Promise<{ success: boolean; message?: string; user?: User }> => {
    const hash = await hashPassword(password);

    // Prefer the cloud credential match while online so a stale local account with
    // the same username can never select the wrong company's owner record.
    let user: User | null = navigator.onLine ? await cloudLogin(username, hash) : null;
    if (user) {
      const tenantId = user.tenantId || user.id;
      user = { ...user, tenantId, lastLoginAt: new Date().toISOString() };
      let accountUsers = await cloudGetUsers(tenantId, user);
      if (!accountUsers) accountUsers = users.filter(u => u.tenantId === tenantId);
      const byId = new Map<string, User>();
      normalizeUserTenants(accountUsers).filter(u => u.tenantId === tenantId).forEach(u => byId.set(u.id, { ...u, tenantId }));
      byId.set(user.id, user);
      const scopedUsers = Array.from(byId.values());
      setUsers(scopedUsers);
      saveUsers(scopedUsers);
      setCurrentUser(user);
      saveSession(user.id);
      return { success: true, user };
    }

    // Offline fallback: only accept a local user when both the login and password hash match.
    const localUser = users.find(u =>
      (u.username.toLowerCase() === username.toLowerCase() || u.email.toLowerCase() === username.toLowerCase()) &&
      u.isActive && u.passwordHash === hash
    );
    if (!localUser) {
      return { success: false, message: 'User not found or password incorrect. If this account was created on another device, connect to the internet and try again.' };
    }
    const tenantId = localUser.tenantId || localUser.id;
    const updatedUser = { ...localUser, tenantId, lastLoginAt: new Date().toISOString() };
    const scopedUsers = normalizeUserTenants(users).filter(u => u.tenantId === tenantId).map(u => ({ ...u, tenantId }));
    if (!scopedUsers.some(u => u.id === updatedUser.id)) scopedUsers.unshift(updatedUser);
    setUsers(scopedUsers);
    saveUsers(scopedUsers);
    setCurrentUser(updatedUser);
    saveSession(updatedUser.id);
    if (navigator.onLine && updatedUser.role === 'admin') await cloudCreateUser(updatedUser, updatedUser);
    return { success: true, user: updatedUser };
  }, [users]);

  const logout = useCallback(() => {
    setCurrentUser(null);
    saveSession(null);
  }, []);

  const createUser = useCallback(async (data: { username: string; password: string; displayName: string; email: string; role: UserRole; permissions?: PermissionsMap }, createdById?: string): Promise<{ success: boolean; message?: string; user?: User }> => {
    if (users.some(u => u.username.toLowerCase() === data.username.toLowerCase())) {
      return { success: false, message: 'Username already exists' };
    }
    if (data.email && users.some(u => u.email && u.email.toLowerCase() === data.email.toLowerCase())) {
      return { success: false, message: 'Email already exists' };
    }

    const hash = await hashPassword(data.password);
    const perms = data.permissions || DEFAULT_PERMISSIONS[data.role] || DEFAULT_PERMISSIONS.viewer;

    const newUser: User = {
      id: uuidv4(),
      username: data.username.trim(),
      passwordHash: hash,
      displayName: data.displayName.trim() || data.username,
      email: data.email.trim(),
      role: data.role,
      permissions: perms,
      isActive: true,
      createdAt: new Date().toISOString(),
      createdBy: createdById || currentUser?.id,
      tenantId: currentUser?.tenantId || currentUser?.id,
    };

    setUsers(prev => [...prev, newUser]);
    
    // Sync to cloud
    if (navigator.onLine) {
      await cloudCreateUser(newUser, currentUser || undefined);
    }
    
    return { success: true, user: newUser };
  }, [users, currentUser]);

  const updateUser = useCallback(async (id: string, patch: Partial<User> & { password?: string }): Promise<{ success: boolean; message?: string }> => {
    const user = users.find(u => u.id === id);
    if (!user) return { success: false, message: 'User not found' };

    let newPerms = patch.permissions || user.permissions;
    if (patch.role && patch.role !== 'custom' && patch.role !== user.role && !patch.permissions) {
      newPerms = DEFAULT_PERMISSIONS[patch.role];
    }

    let newHash = user.passwordHash;
    if (patch.password && patch.password.trim().length > 0) {
      newHash = await hashPassword(patch.password);
    }

    const updated = {
      ...user,
      ...patch,
      passwordHash: newHash,
      permissions: newPerms,
    };
    // @ts-ignore
    delete updated.password;

    setUsers(prev => prev.map(u => u.id === id ? updated : u));

    if (currentUser?.id === id) {
      setCurrentUser(updated);
    }

    if (navigator.onLine) {
      await cloudUpdateUser(updated, currentUser || undefined);
    }

    return { success: true };
  }, [users, currentUser]);

  const deleteUser = useCallback((id: string): { success: boolean; message?: string } => {
    const user = users.find(u => u.id === id);
    if (!user) return { success: false, message: 'User not found' };
    if (user.role === 'admin' && users.filter(u => u.role === 'admin' && u.isActive).length <= 1) {
      return { success: false, message: 'Cannot delete last active admin' };
    }
    if (currentUser?.id === id) {
      return { success: false, message: 'Cannot delete yourself' };
    }
    setUsers(prev => prev.filter(u => u.id !== id));
    
    if (navigator.onLine) {
      cloudDeleteUser(id, user.tenantId || currentUser?.tenantId || currentUser?.id || '', currentUser || undefined);
    }
    
    return { success: true };
  }, [users, currentUser]);

  const toggleActive = useCallback((id: string): { success: boolean; message?: string } => {
    const user = users.find(u => u.id === id);
    if (!user) return { success: false, message: 'User not found' };
    if (user.role === 'admin' && users.filter(u => u.role === 'admin' && u.isActive).length <= 1 && user.isActive) {
      return { success: false, message: 'Cannot deactivate last admin' };
    }
    const updated = { ...user, isActive: !user.isActive };
    setUsers(prev => prev.map(u => u.id === id ? updated : u));
    
    if (navigator.onLine) {
      cloudUpdateUser(updated, currentUser || undefined);
    }
    
    return { success: true };
  }, [users, currentUser]);

  const can = useCallback((module: ModuleName, action: keyof PermissionsMap[ModuleName]): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin') return true;
    const perm = currentUser.permissions[module];
    if (!perm) return false;
    return !!perm[action];
  }, [currentUser]);

  const canViewModule = useCallback((module: ModuleName) => can(module, 'view'), [can]);

  return {
    loading,
    users,
    currentUser,
    login,
    logout,
    createUser,
    updateUser,
    deleteUser,
    toggleActive,
    can,
    canViewModule,
    isAdmin: currentUser?.role === 'admin',
  };
}
