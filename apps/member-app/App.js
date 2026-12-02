import React, { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, View, Pressable } from 'react-native';
import { setSessionEndedHandler, setToken } from './src/api';
import { colors } from './src/ui';
import SignIn from './src/screens/SignIn';
import Browse from './src/screens/Browse';
import MyReservations from './src/screens/MyReservations';
import Balance from './src/screens/Balance';
import DamageReports from './src/screens/DamageReports';
import AvailabilityWatches from './src/screens/AvailabilityWatches';
import Waitlist from './src/screens/Waitlist';

const TABS = [['browse', 'Tools'], ['mine', 'My reservations'], ['waitlist', 'Waitlist'], ['watches', 'Watches'], ['balance', 'Balance'], ['damage', 'Damage']];

export default function App() {
  const [session, setSession] = useState(null);
  const [tab, setTab] = useState('browse');
  const [notice, setNotice] = useState('');

  function signedIn(result) {
    setToken(result.token);
    setNotice('');
    setSession(result);
  }
  useEffect(() => {
    setSessionEndedHandler(() => {
      signOut();
      setNotice('Your session has ended. Please sign in again.');
    });
  });

  function signOut() {
    setToken(null);
    setSession(null);
    setTab('browse');
  }

  if (!session) return <SignIn onSignedIn={signedIn} notice={notice} />;
  if (session.role !== 'member') {
    return (
      <SafeAreaView style={styles.page}>
        <View style={styles.body}>
          <Text style={styles.title}>Toolshed</Text>
          <Text>This app is for members. Staff can use the staff portal.</Text>
          <Pressable style={styles.button} onPress={signOut}><Text>Sign out</Text></Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.header}>
        <Text style={styles.title}>Toolshed</Text>
        <Pressable onPress={signOut}><Text style={styles.link}>Sign out</Text></Pressable>
      </View>
      <View style={styles.tabs}>
        {TABS.map(([key, label]) => (
          <Pressable key={key} style={[styles.tab, tab === key && styles.tabActive]} onPress={() => setTab(key)}>
            <Text style={tab === key ? styles.tabTextActive : styles.tabText}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.body}>
        {tab === 'browse' && <Browse onReserved={() => setTab('mine')} />}
        {tab === 'mine' && <MyReservations />}
        {tab === 'waitlist' && <Waitlist />}
        {tab === 'watches' && <AvailabilityWatches />}
        {tab === 'balance' && <Balance />}
        {tab === 'damage' && <DamageReports />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  link: { color: colors.primary },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 6 },
  tab: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6, borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { color: colors.text },
  tabTextActive: { color: '#fff', fontWeight: '600' },
  body: { flex: 1, padding: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  button: { marginTop: 12, padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 6, alignSelf: 'flex-start' },
});
