import React, { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { formatMoney, parseRupees } from '../format.js';

const FILTERS = [['open', 'Waiting for a decision'], ['settled', 'Settled']];

function when(iso) {
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
}

function SettleForm({ report, onDone }) {
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function submit(e) {
    e.preventDefault();
    setProblem('');
    const trimmed = amount.trim();
    const paise = trimmed === '0' || trimmed === '' ? 0 : parseRupees(trimmed);
    if (paise === null) {
      setProblem('Enter an amount in rupees, such as 250 or 250.50, or 0 for no charge.');
      return;
    }
    setBusy(true);
    try {
      await api('POST', `/api/staff/damage-reports/${report.id}/settle`, { chargePaise: paise });
      onDone(paise > 0 ? `Report #${report.id} settled with a charge of ${formatMoney(paise)}.` : `Report #${report.id} settled with no charge.`);
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="row">
      <label>
        Charge (rupees, up to {formatMoney(report.depositPaise)})
        <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0" />
      </label>
      <button type="submit" className="primary" disabled={busy}>Settle</button>
      {problem && <span className="error" role="alert">{problem}</span>}
    </form>
  );
}

export default function DamagePage() {
  const [status, setStatus] = useState('open');
  const [notice, setNotice] = useState('');
  const { loading, error, data, reload } = useLoad(() => api('GET', `/api/staff/damage-reports?status=${status}`), [status]);

  function settled(message) {
    setNotice(message);
    reload();
  }

  return (
    <section>
      <h1>Damage reports</h1>
      <div className="row">
        {FILTERS.map(([key, label]) => (
          <button key={key} className={status === key ? 'tab active' : 'tab'} onClick={() => { setNotice(''); setStatus(key); }}>{label}</button>
        ))}
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {loading && <p>Loading reports...</p>}
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Try again</button></p>}
      {data && data.length === 0 && <p className="empty">No reports here.</p>}
      {data && data.map((r) => (
        <div className="card" key={r.id}>
          <h2>#{r.id} {r.toolName} <small>reservation #{r.reservationId}</small></h2>
          <p>{r.memberName} ({r.memberId}), filed {when(r.createdAt)}</p>
          <p>{r.note}</p>
          {r.photo && <img src={r.photo} alt={`Damage to ${r.toolName}`} style={{ maxWidth: 240, maxHeight: 180, borderRadius: 6 }} />}
          {!r.photo && r.photoRemovedAt && <p className="hint">The photo was removed 30 days after settlement.</p>}
          {r.status === 'open' && <SettleForm report={r} onDone={settled} />}
          {r.status === 'settled' && (
            <p>Settled {when(r.settledAt)}. Charge: {formatMoney(r.chargePaise)}.</p>
          )}
        </div>
      ))}
    </section>
  );
}
