import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

export const colors = {
  background: '#f5f7fa', text: '#1f2933', muted: '#52606d', border: '#cbd2d9',
  primary: '#1f6f5c', error: '#a61b1b', card: '#ffffff',
};

// Loads data and reports loading and error states. `reload()` fetches again.
export function useLoad(load, deps = []) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }));
    load()
      .then((data) => setState({ loading: false, error: null, data }))
      .catch((err) => setState({ loading: false, error: err.message, data: null }));
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(run, [run]);
  return { ...state, reload: run };
}

export function Loading({ what }) {
  return (
    <View style={ui.row}>
      <ActivityIndicator color={colors.primary} />
      <Text style={ui.muted}> Loading {what}...</Text>
    </View>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <View style={ui.errorBox}>
      <Text style={ui.error}>{message}</Text>
      {onRetry && <Button label="Try again" onPress={onRetry} />}
    </View>
  );
}

export function Empty({ children }) {
  return <Text style={ui.muted}>{children}</Text>;
}

export function Button({ label, onPress, disabled, primary }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[ui.button, primary && ui.buttonPrimary, disabled && ui.disabled]}
    >
      <Text style={primary ? ui.buttonPrimaryText : ui.buttonText}>{label}</Text>
    </Pressable>
  );
}

export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginVertical: 8 },
  muted: { color: colors.muted },
  error: { color: colors.error },
  notice: { color: colors.primary, marginVertical: 6 },
  errorBox: { marginVertical: 8 },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12, marginBottom: 10 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  heading: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  button: { paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 6, alignSelf: 'flex-start', marginTop: 6 },
  buttonPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  buttonText: { color: colors.text },
  buttonPrimaryText: { color: '#fff', fontWeight: '600' },
  disabled: { opacity: 0.5 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 6, padding: 8, backgroundColor: '#fff' },
});
