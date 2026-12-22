import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { get, post } from '../api';
const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
let socket = null;
export const getSocket = () => socket;
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!localStorage.getItem('mh_token'));
  const connect = useCallback(() => {
    socket?.disconnect();
    socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { auth: { token: localStorage.getItem('mh_token') } });
  }, []);
  useEffect(() => {
    if (!localStorage.getItem('mh_token')) return;
    get('/auth/me').then((r) => { setUser(r.data); connect(); }).catch(() => localStorage.removeItem('mh_token')).finally(() => setLoading(false));
  }, [connect]);
  const login = async (email, password) => { const r = await post('/auth/login', { email, password }); localStorage.setItem('mh_token', r.data.token); setUser(r.data.user); connect(); };
  const register = async (name, email, password) => { const r = await post('/auth/register', { name, email, password }); localStorage.setItem('mh_token', r.data.token); setUser(r.data.user); connect(); };
  const logout = async () => { try { await post('/auth/logout'); } catch { /* ignore */ } localStorage.removeItem('mh_token'); socket?.disconnect(); setUser(null); };
  return <Ctx.Provider value={{ user, setUser, loading, login, register, logout }}>{children}</Ctx.Provider>;
}
