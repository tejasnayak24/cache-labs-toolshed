import React, { useState } from 'react';
import { SafeAreaView, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import { Button, ui } from '../ui';

export default function SignIn({ onSignedIn, notice }) {
  const [email, setEmail] = useState('m001@example.com');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      onSignedIn(await api('POST', '/api/login', { email }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f5f7fa' }}>
      <View style={{ padding: 24, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
        <Text style={[ui.heading, { fontSize: 24 }]}>Toolshed</Text>
        <Text style={ui.muted}>Sign in with your member email. This is a demo: there is no password.</Text>
        <TextInput
          style={[ui.input, { marginTop: 12 }]}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          accessibilityLabel="Email"
        />
        {notice ? <Text style={[ui.error, { marginTop: 6 }]}>{notice}</Text> : null}
        {error ? <Text style={[ui.error, { marginTop: 6 }]}>{error}</Text> : null}
        <Button primary label={busy ? 'Signing in...' : 'Sign in'} onPress={submit} disabled={busy} />
      </View>
    </SafeAreaView>
  );
}
