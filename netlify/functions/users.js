import { getStore } from '@netlify/blobs';

export default async (req, context) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-Actor-Id, X-Actor-Password-Hash',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS, DELETE',
    'Content-Type': 'application/json',
  };

  if (req.method === 'OPTIONS') return new Response('', { status: 200, headers });

  let store;
  try { store = getStore({ name: 'users', consistency: 'strong' }); }
  catch { try { store = getStore('users'); } catch (e) { return new Response(JSON.stringify({ error: 'Blob init failed: ' + e.message }), { status: 500, headers }); } }

  async function getAll() {
    try { const data = await store.get('list', { type: 'json' }); return Array.isArray(data) ? data : []; }
    catch {
      try {
        const raw = await store.get('list');
        if (!raw) return [];
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return Array.isArray(parsed) ? parsed : [];
      } catch { return []; }
    }
  }
  async function setAll(list) {
    try { await store.setJSON('list', list); }
    catch { await store.set('list', JSON.stringify(list)); }
  }
  function withTenantIds(users) {
    const admins = users.filter(u => u?.role === 'admin');
    const legacyOwner = admins.find(u => u.email?.toLowerCase() === 'justusasphalt@gmail.com' || u.username?.toLowerCase() === 'admin');
    return users.map(u => {
      if (u.tenantId) return u;
      if (u.role === 'admin') return { ...u, tenantId: u.id };
      const creator = admins.find(a => a.id === u.createdBy);
      const fallback = admins.length === 1 ? admins[0] : legacyOwner;
      return { ...u, tenantId: creator?.id || fallback?.id || u.id };
    });
  }
  async function getNormalizedUsers() {
    const raw = await getAll();
    const normalized = withTenantIds(raw);
    if (normalized.some((u, i) => u.tenantId !== raw[i]?.tenantId)) await setAll(normalized);
    return normalized;
  }
  function findActor(users, tenantId, actorId, actorPasswordHash) {
    if (!tenantId || !actorId || !actorPasswordHash) return null;
    return users.find(u => u.id === actorId && u.tenantId === tenantId && u.passwordHash === actorPasswordHash && u.isActive) || null;
  }

  // Never return the global directory. A tenant ID is required for every roster read.
  if (req.method === 'GET') {
    const tenantId = new URL(req.url).searchParams.get('tenantId');
    if (!tenantId) return new Response(JSON.stringify({ error: 'tenantId is required' }), { status: 400, headers });
    const allUsers = await getNormalizedUsers();
    const actor = findActor(allUsers, tenantId, req.headers.get('x-actor-id'), req.headers.get('x-actor-password-hash'));
    if (!actor) return new Response(JSON.stringify({ error: 'Not authorized for this account' }), { status: 401, headers });
    const scopedUsers = allUsers.filter(u => u.tenantId === tenantId);
    return new Response(JSON.stringify(scopedUsers), { status: 200, headers });
  }

  if (req.method === 'POST') {
    try {
      const body = await req.json();
      const { action, user, username, passwordHash } = body;
      let allUsers = await getNormalizedUsers();

      if (action === 'create' || action === 'signup') {
        if (!user?.id || !user?.username) return new Response(JSON.stringify({ error: 'Missing user id or username' }), { status: 400, headers });
        const tenantId = user.tenantId || (user.role === 'admin' ? user.id : '');
        if (!tenantId) return new Response(JSON.stringify({ error: 'Missing account tenantId' }), { status: 400, headers });
        const actor = findActor(allUsers, tenantId, body.actorId, body.actorPasswordHash);
        const isNewAccountOwner = user.role === 'admin' && user.id === tenantId && !body.actorId;
        if (!isNewAccountOwner && (!actor || actor.role !== 'admin')) return new Response(JSON.stringify({ error: 'Only this account admin can add users' }), { status: 403, headers });
        if (allUsers.some(u => u.id === user.id)) return new Response(JSON.stringify({ error: 'User already exists' }), { status: 409, headers });
        if (allUsers.some(u => u.tenantId === tenantId && u.username?.toLowerCase() === user.username.toLowerCase())) {
          return new Response(JSON.stringify({ error: 'Username already exists in this account' }), { status: 409, headers });
        }
        const savedUser = { ...user, tenantId };
        allUsers.push(savedUser);
        await setAll(allUsers);
        return new Response(JSON.stringify({ success: true, user: savedUser }), { status: 200, headers });
      }

      if (action === 'login') {
        const loginId = (username || '').toLowerCase();
        const matches = allUsers.filter(u =>
          (u.username?.toLowerCase() === loginId || u.email?.toLowerCase() === loginId) &&
          u.passwordHash === passwordHash && u.isActive
        );
        if (matches.length > 1) return new Response(JSON.stringify({ error: 'More than one account uses this login. Please sign in with your email address.' }), { status: 409, headers });
        const found = matches[0];
        if (!found) return new Response(JSON.stringify({ error: 'User not found or invalid password' }), { status: 401, headers });
        const updated = { ...found, lastLoginAt: new Date().toISOString() };
        await setAll(allUsers.map(u => u.id === found.id ? updated : u));
        return new Response(JSON.stringify({ success: true, user: updated }), { status: 200, headers });
      }

      if (action === 'update') {
        if (!user?.id || !user?.tenantId) return new Response(JSON.stringify({ error: 'Missing user id or tenantId' }), { status: 400, headers });
        const actor = findActor(allUsers, user.tenantId, body.actorId, body.actorPasswordHash);
        if (!actor || actor.role !== 'admin') return new Response(JSON.stringify({ error: 'Only this account admin can edit users' }), { status: 403, headers });
        const index = allUsers.findIndex(u => u.id === user.id && u.tenantId === user.tenantId);
        if (index < 0) return new Response(JSON.stringify({ error: 'User not found in this account' }), { status: 404, headers });
        allUsers[index] = { ...allUsers[index], ...user, tenantId: allUsers[index].tenantId };
        await setAll(allUsers);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      if (action === 'delete') {
        const tenantId = body.tenantId || user?.tenantId;
        if (!user?.id || !tenantId) return new Response(JSON.stringify({ error: 'Missing user id or tenantId' }), { status: 400, headers });
        const actor = findActor(allUsers, tenantId, body.actorId, body.actorPasswordHash);
        if (!actor || actor.role !== 'admin') return new Response(JSON.stringify({ error: 'Only this account admin can remove users' }), { status: 403, headers });
        const target = allUsers.find(u => u.id === user.id && u.tenantId === tenantId);
        if (target?.role === 'admin' && allUsers.filter(u => u.tenantId === tenantId && u.role === 'admin' && u.isActive).length <= 1) {
          return new Response(JSON.stringify({ error: 'Cannot remove the last active account admin' }), { status: 409, headers });
        }
        const remaining = allUsers.filter(u => !(u.id === user.id && u.tenantId === tenantId));
        if (remaining.length === allUsers.length) return new Response(JSON.stringify({ error: 'User not found in this account' }), { status: 404, headers });
        await setAll(remaining);
        return new Response(JSON.stringify({ success: true }), { status: 200, headers });
      }

      if (action === 'bulk-sync') {
        const tenantId = body.tenantId;
        if (!tenantId) return new Response(JSON.stringify({ error: 'Missing tenantId' }), { status: 400, headers });
        const actor = findActor(allUsers, tenantId, body.actorId, body.actorPasswordHash);
        if (!actor || actor.role !== 'admin') return new Response(JSON.stringify({ error: 'Only this account admin can sync users' }), { status: 403, headers });
        const incoming = (body.users || []).filter(u => u?.tenantId === tenantId);
        const otherTenants = allUsers.filter(u => u.tenantId !== tenantId);
        const accountUsers = allUsers.filter(u => u.tenantId === tenantId);
        for (const inc of incoming) {
          const index = accountUsers.findIndex(u => u.id === inc.id);
          if (index >= 0) accountUsers[index] = { ...accountUsers[index], ...inc, tenantId };
          else accountUsers.push(inc);
        }
        await setAll([...otherTenants, ...accountUsers]);
        return new Response(JSON.stringify({ success: true, count: accountUsers.length }), { status: 200, headers });
      }

      return new Response(JSON.stringify({ error: 'Invalid action' }), { status: 400, headers });
    } catch (err) {
      console.error('users error', err);
      return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
    }
  }

  return new Response(JSON.stringify({ error: 'Method Not Allowed' }), { status: 405, headers });
};

export const config = { path: '/.netlify/functions/users' };
