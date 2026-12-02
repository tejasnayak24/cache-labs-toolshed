import React, { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { computeBalance, feeFor } from '../balance.js';
import { formatDay, formatMoney, parseRupees } from '../format.js';

export default function MemberPage({ memberId, onBack }) {
  const { loading, error, data, reload } = useLoad(() => api('GET', `/api/staff/members/${memberId}`), [memberId]);
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  async function waive(fee) {
    setBusy(true);
    setMessage('');
    setProblem('');
    try {
      await api('POST', `/api/staff/fees/${fee.id}/waive`);
      setMessage('Fee waived.');
      reload();
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(e) {
    e.preventDefault();
    setMessage('');
    setProblem('');
    const paise = parseRupees(amount);
    if (paise === null) {
      setProblem('Enter an amount in rupees, such as 250 or 250.50.');
      return;
    }
    setBusy(true);
    try {
      await api('POST', `/api/staff/members/${memberId}/payments`, { amountPaise: paise });
      setAmount('');
      setMessage(`Payment of ${formatMoney(paise)} recorded.`);
      reload();
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <button onClick={onBack}>Back to members</button>
      {loading && <p>Loading member...</p>}
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Try again</button></p>}
      {data && (
        <>
          <h1>{data.name} <small>{data.id}</small></h1>
          <p>{data.email}</p>
          <div className="card">
            <h2>Balance</h2>
            <p className="big" data-testid="balance">{formatMoney(computeBalance(data.fees, data.paidPaise))}</p>
            <p className="hint">Late fees not waived, minus payments received ({formatMoney(data.paidPaise)}).</p>
            {message && <p className="notice" role="status">{message}</p>}
            {problem && <p className="error" role="alert">{problem}</p>}
            <form onSubmit={recordPayment} className="row">
              <label>
                Record a payment (rupees)
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
              </label>
              <button type="submit" className="primary" disabled={busy}>Record payment</button>
            </form>
          </div>

          <h2>Late fees</h2>
          {data.fees.length === 0 && <p className="empty">This member has no late fees.</p>}
          {data.fees.length > 0 && (
            <table>
              <thead>
                <tr><th>Reservation</th><th>Days late</th><th>Daily fee</th><th>Deposit</th><th>Fee</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {data.fees.map((f) => (
                  <tr key={f.id}>
                    <td>#{f.reservationId}{f.kind === 'damage' ? ' (damage)' : ''}</td>
                    <td>{f.kind === 'damage' ? '-' : f.lateDays}</td>
                    <td>{f.kind === 'damage' ? '-' : formatMoney(f.dailyFeePaise)}</td>
                    <td>{formatMoney(f.depositPaise)}</td>
                    <td>{formatMoney(feeFor(f))}</td>
                    <td>{f.waived ? 'Waived' : 'Owed'}</td>
                    <td>{!f.waived && <button disabled={busy} onClick={() => waive(f)}>Waive</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2>Reservations</h2>
          {data.reservations.length === 0 && <p className="empty">No reservations yet.</p>}
          {data.reservations.length > 0 && (
            <table>
              <thead><tr><th>#</th><th>Tool</th><th>From</th><th>To</th><th>Status</th></tr></thead>
              <tbody>
                {data.reservations.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td><td>{r.toolName}</td><td>{formatDay(r.start)}</td><td>{formatDay(r.end)}</td><td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}
