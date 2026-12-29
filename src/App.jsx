import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from './lib/supabase';
import AuthView from './views/AuthView';
import MemberView from './views/MemberView';
import MyGymView from './views/MyGymView';
import OwnerView from './views/OwnerView';
import AdminView from './views/AdminView';
import DisplayView from './views/DisplayView';
import { captureJoinCode, storedJoinCode, clearStoredJoinCode, normalizeJoinCode } from './lib/gym';

// IronBoard, split into two apps sharing one Supabase backend.
//   /                  member app (sign in, log lifts, gym feed)
//   /?join=XXXX       member sign-up with a gym code filled in (QR/deep links land here)
//   /join/XXXX        same deep link, path form (/join?code=XXXX legacy form also works)
//   /my-gym           member: switch to a gym that already exists, by code
//   /owner            gym owner setup: create/edit a gym, get its code + QR
//   /admin            Ian's console: all gyms, stats, board ads, giveaways
//   /display/XXXX     public gym screen for the wall monitor (no sign-in)
function parseRoute() {
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const displayMatch = path.match(/^\/display\/([^/]+)\/?$/);
  if (displayMatch) return { view: 'display', code: decodeURIComponent(displayMatch[1]) };
  const joinMatch = path.match(/^\/join\/([^/]+)\/?$/);
  if (joinMatch) return { view: 'member', code: decodeURIComponent(joinMatch[1]) };
  if (path === '/join') return { view: 'member', code: params.get('code') || params.get('join') || '' };
  if (path === '/my-gym') return { view: 'mygym' };
  if (path === '/owner') return { view: 'owner' };
  if (path === '/admin') return { view: 'admin' };
  return { view: 'member', code: params.get('join') || params.get('code') || '' };
}

export default function App() {
  const [route] = useState(parseRoute);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [gym, setGym] = useState(null);
  const [loading, setLoading] = useState(true);
  // Join code from a deep link, persisted so it survives signup and the
  // email-confirmation return trip (which lands back on / with no code).
  const [pendingCode, setPendingCode] = useState(() => captureJoinCode(route.code) || storedJoinCode());

  const loadSession = useCallback(async () => {
    setLoading(true);
    const { data: { session: s } } = await supabase.auth.getSession();
    setSession(s);
    if (s?.user) {
      const { data: prof } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
      setProfile(prof || null);
      if (prof?.gym_id) {
        const { data: g } = await supabase.from('gyms').select('*').eq('id', prof.gym_id).maybeSingle();
        setGym(g || null);
      } else {
        setGym(null);
      }
    } else {
      setProfile(null);
      setGym(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadSession();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => loadSession());
    return () => subscription.unsubscribe();
  }, [loadSession]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setGym(null);
  }

  if (route.view === 'display') {
    return <DisplayView code={route.code} />;
  }

  if (route.view === 'owner') {
    if (loading) return <LoadingScreen />;
    if (!session) return <AuthView onDone={loadSession} />;
    return <OwnerView user={session.user} />;
  }

  if (route.view === 'admin') {
    if (loading) return <LoadingScreen />;
    if (!session) return <AuthView onDone={loadSession} />;
    return <AdminView user={session.user} />;
  }

  if (route.view === 'mygym') {
    if (loading) return <LoadingScreen />;
    if (!session) return <AuthView initialCode={pendingCode} onDone={loadSession} />;
    if (!profile) return <AuthView initialCode={pendingCode} initialMode="profile" onDone={loadSession} />;
    return <MyGymView user={session.user} profile={profile} gym={gym} initialCode={pendingCode} />;
  }

  // Member app (and join deep links). The code prefills the profile form;
  // joining is one explicit tap there, never silent.
  if (loading) return <LoadingScreen />;
  if (!session) return <AuthView initialCode={pendingCode} onDone={loadSession} />;
  if (!profile) return <AuthView initialCode={pendingCode} initialMode="profile" onDone={loadSession} />;
  if (!gym) return <AuthView initialCode={pendingCode} initialMode="profile" existingProfile={profile} onDone={loadSession} />;
  // Already in a gym: a deep link for a different gym never switches silently.
  const otherCode = pendingCode && normalizeJoinCode(gym.code) !== pendingCode ? pendingCode : '';
  if (pendingCode && !otherCode) clearStoredJoinCode();
  return (
    <>
      {otherCode && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 text-amber-200 px-6 py-3 text-sm flex flex-wrap items-center gap-x-4 gap-y-2 justify-center font-sans">
          <span>That link was for gym code <strong>{otherCode}</strong> — you&apos;re already in {gym.name}, so nothing changed.</span>
          <a href="/my-gym" className="font-semibold underline">Switch gyms</a>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => { clearStoredJoinCode(); setPendingCode(''); }}
          >
            Dismiss
          </button>
        </div>
      )}
      <MemberView user={session.user} profile={profile} gym={gym} onSignOut={handleSignOut} />
    </>
  );
}

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center font-sans">
      <p className="text-slate-400">Loading IronBoard…</p>
    </div>
  );
}
