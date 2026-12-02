import React, { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import { formatDay, formatMoney } from '../format';
import { Button, Empty, ErrorBox, Loading, colors, ui, useLoad } from '../ui';

// Picks an image in the browser and shrinks it so it stays well under the server's size limit.
function pickPhoto() {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('That photo could not be read.'));
      reader.onload = () => {
        const img = new window.Image();
        img.onerror = () => reject(new Error('That file is not an image.'));
        img.onload = () => {
          const scale = Math.min(1, 640 / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.7));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  });
}

function ReportForm({ reservations, onFiled }) {
  const [reservationId, setReservationId] = useState(null);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function choosePhoto() {
    setProblem('');
    try {
      const picked = await pickPhoto();
      if (picked) setPhoto(picked);
    } catch (err) {
      setProblem(err.message);
    }
  }

  async function submit() {
    if (busy) return;
    setProblem('');
    if (!reservationId) return setProblem('Choose the reservation first.');
    if (!note.trim()) return setProblem('Please describe the damage.');
    setBusy(true);
    try {
      await api('POST', `/api/reservations/${reservationId}/damage-reports`, { note: note.trim(), photo });
      setReservationId(null);
      setNote('');
      setPhoto(null);
      onFiled();
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (reservations.length === 0) {
    return <Empty>Collect a tool first. You can report damage on a tool you have collected and not yet reported.</Empty>;
  }
  return (
    <View style={ui.card}>
      <Text style={ui.cardTitle}>Report damage</Text>
      <Text style={ui.muted}>Which reservation?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>
        {reservations.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => setReservationId(r.id)}
            style={{
              padding: 6, borderWidth: 1, borderRadius: 6,
              borderColor: reservationId === r.id ? colors.primary : colors.border,
              backgroundColor: reservationId === r.id ? '#e0f2ee' : '#fff',
            }}
          >
            <Text>{r.toolName}</Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>{formatDay(r.start)} to {formatDay(r.end)}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        style={[ui.input, { minHeight: 70 }]}
        multiline
        placeholder="What is damaged?"
        value={note}
        onChangeText={setNote}
        maxLength={1000}
      />
      {Platform.OS === 'web' ? (
        <View>
          <Button label={photo ? 'Choose a different photo' : 'Add a photo'} onPress={choosePhoto} />
          {photo ? <Image source={{ uri: photo }} style={{ width: 160, height: 120, marginTop: 8 }} resizeMode="contain" /> : null}
        </View>
      ) : (
        <Text style={ui.muted}>Photos can be added from the web version of the app.</Text>
      )}
      {problem ? <Text style={[ui.error, { marginTop: 6 }]}>{problem}</Text> : null}
      <Button primary label={busy ? 'Sending...' : 'Send report'} disabled={busy} onPress={submit} />
    </View>
  );
}

function DisputeForm({ report, onDisputed }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const deadline = Date.parse(report.settledAt) + 7 * 24 * 60 * 60 * 1000;

  async function submit() {
    if (busy) return;
    setProblem('');
    if (!reason.trim()) return setProblem('Please explain why you are disputing the charge.');
    setBusy(true);
    try {
      await api('POST', `/api/damage-reports/${report.id}/dispute`, { reason: reason.trim() });
      setReason('');
      onDisputed();
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (Date.now() > deadline) return <Text style={ui.muted}>The 7-day dispute period has ended.</Text>;
  return (
    <View style={{ marginTop: 8 }}>
      <TextInput
        style={[ui.input, { minHeight: 60 }]}
        multiline
        placeholder="Why are you disputing this charge?"
        value={reason}
        onChangeText={setReason}
        maxLength={1000}
      />
      {problem ? <Text style={[ui.error, { marginTop: 6 }]}>{problem}</Text> : null}
      <Button primary label={busy ? 'Sending...' : 'Dispute charge'} disabled={busy} onPress={submit} />
    </View>
  );
}

export default function DamageReports() {
  const mine = useLoad(() => api('GET', '/api/me/damage-reports'));
  const reservations = useLoad(() => api('GET', '/api/me/reservations'));
  const [notice, setNotice] = useState('');

  function filed() {
    setNotice('Report sent. Staff will look at it.');
    mine.reload();
    reservations.reload();
  }

  function disputed() {
    setNotice('Your dispute was sent to staff.');
    mine.reload();
  }

  const loading = mine.loading || reservations.loading;
  const error = mine.error || reservations.error;
  const reported = new Set((mine.data || []).map((r) => r.reservationId));
  const reportable = (reservations.data || []).filter(
    (r) => (r.status === 'collected' || r.status === 'returned') && !reported.has(r.id),
  );

  return (
    <ScrollView>
      <Text style={ui.heading}>Damage reports</Text>
      {notice ? <Text style={ui.notice}>{notice}</Text> : null}
      {loading && <Loading what="reports" />}
      {error && <ErrorBox message={error} onRetry={() => { mine.reload(); reservations.reload(); }} />}
      {!loading && !error && <ReportForm reservations={reportable} onFiled={filed} />}
      {mine.data && mine.data.length > 0 && <Text style={[ui.heading, { marginTop: 12 }]}>Your reports</Text>}
      {mine.data && mine.data.length === 0 && !loading && <Empty>You have not reported any damage.</Empty>}
      {mine.data && mine.data.map((r) => (
        <View key={r.id} style={ui.card}>
          <Text style={ui.cardTitle}>{r.toolName} - reservation #{r.reservationId}</Text>
          <Text>{r.note}</Text>
          {r.photo ? <Image source={{ uri: r.photo }} style={{ width: 160, height: 120, marginTop: 8 }} resizeMode="contain" /> : null}
          {!r.photo && r.photoRemovedAt ? <Text style={ui.muted}>The photo was removed 30 days after settlement.</Text> : null}
          <Text style={ui.muted}>
            {r.status === 'open' ? 'Waiting for staff.' : `Settled. Charge: ${formatMoney(r.chargePaise)}.`}
          </Text>
          {r.disputed ? (
            <Text style={ui.muted}>Dispute submitted: {r.disputeReason}</Text>
          ) : r.status === 'settled' ? (
            <DisputeForm report={r} onDisputed={disputed} />
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}
