import React, { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { formatDay, formatMoney } from '../format.js';

function Availability({ toolId }) {
  const { loading, error, data } = useLoad(() => api('GET', `/api/tools/${toolId}/availability`), [toolId]);
  if (loading) return <p>Loading availability...</p>;
  if (error) return <p className="error" role="alert">{error}</p>;
  return (
    <ul className="days">
      {data.map((d) => (
        <li key={d.date} className={d.closed ? 'closed' : d.free === 0 ? 'full' : ''}>
          {formatDay(d.date)}: {d.closed ? 'closed' : `${d.free} free`}
        </li>
      ))}
    </ul>
  );
}

export default function ToolsPage() {
  const [openId, setOpenId] = useState(null);
  const { loading, error, data, reload } = useLoad(() => api('GET', '/api/tools'));

  return (
    <section>
      <h1>Tools</h1>
      {loading && <p>Loading tools...</p>}
      {error && <p className="error" role="alert">{error} <button onClick={reload}>Try again</button></p>}
      {data && data.length === 0 && <p className="empty">There are no tools yet.</p>}
      {data && data.length > 0 && (
        <table>
          <thead>
            <tr><th>Tool</th><th>Units</th><th>Daily late fee</th><th>Deposit</th><th></th></tr>
          </thead>
          <tbody>
            {data.map((t) => (
              <React.Fragment key={t.id}>
                <tr>
                  <td>{t.name}</td>
                  <td>{t.units}</td>
                  <td>{formatMoney(t.dailyFeePaise)}</td>
                  <td>{formatMoney(t.depositPaise)}</td>
                  <td>
                    <button onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                      {openId === t.id ? 'Hide availability' : 'Availability'}
                    </button>
                  </td>
                </tr>
                {openId === t.id && (
                  <tr><td colSpan="5"><Availability toolId={t.id} /></td></tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
