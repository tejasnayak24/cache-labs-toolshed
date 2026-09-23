import React, { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import MemberPage from './MemberPage.jsx';

export default function MembersPage() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const { loading, error, data, reload } = useLoad(
    () => api('GET', `/api/staff/members?q=${encodeURIComponent(query)}`),
    [query],
  );

  if (selected) return <MemberPage memberId={selected} onBack={() => setSelected(null)} />;

  return (
    <section>
      <h1>Members</h1>
      <label className="search">
        Search by name, id or email
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. m009" />
      </label>
      {loading && <p>Loading members...</p>}
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Try again</button></p>}
      {data && data.length === 0 && <p className="empty">No member matches that search.</p>}
      {data && data.length > 0 && (
        <table>
          <thead><tr><th>Id</th><th>Name</th><th>Email</th><th></th></tr></thead>
          <tbody>
            {data.map((m) => (
              <tr key={m.id}>
                <td>{m.id}</td>
                <td>{m.name}</td>
                <td>{m.email}</td>
                <td><button onClick={() => setSelected(m.id)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
