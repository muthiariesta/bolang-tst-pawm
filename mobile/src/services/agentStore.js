// Daftar agen untuk admin (Figma 65–70), diambil dari GET /admin/agents.
// Disimpan di memori supaya Jelajahi tab Agen, Detail Agen, dan form Edit memakai data yang sama
// dan langsung ikut berubah setelah admin menambah, mengubah, atau menghapus agen lewat API.
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../context/AuthContext';
import * as Api from './ApiService';

const EMPTY = { agents: [], loading: false, loaded: false, error: null };
let state = EMPTY;
const listeners = new Set();

function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// withAuth dari useAuth(): token ikut terkirim, 401 → keluar otomatis
export async function fetchAdminAgents(withAuth) {
  set({ loading: true, error: null });
  try {
    const agents = await withAuth(Api.adminGetAgents);
    set({ agents, loading: false, loaded: true });
    return agents;
  } catch (e) {
    set({ loading: false, error: e });
    throw e;
  }
}

export async function createAgent(withAuth, body) {
  const agent = await withAuth(Api.createAgent, body);
  set({ agents: [...state.agents, agent] });
  return agent;
}

export async function updateAgent(withAuth, id, patch) {
  const agent = await withAuth(Api.updateAgent, id, patch);
  set({ agents: state.agents.map((a) => (a.id === id ? agent : a)) });
  return agent;
}

export async function deleteAgent(withAuth, id) {
  await withAuth(Api.deleteAgent, id);
  set({ agents: state.agents.filter((a) => a.id !== id) });
}

// Hook admin: { agents, loading, error, refetch }. Data diambil saat pertama dipakai.
export function useAdminAgents({ enabled = true } = {}) {
  const { withAuth } = useAuth();
  const snap = useSyncExternalStore(subscribe, () => state, () => state);
  const refetch = useCallback(() => fetchAdminAgents(withAuth).catch(() => {}), [withAuth]);
  useEffect(() => {
    if (enabled && !state.loaded && !state.loading) refetch();
  }, [enabled, refetch]);
  return { agents: snap.agents, loading: snap.loading && !snap.loaded, refreshing: snap.loading && snap.loaded, error: snap.error, loaded: snap.loaded, refetch };
}

// Hanya untuk tes
export function __resetAgents() {
  state = EMPTY;
  listeners.forEach((l) => l());
}
