import React, { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { formatDay } from '../format.js';

export default function AvailabilityWatchesPage() {
  const { loading, error, data, reload } = useLoad(() => api('GET', '/api/staff/availability-watches'));
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);

  async function act(id, action) {
    setBusyId(id);
    setActionError('');
    try {
      await api('POST', `/api/staff/availability-watches/${id}/${action}`);
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section>
      <h1>Availability demand</h1>
      <p className="hint">Members waiting for unavailable dates, grouped by tool and date range.</p>
      {loading && <p>Loading demand...</p>}
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Try again</button></p>}
      {actionError && <p className="error" role="alert">{actionError}</p>}
      {data && data.length === 0 && <p className="empty">There are no active availability watches.</p>}
      {data && data.map((group) => (
        <div className="card" key={`${group.toolId}-${group.start}-${group.end}`}>
          <h2>{group.toolName} <small>{group.count} request{group.count === 1 ? '' : 's'}</small></h2>
          <p>{formatDay(group.start)} to {formatDay(group.end)}</p>
          <table>
            <thead><tr><th>Member</th><th>Status</th><th>Requested</th><th></th></tr></thead>
            <tbody>
              {group.requests.map((watch) => (
                <tr key={watch.id}>
                  <td>{watch.memberName} ({watch.memberId})</td>
                  <td>{watch.status}</td>
                  <td>{formatDay(watch.createdAt.slice(0, 10))}</td>
                  <td>
                    <button disabled={busyId === watch.id} onClick={() => act(watch.id, 'handle')}>Mark handled</button>{' '}
                    <button disabled={busyId === watch.id} onClick={() => act(watch.id, 'close')}>Close</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
