import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../constants/colors';
import { getRankGlowColor } from '../constants/ranks';
import { supabase } from '../lib/supabase';
import { confirmAction, DialogHost } from '../lib/dialog';
import { logError } from '../lib/telemetry';
import { formatShortDate } from '../lib/time';
import { GradeShareCardProps } from './GradeShareCard';
import { RankUpCelebrationProps } from './RankUpCelebration';
import { Grade, Subject } from '../types';

type RankUpData = Omit<RankUpCelebrationProps, 'onClose'>;

const GRADES: Grade[] = [1, 2, 3, 4, 5];

const GRADE_LABELS: Record<Grade, string> = {
  1: 'Poor',
  2: 'Below Average',
  3: 'Average',
  4: 'Good',
  5: 'Excellent',
};

interface AddGradeSheetProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: (shareData: GradeShareCardProps, rankUpData: RankUpData | null) => void;
  // Edit mode: prefilled with this grade; Save updates it, Delete removes it. onChanged runs after either.
  edit?: { id: string; subject: string; grade: Grade; note: string | null };
  onChanged?: (deleted: boolean) => void;
}

export function AddGradeSheet({ visible, onClose, onSaved, edit, onChanged }: AddGradeSheetProps) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(0)).current;

  const [userId, setUserId] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectText, setSubjectText] = useState('');
  const [subjectFocused, setSubjectFocused] = useState(false);
  const [selectedGrade, setSelectedGrade] = useState<Grade | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      return;
    }

    setSubjectText(edit?.subject ?? '');
    setSelectedGrade(edit?.grade ?? null);
    setNote(edit?.note ?? '');
    setErrorMessage(null);
    translateY.setValue(0);

    async function loadSubjects() {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;

      if (!user) {
        return;
      }

      setUserId(user.id);

      const { data } = await supabase.from('subjects').select('id, user_id, name').eq('user_id', user.id);

      if (data) {
        setSubjects(
          data.map((row) => ({ id: row.id, userId: row.user_id, name: row.name }))
        );
      }

      const { data: profileData } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle();

      setUsername(profileData?.username || '');
    }

    if (!edit) {
      loadSubjects();
    }
  }, [visible, translateY, edit]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 5 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_, gesture) => {
        if (gesture.dy > 0) {
          translateY.setValue(gesture.dy);
        }
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 120 || gesture.vy > 0.8) {
          onClose();
        }
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  const trimmedSubject = subjectText.trim();
  const filteredSubjects =
    trimmedSubject.length > 0
      ? subjects.filter((subject) => subject.name.toLowerCase().includes(trimmedSubject.toLowerCase()))
      : [];
  const showDropdown = subjectFocused && filteredSubjects.length > 0;
  const canSave = trimmedSubject.length > 0 && selectedGrade !== null && !saving;

  function handleSelectSubject(name: string) {
    setSubjectText(name);
    setSubjectFocused(false);
  }

  async function runEdit(deleting: boolean) {
    if (!edit || !selectedGrade) {
      return;
    }

    if (deleting && !(await confirmAction('Delete grade?', 'Points and rank are recalculated.', 'Delete', true))) {
      return;
    }

    setSaving(true);
    setErrorMessage(null);

    const { error } = deleting
      ? await supabase.rpc('delete_grade', { p_grade_id: edit.id })
      : await supabase.rpc('update_grade', { p_grade_id: edit.id, p_grade: selectedGrade, p_note: note.trim() || null });

    setSaving(false);

    if (error) {
      logError(error, deleting ? 'delete grade' : 'update grade');
      setErrorMessage(error.message || 'Something went wrong. Please try again.');
      return;
    }

    onChanged?.(deleting);
    onClose();
  }

  async function handleSave() {
    if (edit) {
      return runEdit(false);
    }

    if (!trimmedSubject || !selectedGrade || !userId) {
      return;
    }

    setSaving(true);
    setErrorMessage(null);

    try {
      const { data: result, error: saveError } = await supabase.rpc('add_grade', {
        p_subject: trimmedSubject,
        p_grade: selectedGrade,
        p_note: note.trim() || null,
      });

      if (saveError || !result) {
        throw saveError ?? new Error('Something went wrong. Please try again.');
      }

      const previousRank = { name: result.previous_rank as string };
      const newRank = { name: result.new_rank as string };
      const pointsEarned = result.points_earned as number;
      const newTotalPoints = result.total_points as number;
      const newAverage = (result.average as number | null) ?? 0;

      const rankUpData: RankUpData | null =
        previousRank.name !== newRank.name
          ? {
              previousRank: previousRank.name,
              newRank: newRank.name,
              rankColor: getRankGlowColor(newRank.name),
              totalPoints: newTotalPoints,
              username,
            }
          : null;

      setSaving(false);
      onSaved?.(
        {
          grade: selectedGrade,
          subject: trimmedSubject,
          pointsEarned,
          newAverage,
          username,
          rankName: newRank.name,
          date: formatShortDate(new Date().toISOString()),
        },
        rankUpData
      );
      onClose();
    } catch (error) {
      logError(error, 'add grade');
      setSaving(false);
      // Supabase errors are plain objects, not Error instances; both carry a message.
      setErrorMessage((error as { message?: string } | null)?.message || 'Something went wrong. Please try again.');
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.overlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View
            style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 24) }, { transform: [{ translateY }] }]}
          >
            <View {...panResponder.panHandlers}>
              <View style={styles.handle} />
              <Text style={styles.title}>{edit ? 'Edit Grade' : 'Add Grade'}</Text>
              <View style={styles.divider} />
            </View>

            <View style={styles.content}>
              <Text style={styles.label}>SUBJECT</Text>
              <View style={styles.subjectField}>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Mathematics"
                  placeholderTextColor={colors.textMuted}
                  value={subjectText}
                  onChangeText={setSubjectText}
                  editable={!edit}
                  onFocus={() => setSubjectFocused(true)}
                  onBlur={() => setTimeout(() => setSubjectFocused(false), 150)}
                />
                {showDropdown ? (
                  <View style={styles.dropdown}>
                    {filteredSubjects.map((subject) => (
                      <Pressable
                        key={subject.id}
                        style={styles.dropdownRow}
                        onPress={() => handleSelectSubject(subject.name)}
                      >
                        <Text style={styles.dropdownRowText}>{subject.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>

              <Text style={[styles.label, styles.sectionSpacing]}>GRADE</Text>
              <View style={styles.gradeRow}>
                {GRADES.map((grade) => {
                  const selected = selectedGrade === grade;
                  return (
                    <Pressable
                      key={grade}
                      style={[styles.gradeCircle, selected && styles.gradeCircleSelected]}
                      onPress={() => setSelectedGrade(grade)}
                    >
                      <Text style={[styles.gradeNumber, selected && styles.gradeNumberSelected]}>{grade}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {selectedGrade ? <Text style={styles.gradeLabel}>{GRADE_LABELS[selectedGrade]}</Text> : null}

              <Text style={[styles.label, styles.sectionSpacing]}>NOTE</Text>
              <TextInput
                style={[styles.input, styles.noteInput]}
                placeholder="Add a note... (optional)"
                placeholderTextColor={colors.textMuted}
                value={note}
                onChangeText={setNote}
              />

              {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

              <Pressable
                style={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
                onPress={handleSave}
                disabled={!canSave}
              >
                {saving ? (
                  <ActivityIndicator color={colors.textPrimary} />
                ) : (
                  <Text style={styles.saveButtonText}>Save Grade</Text>
                )}
              </Pressable>

              {edit ? (
                <Pressable style={styles.deleteButton} onPress={() => runEdit(true)} disabled={saving}>
                  <Text style={styles.deleteButtonText}>Delete Grade</Text>
                </Pressable>
              ) : null}
            </View>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
      {/* Native modal: the root DialogHost would render underneath it. */}
      <DialogHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  handle: {
    alignSelf: 'center',
    marginTop: 12,
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.textMuted,
  },
  title: {
    marginTop: 16,
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  divider: {
    marginTop: 16,
    height: 1,
    backgroundColor: colors.border,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  label: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    letterSpacing: 1.5,
    color: colors.textMuted,
  },
  sectionSpacing: {
    marginTop: 24,
  },
  subjectField: {
    marginTop: 10,
  },
  input: {
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: colors.textPrimary,
  },
  dropdown: {
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  dropdownRow: {
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dropdownRowText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textPrimary,
  },
  gradeRow: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  gradeCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeCircleSelected: {
    backgroundColor: colors.primary,
    borderWidth: 0,
  },
  gradeNumber: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
    color: colors.textMuted,
  },
  gradeNumberSelected: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    color: colors.textPrimary,
  },
  gradeLabel: {
    marginTop: 12,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: colors.primary,
    textAlign: 'center',
  },
  noteInput: {
    marginTop: 10,
  },
  errorText: {
    marginTop: 16,
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: colors.error,
    textAlign: 'center',
  },
  saveButton: {
    marginTop: 20,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  deleteButton: {
    marginTop: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: colors.error,
  },
  saveButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
});
