import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/colors';

// In-app replacement for Alert.alert / window.alert / window.confirm, styled like the rest of the app.
//
// Dialogs render in a <DialogHost />. One sits in app/_layout.tsx; screens and sheets that are
// native modals (Settings sheet, edit-profile) mount their own, because an overlay in the root
// layout would sit underneath them. The most recently mounted host shows the dialog.

type DialogRequest = {
  title: string;
  message?: string;
  confirmText: string;
  cancelText: string | null;
  destructive: boolean;
  resolve: (confirmed: boolean) => void;
};

const hosts: ((request: DialogRequest) => void)[] = [];

function openDialog(request: Omit<DialogRequest, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    const host = hosts[hosts.length - 1];

    if (!host) {
      console.warn('[dialog] no <DialogHost /> mounted:', request.title);
      resolve(false);
      return;
    }

    host({ ...request, resolve });
  });
}

export async function showMessage(title: string, message?: string): Promise<void> {
  await openDialog({ title, message, confirmText: 'OK', cancelText: null, destructive: false });
}

export function confirmAction(
  title: string,
  message: string | undefined,
  confirmText: string,
  destructive = false
): Promise<boolean> {
  return openDialog({ title, message, confirmText, cancelText: 'Cancel', destructive });
}

export function DialogHost() {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const current = useRef<DialogRequest | null>(null);

  function close(confirmed: boolean) {
    current.current?.resolve(confirmed);
    current.current = null;
    setRequest(null);
  }

  useEffect(() => {
    const show = (next: DialogRequest) => {
      current.current?.resolve(false); // a new dialog replaces an open one
      current.current = next;
      setRequest(next);
    };

    hosts.push(show);

    return () => {
      hosts.splice(hosts.indexOf(show), 1);
      current.current?.resolve(false);
      current.current = null;
    };
  }, []);

  if (!request) {
    return null;
  }

  return (
    <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => close(false)} accessibilityLabel="Close dialog" />
      <View style={styles.card} accessibilityRole="alert" accessibilityViewIsModal>
        <Text style={styles.title}>{request.title}</Text>
        {request.message ? <Text style={styles.message}>{request.message}</Text> : null}

        <View style={styles.buttons}>
          {request.cancelText ? (
            <Pressable style={[styles.button, styles.cancelButton]} onPress={() => close(false)}>
              <Text style={styles.cancelText}>{request.cancelText}</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={[styles.button, { backgroundColor: request.destructive ? colors.error : colors.primary }]}
            onPress={() => close(true)}
          >
            <Text style={styles.confirmText}>{request.confirmText}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    padding: 24,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  message: {
    marginTop: 8,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
    textAlign: 'center',
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  button: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  cancelText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textMuted,
  },
  confirmText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textPrimary,
  },
});
