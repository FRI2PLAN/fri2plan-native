import { View, Text, TouchableOpacity, StyleSheet, ScrollView, RefreshControl, Modal, TextInput, Alert, Dimensions, Platform, Linking, Share, Clipboard, AppState, LayoutAnimation } from 'react-native';
import { getLocalCalendars, requestCalendarPermissions, importEventsFromNative, exportEventToNative, removeEventFromNative, getNativeEventId, saveConnectedCalendar, getConnectedCalendar, disconnectNativeCalendar, updateLastSync, type NativeCalendar, type ConnectedNativeCalendar } from '../hooks/useAppleCalendar';
import * as WebBrowser from 'expo-web-browser';
import { CalendarSkeleton } from '../components/SkeletonLoader';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '../contexts/ThemeContext';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isSameMonth, addMonths, subMonths, addDays, subDays, startOfWeek, endOfWeek, addWeeks, subWeeks } from 'date-fns';
import { fr, de, enUS, es, it } from 'date-fns/locale';
import { trpc } from '../lib/trpc';
import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { createRequestCalendarScopeGuard, requestCalendarScope, requestCalendarMutationContext, resolveScopedSelection, isEventNotFound, rollbackEventUpdate, rollbackEventDelete, reconcileRequestCalendar } from '../lib/requestCalendarReconciliation.js';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import QuickCreateModal, { EventReminderField } from '../components/QuickCreateModal';
import MemberAvatar from '../components/MemberAvatar';
import { hasNativeRecurrence } from '../lib/eventRecurrence.js';
import { parseCalendarLocalDate as parseLocalDate, prepareCalendarEvents, buildCalendarDayIndex, buildCalendarAgenda, getCalendarDayKey } from '../lib/calendarViewModel.js';
import { EventParticipantPicker, EventParticipantRow, EventRequestOrigin } from '../components/EventParticipants';
import { activeParticipantMembers, getEventParticipantIds, normalizeParticipantUserIds, validateParticipantSelection, eventParticipantsReadOnly, participantSelectionProjection } from '../lib/eventParticipants.js';
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GOOGLE_OAUTH_PENDING_SESSION_KEY = 'googleOAuthPendingSessionId';

const EVENT_CATEGORIES = [
  { value: 'meal', label: 'Repas', labelEn: 'Meal', labelDe: 'Mahlzeit', icon: '🍽️', color: '#f59e0b' },
  { value: 'birthday', label: 'Anniversaire', labelEn: 'Birthday', labelDe: 'Geburtstag', icon: '🎂', color: '#ec4899' },
  { value: 'work', label: 'Travail', labelEn: 'Work', labelDe: 'Arbeit', icon: '💼', color: '#3b82f6' },
  { value: 'personal', label: 'Personnel', labelEn: 'Personal', labelDe: 'Persönlich', icon: '❤️', color: '#ef4444' },
  { value: 'sport', label: 'Sport', labelEn: 'Sport', labelDe: 'Sport', icon: '⚽', color: '#10b981' },
  { value: 'other', label: 'Autre', labelEn: 'Other', labelDe: 'Andere', icon: '📅', color: '#6b7280' },
];

// Boutons icônes pour les modaux
const ModalIconButton = ({
  icon,
  onPress,
  color,
  size = 44,
  disabled = false}: {
  icon: string;
  onPress: () => void;
  color: string;
  size?: number;
  disabled?: boolean;
}) => (
  <TouchableOpacity
    onPress={onPress}
    disabled={disabled}
    style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      backgroundColor: color,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: disabled ? 0.5 : 1}}
  >
    <Text style={{ fontSize: 20 }}>{icon}</Text>
  </TouchableOpacity>
);

interface CalendarScreenProps {
  onNavigate?: (screen: string) => void;
  onPrevious?: () => void;
  onNext?: () => void;
}

export default function CalendarScreen({ onNavigate, onPrevious, onNext }: CalendarScreenProps) {
  const { t, i18n } = useTranslation();
  const { isDark } = useTheme();
  const styles = useMemo(() => getStyles(isDark), [isDark]);
  const { user } = useAuth();
  const { activeFamilyId: ctxFamilyId, isReady, isCircleTransitioning } = useFamily();
  const eventQueryClient = useQueryClient();
  const isRestoring = useIsRestoring();
  const scopeGuard = useRef(createRequestCalendarScopeGuard()).current;
  const scopeToken = scopeGuard.update(requestCalendarScope(user?.id, ctxFamilyId, isReady, isCircleTransitioning));
  useEffect(() => () => { scopeGuard.update(null); }, [scopeGuard]);
  const { hasPremium, isTrialActive } = useSubscription();
  const isFree = !hasPremium && !isTrialActive;
  const { data: families } = trpc.family.list.useQuery();
  const activeFamily = ctxFamilyId ? (families as any[])?.find((f: any) => f.id === ctxFamilyId) ?? families?.[0] : families?.[0];
  const familyMembersQuery = trpc.family.members.useQuery(
    { familyId: ctxFamilyId || 0 },
    { enabled: !!scopeToken }
  );
  const familyMembers = familyMembersQuery.data || [];
  // Le carrousel conserve brièvement les pages voisines montées lors d’un changement
  // de cercle. Cette liste protège le filtre Calendrier d’une réponse transitoire
  // contenant le même compte dans l’ancien et le nouveau cercle.
  const uniqueFamilyMembers = useMemo(() => {
    const knownUserIds = new Set<string>();
    return (familyMembers as any[]).filter((member: any) => {
      const memberId = String(member?.id ?? '');
      if (!memberId || knownUserIds.has(memberId)) return false;
      knownUserIds.add(memberId);
      return true;
    });
  }, [familyMembers]);
  const getMemberById = (userId: number | null | undefined) =>
    userId ? uniqueFamilyMembers.find((member: any) => member.id === userId) || null : null;
  const memberById = useMemo(() => new Map(uniqueFamilyMembers.map((member: any) => [member.id, member])), [uniqueFamilyMembers]);
  const participantMembersReady = !!scopeToken && familyMembersQuery.isSuccess && !familyMembersQuery.isFetching && !familyMembersQuery.isPlaceholderData;
  const participantMembers = participantMembersReady ? activeParticipantMembers(uniqueFamilyMembers) : [];
  // Rappel par défaut depuis les préférences utilisateur
  const { data: userSettings } = (trpc.settings as any).get?.useQuery?.(undefined) || { data: null };
  const defaultReminderMinutes = (userSettings as any)?.eventReminderMinutes ?? 15;
  const defaultReminderStr = String(defaultReminderMinutes);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [dropdownModalOpen, setDropdownModalOpen] = useState(false);
  const [retainDropdownContent, setRetainDropdownContent] = useState(false);
  const showDropdownContent = dropdownModalOpen || retainDropdownContent;
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [subscribeModalOpen, setSubscribeModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [subscribeUrl, setSubscribeUrl] = useState('');
  const [eventSnapshot, setSelectedEvent] = useState<any>(null);
  const eventOpening = useRef<any>(null);
  const eventOpeningSequence = useRef(0);
  const editCleanupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventActionOrigins = useRef(new WeakMap<object, any>()).current;
  const createOpening = useRef<any>(null);
  const [createParticipantIds, setCreateParticipantIds] = useState<number[]>([]);
  useEffect(() => {
    if (createModalOpen && !createOpening.current && scopeToken) {
      createOpening.current = { origin: scopeToken };
      setCreateParticipantIds([scopeToken.userId]);
    } else if (createModalOpen && createOpening.current && !scopeGuard.isCurrent(createOpening.current.origin)) {
      createOpening.current = null; setCreateParticipantIds([]); setCreateModalOpen(false);
    }
    if (!createModalOpen) { createOpening.current = null; setCreateParticipantIds([]); }
  }, [createModalOpen, scopeToken]);
  const [googleCalendarModal, setGoogleCalendarModal] = useState(false);
  const [googleCalendars, setGoogleCalendars] = useState<any[]>([]);
  const [googleCalendarLoading, setGoogleCalendarLoading] = useState(false);
  const googleOAuthHandledSession = useRef<string | null>(null);
  const googleOAuthPollInFlight = useRef(false);
  const googleOAuthRetryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const completeGoogleOAuth = useCallback(async (sessionId: string) => {
    if (googleOAuthHandledSession.current === sessionId || googleOAuthPollInFlight.current) return;
    googleOAuthHandledSession.current = sessionId;
    googleOAuthPollInFlight.current = true;
    const token = await AsyncStorage.getItem('authToken');
    if (!token) {
      googleOAuthHandledSession.current = null;
      googleOAuthPollInFlight.current = false;
      Alert.alert('Connexion requise', 'Reconnectez-vous puis réessayez la connexion Google.');
      return;
    }

    setGoogleCalendarLoading(true);
    try {
      const response = await fetch(`https://app.fri2plan.ch/api/google-calendar/poll?sessionId=${encodeURIComponent(sessionId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      // Android peut revenir au premier plan avant la fin du callback Google.
      // Réessayer discrètement au lieu d’afficher une alerte prématurée.
      if (data.status === 'pending') {
        googleOAuthHandledSession.current = null;
        if (!googleOAuthRetryTimer.current) {
          googleOAuthRetryTimer.current = setTimeout(async () => {
            googleOAuthRetryTimer.current = null;
            const pendingSession = await AsyncStorage.getItem(GOOGLE_OAUTH_PENDING_SESSION_KEY);
            if (pendingSession) void completeGoogleOAuth(pendingSession);
          }, 1200);
        }
        return;
      }
      if (data.status !== 'ready') {
        throw new Error(data.error || 'La connexion Google est encore en cours.');
      }
      if (data.tokenData) {
        await AsyncStorage.setItem('googleOAuthToken', JSON.stringify(data.tokenData));
      }
      await AsyncStorage.removeItem(GOOGLE_OAUTH_PENDING_SESSION_KEY);
      setGoogleCalendars(data.calendars || []);
      setGoogleCalendarModal(true);
    } catch (error: any) {
      googleOAuthHandledSession.current = null;
      Alert.alert('Connexion Google', error?.message || 'Impossible de récupérer vos agendas Google.');
    } finally {
      googleOAuthPollInFlight.current = false;
      setGoogleCalendarLoading(false);
    }
  }, []);

  const startGoogleOAuth = useCallback(async () => {
    const token = await AsyncStorage.getItem('authToken');
    if (!token) {
      Alert.alert('Connexion requise', 'Reconnectez-vous puis réessayez la connexion Google.');
      return;
    }

    setGoogleCalendarLoading(true);
    try {
      const response = await fetch('https://app.fri2plan.ch/api/google-calendar/start', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok || !data.authUrl || !data.sessionId) {
        throw new Error(data.error || 'Impossible de démarrer la connexion Google.');
      }
      // Le deep link Android peut être perdu selon le navigateur. Conserver la
      // session permet de la reprendre automatiquement au retour dans l’app.
      googleOAuthHandledSession.current = null;
      await AsyncStorage.setItem(GOOGLE_OAUTH_PENDING_SESSION_KEY, data.sessionId);

      // L’URL ouverte est directement celle de Google : Android ne peut donc pas
      // réintercepter app.fri2plan.ch au lieu d’ouvrir le navigateur.
      if (Platform.OS === 'android') {
        const result = await WebBrowser.openBrowserAsync(data.authUrl, { showTitle: true, toolbarColor: '#7c3aed' });
        if (result.type === 'opened') {
          return;
        }
        throw new Error('Le navigateur Google n’a pas pu être ouvert.');
      }

      const result = await WebBrowser.openAuthSessionAsync(data.authUrl, 'fri2plan://google-calendar/complete');
      if (result.type === 'success') {
        const sessionId = new URL(result.url).searchParams.get('sessionId');
        if (sessionId) await completeGoogleOAuth(sessionId);
      }
    } catch (error: any) {
      Alert.alert('Connexion Google', error?.message || 'Impossible d’ouvrir Google.');
    } finally {
      setGoogleCalendarLoading(false);
    }
  }, [completeGoogleOAuth]);
  const [isImporting, setIsImporting] = useState(false);
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day' | 'agenda'>('month');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedMembers, setSelectedMembers] = useState<number[]>([]);
  const [calendarMenuVisible, setCalendarMenuVisible] = useState(false);
  const [icsUrlCopied, setIcsUrlCopied] = useState(false);

  // Horloge purement locale : minute, minuit et retour au premier plan, sans réseau.
  const [calendarNow, setCalendarNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => { if (timer !== undefined) clearTimeout(timer); };
    const tick = () => {
      setCalendarNow(new Date());
      timer = setTimeout(tick, 60000 - (Date.now() % 60000));
    };
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') tick();
    const subscription = AppState.addEventListener('change', state => {
      stop();
      if (state === 'active') tick();
    });
    return () => { stop(); subscription.remove(); };
  }, []);

  // Garder les enfants durant le fade natif, puis éviter leurs cartes cachées.
  useEffect(() => {
    if (dropdownModalOpen) {
      setRetainDropdownContent(true);
      return;
    }
    const timer = setTimeout(() => setRetainDropdownContent(false), 300);
    return () => clearTimeout(timer);
  }, [dropdownModalOpen]);

  // Export ICS — récupérer le token existant ou en générer un
  const { data: exportTokenData, refetch: refetchExportToken } = (trpc as any).calendar?.getExportToken?.useQuery(
    undefined,
    { enabled: exportModalOpen }
  ) ?? { data: null, refetch: () => {} };
  const generateExportTokenMutation = (trpc as any).calendar?.generateExportToken?.useMutation?.(
    { onSuccess: () => refetchExportToken() }
  ) ?? { mutate: () => {}, isPending: false };

  useEffect(() => {
    loadViewMode();
    loadFilters();
    // Un seul retour OAuth mobile : le serveur rend à l'application un sessionId
    // et l'app récupère ensuite les agendas avec sa session authentifiée.
    const handleDeepLink = (event: { url: string }) => {
      const url = event.url;
      if (url && url.startsWith('fri2plan://google-calendar/complete')) {
        try {
          const params = new URL(url).searchParams;
          const oauthError = params.get('error');
          if (oauthError) {
            Alert.alert('Connexion Google', oauthError === 'oauth_denied' ? 'La connexion Google a été annulée.' : 'Google n’a pas pu terminer la connexion.');
            return;
          }
          const sessionId = params.get('sessionId');
          if (sessionId) completeGoogleOAuth(sessionId);
        } catch {}
      } else if (url && url.startsWith('fri2plan://google-calendar/callback')) {
        // Compatibilité avec les retours de l'ancienne version encore ouverts.
        try {
          const params = new URL(url).searchParams;
          const encoded = params.get('google_calendars');
          if (encoded) {
            setGoogleCalendars(JSON.parse(decodeURIComponent(encoded)));
            setGoogleCalendarModal(true);
          }
        } catch {}
      }
    };
    const subscription = Linking.addEventListener('url', handleDeepLink);
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        AsyncStorage.getItem(GOOGLE_OAUTH_PENDING_SESSION_KEY).then((sessionId) => {
          if (sessionId) completeGoogleOAuth(sessionId);
        }).catch(() => {});
      }
    });
    // Vérifier si l'app a été ouverte via un deep link
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink({ url });
    });
    return () => {
      subscription.remove();
      appStateSubscription.remove();
      if (googleOAuthRetryTimer.current) clearTimeout(googleOAuthRetryTimer.current);
    };
  }, [completeGoogleOAuth]);

  const loadViewMode = async () => {
    try {
      const saved = await AsyncStorage.getItem('calendar_view_mode');
      if (saved) {
        if (saved === 'agenda') setCalendarNow(new Date());
        setViewMode(saved as any);
      }
    } catch {}
  };

  const saveViewMode = async (mode: 'month' | 'week' | 'day' | 'agenda') => {
    // La vue doit changer avant toute écriture disque : AsyncStorage est une
    // préférence de confort, jamais une condition d’affichage.
    if (mode === 'agenda') setCalendarNow(new Date());
    setViewMode(mode);
    void AsyncStorage.setItem('calendar_view_mode', mode).catch(() => {});
  };

  const handleViewModeChange = (mode: 'month' | 'week' | 'day' | 'agenda') => {
    if (mode !== viewMode) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    void saveViewMode(mode);
  };

  const loadFilters = async () => {
    try {
      const categories = await AsyncStorage.getItem('calendar_filter_categories');
      const members = await AsyncStorage.getItem('calendar_filter_members');
      if (categories) setSelectedCategories(JSON.parse(categories));
      if (members) setSelectedMembers(JSON.parse(members));
    } catch {}
  };

  const saveFilters = async () => {
    try {
      await AsyncStorage.setItem('calendar_filter_categories', JSON.stringify(selectedCategories));
      await AsyncStorage.setItem('calendar_filter_members', JSON.stringify(selectedMembers));
    } catch {}
  };

  const applyFilters = () => {
    saveFilters();
    setFilterModalOpen(false);
  };

  const resetFilters = () => {
    setSelectedCategories([]);
    setSelectedMembers([]);
  };

  const handleImportICS = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'text/calendar',
        copyToCacheDirectory: true});
      if (result.canceled) return;
      setIsImporting(true);
      const file = result.assets?.[0];
      if (!file || typeof file.uri !== 'string' || !file.uri.trim()) {
        throw new Error('ICS file unavailable');
      }
      const response = await fetch(file.uri);
      if (response.ok === false) throw new Error('ICS file read failed');
      const icsContent = await response.text();
      const eventsToImport = parseICS(icsContent);
      if (eventsToImport.length === 0) {
        setImportModalOpen(false);
        Alert.alert(
          t('calendar.importEmptyTitle'),
          t('calendar.importEmptyMessage', { count: 0 }),
          [{ text: 'OK' }]
        );
        return;
      }
      let successCount = 0;
      let failedCount = 0;
      for (const event of eventsToImport) {
        try {
          // skipNotification=true : pas de notif individuelle par événement
          await createEvent.mutateAsync({ ...event, skipNotification: true });
          successCount++;
        } catch {
          failedCount++;
        }
      }
      setImportModalOpen(false);
      const resultKind = successCount === 0 ? 'Failed' : failedCount > 0 ? 'Partial' : 'Success';
      const resultTitle = t(`calendar.import${resultKind}Title`);
      const resultMessage = t(`calendar.import${resultKind}Message`, { count: successCount, failedCount });
      // Le bilan ne dépend ni de la revalidation ni de la notification groupée.
      Alert.alert(resultTitle, resultMessage, [{ text: 'OK' }]);
      if (successCount > 0) {
        try {
          void Promise.resolve(refetch()).catch(() => {
            console.warn('ICS import refresh unavailable');
          });
        } catch {
          console.warn('ICS import refresh unavailable');
        }
        // Une seule notification, sans attendre le réseau et sans modifier le bilan.
        try {
          void Promise.resolve(createImportNotification.mutateAsync({
            type: 'event_created',
            title: resultTitle,
            message: resultMessage,
          })).catch(() => {
            console.warn('ICS import notification unavailable');
          });
        } catch {
          console.warn('ICS import notification unavailable');
        }
      }
    } catch {
      Alert.alert(
        t('calendar.importReadErrorTitle'),
        t('calendar.importReadErrorMessage', { count: 0 }),
        [{ text: 'OK' }]
      );
    } finally {
      setIsImporting(false);
    }
  };

  const parseICS = (icsContent: string) => {
    const eventsArr: any[] = [];
    const lines = icsContent.split('\n');
    let currentEvent: any = null;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line === 'BEGIN:VEVENT') {
        currentEvent = { title: '', description: '', startDate: '', durationMinutes: 60, category: 'other', reminderMinutes: parseInt(defaultReminderStr) || 15, isPrivate: 0 };
      } else if (line === 'END:VEVENT' && currentEvent) {
        if (currentEvent.startDate) eventsArr.push(currentEvent);
        currentEvent = null;
      } else if (currentEvent) {
        if (line.startsWith('SUMMARY:')) currentEvent.title = line.substring(8);
        else if (line.startsWith('DESCRIPTION:')) currentEvent.description = cleanDescription(line.substring(12));
        else if (line.startsWith('UID:')) currentEvent.icalUid = line.substring(4).trim();
        else if (line.startsWith('DTSTART')) {
          // Extraire la partie valeur après ':' (peut être DTSTART;TZID=...:20260505T173000)
          const colonIdx = line.lastIndexOf(':');
          const dateStr = colonIdx >= 0 ? line.substring(colonIdx + 1) : line.split(':')[1];
          const startStr = parseICSDateToString(dateStr);
          currentEvent.startDate = startStr;
        } else if (line.startsWith('DTEND')) {
          const colonIdx = line.lastIndexOf(':');
          const dateStr = colonIdx >= 0 ? line.substring(colonIdx + 1) : line.split(':')[1];
          const endStr = parseICSDateToString(dateStr);
          // Calculer la durée en minutes entre startDate et endDate (en tant que strings locales)
          if (currentEvent.startDate && endStr) {
            const startMs = new Date(currentEvent.startDate.replace(' ', 'T')).getTime();
            const endMs = new Date(endStr.replace(' ', 'T')).getTime();
            currentEvent.durationMinutes = Math.round((endMs - startMs) / (1000 * 60));
          }
        }
      }
    }
    return eventsArr;
  };

  // Retourne une string 'yyyy-MM-dd HH:mm:ss' en heure LOCALE de l'appareil.
  // Si la date ICS se termine par Z (UTC), on convertit en heure locale via new Date().
  // Si pas de Z (heure locale flottante ou TZID), on prend les chiffres tels quels.
  const parseICSDateToString = (dateStr: string): string => {
    const hasZ = dateStr.endsWith('Z');
    if (hasZ) {
      // Date UTC → convertir en heure locale de l'appareil
      const year = parseInt(dateStr.substring(0, 4));
      const month = parseInt(dateStr.substring(4, 6)) - 1;
      const day = parseInt(dateStr.substring(6, 8));
      const hour = dateStr.length >= 13 ? parseInt(dateStr.substring(9, 11)) : 0;
      const minute = dateStr.length >= 13 ? parseInt(dateStr.substring(11, 13)) : 0;
      const utcDate = new Date(Date.UTC(year, month, day, hour, minute));
      // Convertir en heure locale de l'appareil
      const localYear = utcDate.getFullYear();
      const localMonth = String(utcDate.getMonth() + 1).padStart(2, '0');
      const localDay = String(utcDate.getDate()).padStart(2, '0');
      const localHour = String(utcDate.getHours()).padStart(2, '0');
      const localMinute = String(utcDate.getMinutes()).padStart(2, '0');
      return `${localYear}-${localMonth}-${localDay} ${localHour}:${localMinute}:00`;
    }
    // Pas de Z → heure locale flottante ou TZID → prendre les chiffres tels quels
    const year = dateStr.substring(0, 4);
    const month = dateStr.substring(4, 6);
    const day = dateStr.substring(6, 8);
    const hour = dateStr.length >= 13 ? dateStr.substring(9, 11) : '00';
    const minute = dateStr.length >= 13 ? dateStr.substring(11, 13) : '00';
    return `${year}-${month}-${day} ${hour}:${minute}:00`;
  };

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    startTime: '09:00',
    endTime: '10:00',
    category: 'other',
    recurrence: 'none',
    reminder: defaultReminderStr,
    isPrivate: false});
  const [participantIds, setParticipantIds] = useState<number[] | null>(null);
  const participantDraft = useRef<any>({ opening: null, ids: null, dirty: false });
  const handleParticipantChange = (ids: number[]) => {
    if (!scopeGuard.isCurrent(eventOpening.current?.origin) || participantDraft.current.opening !== eventOpening.current || eventParticipantsReadOnly(selectedEvent)) return;
    participantDraft.current = { opening: eventOpening.current, ids: normalizeParticipantUserIds(ids), dirty: true };
    setParticipantIds(participantDraft.current.ids);
  };
  // Pickers date/heure
  const [eventDate, setEventDate] = useState(new Date());
  const [startTimeDate, setStartTimeDate] = useState(() => { const d = new Date(); d.setHours(9, 0, 0, 0); return d; });
  const [endTimeDate, setEndTimeDate] = useState(() => { const d = new Date(); d.setHours(10, 0, 0, 0); return d; });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  // State temporaire pour le TimePicker — stocke la valeur pendant le défilement
  // et ne la confirme que quand l'utilisateur appuie sur OK
  const [tempTimeValue, setTempTimeValue] = useState(new Date());
  const [timePickerTarget, setTimePickerTarget] = useState<'start' | 'end'>('start');
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showRecurrenceDropdown, setShowRecurrenceDropdown] = useState(false);

  // Met à jour le rappel par défaut quand les settings arrivent (userSettings est null au montage)
  useEffect(() => {
    if (userSettings) {
      setFormData(prev => ({ ...prev, reminder: defaultReminderStr }));
    }
  }, [defaultReminderMinutes]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nettoie les descriptions ICS (URLs, balises HTML, etc.)
  const cleanDescription = (desc: string | null | undefined): string => {
    if (!desc) return '';
    return desc
      .replace(/<[^>]*>/g, '')           // balises HTML
      .replace(/https?:\/\/\S+/g, '')   // URLs
      .replace(/\\n/g, ' ')              // \n ICS
      .replace(/\\,/g, ',')             // \, ICS
      .replace(/\\;/g, ';')             // \; ICS
      .replace(/\\\\/g, '')            // \\ ICS
      .replace(/\\\s*/g, ' ')           // \ suivi d'espace (ex: "\ \") ICS
      .replace(/\s+/g, ' ')              // espaces multiples
      .trim();
  };

  const getLocale = () => {
    const lang = i18n.language;
    if (lang === 'de') return de;
    if (lang === 'en') return enUS;
    if (lang === 'es') return es;
    if (lang === 'it') return it;
    return fr;
  };

  const getCategoryLabel = (cat: any) => {
    if (i18n.language === 'de') return cat.labelDe || cat.label;
    if (i18n.language === 'en') return cat.labelEn || cat.label;
    return cat.label;
  };

  const eventsQuery = trpc.events.list.useQuery(undefined, { refetchOnWindowFocus: false });

  const isLoadingEvents = eventsQuery.isLoading;
  const eventsAuthoritative = eventsQuery.isSuccess && !eventsQuery.isFetching && !eventsQuery.isPlaceholderData && Array.isArray(eventsQuery.data);
  const eventScopeCurrent = scopeGuard.isCurrent(eventOpening.current?.origin);
  const selectedEvent = resolveScopedSelection(eventSnapshot, eventsQuery.data, eventsAuthoritative && !isRestoring, eventScopeCurrent);
  const eventActionable = !!selectedEvent && eventScopeCurrent && eventsAuthoritative && !isRestoring;
  useEffect(() => {
    if (eventSnapshot && !selectedEvent && eventOpening.current) closeEditModal();
  }, [scopeToken, selectedEvent, eventSnapshot]);
  // Late legacy projection may fill an untouched unknown draft exactly once.
  useEffect(() => {
    const draft = participantDraft.current;
    if (!eventActionable || draft.opening !== eventOpening.current || draft.dirty || draft.ids !== null) return;
    const ids = getEventParticipantIds(selectedEvent);
    if (ids !== null) { participantDraft.current = { ...draft, ids }; setParticipantIds(ids); }
  }, [eventActionable, selectedEvent]);
  const participantsReadOnly = eventParticipantsReadOnly(selectedEvent);
  const editParticipantMembers = formData.isPrivate && selectedEvent?.userId === scopeToken?.userId
    ? [{ ...user, status: 'active' }] : participantMembers;
  const handleEventPrivateChange = () => {
    if (!eventActionable || participantsReadOnly) return;
    const value = !formData.isPrivate;
    setFormData(previous => ({ ...previous, isPrivate: value }));
    if (value) handleParticipantChange([selectedEvent.userId]);
  };
  useEffect(() => () => { if (editCleanupTimer.current) clearTimeout(editCleanupTimer.current); }, []);
  const preparedEvents = useMemo(
    () => prepareCalendarEvents(eventsQuery.data || []),
    [eventsQuery.data, user?.id, ctxFamilyId, activeFamily?.id],
  );
  const preparedByEvent = useMemo(
    () => new Map(preparedEvents.map(prepared => [prepared.event, prepared] as const)),
    [preparedEvents],
  );
  const getEventStart = (event: any) => preparedByEvent.get(event)?.start || parseLocalDate(event.startTime, !!event.isUtc);
  const getEventEnd = (event: any) => preparedByEvent.get(event)?.end || parseLocalDate(event.endTime, !!event.isUtc);
  const refetch = eventsQuery.refetch;

  const createEvent = trpc.events.create.useMutation();
  const createManualEvent = trpc.events.create.useMutation({
    onMutate: (variables: any) => requestCalendarMutationContext(eventActionOrigins, variables, scopeGuard),
  });
  const createImportNotification = (trpc as any).notifications.createForSelf.useMutation();
  const updateEvent = trpc.events.update.useMutation({
    onMutate: (variables: any) => requestCalendarMutationContext(eventActionOrigins, variables, scopeGuard),
  });
  const deleteEvent = trpc.events.delete.useMutation();

  // ─── Abonnements calendrier ────────────────────────────────────────────────
  // Le routeur calendrier évolue indépendamment du client mobile : conserver cet accès
  // dynamique évite de bloquer les mises à jour optimistes pendant sa régénération.
  const calendarUtils: any = trpc.useUtils();
  const { data: calendarSubscriptions = [], refetch: refetchSubscriptions } = trpc.events.listSubscriptions.useQuery();
  const createSubscription = trpc.events.createSubscription.useMutation({
    onSuccess: () => { refetchSubscriptions(); setSubscribeUrl(''); setSubscribeName(''); },
  });
  const deleteSubscription = trpc.events.deleteSubscription.useMutation({
    onSuccess: () => { refetchSubscriptions(); refetch(); },
  });
  const syncSubscription = trpc.events.syncSubscription.useMutation({
    onSuccess: async () => {
      // La synchronisation met à jour eventCount et lastSyncAt côté serveur.
      // Recharger aussi les abonnements pour que la carte passe immédiatement
      // de « Jamais synchronisé / 0 événement » à son état réel.
      await Promise.all([refetch(), refetchSubscriptions()]);
      Alert.alert('✓', t('calendar.syncComplete'));
    },
  });
  const deleteSubscriptionEvents = trpc.events.deleteSubscriptionEvents.useMutation({
    onSuccess: (result, variables) => {
      // Après suppression des événements, re-synchroniser automatiquement
      syncSubscription.mutate({ id: variables.id });
      refetch();
    },
    onError: (e: any) => Alert.alert(t('common.error'), e.message || t('calendar.deleteImportedEventsError')),
  });
  const updateSubscription = trpc.events.updateSubscription.useMutation({
    onSuccess: () => {
      calendarUtils.events.listSubscriptions.invalidate();
      calendarUtils.events.list.invalidate();
      setColorPickerSubId(null);
    },
  });
  const [subscribeName, setSubscribeName] = useState('');
  const [subscribeLoading, setSubscribeLoading] = useState(false);
  const [subscriptionView, setSubscriptionView] = useState<'list' | 'add'>('list');
  const [subscribeColor, setSubscribeColor] = useState('#6366f1');
  const [colorPickerSubId, setColorPickerSubId] = useState<number | null>(null);

  // ─── Calendriers Google synchronisés ────────────────────────────────────────
  // ─── Calendrier natif (Apple / Android) ─────────────────────────────────────
  const [nativeCalendarModal, setNativeCalendarModal] = useState(false);
  const [nativeCalendars, setNativeCalendars] = useState<NativeCalendar[]>([]);
  const [nativeCalendarLoading, setNativeCalendarLoading] = useState(false);
  const [nativeCalendarImporting, setNativeCalendarImporting] = useState(false);
  const [nativeManageModal, setNativeManageModal] = useState(false);
  const [nativeSelectedCalendarId, setNativeSelectedCalendarId] = useState<string | null>(null);
  const [connectedNativeCalendar, setConnectedNativeCalendar] = useState<ConnectedNativeCalendar | null>(null);
  const [nativeSyncing, setNativeSyncing] = useState(false);

  // ─── Charger le calendrier natif connecté au focus ─────────────────────────
  useFocusEffect(
    useCallback(() => {
      getConnectedCalendar().then(cal => setConnectedNativeCalendar(cal));
    }, [])
  );

  // ─── Sync automatique Apple Calendar au focus (si calendrier connecté) ────────
  useFocusEffect(
    useCallback(() => {
      const origin = scopeToken;
      let focused = true;
      const isCurrent = () => focused && scopeGuard.isCurrent(origin);
      const autoSync = async () => {
        if (!isCurrent()) return;
        const connected = await getConnectedCalendar();
        if (!connected || !isCurrent()) return;
        // Vérifier si la dernière sync date de plus de 30 minutes
        const lastSync = connected.lastSync ? new Date(connected.lastSync).getTime() : 0;
        const thirtyMinAgo = Date.now() - 30 * 60 * 1000;
        if (lastSync > thirtyMinAgo) return; // Sync récente, pas besoin
        // Lancer une sync silencieuse
        try {
          const granted = await requestCalendarPermissions();
          if (!granted || !isCurrent()) return;
          const startDate = new Date();
          startDate.setMonth(startDate.getMonth() - 1);
          const endDate = new Date();
          endDate.setMonth(endDate.getMonth() + 3);
          const nativeEvents = await importEventsFromNative(connected.calendarId, startDate, endDate);
          let failedCount = 0;
          for (const ev of nativeEvents) {
            if (!isCurrent()) return;
            const existingId = await getNativeEventId(ev.id || '');
            if (!isCurrent()) return;
            if (existingId) continue; // Déjà importé
            try {
              const durationMinutes = Math.round((ev.endDate.getTime() - ev.startDate.getTime()) / (1000 * 60));
              await createEvent.mutateAsync({
                title: ev.title,
                description: ev.notes || '',
                startDate: format(ev.startDate, 'yyyy-MM-dd HH:mm:ss'),
                endDate: format(ev.endDate, 'yyyy-MM-dd HH:mm:ss'),
                durationMinutes: durationMinutes > 0 ? durationMinutes : 60,
                category: 'other',
                reminderMinutes: 15,
                isPrivate: 0,
                participantUserIds: [origin!.userId],
                familyId: origin!.familyId,
                expectedUserId: origin!.userId,
              });
            } catch { failedCount++; }
          }
          if (!isCurrent()) return;
          // Une tentative partielle ne remplace pas le dernier succès : retenter au focus.
          if (failedCount === 0) await updateLastSync(connected.calendarId);
          if (!isCurrent()) return;
          const refreshed = await getConnectedCalendar();
          if (!isCurrent()) return;
          setConnectedNativeCalendar(refreshed);
          refetch();
        } catch {}
      };
      autoSync();
      return () => { focused = false; };
    }, [scopeToken, scopeGuard, createEvent.mutateAsync, refetch])
  );

  const openNativeCalendarPicker = async () => {
    setNativeCalendarLoading(true);
    try {
      const granted = await requestCalendarPermissions();
      if (!granted) {
        Alert.alert(
          t('calendar.nativeCalendarPermission') || 'Accès calendrier',
          t('calendar.nativeCalendarPermissionDenied') || 'Accès au calendrier refusé. Activez-le dans les réglages.',
          [{ text: 'OK' }]
        );
        return;
      }
      const cals = await getLocalCalendars();
      if (cals.length === 0) {
        Alert.alert('', t('calendar.nativeCalendarNoCalendars') || 'Aucun calendrier trouvé sur cet appareil.');
        return;
      }
      setNativeCalendars(cals);
      setNativeCalendarModal(true);
    } catch (err) {
      Alert.alert('Erreur', 'Impossible d\'accéder au calendrier natif.');
    } finally {
      setNativeCalendarLoading(false);
    }
  };

  const handleImportNativeCalendar = async (calendarId: string) => {
    const origin = scopeToken;
    if (!scopeGuard.isCurrent(origin)) return;
    setNativeCalendarImporting(true);
    try {
      const startDate = new Date();
      startDate.setMonth(startDate.getMonth() - 1);
      const endDate = new Date();
      endDate.setMonth(endDate.getMonth() + 3);
      const nativeEvents = await importEventsFromNative(calendarId, startDate, endDate);
      let successCount = 0;
      let failedCount = 0;
      for (const ev of nativeEvents) {
        if (!scopeGuard.isCurrent(origin)) return;
        // Vérifier si cet événement a déjà été importé (mapping IDs)
        const existingFri2planId = await getNativeEventId(ev.id || '');
        if (!scopeGuard.isCurrent(origin)) return;
        if (existingFri2planId) continue; // Déjà importé, on saute
        try {
          const durationMinutes = Math.round((ev.endDate.getTime() - ev.startDate.getTime()) / (1000 * 60));
          await createEvent.mutateAsync({
            title: ev.title,
            description: ev.notes || '',
            startDate: format(ev.startDate, 'yyyy-MM-dd HH:mm:ss'),
            endDate: format(ev.endDate, 'yyyy-MM-dd HH:mm:ss'),
            durationMinutes: durationMinutes > 0 ? durationMinutes : 60,
            category: 'other',
            reminderMinutes: 15,
            isPrivate: 0,
            participantUserIds: [origin!.userId],
            familyId: origin!.familyId,
            expectedUserId: origin!.userId,
          });
          successCount++;
        } catch { failedCount++; }
      }
      if (!scopeGuard.isCurrent(origin)) return;
      if (failedCount > 0) {
        if (successCount > 0) refetch();
        Alert.alert(t('common.error'), t(successCount > 0 ? 'calendar.importPartialMessage' : 'calendar.importFailedMessage', { count: successCount, failedCount }));
        return;
      }
      // Sauvegarder le calendrier comme "connecté" avec le nom
      const calInfo = nativeCalendars.find(c => c.id === calendarId);
      await saveConnectedCalendar(calendarId, calInfo?.title || 'Calendrier natif');
      if (!scopeGuard.isCurrent(origin)) return;
      await updateLastSync(calendarId);
      if (!scopeGuard.isCurrent(origin)) return;
      const refreshed = await getConnectedCalendar();
      if (!scopeGuard.isCurrent(origin)) return;
      setConnectedNativeCalendar(refreshed);
      setNativeCalendarModal(false);
      refetch();
      Alert.alert(
        '✓',
        (t('calendar.nativeCalendarImportSuccess') || '{{count}} événement(s) importé(s) depuis le calendrier natif.').replace('{{count}}', String(successCount))
      );
    } catch (err) {
      if (scopeGuard.isCurrent(origin)) Alert.alert('Erreur', 'Impossible d\'importer les événements.');
    } finally {
      setNativeCalendarImporting(false);
    }
  };

  // Sync manuelle du calendrier natif connecté
  const handleSyncNativeCalendar = async () => {
    const origin = scopeToken;
    if (!connectedNativeCalendar || !scopeGuard.isCurrent(origin)) return;
    setNativeSyncing(true);
    try {
      const granted = await requestCalendarPermissions();
      if (!scopeGuard.isCurrent(origin)) return;
      if (!granted) { Alert.alert('Erreur', 'Permission calendrier refusée.'); return; }
      const startDate = new Date();
      startDate.setMonth(startDate.getMonth() - 1);
      const endDate = new Date();
      endDate.setMonth(endDate.getMonth() + 3);
      const nativeEvents = await importEventsFromNative(connectedNativeCalendar.calendarId, startDate, endDate);
      let newCount = 0;
      let failedCount = 0;
      for (const ev of nativeEvents) {
        if (!scopeGuard.isCurrent(origin)) return;
        const existingId = await getNativeEventId(ev.id || '');
        if (!scopeGuard.isCurrent(origin)) return;
        if (existingId) continue;
        try {
          const durationMinutes = Math.round((ev.endDate.getTime() - ev.startDate.getTime()) / (1000 * 60));
          await createEvent.mutateAsync({
            title: ev.title,
            description: ev.notes || '',
            startDate: format(ev.startDate, 'yyyy-MM-dd HH:mm:ss'),
            endDate: format(ev.endDate, 'yyyy-MM-dd HH:mm:ss'),
            durationMinutes: durationMinutes > 0 ? durationMinutes : 60,
            category: 'other',
            reminderMinutes: 15,
            isPrivate: 0,
            participantUserIds: [origin!.userId],
            familyId: origin!.familyId,
            expectedUserId: origin!.userId,
          });
          newCount++;
        } catch { failedCount++; }
      }
      if (!scopeGuard.isCurrent(origin)) return;
      if (failedCount > 0) {
        if (newCount > 0) refetch();
        Alert.alert(t('common.error'), t(newCount > 0 ? 'calendar.importPartialMessage' : 'calendar.importFailedMessage', { count: newCount, failedCount }));
        return;
      }
      await updateLastSync(connectedNativeCalendar.calendarId);
      if (!scopeGuard.isCurrent(origin)) return;
      const refreshed = await getConnectedCalendar();
      if (!scopeGuard.isCurrent(origin)) return;
      setConnectedNativeCalendar(refreshed);
      refetch();
      Alert.alert('✓', newCount > 0 ? `${newCount} nouvel(s) événement(s) importé(s).` : 'Calendrier à jour.');
    } catch (err) {
      if (scopeGuard.isCurrent(origin)) Alert.alert('Erreur', 'Impossible de synchroniser le calendrier.');
    } finally {
      setNativeSyncing(false);
    }
  };

  // Déconnecter le calendrier natif
  const handleDisconnectNativeCalendar = async () => {
    Alert.alert(
      t('calendar.nativeCalendarDisconnect') || 'Déconnecter',
      t('calendar.nativeCalendarDisconnectConfirm') || 'Déconnecter ce calendrier ? Les événements importés resteront dans FRI2PLAN.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Déconnecter', style: 'destructive', onPress: async () => {
          await disconnectNativeCalendar();
          setConnectedNativeCalendar(null);
          Alert.alert('✓', t('calendar.nativeCalendarDisconnected') || 'Calendrier déconnecté.');
        }}
      ]
    );
  };

  const [googleManageModal, setGoogleManageModal] = useState(false);
  const [googleColorPickerId, setGoogleColorPickerId] = useState<number | null>(null);
  const [googleSyncingId, setGoogleSyncingId] = useState<number | null>(null);
  const { data: syncedCalendars = [], refetch: refetchSyncedCalendars } = (trpc.syncedCalendars as any)?.list?.useQuery?.(
    { familyId: activeFamily?.id || 0 },
    { enabled: !!activeFamily }
  ) ?? { data: [], refetch: () => {} };
  const deleteSyncedCalendarMutation = (trpc.syncedCalendars as any)?.delete?.useMutation?.({ onSuccess: () => { refetchSyncedCalendars(); refetch(); } }) ?? { mutate: () => {}, isPending: false };
  const updateSyncedCalendarMutation = (trpc.syncedCalendars as any)?.update?.useMutation?.({ onSuccess: () => { refetchSyncedCalendars(); refetch(); setGoogleColorPickerId(null); } }) ?? { mutate: () => {}, isPending: false };
  const syncSyncedCalendarMutation = (trpc.syncedCalendars as any)?.sync?.useMutation?.({ onSuccess: () => { refetchSyncedCalendars(); refetch(); setGoogleSyncingId(null); Alert.alert('\u2713', 'Calendrier synchronisé'); }, onError: () => setGoogleSyncingId(null) }) ?? { mutate: () => {}, isPending: false };

  const subscribeGoogleCalendar = async (cal: any) => {
    setGoogleCalendarLoading(true);
    try {
      const token = await AsyncStorage.getItem('authToken');
      // Récupérer le token Google stocké lors du polling
      let googleToken: any = null;
      try {
        const stored = await AsyncStorage.getItem('googleOAuthToken');
        if (stored) googleToken = JSON.parse(stored);
      } catch {}
      const response = await fetch('https://app.fri2plan.ch/api/google-calendar/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
        },
        body: JSON.stringify({
          calendarId: cal.id,
          calendarName: cal.summary,
          color: cal.backgroundColor || '#4285f4',
          googleToken,
        }),
      });
      const data = await response.json();
      if (data.success) {
        const importedCount = Number(data.importedCount || 0);
        const importMessage = importedCount > 0
          ? `"${cal.summary}" a été synchronisé : ${importedCount} événement(s) importé(s).`
          : `"${cal.summary}" est connecté. Aucun événement à importer pour le moment.`;
        Alert.alert('Calendrier ajouté', importMessage);
        setGoogleCalendarModal(false);
        setGoogleManageModal(true);
        refetch();
        refetchSyncedCalendars();
        refetchSubscriptions();
      } else {
        Alert.alert('Erreur', data.error || 'Impossible d\'ajouter ce calendrier.');
      }
    } catch (err) {
      Alert.alert('Erreur', 'Impossible de contacter le serveur.');
    } finally {
      setGoogleCalendarLoading(false);
    }
  };

  const calendarGrid = useMemo(() => {
    if (viewMode !== 'month') return [];
    // Les bords hors mois sont inclus pour que leur clic soit aussi un lookup.
    const start = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [viewMode, currentDate]);
  const visibleMonthIndex = useMemo(
    () => buildCalendarDayIndex(preparedEvents, calendarGrid),
    [preparedEvents, calendarGrid],
  );
  const weekDays = useMemo(() => {
    if (viewMode !== 'week') return [];
    return eachDayOfInterval({
      start: startOfWeek(currentDate, { weekStartsOn: 1 }),
      end: endOfWeek(currentDate, { weekStartsOn: 1 }),
    }).map(day => ({ day, key: getCalendarDayKey(day) }));
  }, [viewMode, currentDate]);
  const weekIndex = useMemo(
    () => buildCalendarDayIndex(preparedEvents, weekDays.map(({ day }) => day)),
    [preparedEvents, weekDays],
  );
  const selectedDayKey = getCalendarDayKey(selectedDate);
  const monthCoversSelectedDay = Object.prototype.hasOwnProperty.call(visibleMonthIndex.byDay, selectedDayKey);
  const needsSelectedDay = viewMode === 'day' || viewMode === 'month' || showDropdownContent;
  const selectedDayIndex = useMemo(() => {
    // Un jour hors grille seulement ; les clics dans le mois ne rescannent rien.
    return buildCalendarDayIndex(preparedEvents,
      needsSelectedDay && !monthCoversSelectedDay ? [parseLocalDate(selectedDayKey, false)] : []);
  }, [preparedEvents, selectedDayKey, monthCoversSelectedDay, needsSelectedDay]);
  const selectedIndex = monthCoversSelectedDay ? visibleMonthIndex : selectedDayIndex;
  const selectedDayEvents = selectedIndex.byDay[selectedDayKey] || [];

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const getCategoryInfo = (categoryValue: string) => {
    return EVENT_CATEGORIES.find(cat => cat.value === categoryValue) || EVENT_CATEGORIES[EVENT_CATEGORIES.length - 1];
  };

  const handleCreateEvent = async () => {
    const opening = createOpening.current;
    if (!scopeGuard.isCurrent(opening?.origin) || createManualEvent.isPending) return;
    if (!participantMembersReady || !validateParticipantSelection(createParticipantIds, participantMembers, opening.origin.userId, formData.isPrivate)) {
      Alert.alert(t('common.error'), t('eventParticipants.required')); return;
    }
    try {
      const dateStr = format(eventDate, 'yyyy-MM-dd');
      const startDateTime = new Date(`${dateStr}T${format(startTimeDate, 'HH:mm')}:00`);
      const endDateTime = new Date(`${dateStr}T${format(endTimeDate, 'HH:mm')}:00`);
      const durationMinutes = Math.round((endDateTime.getTime() - startDateTime.getTime()) / (1000 * 60));
      // Envoyer en UTC (ISO string sans millisecondes) pour un stockage cohérent en base
      const startDateUtc = startDateTime.toISOString().slice(0, 19).replace('T', ' ');
      const endDateUtc = endDateTime.toISOString().slice(0, 19).replace('T', ' ');
      const payload = {
        title: formData.title,
        description: formData.description,
        startDate: startDateUtc,
        endDate: endDateUtc,
        durationMinutes,
        category: formData.category,
        recurrence: formData.recurrence,
        reminderMinutes: parseInt(formData.reminder),
        isPrivate: formData.isPrivate ? 1 : 0,
        isUtc: 1,
        participantUserIds: normalizeParticipantUserIds(createParticipantIds),
        familyId: opening.origin.familyId,
        expectedUserId: opening.origin.userId,
      };
      const optimisticId = -Date.now();
      const optimisticEvent = {
        id: optimisticId,
        familyId: activeFamily?.id,
        userId: user?.id,
        ...payload,
        ...participantSelectionProjection(null, payload.participantUserIds, memberById),
        endDate: endDateUtc,
        createdAt: new Date().toISOString(),
        optimistic: true,
      };
      calendarUtils.events.list.setData(undefined, (previous: any[] | undefined) => [
        ...(previous || []),
        optimisticEvent,
      ]);
      setCreateModalOpen(false);
      resetForm();
      eventActionOrigins.set(payload, opening);
      createManualEvent.mutate(payload, {
        onSuccess: (result) => {
          if (!scopeGuard.isCurrent(opening.origin)) return;
          calendarUtils.events.list.setData(undefined, (previous: any[] | undefined) => previous?.map(event =>
            event.id === optimisticId ? { ...event, id: result.eventId, optimistic: false } : event,
          ));
          void revalidateEvents(opening.origin);
        },
        onError: (error: any) => {
          if (!scopeGuard.isCurrent(opening.origin)) return;
          calendarUtils.events.list.setData(undefined, (previous: any[] | undefined) => previous?.filter(event => event.id !== optimisticId));
          Alert.alert('Erreur', error?.message || 'Impossible de créer l’événement.');
        },
      });
    } catch (error) {
      console.error('Error creating event:', error);
    }
  };

  const handleUpdateEvent = async () => {
    if (!scopeGuard.isCurrent(eventOpening.current?.origin) || !eventActionable || updateEvent.isPending || deleteEvent.isPending) return;
    const opening = eventOpening.current;
    const origin = opening.origin;
    const eventId = selectedEvent.id;
    const draft = participantDraft.current;
    const replaceParticipants = draft.opening === opening && draft.dirty && !eventParticipantsReadOnly(selectedEvent);
    if (draft.opening === opening && draft.ids !== null && !draft.ids.length && !eventParticipantsReadOnly(selectedEvent)) {
      Alert.alert(t('common.error'), t('eventParticipants.required')); return;
    }
    if (replaceParticipants && (!participantMembersReady || !validateParticipantSelection(draft.ids, editParticipantMembers, selectedEvent.userId, formData.isPrivate))) {
      Alert.alert(t('common.error'), t('eventParticipants.required')); return;
    }
    try {
      const dateStr = format(eventDate, 'yyyy-MM-dd');
      const startDateTime = new Date(`${dateStr}T${format(startTimeDate, 'HH:mm')}:00`);
      const endDateTime = new Date(`${dateStr}T${format(endTimeDate, 'HH:mm')}:00`);
      const durationMinutes = Math.round((endDateTime.getTime() - startDateTime.getTime()) / (1000 * 60));
      // Envoyer en UTC (ISO string sans millisecondes) pour un stockage cohérent en base
      const startDateUtc = startDateTime.toISOString().slice(0, 19).replace('T', ' ');
      const endDateUtc = endDateTime.toISOString().slice(0, 19).replace('T', ' ');
      const isExternallyManagedEvent = Boolean(selectedEvent.icalUid || selectedEvent.calendarSubscriptionId || selectedEvent.syncedCalendarId);
      const payload = {
        eventId,
        title: formData.title,
        description: formData.description,
        startDate: startDateUtc,
        endDate: endDateUtc,
        durationMinutes,
        category: formData.category,
        ...(isExternallyManagedEvent ? {} : { recurrence: formData.recurrence }),
        reminderMinutes: parseInt(formData.reminder),
        isPrivate: formData.isPrivate ? 1 : 0,
        isUtc: 1,
        familyId: origin.familyId,
        expectedUserId: origin.userId,
        ...(replaceParticipants ? { participantUserIds: normalizeParticipantUserIds(draft.ids) } : {}),
      };
      const previousEvent = calendarUtils.events.list.getData(undefined)?.find((event: any) => event.id === eventId);
      if (!previousEvent || !scopeGuard.isCurrent(origin) || eventOpening.current !== opening) return;
      let optimisticEvent: any;
      calendarUtils.events.list.setData(undefined, (previous: any[] | undefined) => previous?.map(event => {
        if (event.id !== eventId) return event;
        optimisticEvent = { ...event, ...payload, ...(replaceParticipants ? participantSelectionProjection(event, draft.ids, memberById) : {}), endDate: endDateUtc };
        return optimisticEvent;
      }));
      // Capture the actual cache object (TanStack may structurally share data).
      optimisticEvent = calendarUtils.events.list.getData(undefined)?.find((event: any) => event.id === eventId);
      const optimisticRevision = eventQueryClient.getQueryState(calendarUtils.events.list.queryOptions(undefined).queryKey)?.dataUpdateCount;
      const closedOpening = closeEditModal();
      eventActionOrigins.set(payload, opening);
      updateEvent.mutate(payload, {
        onSuccess: async () => {
          if (!scopeGuard.isCurrent(origin)) return;
          await revalidateEvents(origin);
        },
        onError: async (error: any) => {
          if (!scopeGuard.isCurrent(origin)) return;
          if (isEventNotFound(error)) {
            calendarUtils.events.list.setData(undefined, (events: any[] | undefined) => events?.filter(event => event.id !== eventId));
            if (eventOpening.current?.eventId === eventId) closeEditModal();
          } else {
            const revision = eventQueryClient.getQueryState(calendarUtils.events.list.queryOptions(undefined).queryKey)?.dataUpdateCount;
            if (revision === optimisticRevision) calendarUtils.events.list.setData(undefined, (events: any[] | undefined) => rollbackEventUpdate(events, previousEvent, optimisticEvent));
          }
          if (!isEventNotFound(error) && eventOpeningSequence.current === closedOpening) Alert.alert(t('common.error'), error?.message || t('calendar.saveError'));
          await revalidateEvents(origin);
        },
      });
    } catch (error) {
      console.error('Error updating event:', error);
      Alert.alert(t('common.error'), t('calendar.saveError'));
      closeEditModal();
    }
  };

  const handleDeleteEvent = () => {
    if (!scopeGuard.isCurrent(eventOpening.current?.origin) || !eventActionable || updateEvent.isPending || deleteEvent.isPending) return;
    const opening = eventOpening.current;
    const origin = opening.origin;
    const eventId = selectedEvent.id;
    const isRecurringSeries = hasNativeRecurrence(selectedEvent);
    Alert.alert(
      isRecurringSeries ? t('calendar.deleteSeriesTitle') : t('calendar.deleteEventTitle'),
      isRecurringSeries
        ? t('calendar.deleteSeriesConfirm', { title: selectedEvent.title })
        : t('calendar.deleteEventConfirm', { title: selectedEvent.title }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            if (!scopeGuard.isCurrent(origin) || eventOpening.current !== opening || updateEvent.isPending || deleteEvent.isPending) return;
            const previousEvent = calendarUtils.events.list.getData(undefined)?.find((event: any) => event.id === eventId);
            if (!previousEvent) { closeEditModal(); void revalidateEvents(origin); return; }
            calendarUtils.events.list.setData(undefined, (previous: any[] | undefined) => previous?.filter(event => event.id !== eventId));
            const optimisticList = calendarUtils.events.list.getData(undefined);
            const optimisticRevision = eventQueryClient.getQueryState(calendarUtils.events.list.queryOptions(undefined).queryKey)?.dataUpdateCount;
            const closedOpening = closeEditModal();
            deleteEvent.mutate({ eventId }, {
              onSuccess: async () => {
                if (!scopeGuard.isCurrent(origin)) return;
                await revalidateEvents(origin);
              },
              onError: async (error: any) => {
                if (!scopeGuard.isCurrent(origin)) return;
                if (isEventNotFound(error)) {
                  calendarUtils.events.list.setData(undefined, (events: any[] | undefined) => events?.filter(event => event.id !== eventId));
                  if (eventOpening.current?.eventId === eventId) closeEditModal();
                } else {
                  const revision = eventQueryClient.getQueryState(calendarUtils.events.list.queryOptions(undefined).queryKey)?.dataUpdateCount;
                  if (revision === optimisticRevision) calendarUtils.events.list.setData(undefined, (events: any[] | undefined) => rollbackEventDelete(events, previousEvent, optimisticList));
                }
                if (!isEventNotFound(error) && eventOpeningSequence.current === closedOpening) Alert.alert(t('common.error'), error?.message || t('calendar.deleteError'));
                await revalidateEvents(origin);
              },
            });
          },
        },
      ]
    );
  };

  const resetForm = () => {
    setFormData({ title: '', description: '', startTime: '09:00', endTime: '10:00', category: 'other', recurrence: 'none', reminder: defaultReminderStr, isPrivate: false });
    participantDraft.current = { opening: null, ids: null, dirty: false }; setParticipantIds(null);
    const now = new Date();
    setEventDate(selectedDate);
    const s = new Date(selectedDate); s.setHours(9, 0, 0, 0); setStartTimeDate(s);
    const e = new Date(selectedDate); e.setHours(10, 0, 0, 0); setEndTimeDate(e);
    setShowDatePicker(false); setShowTimePicker(false);
    setShowCategoryDropdown(false); setShowRecurrenceDropdown(false);
  };

  // La fermeture doit rendre le calendrier tout de suite. Le reset du formulaire
  // est volontairement différé pour ne pas bloquer l’animation native de la modale.
  const revalidateEvents = (origin: any) => reconcileRequestCalendar(
    calendarUtils, origin, (token: any) => scopeGuard.isCurrent(token), { eventsOnly: true },
  );
  const closeEditModal = () => {
    const closedOpening = ++eventOpeningSequence.current;
    eventOpening.current = null;
    setEditModalOpen(false);
    if (editCleanupTimer.current) clearTimeout(editCleanupTimer.current);
    editCleanupTimer.current = setTimeout(() => {
      if (eventOpeningSequence.current !== closedOpening) return;
      editCleanupTimer.current = null;
      setSelectedEvent(null);
      resetForm();
    }, 260);
    return closedOpening;
  };

  const openEditModal = (event: any) => {
    if (!scopeGuard.isCurrent(scopeToken)) return;
    // Seul le Calendrier intime de l'auteur suit l'utilisateur entre ses cercles.
    const isOwnIntimateEvent = (event.isPrivate === 1 || event.isPrivate === true) && event.userId === scopeToken.userId;
    if (event.familyId != null && event.familyId !== scopeToken.familyId && !isOwnIntimateEvent) return;
    if (eventsAuthoritative && !isRestoring && !eventsQuery.data?.some((row: any) => row.id === event.id)) return;
    if (editCleanupTimer.current) { clearTimeout(editCleanupTimer.current); editCleanupTimer.current = null; }
    const opening = { origin: scopeToken, eventId: event.id, opening: ++eventOpeningSequence.current };
    eventOpening.current = opening;
    const currentEvent = eventsQuery.data?.find((row: any) => row.id === event.id) || event;
    const ids = getEventParticipantIds(currentEvent);
    participantDraft.current = { opening, ids, dirty: false }; setParticipantIds(ids);
    setSelectedEvent(event);
    setEditModalOpen(true);
    // Open immediately, then fill the fields at the next frame, guarded against
    // a closed/reopened detail or an account/circle transition.
    requestAnimationFrame(() => {
      if (!scopeGuard.isCurrent(opening.origin) || eventOpening.current !== opening) return;
      const startTime = parseLocalDate(event.startTime, !!event.isUtc);
      const endTime = parseLocalDate(event.endTime, !!event.isUtc);
      setEventDate(startTime);
      setStartTimeDate(startTime);
      setEndTimeDate(endTime);
      setFormData({
        title: event.title,
        description: event.description || '',
        startTime: format(startTime, 'HH:mm'),
        endTime: format(endTime, 'HH:mm'),
        category: event.category || 'other',
        recurrence: event.recurrence || 'none',
        reminder: (event.reminderMinutes ?? event.reminder)?.toString() || defaultReminderStr,
        isPrivate: event.isPrivate || false});
    });
  };

  const selectedDateEvents = useMemo(
    () => viewMode === 'month' ? selectedDayEvents.filter(event =>
      (selectedCategories.length === 0 || selectedCategories.includes(event.category)) &&
      (selectedMembers.length === 0 || selectedMembers.includes(event.userId))) : [],
    [viewMode, selectedDayEvents, selectedCategories, selectedMembers],
  );
  const agendaEvents = useMemo(() => {
    if (viewMode !== 'agenda') return [];
    return buildCalendarAgenda(preparedEvents, calendarNow, selectedCategories, selectedMembers);
  }, [viewMode, preparedEvents, calendarNow, selectedCategories, selectedMembers]);
  const hasActiveFilters = selectedCategories.length > 0 || selectedMembers.length > 0;

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <>
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* ── Titre centré ── */}
      <View style={styles.pageTitleContainer}>
        <Text style={styles.pageTitle}>📅 {t('calendar.title') || 'Calendrier'}</Text>
      </View>

      {/* ── Barre principale : filtres de vue + bouton 3 points ── */}
      <View style={styles.viewBar}>
        {(['month', 'week', 'day', 'agenda'] as const).map((mode) => {
          const isActive = viewMode === mode;
          const numbers: Record<string, string> = { month: '30', week: '7', day: '1', agenda: '' };
          return (
            <TouchableOpacity
              key={mode}
              onPress={() => handleViewModeChange(mode)}
              style={[styles.calIconWrapper, isActive && styles.calIconWrapperActive]}
            >
              {mode === 'agenda' ? (
                <View style={[styles.calIcon, isActive && styles.calIconActive]}>
                  <View style={[styles.calIconBand, isActive && styles.calIconBandActive]} />
                  <View style={styles.calIconBody}>
                    <View style={[styles.agendaLine, { width: '70%' }]} />
                    <View style={[styles.agendaLine, { width: '50%' }]} />
                    <View style={[styles.agendaLine, { width: '60%' }]} />
                  </View>
                </View>
              ) : (
                <View style={[styles.calIcon, isActive && styles.calIconActive]}>
                  <View style={[styles.calIconBand, isActive && styles.calIconBandActive]}>
                    <View style={styles.calIconRing} />
                    <View style={styles.calIconRing} />
                  </View>
                  <View style={styles.calIconBody}>
                    <Text style={[styles.calIconNumber, isActive && styles.calIconNumberActive]}>{numbers[mode]}</Text>
                  </View>
                </View>
              )}
            </TouchableOpacity>
          );
        })}

        {/* Bouton 3 points verticaux */}
        <TouchableOpacity
          style={[styles.calIconWrapper, calendarMenuVisible && styles.calIconWrapperActive]}
          onPress={() => setCalendarMenuVisible(true)}
        >
          <View style={[styles.calIcon, calendarMenuVisible && styles.calIconActive, { justifyContent: 'center', alignItems: 'center' }]}>
            <Text style={{ fontSize: 18, color: isDark ? '#d1d5db' : '#374151', lineHeight: 22 }}>⋮</Text>
            {hasActiveFilters && (
              <View style={[styles.filterBadge, { top: 2, right: 2 }]}>
                <Text style={styles.filterBadgeText}>{selectedCategories.length + selectedMembers.length}</Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </View>

      {/* ── Menu 3 points : Import / Abonnement / Export / Google Calendar / Filtres ── */}
      <Modal visible={calendarMenuVisible} transparent animationType="fade" onRequestClose={() => setCalendarMenuVisible(false)}>
        <TouchableOpacity style={styles.calMenuOverlay} activeOpacity={1} onPress={() => setCalendarMenuVisible(false)}>
          <View style={styles.calMenuContent}>
            <TouchableOpacity style={styles.calMenuItem} onPress={() => { setCalendarMenuVisible(false); setImportModalOpen(true); }}>
              <Text style={styles.calMenuIcon}>📥</Text>
              <Text style={styles.calMenuLabel}>{t('calendar.importIcs') || 'Importer un calendrier'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.calMenuItem} onPress={() => { setCalendarMenuVisible(false); setSubscribeModalOpen(true); setSubscriptionView('list'); }}>
              <Text style={styles.calMenuIcon}>🔗</Text>
              <Text style={[styles.calMenuLabel, { flex: 1 }]}>{t('calendar.subscribeIcs') || 'Abonnement calendrier'}</Text>
              {calendarSubscriptions.length > 0 && (
                <View style={{ backgroundColor: '#7c3aed', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2, marginLeft: 4 }}>
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{calendarSubscriptions.length}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.calMenuItem} onPress={() => { setCalendarMenuVisible(false); setExportModalOpen(true); }}>
              <Text style={styles.calMenuIcon}>📤</Text>
              <Text style={styles.calMenuLabel}>{t('calendar.exportIcs') || 'Exporter le calendrier'}</Text>
            </TouchableOpacity>
            {/* Bouton Calendrier Apple / Natif */}
            {/* Bouton Calendrier Apple - désactivé, bientôt disponible (iOS uniquement) */}
            {Platform.OS === 'ios' && (
              <TouchableOpacity style={[styles.calMenuItem, { opacity: 0.45 }]} disabled>
                <Text style={styles.calMenuIcon}>📱</Text>
                <Text style={[styles.calMenuLabel, { flex: 1 }]}>Calendrier Apple</Text>
                <Text style={{ fontSize: 11, color: '#9ca3af', fontStyle: 'italic' }}>Bientôt disponible</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.calMenuItem} onPress={() => {
              setCalendarMenuVisible(false);
              if ((syncedCalendars as any[]).length > 0) {
                setGoogleManageModal(true);
              } else {
                startGoogleOAuth();
              }
            }}>
              <Text style={styles.calMenuIcon}>🗓️</Text>
              <Text style={[styles.calMenuLabel, { flex: 1 }]}>{t('calendar.googleCalendar') || 'Google Calendar'}</Text>
              {(syncedCalendars as any[]).length > 0 ? (
                <View style={{ backgroundColor: '#4285f4', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2, marginLeft: 4 }}>
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{(syncedCalendars as any[]).length}</Text>
                </View>
              ) : <Text style={{ fontSize: 11, color: '#6b7280' }}>+ Ajouter</Text>}
            </TouchableOpacity>
            <View style={styles.calMenuDivider} />
            <TouchableOpacity style={[styles.calMenuItem, hasActiveFilters && styles.calMenuItemActive]} onPress={() => { setCalendarMenuVisible(false); setFilterModalOpen(true); }}>
              <Text style={styles.calMenuIcon}>⚙️</Text>
              <Text style={[styles.calMenuLabel, hasActiveFilters && styles.calMenuLabelActive]}>
                {t('calendar.filters') || 'Filtres'}{hasActiveFilters ? ` (${selectedCategories.length + selectedMembers.length})` : ''}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── Contenu principal scrollable ── */}
      <ScrollView
        style={styles.content}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#ef4444']} />}
      >
        {/* Skeleton de chargement */}
        {isLoadingEvents && !refreshing ? (
          <CalendarSkeleton />
        ) : null}
        {/* ── Vue Mois ── */}
        {viewMode === 'month' && (
          <>
            {/* Navigation mois : flèches aux extrémités, mois centré */}
            <View style={styles.monthNav}>
              <TouchableOpacity onPress={() => setCurrentDate(prev => subMonths(prev, 1))} style={styles.navArrow} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Text style={styles.navArrowText}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.monthTitle}>
                {format(currentDate, 'MMMM yyyy', { locale: getLocale() })}
              </Text>
              <TouchableOpacity onPress={() => setCurrentDate(prev => addMonths(prev, 1))} style={styles.navArrow} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Text style={styles.navArrowText}>›</Text>
              </TouchableOpacity>
            </View>

            {/* Grille calendrier */}
            <View style={styles.calendar}>
              <View style={styles.weekRow}>
                {(t('calendar.weekDays', { returnObjects: true }) as string[] || ['L', 'M', 'M', 'J', 'V', 'S', 'D']).map((day: string, index: number) => (
                  <View key={index} style={styles.dayHeader}>
                    <Text style={styles.dayHeaderText}>{day}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.daysGrid}>
                {calendarGrid.map((day) => {
                  const isCurrentMonth = isSameMonth(day, currentDate);
                  const dayKey = getCalendarDayKey(day);
                  const dayEvts = isCurrentMonth ? visibleMonthIndex.byDay[dayKey] || [] : [];
                  const hasEvents = dayEvts.length > 0;
                  const isSelected = isSameDay(day, selectedDate);
                  const isTodayDate = isSameDay(day, calendarNow);
                  // Couleurs des points : utiliser la couleur de l'abonnement si disponible
                  const dotColors = dayEvts.slice(0, 3).map((e: any) => {
                    if (e.calendarSubscriptionId) {
                      const sub = (calendarSubscriptions as any[]).find((s: any) => s.id === e.calendarSubscriptionId);
                      return sub?.color || '#7c3aed';
                    }
                    return e.color || '#7c3aed';
                  });
                  return (
                    <TouchableOpacity
                      key={day.toString()}
                      style={[
                        styles.dayCell,
                        isSelected && styles.dayCellSelected,
                        isTodayDate && !isSelected && styles.dayCellToday,
                        !isCurrentMonth && styles.dayCellOutside,
                      ]}
                      onPress={() => {
                        setSelectedDate(day);
                        const dayEvents = visibleMonthIndex.byDay[dayKey] || [];
                        if (dayEvents.length > 0) setDropdownModalOpen(true);
                        else setCreateModalOpen(true);
                      }}
                    >
                      <Text style={[
                        styles.dayText,
                        isTodayDate && !isSelected && styles.dayTextToday,
                        isSelected && styles.dayTextSelected,
                        !isCurrentMonth && styles.dayTextOutside,
                      ]}>
                        {format(day, 'd')}
                      </Text>
                      {hasEvents && (
                        <View style={{ flexDirection: 'row', gap: 2, position: 'absolute', bottom: 2 }}>
                          {dotColors.map((col, idx) => (
                            <View key={idx} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: col }} />
                          ))}
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Événements du jour sélectionné */}
            <View style={styles.eventsSection}>
              <View style={styles.eventsSectionHeader}>
                <Text style={styles.eventsTitle}>
                  {format(selectedDate, 'EEEE d MMMM', { locale: getLocale() })}
                </Text>
                <TouchableOpacity
                  style={styles.addEventBtn}
                  onPress={() => setCreateModalOpen(true)}
                >
                  <Text style={styles.addEventBtnText}>+</Text>
                </TouchableOpacity>
              </View>

              {selectedDateEvents.length > 0 ? (
                <>
                  {selectedDateEvents.slice(0, 3).map(event => {
                    const category = getCategoryInfo(event.category);
                    const desc = cleanDescription(event.description);
                    // Couleur de la barre : abonnement > couleur event > catégorie
                    const barColor = (() => {
                      if ((event as any).calendarSubscriptionId) {
                        const sub = (calendarSubscriptions as any[]).find((s: any) => s.id === (event as any).calendarSubscriptionId);
                        if (sub?.color) return sub.color;
                      }
                      return (event as any).color || category.color;
                    })();
                    const sourceStart = getEventStart(event);
                    const occurrenceStart = hasNativeRecurrence(event)
                      ? new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), sourceStart.getHours(), sourceStart.getMinutes(), sourceStart.getSeconds())
                      : sourceStart;
                    const isEventPast = occurrenceStart < calendarNow;
                    return (
                      <TouchableOpacity key={event.id} style={[styles.eventCard, isEventPast && { opacity: 0.6 }]} onPress={() => openEditModal(event)}>
                        <View style={[styles.eventColorBar, { backgroundColor: barColor }]} />
                        <View style={styles.eventCardContent}>
                          <View style={styles.eventHeader}>
                            <Text style={styles.eventIcon}>{category.icon}</Text>
                            <Text style={styles.eventTime}>{format(sourceStart, 'HH:mm')}</Text>
                            {isEventPast && (
                              <View style={{ backgroundColor: '#9ca3af', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, marginLeft: 4 }}>
                                <Text style={{ color: '#fff', fontSize: 9, fontWeight: '700' }}>{t('calendar.past') || 'Passé'}</Text>
                              </View>
                            )}
                            {event.isPrivate ? <Text style={styles.privateIcon}>🔒</Text> : null}
                            <EventParticipantRow event={event} memberById={memberById} size={16} isDark={isDark} />
                          </View>
                          <Text style={styles.eventTitle}>{event.title}</Text>
                          <EventRequestOrigin event={event} isDark={isDark} />
                          {desc && !isEventPast ? <Text style={styles.eventDescription} numberOfLines={1}>{desc}</Text> : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                  {selectedDateEvents.length > 3 && (
                    <TouchableOpacity style={styles.moreEventsBtn} onPress={() => setDropdownModalOpen(true)}>
                      <Text style={styles.moreEventsBtnText}>{`+ ${selectedDateEvents.length - 3} ${t('calendar.moreEvents') || 'autres'}`}</Text>
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <TouchableOpacity
                  style={styles.noEvents}
                  onPress={() => setCreateModalOpen(true)}
                >
                  <Text style={styles.noEventsText}>{t('calendar.noEvents') || 'Aucun événement'}</Text>
                  <Text style={styles.noEventsHint}>{t('calendar.tapToAdd') || 'Appuyez pour ajouter'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </>
        )}

        {/* ── Vue Agenda ── */}
        {viewMode === 'agenda' && (
          <View style={styles.agendaContainer}>
            {agendaEvents.length > 0 ? (
              agendaEvents.map((event, index, arr) => {
                  const eventDate = event.occurrenceStart || getEventStart(event);
                  const prevEventDate = index > 0 ? (arr[index - 1].occurrenceStart || getEventStart(arr[index - 1])) : null;
                  const showDateHeader = !prevEventDate || !isSameDay(eventDate, prevEventDate);
                  const category = getCategoryInfo(event.category);
                  const desc = cleanDescription(event.description);
                  return (
                    <View key={`${event.id}-${eventDate.getTime()}`}>
                      {showDateHeader && (
                        <View style={styles.agendaDateHeader}>
                          <Text style={styles.agendaDateText}>
                            {isSameDay(eventDate, calendarNow) ? t('dashboard.today') || "Aujourd'hui" : format(eventDate, 'EEEE d MMMM yyyy', { locale: getLocale() })}
                          </Text>
                        </View>
                      )}
                      <TouchableOpacity style={styles.agendaEventCard} onPress={() => openEditModal(event)}>
                        <View style={[styles.agendaEventColorBar, { backgroundColor: category.color }]} />
                        <View style={styles.agendaEventContent}>
                          <View style={styles.agendaEventHeader}>
                            <Text style={styles.agendaEventIcon}>{category.icon}</Text>
                            <Text style={styles.agendaEventTime}>{format(eventDate, 'HH:mm')}</Text>
                            {event.isPrivate ? <Text style={styles.agendaPrivateIcon}>🔒</Text> : null}
                            <EventParticipantRow event={event} memberById={memberById} size={18} isDark={isDark} />
                          </View>
                          <Text style={styles.agendaEventTitle}>{event.title}</Text>
                          <EventRequestOrigin event={event} isDark={isDark} />
                          {desc ? <Text style={styles.agendaEventDescription}>{desc}</Text> : null}
                        </View>
                      </TouchableOpacity>
                    </View>
                  );
                })
            ) : (
              <View style={styles.agendaEmpty}>
                <Text style={styles.agendaEmptyText}>{t('calendar.noUpcomingEvents') || 'Aucun événement à venir'}</Text>
              </View>
            )}
          </View>
        )}

        {/* ── Vue Semaine ── */}
        {viewMode === 'week' && (
          <View style={styles.weekViewContainer}>
            <View style={styles.weekNav}>
              <TouchableOpacity onPress={() => setCurrentDate(prev => subWeeks(prev, 1))} style={styles.navArrow}>
                <Text style={styles.navArrowText}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.weekNavTitle}>
                {format(weekDays[0].day, 'd MMM', { locale: getLocale() })}
                {' – '}
                {format(weekDays[6].day, 'd MMM', { locale: getLocale() })}
              </Text>
              <TouchableOpacity onPress={() => setCurrentDate(prev => addWeeks(prev, 1))} style={styles.navArrow}>
                <Text style={styles.navArrowText}>›</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.weekHeader}>
              <View style={styles.weekTimeColumn} />
              {weekDays.map(({ day }) => (
                <View key={day.toString()} style={styles.weekDayHeader}>
                  <Text style={[styles.weekDayName, isSameDay(day, calendarNow) && styles.weekDayNameToday]}>
                    {format(day, 'EEE', { locale: getLocale() })}
                  </Text>
                  <Text style={[styles.weekDayNumber, isSameDay(day, calendarNow) && styles.weekDayNumberToday]}>
                    {format(day, 'd')}
                  </Text>
                </View>
              ))}
            </View>
            <ScrollView style={styles.weekTimeline}>
              {Array.from({ length: 24 }, (_, hour) => (
                <View key={hour} style={styles.weekTimeRow}>
                  <View style={styles.weekTimeLabel}>
                    <Text style={styles.weekTimeLabelText}>{hour.toString().padStart(2, '0')}h</Text>
                  </View>
                  {weekDays.map(({ day, key: dayKey }) => {
                    // Lookup O(1) dans la map pré-calculée au lieu de filtrer tous les événements
                    const key = `${dayKey}-${hour.toString().padStart(2, '0')}`;
                    const hourEvents = weekIndex.byDayHour[key] || [];
                    return (
                      <View key={day.toString()} style={styles.weekDayColumn}>
                        {hourEvents.map(event => {
                          const category = getCategoryInfo(event.category);
                          return (
                            <TouchableOpacity
                              key={event.id}
                              style={[styles.weekEventCard, { backgroundColor: category.color + '30', borderLeftColor: category.color }]}
                              onPress={() => openEditModal(event)}
                            >
                              <Text style={styles.weekEventIcon}>{category.icon}</Text>
                              <Text style={styles.weekEventTitle} numberOfLines={1}>{event.title}</Text>
                              <Text style={styles.weekEventTime}>{format(getEventStart(event), 'HH:mm')}</Text>
                              <EventParticipantRow event={event} memberById={memberById} size={12} max={2} isDark={isDark} />
                              <EventRequestOrigin event={event} isDark={isDark} />
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* ── Vue Jour ── */}
        {viewMode === 'day' && (
          <View style={styles.dayViewContainer}>
            <View style={styles.dayNav}>
              <TouchableOpacity onPress={() => setSelectedDate(prev => subDays(prev, 1))} style={styles.navArrow}>
                <Text style={styles.navArrowText}>‹</Text>
              </TouchableOpacity>
              <Text style={styles.dayNavTitle}>
                {isSameDay(selectedDate, calendarNow) ? t('dashboard.today') || "Aujourd'hui" : format(selectedDate, 'EEEE d MMMM yyyy', { locale: getLocale() })}
              </Text>
              <TouchableOpacity onPress={() => setSelectedDate(prev => addDays(prev, 1))} style={styles.navArrow}>
                <Text style={styles.navArrowText}>›</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.dayTimeline}>
              {Array.from({ length: 24 }, (_, hour) => {
                const hourEvents = selectedIndex.byDayHour[`${selectedDayKey}-${hour.toString().padStart(2, '0')}`] || [];
                return (
                  <View key={hour} style={styles.dayTimeSlot}>
                    <View style={styles.dayTimeLabel}>
                      <Text style={styles.dayTimeLabelText}>{hour.toString().padStart(2, '0')}:00</Text>
                    </View>
                    <View style={styles.dayTimeContent}>
                      <View style={styles.dayTimeHalfHourLine} />
                      {hourEvents.map(event => {
                        const category = getCategoryInfo(event.category);
                        const startT = getEventStart(event);
                        const endT = getEventEnd(event);
                        const durationMinutes = (endT.getTime() - startT.getTime()) / (1000 * 60);
                        const eventHeight = Math.max(durationMinutes * 2, 40);
                        const topOffset = startT.getMinutes() * 2;
                        const desc = cleanDescription(event.description);
                        return (
                          <TouchableOpacity
                            key={event.id}
                            style={[styles.dayEventCard, { backgroundColor: category.color + '20', borderLeftColor: category.color, height: eventHeight, top: topOffset }]}
                            onPress={() => openEditModal(event)}
                          >
                            <Text style={styles.dayEventTime}>{format(startT, 'HH:mm')} - {format(endT, 'HH:mm')}</Text>
                            <View style={styles.dayEventHeader}>
                              <Text style={styles.dayEventIcon}>{category.icon}</Text>
                              <Text style={styles.dayEventTitle} numberOfLines={1}>{event.title}</Text>
                              {event.isPrivate ? <Text style={styles.dayEventPrivate}>🔒</Text> : null}
                              <EventParticipantRow event={event} memberById={memberById} size={18} isDark={isDark} />
                            </View>
                            <EventRequestOrigin event={event} isDark={isDark} />
                            {desc && durationMinutes > 30 ? (
                              <Text style={styles.dayEventDescription} numberOfLines={2}>{desc}</Text>
                            ) : null}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}
      </ScrollView>

      {/* ════════════════════════════════════════════════════════════
          MODAUX — boutons remplacés par icônes rondes
          ════════════════════════════════════════════════════════════ */}

      {/* ── Créer événement ── */}
      {/* ── Créer événement via QuickCreateModal (plus complet) ── */}
      <QuickCreateModal
        visible={createModalOpen}
        type="event"
        initialDate={selectedDate}
        onClose={() => { setCreateModalOpen(false); refetch(); }}
      />

      {/* ── Modifier événement ── */}
      <Modal visible={editModalOpen} animationType="slide" transparent onRequestClose={closeEditModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('common.edit') || 'Modifier'}</Text>
            <ScrollView style={styles.modalForm} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>{t('eventParticipants.title')}</Text>
              <EventParticipantRow event={selectedEvent} memberById={memberById} showNames size={28} isDark={isDark} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginVertical: 8 }}>
                <MemberAvatar member={getMemberById(selectedEvent?.userId)} size={22} />
                <Text style={styles.label}>{t('eventParticipants.createdBy', { name: getMemberById(selectedEvent?.userId)?.name || t('common.unknown') })}</Text>
              </View>
              <EventRequestOrigin event={selectedEvent} isDark={isDark} />
              {participantsReadOnly ? <Text style={styles.label}>{t('eventParticipants.readOnly')}</Text> : participantIds === null ? (
                <Text style={styles.label}>{t('eventParticipants.unknown')}</Text>
              ) : (
                <EventParticipantPicker members={eventScopeCurrent ? editParticipantMembers : []} selectedIds={eventScopeCurrent ? participantIds || [] : []} onChange={handleParticipantChange}
                  authorId={selectedEvent?.userId} isPrivate={!!formData.isPrivate} isDark={isDark}
                  disabled={!eventActionable || participantIds === null || updateEvent.isPending || deleteEvent.isPending}
                  loading={familyMembersQuery.isLoading || familyMembersQuery.isFetching} unavailable={!participantMembersReady || participantIds === null} />
              )}
              {/* Titre */}
              <Text style={styles.label}>{t('common.title') || 'Titre'}</Text>
              <TextInput style={styles.input} value={formData.title} onChangeText={text => setFormData(p => ({ ...p, title: text }))} placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'} />
              {/* Description */}
              <Text style={styles.label}>{t('calendar.description') || 'Description'}</Text>
              <TextInput style={[styles.input, styles.textArea]} value={formData.description} onChangeText={text => setFormData(p => ({ ...p, description: text }))} multiline numberOfLines={3} placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'} />
              {/* Catégorie — Dropdown */}
              <Text style={styles.label}>{t('calendar.category') || 'Catégorie'}</Text>
              <TouchableOpacity style={[styles.input, styles.dropdownTrigger]} onPress={() => setShowCategoryDropdown(true)}>
                <Text style={styles.dropdownTriggerText}>{getCategoryLabel(getCategoryInfo(formData.category))} {getCategoryInfo(formData.category).icon}</Text>
                <Text style={styles.dropdownChevron}>▼</Text>
              </TouchableOpacity>
              {!selectedEvent?.icalUid && !selectedEvent?.calendarSubscriptionId && !selectedEvent?.syncedCalendarId && (
                <>
                  <Text style={styles.label}>{t('calendar.repeat') || 'Récurrence'}</Text>
                  <TouchableOpacity style={[styles.input, styles.dropdownTrigger]} onPress={() => setShowRecurrenceDropdown(true)}>
                    <Text style={styles.dropdownTriggerText}>🔁 {[
                      { value: 'none', label: t('tasks.recurrenceNone') },
                      { value: 'daily', label: t('tasks.recurrenceDaily') },
                      { value: 'weekly', label: t('tasks.recurrenceWeekly') },
                      { value: 'monthly', label: t('tasks.recurrenceMonthly') },
                      { value: 'yearly', label: t('tasks.recurrenceYearly') },
                    ].find(option => option.value === formData.recurrence)?.label}</Text>
                    <Text style={styles.dropdownChevron}>▼</Text>
                  </TouchableOpacity>
                </>
              )}
              {/* Date */}
              <Text style={styles.label}>{t('common.date') || 'Date'}</Text>
              <TouchableOpacity style={[styles.input, styles.dropdownTrigger]} onPress={() => setShowDatePicker(true)}>
                <Text style={styles.dropdownTriggerText}>📅 {format(eventDate, 'dd/MM/yyyy')}</Text>
              </TouchableOpacity>
              {showDatePicker && (
                <DateTimePicker value={eventDate} mode="date" display="spinner" onChange={(_, d) => { setShowDatePicker(false); if (d) setEventDate(d); }} locale={i18n.language === 'de' ? 'de-DE' : i18n.language === 'en' ? 'en-US' : 'fr-FR'} />
              )}
              {/* Heure début */}
              <Text style={styles.label}>{t('calendar.startTime') || 'Heure de début'}</Text>
              <TouchableOpacity style={[styles.input, styles.dropdownTrigger]} onPress={() => { setTempTimeValue(startTimeDate); setTimePickerTarget('start'); setShowTimePicker(true); }}>
                <Text style={styles.dropdownTriggerText}>🕐 {format(startTimeDate, 'HH:mm')}</Text>
              </TouchableOpacity>
              {/* Heure fin */}
              <Text style={styles.label}>{t('calendar.endTime') || 'Heure de fin'}</Text>
              <TouchableOpacity style={[styles.input, styles.dropdownTrigger]} onPress={() => { setTempTimeValue(endTimeDate); setTimePickerTarget('end'); setShowTimePicker(true); }}>
                <Text style={styles.dropdownTriggerText}>🕐 {format(endTimeDate, 'HH:mm')}</Text>
              </TouchableOpacity>
              {/* Rappel — Dropdown */}
              <EventReminderField key={eventOpening.current?.opening || 'closed'} value={formData.reminder} onChange={value => setFormData(previous => ({ ...previous, reminder: value }))} isDark={isDark} />
              {/* Privé */}
              <TouchableOpacity style={styles.checkboxRow} disabled={!eventActionable || participantsReadOnly} onPress={handleEventPrivateChange}>
                <View style={[styles.checkbox, formData.isPrivate && styles.checkboxChecked]}>
                  {formData.isPrivate ? <Text style={styles.checkmark}>✓</Text> : null}
                </View>
                <Text style={styles.checkboxLabel}>🔒 {t('common.private') || 'Événement privé'}</Text>
              </TouchableOpacity>
            </ScrollView>
            {/* Bouton export vers calendrier natif - masqué (synchro Google Calendar bidirectionnelle suffisante) */}
            {false && Platform.OS !== 'web' && selectedEvent && (
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, marginTop: 8, borderRadius: 8, backgroundColor: isDark ? '#1e3a5f' : '#eff6ff', gap: 8 }}
                onPress={async () => {
                  try {
                    const cals = await getLocalCalendars(true);
                    if (cals.length === 0) {
                      Alert.alert('', t('calendar.nativeCalendarNoCalendars') || 'Aucun calendrier trouvé.');
                      return;
                    }
                    const startTime = parseLocalDate(selectedEvent.startTime, !!selectedEvent.isUtc);
                    const endTime = parseLocalDate(selectedEvent.endTime, !!selectedEvent.isUtc);
                    // Si plusieurs calendriers, utiliser le premier modifiable
                    const targetCal = cals[0];
                    const eventId = await exportEventToNative(
                      { title: selectedEvent.title, startDate: startTime, endDate: endTime, notes: selectedEvent.description },
                      targetCal.id
                    );
                    if (eventId) {
                      Alert.alert('✓', (t('calendar.nativeCalendarExportSuccess') || 'Événement ajouté au calendrier natif.'));
                    } else {
                      Alert.alert('Erreur', t('calendar.nativeCalendarExportError') || "Impossible d'ajouter l'\u00e9v\u00e9nement au calendrier.");
                    }
                  } catch (err) {
                    Alert.alert('Erreur', 'Impossible d\'accéder au calendrier natif.');
                  }
                }}
              >
                <Text style={{ fontSize: 16 }}>{Platform.OS === 'ios' ? '📱' : '📅'}</Text>
                <Text style={{ fontSize: 13, fontWeight: '600', color: isDark ? '#93c5fd' : '#1d4ed8' }}>
                  {t('calendar.nativeCalendarExport') || 'Ajouter au calendrier'}
                </Text>
              </TouchableOpacity>
            )}
            {/* Boutons icônes : Supprimer | Annuler | Sauvegarder */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20, paddingVertical: 16 }}>
              <TouchableOpacity onPress={handleDeleteEvent} disabled={!eventActionable || deleteEvent.isPending || updateEvent.isPending} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#ef4444', justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: 24 }}>🗑️</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={closeEditModal} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#6b7280', justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: 22, color: '#fff', fontWeight: 'bold' }}>✕</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleUpdateEvent} disabled={!eventActionable || deleteEvent.isPending || updateEvent.isPending} style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#22c55e', justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: 24 }}>✓</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Dropdown événements du jour ── */}
      <Modal visible={dropdownModalOpen} animationType="fade" transparent>
        {showDropdownContent && (
        <TouchableOpacity style={styles.dropdownOverlay} activeOpacity={1} onPress={() => setDropdownModalOpen(false)}>
          <View style={styles.dropdownContent} onStartShouldSetResponder={() => true}>
            <Text style={styles.dropdownTitle}>
              {format(selectedDate, 'EEEE d MMMM', { locale: getLocale() })}
            </Text>
            <TouchableOpacity style={styles.dropdownAddButton} onPress={() => { setDropdownModalOpen(false); setCreateModalOpen(true); }}>
              <Text style={styles.dropdownAddButtonText}>+ {t('calendar.addEvent') || 'Ajouter'}</Text>
            </TouchableOpacity>
            <ScrollView style={styles.dropdownEventsList}>
              {selectedDayEvents.map(event => {
                const category = getCategoryInfo(event.category);
                const desc = cleanDescription(event.description);
                // Couleur barre : abonnement > couleur event > catégorie
                const dropBarColor = (() => {
                  if ((event as any).calendarSubscriptionId) {
                    const sub = (calendarSubscriptions as any[]).find((s: any) => s.id === (event as any).calendarSubscriptionId);
                    if (sub?.color) return sub.color;
                  }
                  return (event as any).color || category.color;
                })();
                const isImported = !!(event as any).calendarSubscriptionId;
                const sourceStart = getEventStart(event);
                const isDropPast = sourceStart < calendarNow;
                return (
                  <TouchableOpacity key={event.id} style={[styles.dropdownEventCard, isDropPast && { opacity: 0.6 }]} onPress={() => { setDropdownModalOpen(false); openEditModal(event); }}>
                    <View style={[styles.dropdownEventColorBar, { backgroundColor: dropBarColor }]} />
                    <View style={styles.dropdownEventContent}>
                      <View style={styles.dropdownEventHeader}>
                        <Text style={styles.dropdownEventIcon}>{category.icon}</Text>
                        <Text style={styles.dropdownEventTime}>{format(sourceStart, 'HH:mm')}</Text>
                        {isDropPast && (
                          <View style={{ backgroundColor: '#9ca3af', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, marginLeft: 4 }}>
                            <Text style={{ color: '#fff', fontSize: 9, fontWeight: '700' }}>{t('calendar.past') || 'Passé'}</Text>
                          </View>
                        )}
                        {isImported && !isDropPast && (
                          <View style={{ backgroundColor: dropBarColor, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, marginLeft: 4 }}>
                            <Text style={{ color: '#fff', fontSize: 9, fontWeight: '700' }}>ICS</Text>
                          </View>
                        )}
                        {event.isPrivate ? <Text style={styles.dropdownPrivateIcon}>🔒</Text> : null}
                        <EventParticipantRow event={event} memberById={memberById} size={18} isDark={isDark} />
                      </View>
                      <Text style={styles.dropdownEventTitle}>{event.title}</Text>
                      <EventRequestOrigin event={event} isDark={isDark} />
                      {desc && !isDropPast ? <Text style={styles.dropdownEventDescription} numberOfLines={1}>{desc}</Text> : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {/* Bouton icône fermer */}
            <View style={[styles.iconBtnRow, { justifyContent: 'center' }]}>
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => setDropdownModalOpen(false)} />
            </View>
          </View>
        </TouchableOpacity>
        )}
      </Modal>

      {/* ── Filtres ── */}
      <Modal visible={filterModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('calendar.filters') || 'Filtres'}</Text>
            <ScrollView style={styles.modalForm}>
              <Text style={styles.filterSectionTitle}>{t('calendar.byCategory') || 'Par catégorie'}</Text>
              <View style={styles.filterCheckboxContainer}>
                {EVENT_CATEGORIES.map(cat => (
                  <TouchableOpacity key={cat.value} style={styles.filterCheckboxRow} onPress={() => {
                    if (selectedCategories.includes(cat.value)) setSelectedCategories(selectedCategories.filter(c => c !== cat.value));
                    else setSelectedCategories([...selectedCategories, cat.value]);
                  }}>
                    <View style={[styles.checkbox, selectedCategories.includes(cat.value) && styles.checkboxChecked]}>
                      {selectedCategories.includes(cat.value) ? <Text style={styles.checkmark}>✓</Text> : null}
                    </View>
                    <Text style={styles.filterCheckboxIcon}>{cat.icon}</Text>
                    <Text style={styles.filterCheckboxLabel}>{getCategoryLabel(cat)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {uniqueFamilyMembers.length > 0 && (
                <>
                  <Text style={styles.filterSectionTitle}>{t('calendar.byMember') || 'Par membre'}</Text>
                  <View style={styles.filterCheckboxContainer}>
                    {uniqueFamilyMembers.map((member: any, index: number) => (
                      <TouchableOpacity key={`calendar-member-${activeFamily?.id ?? 'none'}-${member.id}-${index}`} style={styles.filterCheckboxRow} onPress={() => {
                        if (selectedMembers.includes(member.id)) setSelectedMembers(selectedMembers.filter(m => m !== member.id));
                        else setSelectedMembers([...selectedMembers, member.id]);
                      }}>
                        <View style={[styles.checkbox, selectedMembers.includes(member.id) && styles.checkboxChecked]}>
                          {selectedMembers.includes(member.id) ? <Text style={styles.checkmark}>✓</Text> : null}
                        </View>
                        <Text style={styles.filterCheckboxLabel}>{member.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}
            </ScrollView>
            {/* Boutons icônes : Réinitialiser | Annuler | Appliquer */}
            <View style={styles.iconBtnRow}>
              <ModalIconButton icon="↺" color={isDark ? '#374151' : '#e5e7eb'} onPress={resetFilters} />
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => setFilterModalOpen(false)} />
              <ModalIconButton icon="✓" color="#10b981" onPress={applyFilters} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Import ICS ── */}
      <Modal visible={importModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{t('calendar.import') || 'Importer'}</Text>
              <Text style={styles.importInfoText}>{t('calendar.importDesc') || 'Sélectionnez un fichier .ics (iCalendar) pour importer vos événements.'}</Text>
            <Text style={styles.importInfoNote}>{t('calendar.importNote') || '⚠️ Les événements récurrents ne sont pas supportés.'}</Text>
            <TouchableOpacity style={styles.importSelectButton} onPress={handleImportICS} disabled={isImporting}>
              <Text style={styles.importSelectButtonText}>{isImporting ? t('calendar.importing') || '🔄 Import en cours...' : t('calendar.importSelect') || '📂 Sélectionner un fichier .ics'}</Text>
            </TouchableOpacity>
            {/* Bouton icône fermer */}
            <View style={[styles.iconBtnRow, { justifyContent: 'center', marginTop: 8 }]}>
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => setImportModalOpen(false)} disabled={isImporting} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Abonnement calendrier ── */}
      <Modal visible={subscribeModalOpen} animationType="slide" transparent onRequestClose={() => { setSubscribeModalOpen(false); setSubscriptionView('list'); }}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={[styles.modalTitle, { textAlign: 'center' }]}>🔗 {t('calendar.subscribe') || 'Abonnements'}</Text>

            {/* Onglets Actifs (large) / + (petit, violet) */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14, alignItems: 'center' }}>
              <TouchableOpacity
                style={[{ flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center', backgroundColor: isDark ? '#374151' : '#e5e7eb', borderWidth: subscriptionView === 'list' ? 2 : 0, borderColor: '#7c3aed' }]}
                onPress={() => setSubscriptionView('list')}
              >
                <Text style={{ color: isDark ? '#fff' : '#1f2937', fontWeight: subscriptionView === 'list' ? '700' : '500', fontSize: 13 }}>✅ {t('calendar.subscriptionsActive') || 'Actifs'}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#7c3aed', alignItems: 'center', justifyContent: 'center' }}
                onPress={() => setSubscriptionView('add')}
              >
                <Text style={{ color: '#fff', fontSize: 24, lineHeight: 28, fontWeight: '300' }}>+</Text>
              </TouchableOpacity>
            </View>

            {subscriptionView === 'list' ? (
              <ScrollView style={{ maxHeight: 320 }}>
                {calendarSubscriptions.length === 0 ? (
                  <View style={{ padding: 24, alignItems: 'center' }}>
                    <Text style={{ fontSize: 32, marginBottom: 8 }}>🔗</Text>
                    <Text style={{ fontSize: 14, color: isDark ? '#9ca3af' : '#6b7280', textAlign: 'center' }}>
                      {t('calendar.noSubscriptions') || 'Aucun abonnement actif.\nAjoutez un calendrier ICS pour le synchroniser automatiquement.'}
                    </Text>
                  </View>
                ) : (
                  calendarSubscriptions.map((sub: any) => ((sub => {
                    const hasError = !!sub.lastSyncError;
                    const hasSynced = !!sub.lastSyncAt;
                    const statusColor = hasError ? '#ef4444' : hasSynced ? '#22c55e' : '#f59e0b';
                    const statusLabel = hasError
                      ? (t('calendar.syncError') || 'Erreur de sync')
                      : hasSynced
                        ? (t('calendar.lastSync') || 'Dernière sync')
                        : (t('calendar.neverSynced') || 'Jamais synchronisé');
                    const statusIcon = hasError ? '⚠️' : hasSynced ? '✅' : '⏳';
                    const subColor = sub.color || '#6366f1';
                    const isPickingColor = colorPickerSubId === sub.id;
                    const PRESET_COLORS = ['#6366f1','#3b82f6','#22c55e','#f59e0b','#ef4444','#ec4899','#8b5cf6','#14b8a6','#f97316','#64748b'];
                    const FREQ_OPTIONS = [
                      { label: t('calendar.syncFreq1h') || '1h', value: 3600 },
                      { label: t('calendar.syncFreq6h') || '6h', value: 21600 },
                      { label: t('calendar.syncFreq24h') || '24h', value: 86400 },
                    ];
                    const currentFreq = sub.syncFrequency || 3600;
                    return (
                    <View key={sub.id} style={{ backgroundColor: isDark ? '#2a2a2a' : '#f9fafb', borderRadius: 10, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: statusColor + '55' }}>
                      {/* En-tête : pastille couleur + nom + badge statut */}
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                        <TouchableOpacity
                          onPress={() => setColorPickerSubId(isPickingColor ? null : sub.id)}
                          style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: subColor, marginRight: 8, borderWidth: 2, borderColor: isDark ? '#ffffff33' : '#00000022' }}
                        />
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937', flex: 1, textAlign: 'center' }} numberOfLines={1}>{sub.name}</Text>
                            {/* Badge statut */}
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: statusColor + '22', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 12, borderWidth: 1, borderColor: statusColor + '66' }}>
                              <Text style={{ fontSize: 10 }}>{statusIcon}</Text>
                              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor, marginLeft: 4 }} />
                            </View>
                          </View>
                          <Text style={{ fontSize: 11, color: isDark ? '#9ca3af' : '#6b7280', marginTop: 2, textAlign: 'center' }} numberOfLines={1}>{sub.url}</Text>
                        </View>
                      </View>
                      {/* Sélecteur de couleur (inline) */}
                      {isPickingColor && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10, paddingVertical: 8, paddingHorizontal: 4, backgroundColor: isDark ? '#1f2937' : '#f3f4f6', borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}>
                          {PRESET_COLORS.map(c => (
                            <TouchableOpacity
                              key={c}
                              onPress={() => updateSubscription.mutate({ id: sub.id, color: c })}
                              style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: subColor === c ? 3 : 1.5, borderColor: subColor === c ? '#fff' : (isDark ? '#ffffff44' : '#00000022') }}
                            />
                          ))}
                        </View>
                      )}
                      {/* Ligne de statut */}
                      <View style={{ marginBottom: 8, paddingHorizontal: 4, paddingVertical: 5, backgroundColor: statusColor + '11', borderRadius: 6 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                          <Text style={{ fontSize: 11, color: statusColor, fontWeight: '600', textAlign: 'center' }}>
                            {statusLabel}{hasSynced ? ` : ${new Date(sub.lastSyncAt).toLocaleDateString(i18n.language === 'de' ? 'de-DE' : i18n.language === 'en' ? 'en-GB' : i18n.language === 'es' ? 'es-ES' : i18n.language === 'it' ? 'it-IT' : 'fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}
                          </Text>
                          {(sub.eventCount !== undefined && sub.eventCount !== null) && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: isDark ? '#374151' : '#e5e7eb', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10 }}>
                              <Text style={{ fontSize: 10, color: isDark ? '#d1d5db' : '#374151', fontWeight: '600' }}>📅 {sub.eventCount} événement{sub.eventCount !== 1 ? 's' : ''}</Text>
                            </View>
                          )}
                        </View>
                        {hasError && (
                          <Text style={{ fontSize: 10, color: '#ef4444', textAlign: 'center', marginTop: 3 }} numberOfLines={2}>{sub.lastSyncError}</Text>
                        )}
                      </View>
                      {/* Fréquence de sync */}
                      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', marginBottom: 8 }}>
                        {FREQ_OPTIONS.map(opt => (
                          <TouchableOpacity
                            key={opt.value}
                            onPress={() => updateSubscription.mutate({ id: sub.id, syncFrequency: opt.value })}
                            style={{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 20, backgroundColor: currentFreq === opt.value ? '#7c3aed' : (isDark ? '#374151' : '#e5e7eb') }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '600', color: currentFreq === opt.value ? '#fff' : (isDark ? '#d1d5db' : '#374151') }}>{opt.label}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      {/* Boutons icônes seules */}
                      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
                        <TouchableOpacity
                          style={{ backgroundColor: '#7c3aed', paddingVertical: 9, paddingHorizontal: 18, borderRadius: 7, alignItems: 'center', justifyContent: 'center' }}
                          onPress={() => syncSubscription.mutate({ id: sub.id })}
                          disabled={syncSubscription.isPending || deleteSubscriptionEvents.isPending}
                        >
                          <Text style={{ color: '#fff', fontSize: 18 }}>🔄</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ backgroundColor: '#f59e0b', paddingVertical: 9, paddingHorizontal: 18, borderRadius: 7, alignItems: 'center', justifyContent: 'center' }}
                          onPress={() => Alert.alert(
                            t('calendar.deleteImportedEvents') || 'Supprimer et réimporter',
                            `Supprimer tous les événements importés de "${sub.name}" et les réimporter ?`,
                            [
                              { text: t('common.cancel') || 'Annuler', style: 'cancel' },
                              { text: 'OK', style: 'destructive', onPress: () => deleteSubscriptionEvents.mutate({ id: sub.id }) },
                            ]
                          )}
                          disabled={deleteSubscriptionEvents.isPending || syncSubscription.isPending}
                        >
                          <Text style={{ color: '#fff', fontSize: 18 }}>🗑️↩</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={{ backgroundColor: '#ef4444', paddingVertical: 9, paddingHorizontal: 18, borderRadius: 7, alignItems: 'center', justifyContent: 'center' }}
                          onPress={() => Alert.alert(
                            t('common.delete') || 'Supprimer',
                            `${t('calendar.deleteSubscriptionConfirm') || 'Supprimer l\'abonnement et tous ses événements importés'} "${sub.name}" ?`,
                            [
                              { text: t('common.cancel') || 'Annuler', style: 'cancel' },
                              { text: t('common.delete') || 'Supprimer', style: 'destructive', onPress: () => deleteSubscription.mutate({ id: sub.id }) },
                            ]
                          )}
                        >
                          <Text style={{ color: '#fff', fontSize: 18 }}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    );
                  })(sub)))
                )}
              </ScrollView>
            ) : (
              <ScrollView style={{ maxHeight: 320 }}>
                <Text style={styles.importInfoText}>{t('calendar.subscribeDesc') || "Entrez l'URL d'un calendrier ICS (Google, Apple, etc.)."}</Text>
                <Text style={[styles.label, { marginTop: 12 }]}>{t('calendar.subscriptionName') || 'Nom'}</Text>
                <TextInput
                  style={styles.input}
                  value={subscribeName}
                  onChangeText={setSubscribeName}
                  placeholder={t('calendar.subscriptionNamePlaceholder') || 'Ex: Calendrier travail'}
                  placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'}
                />
                <Text style={[styles.label, { marginTop: 10 }]}>URL</Text>
                <TextInput
                  style={[styles.input, { marginTop: 4 }]}
                  value={subscribeUrl}
                  onChangeText={setSubscribeUrl}
                  placeholder="https://calendar.google.com/calendar/ical/..."
                  placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'}
                  autoCapitalize="none"
                  keyboardType="url"
                  multiline
                />
                <TouchableOpacity
                  style={[styles.importSelectButton, { marginTop: 14, opacity: (!subscribeUrl.trim() || !subscribeName.trim() || createSubscription.isPending) ? 0.6 : 1 }]}
                  disabled={!subscribeUrl.trim() || !subscribeName.trim() || createSubscription.isPending}
                  onPress={async () => {
                    if (!subscribeUrl.trim() || !subscribeName.trim()) return;
                    try {
                      await createSubscription.mutateAsync({ name: subscribeName.trim(), url: subscribeUrl.trim() });
                      setSubscriptionView('list');
                      Alert.alert('✓', t('calendar.subscriptionAdded') || 'Abonnement ajouté avec succès !');
                    } catch (e: any) {
                      Alert.alert('Erreur', e.message || 'Impossible d\'ajouter l\'abonnement');
                    }
                  }}
                >
                  <Text style={styles.importSelectButtonText}>
                    {createSubscription.isPending ? '🔄 Ajout en cours...' : '🔗 ' + (t('calendar.addSubscription') || 'Ajouter l\'abonnement')}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            )}

            {/* Bouton fermer */}
            <View style={[styles.iconBtnRow, { justifyContent: 'center', marginTop: 12 }]}>
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => { setSubscribeModalOpen(false); setSubscriptionView('list'); }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Export ICS ── */}
      <Modal visible={exportModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>📤 {t('calendar.export') || 'Exporter le calendrier'}</Text>
            <Text style={styles.importInfoText}>
              {t('calendar.exportDesc') || 'Abonnez-vous à votre calendrier FRI2PLAN depuis n\'importe quelle application (Google Calendar, Apple Calendar, Outlook…). Seuls vos événements FRI2PLAN sont inclus — pas les événements importés depuis d\'autres sources.'}
            </Text>

            {exportTokenData?.exportUrl ? (
              <>
                {/* URL ICS */}
                <View style={[styles.importInfoText, { backgroundColor: isDark ? '#1f2937' : '#f3f4f6', borderRadius: 8, padding: 10, marginTop: 12, marginBottom: 4 }]}>
                  <Text style={{ color: isDark ? '#a78bfa' : '#7c3aed', fontSize: 12, fontFamily: 'monospace' }} numberOfLines={2} selectable>
                    {exportTokenData.exportUrl}
                  </Text>
                </View>

                {/* Bouton Copier */}
                <TouchableOpacity
                  style={[styles.importSelectButton, { marginTop: 10, backgroundColor: icsUrlCopied ? '#10b981' : '#7c3aed' }]}
                  onPress={() => {
                    Clipboard.setString(exportTokenData.exportUrl);
                    setIcsUrlCopied(true);
                    setTimeout(() => setIcsUrlCopied(false), 2500);
                  }}
                >
                  <Text style={styles.importSelectButtonText}>
                    {icsUrlCopied ? '✅ URL copiée !' : '📋 Copier l\'URL'}
                  </Text>
                </TouchableOpacity>

                {/* Bouton Partager */}
                <TouchableOpacity
                  style={[styles.importSelectButton, { marginTop: 8, backgroundColor: isDark ? '#374151' : '#e5e7eb' }]}
                  onPress={() => Share.share({ message: exportTokenData.exportUrl, title: 'Calendrier FRI2PLAN' })}
                >
                  <Text style={[styles.importSelectButtonText, { color: isDark ? '#f9fafb' : '#111827' }]}>🔗 Partager l\'URL</Text>
                </TouchableOpacity>

                {/* Régénérer le token */}
                <TouchableOpacity
                  style={{ marginTop: 12, alignItems: 'center' }}
                  onPress={() => Alert.alert(
                    'Régénérer le lien ?',
                    'L\'ancien lien sera invalidé. Vous devrez mettre à jour vos abonnements existants.',
                    [
                      { text: 'Annuler', style: 'cancel' },
                      { text: 'Régénérer', style: 'destructive', onPress: () => generateExportTokenMutation.mutate() },
                    ]
                  )}
                >
                  <Text style={{ color: isDark ? '#9ca3af' : '#6b7280', fontSize: 12 }}>🔄 Régénérer le lien</Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={[styles.importSelectButton, { marginTop: 16 }]}
                onPress={() => generateExportTokenMutation.mutate()}
                disabled={generateExportTokenMutation.isPending}
              >
                <Text style={styles.importSelectButtonText}>
                  {generateExportTokenMutation.isPending ? '⏳ Génération…' : '🔑 Générer le lien ICS'}
                </Text>
              </TouchableOpacity>
            )}

            <View style={[styles.iconBtnRow, { justifyContent: 'center', marginTop: 16 }]}>
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => setExportModalOpen(false)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Dropdown Catégorie ── */}
      <Modal visible={showCategoryDropdown} animationType="fade" transparent>
        <TouchableOpacity style={styles.dropdownOverlay} activeOpacity={1} onPress={() => setShowCategoryDropdown(false)}>
          <View style={[styles.dropdownContent, { paddingVertical: 8 }]} onStartShouldSetResponder={() => true}>
            <Text style={styles.dropdownTitle}>{t('calendar.category') || 'Catégorie'}</Text>
            {EVENT_CATEGORIES.map(cat => (
              <TouchableOpacity
                key={cat.value}
                style={[styles.pickerOption, formData.category === cat.value && { backgroundColor: cat.color + '33' }]}
                onPress={() => { setFormData(p => ({ ...p, category: cat.value })); setShowCategoryDropdown(false); }}
              >
                <Text style={styles.pickerOptionText}>{cat.icon} {getCategoryLabel(cat)}</Text>
                {formData.category === cat.value && <Text style={{ color: cat.color, fontSize: 18 }}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Récurrence native : les événements ICS restent pilotés par leur source. */}
      <Modal visible={showRecurrenceDropdown} animationType="fade" transparent>
        <TouchableOpacity style={styles.dropdownOverlay} activeOpacity={1} onPress={() => setShowRecurrenceDropdown(false)}>
          <View style={[styles.dropdownContent, { paddingVertical: 8 }]} onStartShouldSetResponder={() => true}>
            <Text style={styles.dropdownTitle}>{t('calendar.repeat') || 'Récurrence'}</Text>
            {[
              { value: 'none', label: t('tasks.recurrenceNone'), icon: '🚫' },
              { value: 'daily', label: t('tasks.recurrenceDaily'), icon: '📅' },
              { value: 'weekly', label: t('tasks.recurrenceWeekly'), icon: '📆' },
              { value: 'monthly', label: t('tasks.recurrenceMonthly'), icon: '🗓️' },
              { value: 'yearly', label: t('tasks.recurrenceYearly'), icon: '🎉' },
            ].map(option => (
              <TouchableOpacity
                key={option.value}
                style={[styles.pickerOption, formData.recurrence === option.value && { backgroundColor: isDark ? '#374151' : '#ede9fe' }]}
                onPress={() => { setFormData(p => ({ ...p, recurrence: option.value })); setShowRecurrenceDropdown(false); }}
              >
                <Text style={styles.pickerOptionText}>{option.icon} {option.label}</Text>
                {formData.recurrence === option.value && <Text style={{ color: '#7c3aed', fontSize: 18 }}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── Sélection calendriers Google ── */}
      <Modal visible={googleCalendarModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>🗓️ Calendriers Google</Text>
            <Text style={[styles.importInfoText, { marginBottom: 12 }]}>
              Sélectionnez un calendrier à synchroniser avec FRI2PLAN.
            </Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {googleCalendars.length === 0 ? (
                <Text style={[styles.importInfoText, { textAlign: 'center', marginTop: 20 }]}>{t('calendar.noCalendarsFound')}</Text>
              ) : googleCalendars.map((cal: any) => (
                <TouchableOpacity
                  key={cal.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: 14,
                    marginBottom: 8,
                    borderRadius: 10,
                    backgroundColor: isDark ? '#2a2a2a' : '#f9fafb',
                    borderWidth: 1,
                    borderColor: isDark ? '#374151' : '#e5e7eb',
                    opacity: googleCalendarLoading ? 0.6 : 1,
                  }}
                  onPress={() => subscribeGoogleCalendar(cal)}
                  disabled={googleCalendarLoading}
                >
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: cal.backgroundColor || '#4285f4', marginRight: 12 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937' }}>
                      {cal.summary}{cal.primary ? ' ★' : ''}
                    </Text>
                    {cal.description ? (
                      <Text style={{ fontSize: 12, color: isDark ? '#9ca3af' : '#6b7280', marginTop: 2 }} numberOfLines={1}>
                        {cal.description}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={{ fontSize: 18, color: '#4285f4' }}>+</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={[styles.iconBtnRow, { justifyContent: 'center', marginTop: 8 }]}>
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => setGoogleCalendarModal(false)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Sous-page Google Agenda : abonnements existants ── */}
      <Modal visible={googleManageModal} animationType="slide" transparent onRequestClose={() => { setGoogleManageModal(false); setGoogleColorPickerId(null); }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '85%' }]}>
            <Text style={styles.modalTitle}>🗓️ Calendriers Google</Text>
            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
              {(syncedCalendars as any[]).length === 0 ? (
                <Text style={[styles.importInfoText, { textAlign: 'center', marginTop: 20 }]}>Aucun calendrier Google connecté</Text>
              ) : (syncedCalendars as any[]).map((cal: any) => (
                <View key={cal.id} style={{ marginBottom: 12, borderRadius: 12, backgroundColor: isDark ? '#1f2937' : '#f9fafb', borderWidth: 1, borderColor: isDark ? '#374151' : '#e5e7eb', overflow: 'hidden' }}>
                  {/* En-tête du calendrier */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14 }}>
                    <TouchableOpacity onPress={() => setGoogleColorPickerId(googleColorPickerId === cal.id ? null : cal.id)} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: cal.color || '#4285f4', marginRight: 12, borderWidth: 2, borderColor: isDark ? '#4b5563' : '#d1d5db' }} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937' }} numberOfLines={1}>{cal.name}</Text>
                      <Text style={{ fontSize: 11, color: isDark ? '#9ca3af' : '#6b7280', marginTop: 2 }}>
                        {cal.lastSyncAt ? `Sync : ${format(new Date(cal.lastSyncAt), 'dd/MM/yyyy HH:mm')}` : 'Jamais synchronisé'}
                      </Text>
                    </View>
                    {/* Toggle actif/inactif */}
                    <TouchableOpacity
                      onPress={() => updateSyncedCalendarMutation.mutate({ id: cal.id, isActive: cal.isActive === 1 ? 0 : 1 })}
                      style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: cal.isActive !== 0 ? '#10b981' : (isDark ? '#374151' : '#d1d5db'), justifyContent: 'center', paddingHorizontal: 3, marginLeft: 8 }}
                    >
                      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#ffffff', alignSelf: cal.isActive !== 0 ? 'flex-end' : 'flex-start' }} />
                    </TouchableOpacity>
                  </View>
                  {/* Palette de couleurs */}
                  {googleColorPickerId === cal.id && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingBottom: 12 }}>
                      {['#4285f4','#ea4335','#fbbc04','#34a853','#ff6d00','#46bdc6','#7986cb','#e67c73','#f4511e','#039be5','#616161','#8e24aa'].map(c => (
                        <TouchableOpacity key={c} onPress={() => updateSyncedCalendarMutation.mutate({ id: cal.id, color: c })} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: cal.color === c ? 3 : 0, borderColor: isDark ? '#ffffff' : '#1f2937' }} />
                      ))}
                    </View>
                  )}
                  {/* Actions */}
                  <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: isDark ? '#374151' : '#e5e7eb' }}>
                    <TouchableOpacity
                      style={{ flex: 1, padding: 12, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}
                      onPress={() => { setGoogleSyncingId(cal.id); syncSyncedCalendarMutation.mutate({ id: cal.id }); }}
                      disabled={googleSyncingId === cal.id}
                    >
                      <Text style={{ fontSize: 14 }}>{googleSyncingId === cal.id ? '⏳' : '🔄'}</Text>
                      <Text style={{ fontSize: 13, color: '#4285f4', fontWeight: '600' }}>{googleSyncingId === cal.id ? 'Sync...' : 'Synchroniser'}</Text>
                    </TouchableOpacity>
                    <View style={{ width: 1, backgroundColor: isDark ? '#374151' : '#e5e7eb' }} />
                    <TouchableOpacity
                      style={{ flex: 1, padding: 12, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}
                      onPress={() => Alert.alert('Supprimer', `Supprimer "${cal.name}" et tous ses événements importés ?`, [
                        { text: 'Annuler', style: 'cancel' },
                        { text: 'Supprimer', style: 'destructive', onPress: () => deleteSyncedCalendarMutation.mutate({ id: cal.id }) }
                      ])}
                    >
                      <Text style={{ fontSize: 14 }}>🗑️</Text>
                      <Text style={{ fontSize: 13, color: '#ef4444', fontWeight: '600' }}>Supprimer</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>
            {/* Bouton Ajouter un calendrier */}
            <TouchableOpacity
              style={{ marginTop: 12, padding: 14, borderRadius: 10, backgroundColor: '#4285f4', alignItems: 'center' }}
              onPress={() => {
                setGoogleManageModal(false);
                startGoogleOAuth();
              }}
            >
              <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 15 }}>🗓️ Ajouter un calendrier Google</Text>
            </TouchableOpacity>
            <View style={[styles.iconBtnRow, { justifyContent: 'center', marginTop: 12 }]}>
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => { setGoogleManageModal(false); setGoogleColorPickerId(null); }} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Modal Calendrier Natif (Apple / Android) ── */}
      <Modal visible={nativeCalendarModal} animationType="slide" transparent onRequestClose={() => setNativeCalendarModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{Platform.OS === 'ios' ? '📱 ' : '📅 '}{t('calendar.nativeCalendarTitle') || 'Calendriers natifs'}</Text>
            <Text style={[styles.importInfoText, { marginBottom: 12 }]}>
              {t('calendar.nativeCalendarDesc') || 'Sélectionnez un calendrier à synchroniser avec FRI2PLAN.'}
            </Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {nativeCalendars.length === 0 ? (
                <Text style={[styles.importInfoText, { textAlign: 'center', marginTop: 20 }]}>
                  {t('calendar.nativeCalendarNoCalendars') || 'Aucun calendrier trouvé sur cet appareil.'}
                </Text>
              ) : nativeCalendars.map((cal) => (
                <TouchableOpacity
                  key={cal.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    padding: 14,
                    marginBottom: 8,
                    borderRadius: 10,
                    backgroundColor: isDark ? '#2a2a2a' : '#f9fafb',
                    borderWidth: 1,
                    borderColor: isDark ? '#374151' : '#e5e7eb',
                    opacity: nativeCalendarImporting ? 0.6 : 1,
                  }}
                  onPress={() => handleImportNativeCalendar(cal.id)}
                  disabled={nativeCalendarImporting}
                >
                  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: cal.color || '#7c3aed', marginRight: 12 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 15, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937' }}>
                      {cal.title}
                    </Text>
                    <Text style={{ fontSize: 12, color: isDark ? '#9ca3af' : '#6b7280', marginTop: 2 }}>
                      {cal.source}{!cal.allowsModifications ? ` • ${t('calendar.nativeCalendarReadOnly') || 'Lecture seule'}` : ''}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 18, color: '#7c3aed' }}>
                    {nativeCalendarImporting ? '⏳' : '↓'}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={[styles.iconBtnRow, { justifyContent: 'center', marginTop: 8 }]}>
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => setNativeCalendarModal(false)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Modal Gérer le calendrier natif connecté ── */}
      <Modal visible={nativeManageModal} animationType="slide" transparent onRequestClose={() => setNativeManageModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '80%' }]}>
            <Text style={styles.modalTitle}>{Platform.OS === 'ios' ? '📱' : '📅'} {t('calendar.nativeCalendarManage') || 'Calendrier natif'}</Text>
            {connectedNativeCalendar ? (
              <View style={{ marginBottom: 16 }}>
                {/* Carte calendrier connecté */}
                <View style={{ padding: 14, borderRadius: 12, backgroundColor: isDark ? '#1f2937' : '#f9fafb', borderWidth: 1, borderColor: isDark ? '#374151' : '#e5e7eb', marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#10b981', marginRight: 8 }} />
                    <Text style={{ fontSize: 15, fontWeight: '700', color: isDark ? '#ffffff' : '#1f2937', flex: 1 }}>{connectedNativeCalendar.calendarName}</Text>
                  </View>
                  <Text style={{ fontSize: 12, color: isDark ? '#9ca3af' : '#6b7280' }}>
                    {connectedNativeCalendar.lastSync
                      ? `Dernière sync : ${format(new Date(connectedNativeCalendar.lastSync), 'dd/MM/yyyy HH:mm')}`
                      : 'Jamais synchronisé'}
                  </Text>
                </View>
                {/* Actions */}
                <TouchableOpacity
                  style={{ padding: 14, borderRadius: 10, backgroundColor: '#7c3aed', alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 10, opacity: nativeSyncing ? 0.6 : 1 }}
                  onPress={handleSyncNativeCalendar}
                  disabled={nativeSyncing}
                >
                  <Text style={{ fontSize: 16 }}>{nativeSyncing ? '⏳' : '🔄'}</Text>
                  <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 15 }}>{nativeSyncing ? 'Synchronisation...' : 'Synchroniser maintenant'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ padding: 14, borderRadius: 10, backgroundColor: isDark ? '#1f2937' : '#fef2f2', borderWidth: 1, borderColor: '#ef4444', alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}
                  onPress={() => { setNativeManageModal(false); handleDisconnectNativeCalendar(); }}
                >
                  <Text style={{ fontSize: 16 }}>🔓</Text>
                  <Text style={{ color: '#ef4444', fontWeight: '700', fontSize: 15 }}>{t('calendar.nativeCalendarDisconnect') || 'Déconnecter'}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={[styles.importInfoText, { textAlign: 'center', marginTop: 20 }]}>Aucun calendrier connecté</Text>
            )}
            {/* Bouton Ajouter un autre calendrier */}
            <TouchableOpacity
              style={{ padding: 14, borderRadius: 10, backgroundColor: isDark ? '#374151' : '#f3f4f6', alignItems: 'center', marginTop: 8 }}
              onPress={() => { setNativeManageModal(false); openNativeCalendarPicker(); }}
            >
              <Text style={{ color: isDark ? '#d1d5db' : '#374151', fontWeight: '600', fontSize: 14 }}>+ Connecter un autre calendrier</Text>
            </TouchableOpacity>
            <View style={[styles.iconBtnRow, { justifyContent: 'center', marginTop: 12 }]}>
              <ModalIconButton icon="✕" color={isDark ? '#374151' : '#e5e7eb'} onPress={() => setNativeManageModal(false)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* ── TimePicker natif — Android: dialog native avec OK/Annuler intégrés, iOS: spinner inline ── */}
      {showTimePicker && (
        Platform.OS === 'ios' ? (
          <Modal
            visible={showTimePicker}
            transparent
            animationType="fade"
            onRequestClose={() => { setShowTimePicker(false); }}
          >
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' }}>
              <View style={{ backgroundColor: isDark ? '#1f2937' : '#ffffff', borderRadius: 16, padding: 20, width: 300, alignItems: 'center' }}>
                <Text style={{ color: isDark ? '#f9fafb' : '#111827', fontSize: 16, fontWeight: '600', marginBottom: 12 }}>
                  {timePickerTarget === 'start' ? (t('calendar.startTime') || 'Heure de début') : (t('calendar.endTime') || 'Heure de fin')}
                </Text>
                <DateTimePicker
                  value={tempTimeValue}
                  mode="time"
                  is24Hour
                  display="spinner"
                  onChange={(_, d) => { if (d) setTempTimeValue(d); }}
                  textColor={isDark ? '#f9fafb' : '#111827'}
                />
                <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
                  <TouchableOpacity
                    onPress={() => { setShowTimePicker(false); }}
                    style={{ flex: 1, padding: 12, borderRadius: 8, backgroundColor: isDark ? '#374151' : '#e5e7eb', alignItems: 'center' }}
                  >
                    <Text style={{ color: isDark ? '#f9fafb' : '#374151', fontWeight: '600' }}>{t('common.cancel') || 'Annuler'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      if (timePickerTarget === 'start') {
                        setStartTimeDate(tempTimeValue);
                        if (endTimeDate <= tempTimeValue) {
                          setEndTimeDate(new Date(tempTimeValue.getTime() + 60 * 60 * 1000));
                        }
                      } else {
                        setEndTimeDate(tempTimeValue);
                      }
                      setShowTimePicker(false);
                    }}
                    style={{ flex: 1, padding: 12, borderRadius: 8, backgroundColor: '#10b981', alignItems: 'center' }}
                  >
                    <Text style={{ color: '#ffffff', fontWeight: '600' }}>{t('common.confirm') || 'Confirmer'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        ) : (
          // Android : picker natif avec ses propres boutons OK/Annuler — pas de modale par-dessus
          <DateTimePicker
            value={tempTimeValue}
            mode="time"
            is24Hour
            display="default"
            onChange={(event, d) => {
              setShowTimePicker(false);
              if (event.type === 'set' && d) {
                if (timePickerTarget === 'start') {
                  setStartTimeDate(d);
                  if (endTimeDate <= d) {
                    setEndTimeDate(new Date(d.getTime() + 60 * 60 * 1000));
                  }
                } else {
                  setEndTimeDate(d);
                }
              }
            }}
          />
        )
      )}
    </View>

    </>
  );
}
// ─── Styless ────────────────────────────────────────────────────────────────────
const getStyles = (isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: isDark ? '#111827' : '#f9fafb' },
  content: { flex: 1 },

  // ── Titre page ──
  pageTitleContainer: {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: isDark ? '#374151' : '#e5e7eb'},
  pageTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: isDark ? '#ffffff' : '#1f2937',
    textAlign: 'center'},

  // ── Badge filtres actifs ──
  filterBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#ef4444',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center'},
  filterBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },

  // ── Menu 3 points ──
  calMenuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 130,
    paddingRight: 4},
  calMenuContent: {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderRadius: 12,
    paddingVertical: 8,
    minWidth: 340,
    maxWidth: SCREEN_WIDTH - 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8},
  calMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18},
  calMenuItemActive: {
    backgroundColor: isDark ? '#312e81' : '#ede9fe'},
  calMenuIcon: { fontSize: 20, marginRight: 12 },
  calMenuLabel: {
    fontSize: 15,
    color: isDark ? '#f3f4f6' : '#1f2937',
    flex: 1,
    flexWrap: 'nowrap'},
  calMenuLabelActive: {
    color: isDark ? '#a5b4fc' : '#7c3aed',
    fontWeight: '600'},
  calMenuDivider: {
    height: 1,
    backgroundColor: isDark ? '#374151' : '#e5e7eb',
    marginVertical: 4},

  // ── Barre sélecteur de vue ──
  viewBar: {
    flexDirection: 'row',
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: isDark ? '#374151' : '#e5e7eb',
    justifyContent: 'space-around'},
  calIconWrapper: { alignItems: 'center', justifyContent: 'center', padding: 4, borderRadius: 8 },
  calIconWrapperActive: { backgroundColor: isDark ? '#4c1d95' : '#ede9fe' },
  calIcon: {
    width: 44, height: 44, borderRadius: 8, overflow: 'hidden',
    borderWidth: 1.5, borderColor: isDark ? '#6b7280' : '#d1d5db',
    backgroundColor: isDark ? '#374151' : '#ffffff'},
  calIconActive: { borderColor: '#ef4444' },
  calIconBand: {
    height: 14, backgroundColor: isDark ? '#6b7280' : '#e5e7eb',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6},
  calIconBandActive: { backgroundColor: '#ef4444' },
  calIconRing: {
    width: 4, height: 6, borderRadius: 2,
    backgroundColor: isDark ? '#d1d5db' : '#9ca3af',
    borderWidth: 1, borderColor: isDark ? '#9ca3af' : '#6b7280'},
  calIconBody: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  calIconNumber: { fontSize: 16, fontWeight: 'bold', color: isDark ? '#d1d5db' : '#374151', lineHeight: 20 },
  calIconNumberActive: { color: '#ef4444' },
  agendaLine: { height: 2.5, borderRadius: 2, backgroundColor: isDark ? '#6b7280' : '#d1d5db', marginVertical: 2, alignSelf: 'flex-start', marginLeft: 6 },

  // ── Navigation mois ──
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 12,
    backgroundColor: isDark ? '#1f2937' : '#ffffff'},
  navArrow: {
    width: 40, height: 40,
    alignItems: 'center', justifyContent: 'center'},
  navArrowText: {
    fontSize: 28,
    fontWeight: '300',
    color: isDark ? '#d1d5db' : '#374151',
    lineHeight: 32},
  monthTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: isDark ? '#ffffff' : '#1f2937',
    textAlign: 'center',
    textTransform: 'capitalize',
    flex: 1},

  // ── Grille calendrier ──
  calendar: {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    paddingHorizontal: 8,
    paddingBottom: 8},
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  dayHeader: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  dayHeaderText: { fontSize: 13, fontWeight: '600', color: isDark ? '#9ca3af' : '#6b7280' },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.28%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center', borderRadius: 8, marginBottom: 2 },
  dayCellSelected: { backgroundColor: '#7c3aed' },
  dayCellToday: { borderWidth: 2, borderColor: '#ef4444' },
  dayCellOutside: { opacity: 0.35 },
  dayText: { fontSize: 15, color: isDark ? '#ffffff' : '#1f2937' },
  dayTextSelected: { color: '#fff', fontWeight: 'bold' },
  dayTextToday: { color: '#ef4444', fontWeight: 'bold' },
  dayTextOutside: { color: isDark ? '#6b7280' : '#9ca3af' },
  eventDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#7c3aed', position: 'absolute', bottom: 3 },

  // ── Section événements ──
  eventsSection: { margin: 10, backgroundColor: isDark ? '#1a1a1a' : '#fff', borderRadius: 12, padding: 16 },
  eventsSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  eventsTitle: { fontSize: 16, fontWeight: 'bold', color: isDark ? '#ffffff' : '#1f2937', textTransform: 'capitalize', flex: 1 },
  addEventBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#7c3aed', alignItems: 'center', justifyContent: 'center' },
  addEventBtnText: { color: '#fff', fontSize: 20, lineHeight: 28, fontWeight: 'bold' },
  eventCard: { flexDirection: 'row', backgroundColor: isDark ? '#2a2a2a' : '#f9fafb', borderRadius: 8, marginBottom: 10, overflow: 'hidden' },
  eventColorBar: { width: 4 },
  eventCardContent: { flex: 1, padding: 12 },
  eventHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  eventIcon: { fontSize: 16, marginRight: 6 },
  eventTime: { fontSize: 14, fontWeight: 'bold', color: '#7c3aed', flex: 1 },
  privateIcon: { fontSize: 12 },
  eventTitle: { fontSize: 15, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937', marginBottom: 2 },
  eventDescription: { fontSize: 13, color: isDark ? '#d1d5db' : '#6b7280' },
  moreEventsBtn: { paddingVertical: 8, alignItems: 'center', borderRadius: 8, backgroundColor: isDark ? '#374151' : '#f3f4f6', marginTop: 4 },
  moreEventsBtnText: { fontSize: 13, fontWeight: '600', color: '#7c3aed' },
  noEvents: { padding: 20, alignItems: 'center', borderRadius: 10, backgroundColor: isDark ? '#1f2937' : '#f9fafb', marginTop: 4 },
  noEventsText: { fontSize: 15, color: isDark ? '#9ca3af' : '#9ca3af' },
  noEventsHint: { fontSize: 12, color: isDark ? '#6b7280' : '#9ca3af', marginTop: 4 },

  // ── Agenda ──
  agendaContainer: { padding: 16 },
  agendaDateHeader: { paddingVertical: 10, marginTop: 14, marginBottom: 6, borderBottomWidth: 2, borderBottomColor: '#7c3aed' },
  agendaDateText: { fontSize: 15, fontWeight: 'bold', color: isDark ? '#ffffff' : '#1f2937' },
  agendaEventCard: { flexDirection: 'row', backgroundColor: isDark ? '#1f2937' : '#fff', borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: isDark ? '#374151' : '#e5e7eb', overflow: 'hidden' },
  agendaEventColorBar: { width: 4 },
  agendaEventContent: { flex: 1, padding: 12 },
  agendaEventHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  agendaEventIcon: { fontSize: 16, marginRight: 6 },
  agendaEventTime: { fontSize: 13, fontWeight: '600', color: isDark ? '#fbbf24' : '#7c3aed', marginRight: 6 },
  agendaPrivateIcon: { fontSize: 12 },
  agendaEventTitle: { fontSize: 15, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937', marginBottom: 2 },
  agendaEventDescription: { fontSize: 13, color: isDark ? '#d1d5db' : '#6b7280' },
  agendaEmpty: { padding: 40, alignItems: 'center' },
  agendaEmptyText: { fontSize: 15, color: isDark ? '#9ca3af' : '#9ca3af' },

  // ── Semaine ──
  weekViewContainer: { flex: 1 },
  weekNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 10, backgroundColor: isDark ? '#1f2937' : '#fff', borderBottomWidth: 1, borderBottomColor: isDark ? '#374151' : '#e5e7eb' },
  weekNavTitle: { fontSize: 16, fontWeight: 'bold', color: isDark ? '#ffffff' : '#1f2937', flex: 1, textAlign: 'center' },
  weekHeader: { flexDirection: 'row', backgroundColor: isDark ? '#1f2937' : '#fff', borderBottomWidth: 2, borderBottomColor: isDark ? '#374151' : '#e5e7eb' },
  weekTimeColumn: { width: 50 },
  weekDayHeader: { flex: 1, alignItems: 'center', paddingVertical: 8 },
  weekDayName: { fontSize: 11, fontWeight: '600', color: isDark ? '#9ca3af' : '#6b7280', textTransform: 'uppercase' },
  weekDayNameToday: { color: '#7c3aed' },
  weekDayNumber: { fontSize: 15, fontWeight: 'bold', color: isDark ? '#ffffff' : '#1f2937', marginTop: 2 },
  weekDayNumberToday: { color: '#7c3aed' },
  weekTimeline: { flex: 1 },
  weekTimeRow: { flexDirection: 'row', minHeight: 80, borderBottomWidth: 1, borderBottomColor: isDark ? '#374151' : '#e5e7eb' },
  weekTimeLabel: { width: 50, paddingTop: 6, paddingRight: 6, alignItems: 'flex-end' },
  weekTimeLabelText: { fontSize: 10, color: isDark ? '#9ca3af' : '#6b7280', fontWeight: '600' },
  weekDayColumn: { flex: 1, position: 'relative', borderRightWidth: 1, borderRightColor: isDark ? '#2a2a2a' : '#f3f4f6' },
  weekEventCard: { position: 'absolute', left: 1, right: 1, borderLeftWidth: 3, borderRadius: 3, padding: 3, overflow: 'hidden' },
  weekEventIcon: { fontSize: 10 },
  weekEventTitle: { fontSize: 10, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937' },
  weekEventTime: { fontSize: 9, color: isDark ? '#fbbf24' : '#7c3aed', marginTop: 1 },

  // ── Jour ──
  dayViewContainer: { flex: 1 },
  dayNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 10, backgroundColor: isDark ? '#1f2937' : '#fff', borderBottomWidth: 1, borderBottomColor: isDark ? '#374151' : '#e5e7eb' },
  dayNavTitle: { fontSize: 16, fontWeight: 'bold', color: isDark ? '#ffffff' : '#1f2937', flex: 1, textAlign: 'center' },
  dayTimeline: { flex: 1 },
  dayTimeSlot: { flexDirection: 'row', minHeight: 100, borderBottomWidth: 1, borderBottomColor: isDark ? '#374151' : '#e5e7eb' },
  dayTimeLabel: { width: 56, paddingTop: 8, paddingRight: 8, alignItems: 'flex-end' },
  dayTimeLabelText: { fontSize: 11, color: isDark ? '#9ca3af' : '#6b7280', fontWeight: '600' },
  dayTimeContent: { flex: 1, position: 'relative', paddingLeft: 6 },
  dayTimeHalfHourLine: { position: 'absolute', top: 50, left: 0, right: 0, height: 1, backgroundColor: isDark ? '#2a2a2a' : '#f3f4f6' },
  dayEventCard: { position: 'absolute', left: 6, right: 6, borderLeftWidth: 4, borderRadius: 6, padding: 6, overflow: 'hidden' },
  dayEventTime: { fontSize: 10, fontWeight: '600', color: isDark ? '#fbbf24' : '#7c3aed', marginBottom: 2 },
  dayEventHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 1 },
  dayEventIcon: { fontSize: 12, marginRight: 3 },
  dayEventTitle: { flex: 1, fontSize: 13, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937' },
  dayEventPrivate: { fontSize: 11 },
  dayEventDescription: { fontSize: 11, color: isDark ? '#d1d5db' : '#6b7280', marginTop: 2 },

  // ── Modaux ──
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: isDark ? '#1a1a1a' : '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '92%' },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: isDark ? '#ffffff' : '#1f2937', marginBottom: 16 },
  modalForm: { maxHeight: 400 },
  label: { fontSize: 13, fontWeight: '600', color: isDark ? '#ffffff' : '#374151', marginTop: 10, marginBottom: 4 },
  input: { backgroundColor: isDark ? '#000000' : '#f9fafb', borderWidth: 1, borderColor: isDark ? '#ffffff' : '#e5e7eb', borderRadius: 8, padding: 12, fontSize: 15, color: isDark ? '#ffffff' : '#1f2937' },
  textArea: { height: 80, textAlignVertical: 'top' },
  categoryScroll: { marginVertical: 6 },
  categoryButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: isDark ? '#ffffff' : '#e5e7eb', marginRight: 6, backgroundColor: isDark ? '#2a2a2a' : '#fff' },
  categoryIcon: { fontSize: 16, marginRight: 4 },
  categoryLabel: { fontSize: 13, color: isDark ? '#d1d5db' : '#6b7280' },
  categoryLabelSelected: { color: '#fff', fontWeight: '600' },
  reminderScroll: { marginVertical: 6 },
  reminderButton: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: isDark ? '#ffffff' : '#e5e7eb', marginRight: 6, backgroundColor: isDark ? '#2a2a2a' : '#fff' },
  reminderButtonSelected: { backgroundColor: '#7c3aed', borderColor: '#7c3aed' },
  reminderButtonText: { fontSize: 13, color: isDark ? '#d1d5db' : '#6b7280' },
  reminderButtonTextSelected: { color: '#fff', fontWeight: '600' },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  checkbox: { width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: isDark ? '#ffffff' : '#d1d5db', marginRight: 8, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: '#7c3aed', borderColor: '#7c3aed' },
  checkmark: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  checkboxLabel: { fontSize: 15, color: isDark ? '#ffffff' : '#374151' },

  // ── Boutons icônes modaux ──
  iconBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16},

  // ── Dropdown ──
  dropdownOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  dropdownContent: { backgroundColor: isDark ? '#1a1a1a' : '#fff', borderRadius: 16, padding: 20, width: '90%', maxHeight: '70%' },
  dropdownTitle: { fontSize: 17, fontWeight: 'bold', color: isDark ? '#ffffff' : '#1f2937', marginBottom: 14, textTransform: 'capitalize' },
  dropdownAddButton: { backgroundColor: '#7c3aed', paddingVertical: 11, borderRadius: 8, alignItems: 'center', marginBottom: 14 },
  dropdownAddButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  dropdownEventsList: { maxHeight: 280 },
  dropdownEventCard: { flexDirection: 'row', backgroundColor: isDark ? '#2a2a2a' : '#f9fafb', borderRadius: 8, marginBottom: 8, overflow: 'hidden' },
  dropdownEventColorBar: { width: 4 },
  dropdownEventContent: { flex: 1, padding: 10 },
  dropdownEventHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  dropdownEventIcon: { fontSize: 16, marginRight: 6 },
  dropdownEventTime: { fontSize: 13, fontWeight: '600', color: '#7c3aed', flex: 1 },
  dropdownPrivateIcon: { fontSize: 12 },
  dropdownEventTitle: { fontSize: 15, fontWeight: '600', color: isDark ? '#ffffff' : '#1f2937', marginBottom: 1 },
  dropdownEventDescription: { fontSize: 13, color: isDark ? '#d1d5db' : '#6b7280' },

  // ── Filtres ──
  filterSectionTitle: { fontSize: 15, fontWeight: 'bold', color: isDark ? '#ffffff' : '#1f2937', marginTop: 14, marginBottom: 10 },
  filterCheckboxContainer: { gap: 6 },
  filterCheckboxRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  filterCheckboxIcon: { fontSize: 16, marginLeft: 6, marginRight: 6 },
  filterCheckboxLabel: { fontSize: 15, color: isDark ? '#ffffff' : '#374151' },

  // ── Import/Export ──
  importInfo: { marginBottom: 16 },
  importInfoText: { fontSize: 14, color: isDark ? '#d1d5db' : '#6b7280', lineHeight: 20 },
  importInfoNote: { fontSize: 13, color: '#f59e0b', marginTop: 8 },
  importSelectButton: { backgroundColor: '#7c3aed', paddingVertical: 14, borderRadius: 10, alignItems: 'center', marginTop: 8 },
  importSelectButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },

  // ── Dropdown Trigger (catégorie, rappel, date, heure) ──
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14},
  dropdownTriggerText: {
    fontSize: 15,
    color: isDark ? '#ffffff' : '#1f2937',
    flex: 1},
  dropdownChevron: {
    fontSize: 12,
    color: isDark ? '#9ca3af' : '#6b7280',
    marginLeft: 8},

  // ── Picker options (dans les modaux dropdown) ──
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 4},
  pickerOptionText: {
    fontSize: 16,
    color: isDark ? '#ffffff' : '#1f2937'}});
