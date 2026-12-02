import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View, TextInput } from 'react-native';
import { api } from '../api';
import { formatDay, formatMoney } from '../format';
import { Button, Empty, ErrorBox, Loading, colors, ui, useLoad } from '../ui';

function WatchForm({ tool }) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');

  async function submit() {
    setBusy(true);
    setNotice('');
    setProblem('');
    try {
      await api('POST', `/api/tools/${tool.id}/availability-watches`, { start, end: end || start });
      setNotice('Watch created. We will show it when the dates become available.');
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ marginTop: 8 }}>
      <Text style={ui.muted}>Request dates in YYYY-MM-DD format when no unit is free.</Text>
      <TextInput style={[ui.input, { marginTop: 6 }]} placeholder="Start date" value={start} onChangeText={setStart} />
      <TextInput style={[ui.input, { marginTop: 6 }]} placeholder="End date (optional)" value={end} onChangeText={setEnd} />
      {notice ? <Text style={ui.notice}>{notice}</Text> : null}
      {problem ? <Text style={ui.error}>{problem}</Text> : null}
      <Button primary label={busy ? 'Saving...' : 'Notify me'} disabled={!start || busy} onPress={submit} />
    </View>
  );
}

function WaitlistForm({ tool }) {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');

  async function submit() {
    setBusy(true);
    setNotice('');
    setProblem('');
    try {
      const result = await api('POST', `/api/tools/${tool.id}/waitlist`, { start, end: end || start });
      setNotice(`Joined the waitlist at position ${result.position}.`);
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ marginTop: 8 }}>
      <Text style={ui.muted}>Join when every unit is booked for these dates.</Text>
      <TextInput style={[ui.input, { marginTop: 6 }]} placeholder="Start date" value={start} onChangeText={setStart} />
      <TextInput style={[ui.input, { marginTop: 6 }]} placeholder="End date (optional)" value={end} onChangeText={setEnd} />
      {notice ? <Text style={ui.notice}>{notice}</Text> : null}
      {problem ? <Text style={ui.error}>{problem}</Text> : null}
      <Button primary label={busy ? 'Joining...' : 'Join waitlist'} disabled={!start || busy} onPress={submit} />
    </View>
  );
}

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
  const [watchId, setWatchId] = useState(null);
  const [waitlistId, setWaitlistId] = useState(null);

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
          <Button label={watchId === t.id ? 'Close watch form' : 'Watch unavailable dates'} onPress={() => setWatchId(watchId === t.id ? null : t.id)} />
          {watchId === t.id && <WatchForm tool={t} />}
          <Button label={waitlistId === t.id ? 'Close waitlist form' : 'Join waitlist'} onPress={() => setWaitlistId(waitlistId === t.id ? null : t.id)} />
          {waitlistId === t.id && <WaitlistForm tool={t} />}
        </View>
      ))}
    </ScrollView>
  );
}
