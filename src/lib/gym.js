import { supabase } from './supabase';

// Build a short, readable gym code from the gym name, e.g. REPS-4K2D.
export function makeGymCode(name) {
  const base = (name || 'GYM').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'GYM';
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 4; i++) {
    rand += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${base}-${rand}`;
}

// Look a gym up by the code a member types or scans.
export async function getGymByCode(code) {
  const clean = (code || '').trim().toUpperCase();
  if (!clean) return null;
  const { data, error } = await supabase
    .from('gyms')
    .select('*')
    .eq('code', clean)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// The URL a member opens (or scans from a QR code) to join a gym.
// The code rides in the query string and is captured into localStorage on
// landing, so it survives signup + email-confirmation round trips.
export function joinUrl(code) {
  return `${window.location.origin}/?join=${encodeURIComponent(normalizeJoinCode(code))}`;
}

export function normalizeJoinCode(code) {
  return (code || '').trim().toUpperCase();
}

const JOIN_CODE_KEY = 'ironboard-join-code';

// Remember a join code from a deep link / QR scan until it is used or dismissed.
export function captureJoinCode(code) {
  const clean = normalizeJoinCode(code);
  if (!clean) return '';
  try { window.localStorage.setItem(JOIN_CODE_KEY, clean); } catch { /* private mode */ }
  return clean;
}

export function storedJoinCode() {
  try { return normalizeJoinCode(window.localStorage.getItem(JOIN_CODE_KEY)); } catch { return ''; }
}

export function clearStoredJoinCode() {
  try { window.localStorage.removeItem(JOIN_CODE_KEY); } catch { /* ignore */ }
}

// The public display URL for a gym's wall monitor.
export function displayUrl(code) {
  return `${window.location.origin}/display/${encodeURIComponent(code)}`;
}
