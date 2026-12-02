import React, { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { formatDay } from '../format.js';
import { offerExpiryText, staffWaitlistPath } from '../waitlist.js';

export default function WaitlistPage() {
  const [toolId, setToolId] = useState('');
  const { loading, error, data, reload } = useLoad(() => api('GET', staffWaitlistPath(toolId)), [toolId]);
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);

  async function remove(id) {
    setBusyId(id);
    setActionError('');
    try {
      await api('DELETE', `/api/staff/waitlist/${id}`);
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section>
      <h1>Waitlist</h1>
      <p className="hint">FIFO requests and live offers. Offers hold one unit for two hours.</p>
      <label>Filter by tool ID <input value={toolId} onChange={(event) => setToolId(event.target.value)} placeholder="e.g. t03" /></label>
      {loading && <p>Loading waitlist...</p>}
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Try again</button></p>}
      {actionError && <p className="error" role="alert">{actionError}</p>}
      {data && data.length === 0 && <p className="empty">There are no active waitlist entries.</p>}
      {data && data.length > 0 && (
        <table>
          <thead><tr><th>Tool</th><th>Member</th><th>Dates</th><th>Status</th><th>Offer expires</th><th></th></tr></thead>
          <tbody>{data.map((entry) => (
            <tr key={entry.id}>
              <td>{entry.toolName} ({entry.toolId})</td>
              <td>{entry.memberName} ({entry.memberId})</td>
              <td>{formatDay(entry.start)} to {formatDay(entry.end)}</td>
              <td>{entry.status}</td>
              <td>{offerExpiryText(entry)}</td>
              <td><button disabled={busyId === entry.id} onClick={() => remove(entry.id)}>Remove</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}
