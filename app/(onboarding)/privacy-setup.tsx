import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { colors } from '../../constants/colors';
import { supabase } from '../../lib/supabase';
import { LockIcon, ShieldIcon, StarIcon } from '../../components/icons';

type PrivacyOption = 'public' | 'private';

function RadioButton({ selected }: { selected: boolean }) {
  return (
    <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
      {selected ? <View style={styles.radioInner} /> : null}
    </View>
  );
}

export default function PrivacySetupScreen() {
  const router = useRouter();
  const [selectedOption, setSelectedOption] = useState<PrivacyOption>('public');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleFinish() {
    setErrorMessage(null);
    setLoading(true);

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();

      if (userError || !userData.user) {
        throw userError ?? new Error('You must be signed in to continue.');
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ is_public: selectedOption === 'public' })
        .eq('id', userData.user.id);

      if (updateError) {
        throw updateError;
      }

      setLoading(false);
      router.replace('/(tabs)/home');
    } catch (error) {
      setLoading(false);
      setErrorMessage(error instanceof Error ? error.message : 'Something went wrong');
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <ShieldIcon size={28} />
        <View style={styles.progress}>
          <View style={styles.progressPillDim} />
          <View style={styles.progressPill} />
        </View>

        <Text style={styles.title}>Your Privacy</Text>
        <Text style={styles.subtitle}>Choose how friends see your grades</Text>

        <View style={styles.cards}>
          <Pressable
            style={[styles.card, selectedOption === 'public' && styles.cardSelected]}
            onPress={() => setSelectedOption('public')}
          >
            <View style={styles.iconCircle}>
              <StarIcon size={20} color={colors.primary} filled={false} />
            </View>
            <View style={styles.cardTextGroup}>
              <Text style={styles.cardTitle}>Compete Publicly</Text>
              <Text style={styles.cardSubtitle}>Friends see your grades and rank</Text>
            </View>
            <RadioButton selected={selectedOption === 'public'} />
          </Pressable>

          <Pressable
            style={[styles.card, selectedOption === 'private' && styles.cardSelected]}
            onPress={() => setSelectedOption('private')}
          >
            <View style={styles.iconCircle}>
              <LockIcon size={20} color={colors.textMuted} />
            </View>
            <View style={styles.cardTextGroup}>
              <Text style={styles.cardTitle}>Private Mode</Text>
              <Text style={styles.cardSubtitle}>Friends only see your global rank</Text>
            </View>
            <RadioButton selected={selectedOption === 'private'} />
          </Pressable>
        </View>
      </View>

      <View style={styles.bottom}>
        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

        <Pressable
          style={[styles.primaryButton, loading && styles.primaryButtonDisabled]}
          onPress={handleFinish}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={colors.textPrimary} />
          ) : (
            <Text style={styles.primaryButtonText}>Finish Setup</Text>
          )}
        </Pressable>

        <Text style={styles.helperText}>You can change this anytime in settings</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  top: {
    alignItems: 'center',
    marginTop: 8,
  },
  progress: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 8,
  },
  progressPillDim: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
    opacity: 0.4,
  },
  progressPill: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
  },
  title: {
    marginTop: 24,
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 26,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
  cards: {
    marginTop: 32,
    width: '100%',
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 20,
    gap: 14,
  },
  cardSelected: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTextGroup: {
    flex: 1,
  },
  cardTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
  cardSubtitle: {
    marginTop: 4,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: colors.primary,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  bottom: {
    marginBottom: 8,
  },
  errorText: {
    marginBottom: 12,
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: colors.error,
    textAlign: 'center',
  },
  primaryButton: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
  helperText: {
    marginTop: 12,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
