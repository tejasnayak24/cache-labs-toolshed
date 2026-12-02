import React, { useEffect, useState } from 'react';
import { api, setSessionEndedHandler, setToken } from './api.js';
import SignIn from './pages/SignIn.jsx';
import ReservationsPage from './pages/ReservationsPage.jsx';
import ToolsPage from './pages/ToolsPage.jsx';
import MembersPage from './pages/MembersPage.jsx';
import DamagePage from './pages/DamagePage.jsx';
import AvailabilityWatchesPage from './pages/AvailabilityWatchesPage.jsx';
import WaitlistPage from './pages/WaitlistPage.jsx';

const TABS = [
  ['reservations', 'Reservations'],
  ['tools', 'Tools'],
  ['members', 'Members'],
  ['damage', 'Damage reports'],
  ['availability', 'Demand queue'],
  ['waitlist', 'Waitlist'],
];

function loadSession() {
  try {
    const saved = JSON.parse(window.localStorage.getItem('toolshed-portal-session'));
    if (saved && saved.token) setToken(saved.token);
    return saved;
  } catch {
    return null;
  }
}

export default function App() {
  const [session, setSession] = useState(loadSession);
  const [tab, setTab] = useState('reservations');
  const [notice, setNotice] = useState('');

  function signedIn(result) {
    setToken(result.token);
    try {
      window.localStorage.setItem('toolshed-portal-session', JSON.stringify(result));
    } catch {
      // Private browsing may block storage. The session still works until the page is reloaded.
    }
    setNotice('');
    setSession(result);
  }

  useEffect(() => {
    setSessionEndedHandler(() => {
      signOut();
      setNotice('Your session has ended. Please sign in again.');
    });
  });

  function signOut() {
    setToken(null);
    try {
      window.localStorage.removeItem('toolshed-portal-session');
    } catch {
      // Nothing to clear.
    }
    setSession(null);
  }

  if (!session) return <SignIn onSignedIn={signedIn} notice={notice} />;
  if (session.role !== 'staff') {
    return (
      <main className="narrow">
        <h1>Toolshed staff portal</h1>
        <p>This portal is for staff. Members can use the member app.</p>
        <button onClick={signOut}>Sign out</button>
      </main>
    );
  }

  return (
    <div>
      <header className="top">
        <strong>Toolshed staff portal</strong>
        <nav>
          {TABS.map(([key, label]) => (
            <button key={key} className={tab === key ? 'tab active' : 'tab'} onClick={() => setTab(key)}>{label}</button>
          ))}
        </nav>
        <button onClick={signOut}>Sign out</button>
      </header>
      <main>
        {tab === 'reservations' && <ReservationsPage />}
        {tab === 'tools' && <ToolsPage />}
        {tab === 'members' && <MembersPage />}
        {tab === 'damage' && <DamagePage />}
        {tab === 'availability' && <AvailabilityWatchesPage />}
        {tab === 'waitlist' && <WaitlistPage />}
      </main>
    </div>
  );
}
