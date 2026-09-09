import React, { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { formatDay, formatMoney } from '../format.js';

const FILTERS = [['booked', 'Booked'], ['collected', 'Out now'], ['returned', 'Returned'], ['cancelled', 'Cancelled']];

export default function ReservationsPage() {
  const [status, setStatus] = useState('booked');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const { loading, error, data, reload } = useLoad(() => api('GET', `/api/staff/reservations?status=${status}`), [status]);

  async function act(reservation, action) {
    setBusyId(reservation.id);
    setNotice('');
    setActionError('');
    try {
      const result = await api('POST', `/api/reservations/${reservation.id}/${action}`);
      if (action === 'return') {
        setNotice(result.feePaise > 0
          ? `Returned. Late fee: ${formatMoney(result.feePaise)}.`
          : 'Returned. No late fee.');
      } else {
        setNotice('Marked as collected.');
      }
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section>
      <h1>Reservations</h1>
      <div className="row">
        {FILTERS.map(([key, label]) => (
          <button key={key} className={status === key ? 'tab active' : 'tab'} onClick={() => setStatus(key)}>{label}</button>
        ))}
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {actionError && <p className="error" role="alert">{actionError}</p>}
      {loading && <p>Loading reservations...</p>}
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Try again</button></p>}
      {data && data.length === 0 && <p className="empty">No reservations with this status.</p>}
      {data && data.length > 0 && (
        <table>
          <thead>
            <tr><th>#</th><th>Tool</th><th>Member</th><th>From</th><th>To</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{r.toolName}</td>
                <td>{r.memberName} ({r.memberId})</td>
                <td>{formatDay(r.start)}</td>
                <td>{formatDay(r.end)}</td>
                <td>{r.status}</td>
                <td>
                  {r.status === 'booked' && (
                    <button disabled={busyId === r.id} onClick={() => act(r, 'collect')}>Collect</button>
                  )}
                  {r.status === 'collected' && (
                    <button disabled={busyId === r.id} onClick={() => act(r, 'return')}>Return</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
