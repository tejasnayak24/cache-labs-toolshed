import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { computeBalance } from '../balance';
import { formatMoney } from '../format';
import { Empty, ErrorBox, Loading, ui, useLoad } from '../ui';

export default function Balance() {
  const { loading, error, data, reload } = useLoad(() => api('GET', '/api/me/balance'));

  return (
    <ScrollView>
      <Text style={ui.heading}>Balance</Text>
      {loading && <Loading what="your balance" />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <View>
          <View style={ui.card}>
            <Text style={ui.muted}>You owe</Text>
            <Text style={{ fontSize: 32, fontWeight: '700' }} testID="balance">
              {formatMoney(computeBalance(data.fees, data.paidPaise))}
            </Text>
            <Text style={ui.muted}>Late fees that are not waived, minus payments ({formatMoney(data.paidPaise)}).</Text>
          </View>
          <Text style={ui.heading}>Late fees</Text>
          {data.fees.length === 0 && <Empty>You have no late fees.</Empty>}
          {data.fees.map((f) => (
            <View key={f.id} style={ui.card}>
              <Text style={ui.cardTitle}>{f.kind === 'damage' ? 'Damage charge' : 'Late fee'} - reservation #{f.reservationId}</Text>
              <Text style={ui.muted}>{formatMoney(f.amountPaise)}{f.waived ? ' (waived)' : ''}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
