import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { formatDay } from '../format';
import { Button, Empty, ErrorBox, Loading, ui, useLoad } from '../ui';

export default function AvailabilityWatches() {
  const { loading, error, data, reload } = useLoad(() => api('GET', '/api/me/availability-watches'));
  const [problem, setProblem] = useState('');
  const [busyId, setBusyId] = useState(null);

  async function close(watch) {
    setBusyId(watch.id);
    setProblem('');
    try {
      await api('POST', `/api/availability-watches/${watch.id}/close`);
      reload();
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ScrollView>
      <Text style={ui.heading}>Availability watches</Text>
      {problem ? <Text style={ui.error}>{problem}</Text> : null}
      {loading && <Loading what="watches" />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.length === 0 && <Empty>You are not watching any unavailable dates.</Empty>}
      {data && data.map((watch) => (
        <View key={watch.id} style={ui.card}>
          <Text style={ui.cardTitle}>{watch.toolName}</Text>
          <Text style={ui.muted}>{formatDay(watch.start)} to {formatDay(watch.end)}</Text>
          <Text style={watch.status === 'available' ? ui.notice : ui.muted}>
            {watch.status === 'available' ? 'Available now - you can reserve it.' : 'Still unavailable'}
          </Text>
          <Button label="Close watch" disabled={busyId === watch.id} onPress={() => close(watch)} />
        </View>
      ))}
    </ScrollView>
  );
}
