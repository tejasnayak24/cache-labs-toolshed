import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { formatDay, formatMoney } from '../format';
import { Button, Empty, ErrorBox, Loading, ui, useLoad } from '../ui';

export default function MyReservations() {
  const { loading, error, data, reload } = useLoad(() => api('GET', '/api/me/reservations'));
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');

  async function act(reservation, action) {
    setNotice('');
    setProblem('');
    try {
      const result = await api('POST', `/api/reservations/${reservation.id}/${action}`);
      if (action === 'return') {
        setNotice(result.feePaise > 0 ? `Returned. Late fee: ${formatMoney(result.feePaise)}.` : 'Returned. No late fee.');
      } else {
        setNotice('Reservation cancelled.');
      }
      reload();
    } catch (err) {
      setProblem(err.message);
    }
  }

  return (
    <ScrollView>
      <Text style={ui.heading}>My reservations</Text>
      {notice ? <Text style={ui.notice}>{notice}</Text> : null}
      {problem ? <Text style={ui.error}>{problem}</Text> : null}
      {loading && <Loading what="reservations" />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.length === 0 && <Empty>You have no reservations yet. Pick a tool on the Tools tab.</Empty>}
      {data && data.map((r) => (
        <View key={r.id} style={ui.card}>
          <Text style={ui.cardTitle}>{r.toolName}</Text>
          <Text style={ui.muted}>{formatDay(r.start)} to {formatDay(r.end)} - {r.status}</Text>
          {r.status === 'booked' && (
            <Button label="Cancel" onPress={() => act(r, 'cancel')} />
          )}
          {r.status === 'collected' && (
            <Button label="Return" onPress={() => act(r, 'return')} />
          )}
        </View>
      ))}
    </ScrollView>
  );
}
