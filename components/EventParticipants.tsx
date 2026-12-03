import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import MemberAvatar from './MemberAvatar';
import { activeParticipantMembers, getEventParticipantIds, getEventParticipantProfiles, toggleParticipant, validatedRequestOrigin } from '../lib/eventParticipants.js';

// Presentation only: scope, query freshness and draft ownership belong to the forms.
export function EventParticipantPicker({ members, selectedIds, onChange, disabled = false, loading = false, unavailable = false, authorId, isPrivate = false, isDark = false }: {
  members: any[]; selectedIds: number[]; onChange: (ids: number[]) => void;
  disabled?: boolean; loading?: boolean; unavailable?: boolean; authorId?: number;
  isPrivate?: boolean; isDark?: boolean;
}) {
  const { t } = useTranslation();
  const choices = activeParticipantMembers(members).filter(member => !isPrivate || member.id === authorId);
  const color = isDark ? '#e5e7eb' : '#374151';
  return (
    <View style={styles.section}>
      <Text style={[styles.label, { color }]}>{t('eventParticipants.title')}</Text>
      <Text style={[styles.help, { color }]}>{t(isPrivate ? 'eventParticipants.privateHelp' : 'eventParticipants.defaultHelp')}</Text>
      {loading || unavailable || !choices.length ? <Text style={[styles.help, { color }]}>{t(loading ? 'common.loading' : 'eventParticipants.unavailable')}</Text> : null}
      <View style={styles.choices}>
        {choices.map(member => {
          const selected = selectedIds.includes(member.id);
          return (
            <TouchableOpacity key={member.id} disabled={disabled || loading || unavailable}
              accessibilityRole="checkbox" accessibilityState={{ checked: selected, disabled: disabled || loading || unavailable }}
              accessibilityLabel={t('eventParticipants.selectMember', { name: member.name || t('common.unknown') })}
              style={[styles.choice, { borderColor: selected ? '#7c3aed' : '#9ca3af', backgroundColor: selected ? (isDark ? '#44305f' : '#ede9fe') : 'transparent', opacity: disabled ? 0.6 : 1 }]}
              onPress={() => onChange(toggleParticipant(selectedIds, member.id))}>
              <MemberAvatar member={member} size={26} />
              <Text style={{ color }}>{member.name || t('common.unknown')}</Text>
              <Text style={{ color }}>{selected ? '✓' : '○'}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {!selectedIds.length ? <Text style={styles.warning}>{t('eventParticipants.required')}</Text> : null}
    </View>
  );
}

export function EventParticipantRow({ event, memberById, size = 18, max = 3, showNames = false, isDark = false }: {
  event: any; memberById?: Map<number, any>; size?: number; max?: number; showNames?: boolean; isDark?: boolean;
}) {
  const { t } = useTranslation();
  const people = getEventParticipantProfiles(event, memberById);
  const visible = showNames ? people : people.slice(0, max);
  const color = isDark ? '#d1d5db' : '#4b5563';
  if (!people.length) return showNames ? <Text style={[styles.help, { color }]}>{t(getEventParticipantIds(event) === null ? 'eventParticipants.unknown' : 'eventParticipants.none')}</Text> : null;
  return (
    <View style={styles.row} accessibilityLabel={t('eventParticipants.people', { names: people.map(person => person.name || t('common.unknown')).join(', ') })}>
      {visible.map(person => <View key={person.userId} style={styles.person}>
        <MemberAvatar member={person} size={size} />
        {showNames ? <Text style={{ color }}>{person.name || t('common.unknown')}</Text> : null}
      </View>)}
      {!showNames && people.length > max ? <Text style={{ color, fontSize: 11 }}>+{people.length - max}</Text> : null}
    </View>
  );
}

export function EventRequestOrigin({ event, isDark = false }: { event: any; isDark?: boolean }) {
  const { t } = useTranslation();
  const origin = validatedRequestOrigin(event);
  if (!origin) return null;
  return <Text style={[styles.help, { color: isDark ? '#d1d5db' : '#4b5563' }]} numberOfLines={1}>
    {t(origin.status === 'approved' ? 'eventParticipants.requestApproved' : 'eventParticipants.requestOrigin', { name: origin.requesterName || t('common.unknown') })}
  </Text>;
}

const styles = StyleSheet.create({
  section: { marginVertical: 10 }, label: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
  help: { fontSize: 12, marginVertical: 4 }, choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 10, padding: 8 },
  warning: { color: '#dc2626', fontSize: 12, marginTop: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
