import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { formatDay } from '../format';
import { waitlistActionPath, waitlistStatusText } from '../waitlist';
import { Button, Empty, ErrorBox, Loading, ui, useLoad } from '../ui';

export default function Waitlist() {
  const { loading, error, data, reload } = useLoad(() => api('GET', '/api/me/waitlist'));
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');

  async function act(entry, action) {
    setBusyId(entry.id);
    setNotice('');
    setProblem('');
    try {
      const result = await api(action === 'leave' ? 'DELETE' : 'POST', waitlistActionPath(entry.id, action));
      setNotice(action === 'accept' ? `Reservation #${result.reservationId} created.` : action === 'decline' ? 'Offer declined.' : 'Waitlist entry left.');
      reload();
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScrollView>
      <Text style={ui.heading}>Waitlist</Text>
      {notice ? <Text style={ui.notice}>{notice}</Text> : null}
      {problem ? <Text style={ui.error}>{problem}</Text> : null}
      {loading && <Loading what="your waitlist" />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.length === 0 && <Empty>You have no waitlist entries.</Empty>}
      {data && data.map((entry) => (
        <View style={ui.card} key={entry.id}>
          <Text style={ui.cardTitle}>Tool {entry.toolId}</Text>
          <Text style={ui.muted}>{formatDay(entry.start)} to {formatDay(entry.end)} - {entry.status}</Text>
          {entry.offerExpiresAt && <Text style={ui.muted}>{waitlistStatusText(entry)}</Text>}
          {entry.status === 'offered' && (
            <View>
              <Button primary label={busyId === entry.id ? 'Working...' : 'Accept offer'} disabled={busyId === entry.id} onPress={() => act(entry, 'accept')} />
              <Button label="Decline" disabled={busyId === entry.id} onPress={() => act(entry, 'decline')} />
            </View>
          )}
          {entry.status === 'waiting' && <Button label="Leave waitlist" disabled={busyId === entry.id} onPress={() => act(entry, 'leave')} />}
        </View>
      ))}
    </ScrollView>
  );
}
