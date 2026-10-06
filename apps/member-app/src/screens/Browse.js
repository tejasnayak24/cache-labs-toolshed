import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { formatDay, formatMoney } from '../format';
import { Button, Empty, ErrorBox, Loading, colors, ui, useLoad } from '../ui';

function Reserve({ tool, onReserved }) {
  const { loading, error, data, reload } = useLoad(() => api('GET', `/api/tools/${tool.id}/availability`), [tool.id]);
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  function pick(day) {
    if (!start || end) {
      setStart(day);
      setEnd(null);
    } else if (day < start) {
      setStart(day);
    } else {
      setEnd(day);
    }
  }

  async function reserve() {
    setBusy(true);
    setProblem('');
    try {
      await api('POST', '/api/reservations', { toolId: tool.id, start, end: end || start });
      onReserved();
    } catch (err) {
      setProblem(err.message);
      reload();
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading what="availability" />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  return (
    <View>
      <Text style={ui.muted}>Tap a start day, then an end day. Closed days cannot be a start or end day.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
        {data.map((d) => {
          const chosen = start && d.date >= start && d.date <= (end || start);
          const unavailable = d.closed || d.free === 0;
          return (
            <Pressable
              key={d.date}
              disabled={unavailable}
              onPress={() => pick(d.date)}
              style={{
                padding: 6, borderWidth: 1, borderRadius: 6, minWidth: 96,
                borderColor: chosen ? colors.primary : colors.border,
                backgroundColor: chosen ? '#e0f2ee' : unavailable ? '#eceff1' : '#fff',
              }}
            >
              <Text style={{ color: unavailable ? colors.muted : colors.text }}>{formatDay(d.date)}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>{d.closed ? 'closed' : d.free === 0 ? 'full' : `${d.free} free`}</Text>
            </Pressable>
          );
        })}
      </View>
      {problem ? <Text style={[ui.error, { marginTop: 6 }]}>{problem}</Text> : null}
      <Button
        primary
        label={busy ? 'Reserving...' : start ? `Reserve ${formatDay(start)}${end ? ` to ${formatDay(end)}` : ''}` : 'Choose days'}
        disabled={!start || busy}
        onPress={reserve}
      />
    </View>
  );
}

export default function Browse({ onReserved }) {
  const { loading, error, data, reload } = useLoad(() => api('GET', '/api/tools'));
  const [openId, setOpenId] = useState(null);

  return (
    <ScrollView>
      <Text style={ui.heading}>Tools</Text>
      {loading && <Loading what="tools" />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.length === 0 && <Empty>There are no tools to borrow yet.</Empty>}
      {data && data.map((t) => (
        <View key={t.id} style={ui.card}>
          <Text style={ui.cardTitle}>{t.name}</Text>
          <Text style={ui.muted}>
            Late fee {formatMoney(t.dailyFeePaise)} per day, deposit {formatMoney(t.depositPaise)}
          </Text>
          <Button label={openId === t.id ? 'Close' : 'Reserve'} onPress={() => setOpenId(openId === t.id ? null : t.id)} />
          {openId === t.id && <Reserve tool={t} onReserved={onReserved} />}
        </View>
      ))}
    </ScrollView>
  );
}
