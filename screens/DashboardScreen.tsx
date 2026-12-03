import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Image, TextInput, Alert, KeyboardAvoidingView, Platform, Pressable } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useFamily } from '../contexts/FamilyContext';
import { trpc } from '../lib/trpc';
import { useQueryClient } from '@tanstack/react-query';
import { useState, useMemo, useEffect } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import FavoritesBar from '../components/FavoritesBar';
import { useTranslation } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Modal } from 'react-native';
import FamilySetupScreen from './FamilySetupScreen';
import { TrialBanner } from '../components/TrialBanner';
import MemberAvatar from '../components/MemberAvatar';
import MemberSummaryModal from '../components/MemberSummaryModal';
import { getMemberTaskSummary } from '../lib/dashboardTaskSummary.js';
import { familyListState, isAuthError } from '../lib/sessionAuth';
import { isEventParticipant } from '../lib/eventParticipants.js';

/** Parser une date locale (heure Europe/Zurich) sans ambigüité sur Android/Hermes */
function parseLocalDate(dateStr: string | undefined | null, isUtc?: boolean): Date {
  if (!dateStr) return new Date();
  const s = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T');
  // Si isUtc=true (import iCal), la date est en UTC → ajouter Z pour conversion automatique en heure locale
  if (isUtc) {
    const utcStr = s.endsWith('Z') ? s : s + 'Z';
    return new Date(utcStr);
  }
  // Heure locale (création manuelle) → parser manuellement pour éviter l'interprétation UTC par Hermes
  const [datePart, timePart = '00:00:00'] = s.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hours, minutes, seconds = 0] = timePart.replace('Z', '').split(':').map(Number);
  return new Date(year, month - 1, day, hours, minutes, seconds);
}

interface DashboardScreenProps {
  onLogout: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onNavigate?: (pageIndex: number) => void;
}

export default function DashboardScreen({ onLogout, onPrevious, onNext, onNavigate }: DashboardScreenProps) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const { isDark } = useTheme();
  const styles = getStyles(isDark);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<'day' | 'week'>('day');
  const [circlePickerOpen, setCirclePickerOpen] = useState(false);
  const [showFamilySetup, setShowFamilySetup] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const { activeFamilyId, setActiveFamilyId, beginCircleTransition } = useFamily();
  const queryClient = useQueryClient();
  const [selectedMember, setSelectedMember] = useState<any>(null);

  // Fetch active family
  const familiesQuery = trpc.family.list.useQuery(undefined, {
    staleTime: 0,
    networkMode: 'always',
    retry: (failureCount, error) => !isAuthError(error) && failureCount < 1,
  });
  const { data: families, refetch: refetchFamilies } = familiesQuery;
  const circlesState = familyListState(familiesQuery);
  // Trouver la famille active par ID (ou la première par défaut)
  const activeFamily = useMemo(() => {
    if (circlesState !== 'ready') return undefined;
    if (!families || families.length === 0) return undefined;
    if (activeFamilyId) {
      const found = families.find((f: any) => f.id === activeFamilyId);
      if (found) return found;
    }
    return families[0];
  }, [families, activeFamilyId, circlesState]);

  // Sauvegarder automatiquement l'ID de la famille active dans AsyncStorage
  // pour que le header x-active-family-id soit envoyé correctement à chaque requête
  useEffect(() => {
    if (activeFamily?.id && activeFamily.id !== activeFamilyId) {
      setActiveFamilyId(activeFamily.id);
    }
  }, [activeFamily?.id, activeFamilyId]);

  // Fetch family members
  const { data: familyMembers = [] } = trpc.family.members.useQuery(
    { familyId: activeFamily?.id || 0 },
    { enabled: !!activeFamily }
  );
  // Un utilisateur peut appartenir à plusieurs cercles. Dédupliquer la rangée
  // d'avatars évite de rendre deux fois la même clé pendant le changement de cercle.
  const visibleFamilyMembers = useMemo(() => {
    const seenMemberIds = new Set<string>();
    return (familyMembers as any[]).filter((member: any) => {
      const memberId = String(member?.id ?? '');
      if (!memberId || seenMemberIds.has(memberId)) return false;
      seenMemberIds.add(memberId);
      return true;
    });
  }, [familyMembers]);

  // Fetch dashboard data
  const { data: tasks = [], refetch: refetchTasks } = trpc.tasks.list.useQuery(
    undefined,
    { enabled: !!activeFamily, staleTime: 5 * 60 * 1000 } // 5 min — utilise le cache au lieu de refetch à chaque ouverture
  );
  const { data: rawEvents = [], refetch: refetchEvents } = trpc.events.list.useQuery(
    undefined,
    { enabled: !!activeFamily, staleTime: 5 * 60 * 1000 }
  );
  // Normaliser les dates retournées par tRPC vers une string locale sans Z
  // tRPC peut retourner soit '2026-05-07 10:00:00' (string MySQL, heure locale)
  // soit '2026-05-07T08:00:00.000Z' (ISO UTC avec Z, si Drizzle retourne un Date object)
  // Dans le cas ISO UTC avec Z, il faut convertir en heure locale AVANT de passer à parseLocalDate
  // sinon parseLocalDate parse manuellement '08:00' et affiche 08:00 au lieu de 10:00 (-2h sur UTC+2)
  const normalizeDate = (d: any): string => {
    if (!d) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    if (typeof d === 'string') {
      // String ISO UTC avec Z → convertir en heure locale via new Date() qui gère le Z
      if (d.endsWith('Z') || d.endsWith('z')) {
        const dt = new Date(d);
        return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
      }
      // String SQL '2026-05-07 10:00:00' ou ISO sans Z → remplacer espace par T, retourner tel quel
      if (/^\d{4}-\d{2}-\d{2}/.test(d)) return d.includes('T') ? d : d.replace(' ', 'T');
      return d;
    }
    // Objet Date JS → extraire les composantes locales
    const dt = new Date(d);
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
  };
  const events = useMemo(() => (rawEvents as any[]).map((e: any) => ({
    ...e,
    startDate: normalizeDate(e.startDate),
    endDate: normalizeDate(e.endDate),
  })), [rawEvents]);
  const { data: messagesData, refetch: refetchMessages } = trpc.messages.list.useQuery(
    { familyId: activeFamily?.id || 0, limit: 50, offset: 0 },
    { enabled: !!activeFamily, staleTime: 5 * 60 * 1000 }
  );
  const messages = messagesData?.messages || [];

  // Repas du jour
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const { data: todayMeals = [], refetch: refetchMeals } = trpc.meals.list.useQuery(
    { familyId: activeFamily?.id || 0, startDate: todayStr + 'T00:00:00', endDate: todayStr + 'T23:59:59' },
    { enabled: !!activeFamily, staleTime: 5 * 60 * 1000 }
  );
  // Badge récompenses admin
  const isAdmin = user?.familyRole === 'admin' || user?.role === 'admin';
  const { data: pendingClaims = [] } = trpc.rewardClaims.listPending.useQuery(
    { familyId: activeFamily?.id || 0 },
    { enabled: !!activeFamily && isAdmin }
  );
  const rewardBadgeIds = isAdmin && (pendingClaims as any[]).length > 0 ? ['rewards'] : [];

  // Subscription / trial status
  const utils = trpc.useUtils();
  const { data: subscriptionData } = trpc.subscription.checkAccess.useQuery(
    { familyId: activeFamily?.id ?? 0 },
    { enabled: !!activeFamily?.id, staleTime: 5 * 60 * 1000 }
  );

  // Badge requêtes ouvertes (admin : pending, non-admin : commentaires non lus)
  const { data: requestBadgeData } = trpc.requests.hasOpenBadge.useQuery(
    { familyId: activeFamily?.id || 0 },
    { enabled: !!activeFamily, refetchInterval: 60000 }
  );
  const requestBadgeIds = requestBadgeData?.hasBadge ? ['requests'] : [];

  // Fusionner tous les badges
  const allBadgeIds = [...rewardBadgeIds, ...requestBadgeIds];

  const handleLogout = async () => {
    await logout();
    onLogout();
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const result = await refetchFamilies();
      if (result.error || !result.data?.length) return;
      await Promise.all([refetchTasks(), refetchEvents(), refetchMessages(), refetchMeals()]);
    } finally {
      setRefreshing(false);
    }
  };

  // Résumé personnel : les tâches communes sont rattachées à leur participant
  // et les points suivent l’attribution réelle, pas seulement l’échéance.
  const taskSummary = useMemo(
    () => getMemberTaskSummary(user?.id, tasks as any[], new Date(), viewMode),
    [user?.id, tasks, viewMode],
  );

  // Une seule carte met en avant le prochain rendez-vous, quel que soit son jour.
  // Le bloc de synthèse garde les autres rendez-vous proches selon le filtre choisi.
  const nextUpcomingEvent = useMemo(() => {
    const now = new Date();
    return events
      .filter((event) => isEventParticipant(event, user?.id) && parseLocalDate(event.startDate, !!event.isUtc) >= now)
      .sort((first, second) => parseLocalDate(first.startDate, !!first.isUtc).getTime() - parseLocalDate(second.startDate, !!second.isUtc).getTime())[0];
  }, [events, user?.id]);

  const nextUpcomingEventTime = useMemo(() => {
    if (!nextUpcomingEvent) return '';
    const eventDate = parseLocalDate(nextUpcomingEvent.startDate, !!nextUpcomingEvent.isUtc);
    const now = new Date();
    const isSameDay = eventDate.getFullYear() === now.getFullYear()
      && eventDate.getMonth() === now.getMonth()
      && eventDate.getDate() === now.getDate();
    return format(eventDate, isSameDay ? 'HH:mm' : 'EEE d MMM · HH:mm', { locale: fr });
  }, [nextUpcomingEvent]);

  const summaryEvents = useMemo(() => {
    const now = new Date();
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);
    const weekEnd = new Date(now);
    weekEnd.setDate(weekEnd.getDate() + 7);
    weekEnd.setHours(23, 59, 59, 999);
    const rangeEnd = viewMode === 'day' ? todayEnd : weekEnd;

    return events
      .filter((event) => {
        const eventDate = parseLocalDate(event.startDate, !!event.isUtc);
        return isEventParticipant(event, user?.id) && eventDate >= now && eventDate <= rangeEnd && event.id !== nextUpcomingEvent?.id;
      })
      .sort((first, second) => parseLocalDate(first.startDate, !!first.isUtc).getTime() - parseLocalDate(second.startDate, !!second.isUtc).getTime())
      .slice(0, 3);
  }, [events, nextUpcomingEvent?.id, viewMode, user?.id]);

  const unreadMessages = useMemo(() => {
    return messages.filter(m => 'isRead' in m && m.isRead === 0).length;
  }, [messages]);

  // Get upcoming birthdays from calendar events (category = 'birthday') — same logic as webview UpcomingBirthdaysWidget
  const upcomingBirthdays = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return (events as any[])
      .filter(e => e.category === 'birthday')
      .map(e => {
        // Calculer la prochaine occurrence annuelle (anniversaires récurrents)
        const eventDate = parseLocalDate(e.startDate, !!e.isUtc);
        const thisYearDate = new Date(today.getFullYear(), eventDate.getMonth(), eventDate.getDate());
        const nextYearDate = new Date(today.getFullYear() + 1, eventDate.getMonth(), eventDate.getDate());
        const nextBirthday = thisYearDate >= today ? thisYearDate : nextYearDate;
        const daysUntil = Math.ceil((nextBirthday.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return {
          id: e.id,
          name: e.title,
          userColor: e.color || '#ec4899',
          upcomingBirthday: nextBirthday,
          daysUntil,
        };
      })
      .sort((a, b) => a.daysUntil - b.daysUntil)
      .slice(0, 3);
  }, [events]);

  const greetingText = t('dashboard.greetingHello', { name: user?.name || '' });

  // Favorites (5 buttons with icon only) - persisted in AsyncStorage (only IDs stored, names resolved dynamically)
  const DEFAULT_FAVORITE_IDS = ['calendar', 'notes', 'rewards'];
  const [favoriteIds, setFavoriteIds] = useState<string[]>(DEFAULT_FAVORITE_IDS);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  // Clé isolée par famille pour éviter le partage des raccourcis entre cercles
  const favoritesKey = activeFamilyId ? `dashboard_favorites_${activeFamilyId}` : 'dashboard_favorites';
  // Load favorites from AsyncStorage (réinitialise quand la famille change)
  useEffect(() => {
    setFavoritesLoaded(false);
    AsyncStorage.getItem(favoritesKey).then((stored) => {
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Support legacy format (array of objects) and new format (array of IDs)
            if (typeof parsed[0] === 'string') {
              setFavoriteIds(parsed);
            } else {
              setFavoriteIds(parsed.map((f: any) => f.id));
            }
          } else {
            setFavoriteIds(DEFAULT_FAVORITE_IDS);
          }
        } catch {
          setFavoriteIds(DEFAULT_FAVORITE_IDS);
        }
      } else {
        setFavoriteIds(DEFAULT_FAVORITE_IDS);
      }
      setFavoritesLoaded(true);
    });
  }, [favoritesKey]);
  // Save favorites to AsyncStorage whenever they change (after initial load)
  useEffect(() => {
    if (favoritesLoaded) {
      AsyncStorage.setItem(favoritesKey, JSON.stringify(favoriteIds));
    }
  }, [favoriteIds, favoritesLoaded, favoritesKey]);

  // All available pages for favorites selection
  const allPages = [
    { id: 'dashboard', name: t('navigation.home'), icon: '🏠', pageIndex: 0 },
    { id: 'calendar', name: t('navigation.calendar'), icon: '📅', pageIndex: 1 },
    { id: 'tasks', name: t('navigation.tasks'), icon: '✅', pageIndex: 2 },
    { id: 'shopping', name: t('navigation.shopping') || 'Courses', icon: '🛒', pageIndex: 3 },
    { id: 'meals', name: t('navigation.meals') || 'Repas', icon: '🍽️', pageIndex: 4 },
    { id: 'messages', name: t('navigation.messages'), icon: '💬', pageIndex: 5 },
    { id: 'requests', name: t('navigation.requests'), icon: '🙏', pageIndex: 6 },
    { id: 'notes', name: t('navigation.notes'), icon: '📝', pageIndex: 7 },
    { id: 'budget', name: t('navigation.budget'), icon: '💰', pageIndex: 8 },
    { id: 'rewards', name: t('navigation.rewards'), icon: '🎁', pageIndex: 9 },
    { id: 'calendrier-intime', name: t('navigation.intimateCalendar'), icon: '🌸', pageIndex: 10 },
    { id: 'circles', name: t('navigation.circles'), icon: '👥', pageIndex: 11 },
    // { id: 'referral', name: t('navigation.referral'), icon: '🎯', pageIndex: 12 }, // Désactivé temporairement
    { id: 'settings', name: t('navigation.settings'), icon: '⚙️', pageIndex: 12 },
    { id: 'help', name: t('navigation.help'), icon: '❓', pageIndex: 13 },
  ];

  const handleFavoritePress = (pageIndex: number) => {
    if (onNavigate) onNavigate(pageIndex);
  };

  // Derive favorites objects from IDs + allPages (names always up-to-date with current language)
  const favorites = favoriteIds
    .map(id => allPages.find(p => p.id === id))
    .filter(Boolean) as Array<{ id: string; name: string; icon: string; pageIndex: number }>;

  const handleFavoriteSelect = (favoriteId: string) => {
    const isAlreadyFavorite = favoriteIds.includes(favoriteId);
    let newIds: string[];
    if (isAlreadyFavorite) {
      newIds = favoriteIds.filter(id => id !== favoriteId);
    } else {
      if (favoriteIds.length >= 5) return;
      newIds = [...favoriteIds, favoriteId];
    }
    setFavoriteIds(newIds);
    // AsyncStorage sauvegarde automatiquement via le useEffect ci-dessus
  };

  const joinFamilyMutation = trpc.family.join.useMutation({
    onSuccess: () => {
      setShowJoinModal(false);
      setJoinCode('');
      queryClient.invalidateQueries();
    },
    onError: (err: any) => {
      Alert.alert(t('common.error'), err.message || t('dashboard.joinFamilyInvalidCode'));
    },
  });

  const handleEventPress = (event: any) => {
    if (onNavigate) onNavigate(1);
  };

  const handleBirthdayPress = (birthday: any) => {
    if (onNavigate) onNavigate(1);
  };

  return (
    <View style={styles.container}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      
      {/* Page Title + sélecteur de cercle */}
      <View style={styles.pageTitleContainer}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <Text style={styles.pageTitle}>{t('dashboard.title')}</Text>
          {families && families.length > 1 && (
            <TouchableOpacity
              onPress={() => setCirclePickerOpen(true)}
              style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#7c3aed22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16, borderWidth: 1, borderColor: '#7c3aed55' }}
            >
              <Text style={{ fontSize: 13, color: '#7c3aed', fontWeight: '600' }}>{activeFamily?.name || '...'}</Text>
              <Text style={{ fontSize: 12, color: '#7c3aed', marginLeft: 4 }}>▼</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Modal sélecteur de cercle */}
      {circlePickerOpen && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 999, justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ backgroundColor: isDark ? '#1a1a1a' : '#fff', borderRadius: 16, padding: 20, width: '80%', maxHeight: '60%' }}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', color: isDark ? '#fff' : '#1f2937', textAlign: 'center', marginBottom: 16 }}>👥 {t('dashboard.selectCircle') || 'Choisir un cercle'}</Text>
            <ScrollView>
              {(families || []).map((fam: any) => (
                <TouchableOpacity
                  key={fam.id}
                  onPress={async () => {
                    if (fam.id === activeFamilyId) {
                      setCirclePickerOpen(false);
                      return;
                    }
                    beginCircleTransition();
                    setCirclePickerOpen(false);
                    await setActiveFamilyId(fam.id);
                    // Invalider tout le cache React Query pour forcer un rechargement avec le nouveau cercle
                    queryClient.invalidateQueries();
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10, marginBottom: 8, backgroundColor: (activeFamilyId === fam.id || (!activeFamilyId && fam === families?.[0])) ? '#7c3aed22' : (isDark ? '#2a2a2a' : '#f9fafb'), borderWidth: 1, borderColor: (activeFamilyId === fam.id || (!activeFamilyId && fam === families?.[0])) ? '#7c3aed' : (isDark ? '#374151' : '#e5e7eb') }}
                >
                  <Text style={{ fontSize: 20, marginRight: 10 }}>👨‍👩‍👧</Text>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: isDark ? '#fff' : '#1f2937', flex: 1 }}>{fam.name}</Text>
                  {(activeFamilyId === fam.id || (!activeFamilyId && fam === families?.[0])) && <Text style={{ fontSize: 16, color: '#7c3aed' }}>✓</Text>}
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setCirclePickerOpen(false)}
              style={{ marginTop: 12, alignItems: 'center', paddingVertical: 10, backgroundColor: isDark ? '#374151' : '#e5e7eb', borderRadius: 10 }}
            >
              <Text style={{ color: isDark ? '#fff' : '#374151', fontWeight: '600' }}>{t('common.close') || 'Fermer'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      <FavoritesBar
        favorites={favorites}
        onFavoritePress={handleFavoritePress}
        onFavoriteSelect={handleFavoriteSelect}
        allPages={allPages}
        badgeIds={allBadgeIds}
      />
      
      {/* Content */}
      <ScrollView 
        style={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#7c3aed']} />
        }
      >

        {circlesState === 'loading' ? (
          <View style={styles.noFamilyCard} accessibilityRole="progressbar">
            <Text style={styles.noFamilyTitle}>{t('common.loading')}</Text>
          </View>
        ) : circlesState === 'error' || circlesState === 'session-invalid' ? (
          <View style={styles.noFamilyCard} accessibilityRole="alert">
            <Text style={styles.noFamilyTitle}>{t(circlesState === 'session-invalid' ? 'auth.sessionExpired' : 'common.error')}</Text>
            <Text style={styles.noFamilyText}>{t(circlesState === 'session-invalid' ? 'auth.sessionExpiredMessage' : 'dashboard.circlesLoadError')}</Text>
            <TouchableOpacity
              style={styles.createFamilyButton}
              onPress={circlesState === 'session-invalid' ? handleLogout : () => { void refetchFamilies(); }}
            >
              <Text style={styles.createFamilyButtonText}>{t(circlesState === 'session-invalid' ? 'auth.signIn' : 'common.refresh')}</Text>
            </TouchableOpacity>
          </View>
        ) : circlesState === 'empty' ? (
          <View style={styles.noFamilyCard}>
            <Text style={styles.noFamilyTitle}>{t('dashboard.welcome')} 🎉</Text>
            <Text style={styles.noFamilyText}>
              {t('dashboard.noFamilyText')}
            </Text>
            <TouchableOpacity style={styles.createFamilyButton} onPress={() => setShowFamilySetup(true)}>
              <Text style={styles.createFamilyButtonText}>{t('dashboard.createFamily')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.createFamilyButton, { backgroundColor: 'transparent', borderWidth: 2, borderColor: '#7c3aed', marginTop: 10 }]} onPress={() => setShowJoinModal(true)}>
              <Text style={[styles.createFamilyButtonText, { color: '#7c3aed' }]}>{t('dashboard.joinFamily')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
                {/* Trial / Paywall Banner */}
                <TrialBanner
                  familyId={activeFamily?.id ?? 0}
                  hasPremium={subscriptionData?.hasPremium ?? true}
                  isTrialActive={subscriptionData?.isTrialActive ?? true}
                  trialDaysRemaining={subscriptionData?.trialDaysRemaining ?? 14}
                  onSubscribed={() => utils.subscription.checkAccess.invalidate()}
                />
                {/* Carte d’accueil : repères familiaux immédiats */}
                <View style={styles.todayHero}>
                  <Text style={styles.heroCircleTitle} numberOfLines={1}>
                    {t('dashboard.todayWithCircle', { name: activeFamily?.name || t('dashboard.familyPulse') })}
                  </Text>

                  <View style={styles.heroGreetingRow}>
                    <Text style={styles.heroGreeting}>{greetingText}</Text>
                  </View>
                  <View style={styles.familyAvatarCluster}>
                    <View style={styles.familyAvatarLine}>
                      {visibleFamilyMembers.map((member: any) => (
                          <TouchableOpacity
                            key={`dashboard-member-${activeFamily?.id ?? 'none'}-${member.id}`}
                            onPress={() => setSelectedMember(member)}
                            activeOpacity={0.78}
                            hitSlop={6}
                            accessibilityRole="button"
                            accessibilityLabel={member.name || t('dashboard.memberSummaryTitle', { name: '' })}
                            style={styles.heroAvatar}
                          >
                            <MemberAvatar member={member} size={44} />
                          </TouchableOpacity>
                        ))}
                    </View>
                  </View>

                  <TouchableOpacity style={styles.heroNextAction} onPress={() => onNavigate && onNavigate(1)} activeOpacity={0.82}>
                    <Text style={styles.heroNextIcon}>📅</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.heroNextLabel}>{t('dashboard.nextAppointment')}</Text>
                      <Text style={styles.heroNextTitle} numberOfLines={1}>
                        {nextUpcomingEvent?.title || t('dashboard.allClear')}
                      </Text>
                      {!!nextUpcomingEventTime && <Text style={styles.heroNextMeta}>{nextUpcomingEventTime}</Text>}
                    </View>
                    <Text style={styles.heroNextArrow}>›</Text>
                  </TouchableOpacity>
                </View>
                {/* Daily Summary Widget */}
                <View style={styles.summaryWidget}>
                  <View style={styles.summaryHeader}>
                    <Text style={styles.widgetTitle}>{t('dashboard.summary')}</Text>
                  </View>

                  <View style={styles.tabsContainer}>
                    <TouchableOpacity
                      style={[styles.tab, viewMode === 'day' && styles.tabActive]}
                      onPress={() => setViewMode('day')}
                    >
                      <Text style={[styles.tabText, viewMode === 'day' && styles.tabTextActive]}>
                        {t('dashboard.day')}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.tab, viewMode === 'week' && styles.tabActive]}
                      onPress={() => setViewMode('week')}
                    >
                      <Text style={[styles.tabText, viewMode === 'week' && styles.tabTextActive]}>
                        {t('dashboard.week')}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Widgets Tâches et Messages ultra-compacts */}
                  <View style={[styles.widgetsRow, { marginBottom: 10 }]}>
                    {/* Widget Tâches */}
                    <TouchableOpacity
                      style={[styles.compactWidget, styles.taskWidget, { minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14 }]}
                      onPress={() => onNavigate && onNavigate(2)}
                    >
                      <Text style={{ fontSize: 22 }}>✅</Text>
                      <View style={styles.taskSummaryContent}>
                        <Text style={[styles.compactWidgetCount, { fontSize: 22, marginTop: 0 }]}>{taskSummary.pendingTaskCount}</Text>
                        <Text style={styles.compactWidgetLabel} numberOfLines={1}>
                          {viewMode === 'day' ? t('dashboard.tasksToday') : t('dashboard.tasksThisWeek')}
                        </Text>
                        {taskSummary.overdueTaskCount > 0 && (
                          <View style={styles.overduePill}>
                            <Text style={styles.overduePillText}>⚠️ {t('dashboard.tasksOverdue', { count: taskSummary.overdueTaskCount })}</Text>
                          </View>
                        )}
                      </View>
                    </TouchableOpacity>

                    {/* Widget Messages */}
                    <TouchableOpacity
                      style={[styles.compactWidget, styles.messageWidget, { minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14 }]}
                      onPress={() => onNavigate && onNavigate(5)}
                    >
                      <Text style={{ fontSize: 22 }}>💬</Text>
                      <View>
                        <Text style={[styles.compactWidgetCount, { fontSize: 22, marginTop: 0 }]}>{unreadMessages}</Text>
                        <Text style={styles.compactWidgetLabel}>{t('dashboard.unreadMessages')}</Text>
                      </View>
                    </TouchableOpacity>
                  </View>

                  {/* Events Section */}
                  <View style={styles.eventsSection}>
                    <View style={styles.eventsSectionHeader}>
                      <Text style={{ fontSize: 16 }}>📅</Text>
                      <Text style={styles.eventsSectionTitle}>
                        {viewMode === 'day' ? t('dashboard.eventsToday') : t('dashboard.eventsThisWeek')}
                      </Text>
                    </View>
                    {summaryEvents.length === 0 ? (
                      <Text style={styles.noEventsText}>{nextUpcomingEvent ? t('dashboard.noOtherEvents') : t('dashboard.noEvents')}</Text>
                    ) : (
                      summaryEvents.map(event => (
                        <TouchableOpacity key={event.id} style={styles.eventItem} onPress={() => handleEventPress(event)}>
                          <View style={styles.eventContent}>
                            <Text style={styles.eventTitle}>{event.title}</Text>
                            <Text style={styles.eventTime}>
                              {format(parseLocalDate(event.startDate, !!(event as any).isUtc), viewMode === 'week' ? 'EEE d MMM · HH:mm' : 'HH:mm', { locale: fr })}
                            </Text>
                          </View>
                          <View style={[styles.eventDot, { backgroundColor: event.color || '#7c3aed' }]} />
                        </TouchableOpacity>
                      ))
                    )}
                  </View>
                </View>

                {/* Widget Repas du jour */}
                <TouchableOpacity
                  style={styles.widget}
                  onPress={() => onNavigate && onNavigate(4)}
                  activeOpacity={0.85}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
                    <Text style={{ fontSize: 18, marginRight: 8 }}>🍽️</Text>
                    <Text style={styles.widgetTitle}>{t('dashboard.todayMeals') || 'Repas du jour'}</Text>
                  </View>
                  {todayMeals.length === 0 ? (
                    <Text style={styles.noEventsText}>{t('dashboard.noMeals') || 'Aucun repas prévu aujourd\'hui'}</Text>
                  ) : (
                    todayMeals.map((meal: any) => (
                      <View key={meal.id} style={{ marginBottom: 8 }}>
                        {meal.imageUrl ? (
                          <Image
                            source={{ uri: meal.imageUrl }}
                            style={{ width: '100%', height: 100, borderRadius: 8, marginBottom: 6 }}
                            resizeMode="cover"
                          />
                        ) : null}
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={{ fontSize: 16, marginRight: 8 }}>
                            {meal.mealType === 'breakfast' ? '☀️' : meal.mealType === 'lunch' ? '🥗' : meal.mealType === 'snack' ? '🍎' : '🍽️'}
                          </Text>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 14, fontWeight: '600', color: isDark ? '#f9fafb' : '#1f2937' }} numberOfLines={1}>{meal.name}</Text>
                            <Text style={{ fontSize: 12, color: isDark ? '#9ca3af' : '#6b7280' }}>
                              {meal.mealType === 'breakfast' ? (t('meals.breakfast') || 'Petit-déjeuner') : meal.mealType === 'lunch' ? (t('meals.lunch') || 'Déjeuner') : meal.mealType === 'snack' ? (t('meals.snack') || 'Collation') : (t('meals.dinner') || 'Dîner')}
                              {meal.servings ? ` · ${meal.servings} pers.` : ''}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ))
                  )}
                </TouchableOpacity>

                {/* Anniversaires */}
                {upcomingBirthdays.length > 0 && (
                  <View style={styles.widget}>
                    <Text style={styles.widgetTitle}>{t('dashboard.upcomingBirthdays')}</Text>
                    {upcomingBirthdays.map(member => (
                      <TouchableOpacity key={member.id} style={styles.birthdayItem} onPress={() => handleBirthdayPress(member)}>
                        <View style={[styles.birthdayAvatar, { backgroundColor: member.userColor || '#7c3aed' }]}>
                          <Text style={styles.birthdayAvatarText}>
                            {(member.name || '?').charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <View style={styles.birthdayInfo}>
                          <Text style={styles.birthdayName}>{member.name}</Text>
                          <Text style={styles.birthdayDate}>
                            {member.daysUntil === 0
                              ? t('dashboard.today')
                              : member.daysUntil === 1
                              ? t('dashboard.tomorrow')
                              : (member.daysUntil === 1
                                ? t('dashboard.inDays').replace('{{count}}', '1')
                                : t('dashboard.inDays_plural').replace('{{count}}', String(member.daysUntil)))}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 20 }}>🎂</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {upcomingBirthdays.length === 0 && (
                  <View style={styles.widget}>
                    <Text style={styles.widgetTitle}>{t('dashboard.upcomingBirthdays')}</Text>
                    <Text style={styles.noEventsText}>{t('dashboard.noBirthdays')}</Text>
                  </View>
                )}

          </>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Modale centrée : elle et le clavier Android se redimensionnent ensemble. */}
      <Modal
        visible={showJoinModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => { setShowJoinModal(false); setJoinCode(''); }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          <Pressable
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 }}
            onPress={() => { setShowJoinModal(false); setJoinCode(''); }}
          >
            <Pressable
              style={{ backgroundColor: isDark ? '#1f2937' : '#fff', borderRadius: 20, padding: 24, maxWidth: 520, width: '100%', alignSelf: 'center' }}
              onPress={(event) => event.stopPropagation()}
            >
              <Text style={{ fontSize: 20, fontWeight: 'bold', color: isDark ? '#f9fafb' : '#1f2937', marginBottom: 6 }}>{t('dashboard.joinFamily')}</Text>
              <Text style={{ fontSize: 14, color: isDark ? '#9ca3af' : '#6b7280', marginBottom: 20 }}>{t('dashboard.joinFamilyDescription')}</Text>
              <TextInput
                style={{ backgroundColor: isDark ? '#374151' : '#f3f4f6', borderRadius: 8, padding: 14, fontSize: 16, color: isDark ? '#f9fafb' : '#1f2937', marginBottom: 16, letterSpacing: 2 }}
                value={joinCode}
                onChangeText={setJoinCode}
                placeholder={t('dashboard.joinFamilyCodePlaceholder')}
                placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <TouchableOpacity style={{ flex: 1, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: isDark ? '#4b5563' : '#d1d5db', alignItems: 'center' }} onPress={() => { setShowJoinModal(false); setJoinCode(''); }}>
                  <Text style={{ color: isDark ? '#9ca3af' : '#6b7280', fontWeight: '600' }}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ flex: 1, padding: 14, borderRadius: 8, backgroundColor: (!joinCode.trim() || joinFamilyMutation.isPending) ? '#a78bfa' : '#7c3aed', alignItems: 'center' }}
                  onPress={() => joinCode.trim() && joinFamilyMutation.mutate({ inviteCode: joinCode.trim() })}
                  disabled={!joinCode.trim() || joinFamilyMutation.isPending}
                >
                  <Text style={{ color: '#fff', fontWeight: '600' }}>{joinFamilyMutation.isPending ? '...' : t('dashboard.joinFamily')}</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal FamilySetup */}
      <Modal
        visible={showFamilySetup}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowFamilySetup(false)}
      >
        <FamilySetupScreen
          onComplete={() => {
            setShowFamilySetup(false);
            queryClient.invalidateQueries();
          }}
          onSkip={() => setShowFamilySetup(false)}
        />
      </Modal>

      <MemberSummaryModal
        member={selectedMember}
        familyMembers={visibleFamilyMembers}
        tasks={tasks as any[]}
        events={events as any[]}
        onClose={() => setSelectedMember(null)}
      />
    </View>
  );
}

function getStyles(isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDark ? '#111827' : '#f3f4f6',
    },
    pageTitleContainer: {
      backgroundColor: isDark ? '#1f2937' : '#fff',
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: isDark ? '#374151' : '#e5e7eb',
    },
    pageTitle: {
      fontSize: 24,
      fontWeight: 'bold',
      color: isDark ? '#f9fafb' : '#1f2937',
      textAlign: 'center',
    },
    content: {
      flex: 1,
    },
    noFamilyCard: {
      backgroundColor: isDark ? '#1f2937' : '#fff',
      borderRadius: 12,
      padding: 24,
      margin: 16,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.3 : 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    noFamilyTitle: {
      fontSize: 20,
      fontWeight: 'bold',
      color: isDark ? '#f9fafb' : '#1f2937',
      marginBottom: 12,
      textAlign: 'center',
    },
    noFamilyText: {
      fontSize: 15,
      color: isDark ? '#9ca3af' : '#6b7280',
      textAlign: 'center',
      marginBottom: 20,
      lineHeight: 22,
    },
    createFamilyButton: {
      backgroundColor: '#7c3aed',
      borderRadius: 8,
      padding: 14,
      alignItems: 'center',
    },
    createFamilyButtonText: {
      color: '#fff',
      fontSize: 16,
      fontWeight: '600',
    },
    loadingContainer: {
      padding: 40,
      alignItems: 'center',
    },
    loadingText: {
      marginTop: 12,
      fontSize: 16,
      color: isDark ? '#9ca3af' : '#6b7280',
    },
    summaryWidget: {
      backgroundColor: isDark ? '#1f2937' : '#fff',
      borderRadius: 12,
      padding: 16,
      marginHorizontal: 16,
      marginTop: 16,
      marginBottom: 16,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.3 : 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    todayHero: {
      backgroundColor: isDark ? '#171321' : '#FFFEFB',
      borderRadius: 18,
      padding: 18,
      marginHorizontal: 16,
      marginTop: 16,
      marginBottom: 2,
      borderWidth: 1,
      borderColor: isDark ? '#3B2B5A' : '#EDE9FE',
    },
    heroCircleTitle: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.6,
      textTransform: 'uppercase',
      color: '#7C3AED',
      marginBottom: 7,
    },
    heroGreetingRow: {
      alignItems: 'center',
      minHeight: 34,
    },
    heroGreeting: {
      color: isDark ? '#FFFFFF' : '#17101F',
      fontSize: 24,
      fontWeight: '800',
      letterSpacing: -0.4,
      marginBottom: 10,
    },
    familyAvatarCluster: {
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 12,
    },
    familyAvatarLine: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 8,
    },
    heroAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2.5,
      borderColor: isDark ? '#171321' : '#FFFEFB',
      backgroundColor: isDark ? '#2A2037' : '#F4F0FF',
    },
    heroNextAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginTop: 16,
      padding: 12,
      borderRadius: 14,
      backgroundColor: isDark ? '#251B37' : '#F4F0FF',
    },
    heroNextIcon: {
      fontSize: 19,
    },
    heroNextLabel: {
      fontSize: 11,
      fontWeight: '800',
      textTransform: 'uppercase',
      color: '#7C3AED',
      letterSpacing: 0.5,
      marginBottom: 2,
    },
    heroNextTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: isDark ? '#FFFFFF' : '#281A42',
    },
    heroNextMeta: {
      color: isDark ? '#C4B5FD' : '#6D5A8F',
      fontSize: 12,
      fontWeight: '700',
      marginTop: 2,
    },
    heroNextArrow: {
      fontSize: 28,
      lineHeight: 28,
      color: '#7C3AED',
      fontWeight: '400',
    },
    summaryHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },
    widgetTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: isDark ? '#f9fafb' : '#1f2937',
      marginBottom: 12,
    },
    tabsContainer: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 16,
    },
    tab: {
      flex: 1,
      paddingVertical: 10,
      alignItems: 'center',
      backgroundColor: isDark ? '#374151' : '#f9fafb',
      borderRadius: 8,
    },
    tabActive: {
      backgroundColor: '#7c3aed',
    },
    tabText: {
      fontSize: 14,
      fontWeight: '600',
      color: isDark ? '#9ca3af' : '#6b7280',
    },
    tabTextActive: {
      color: '#ffffff',
    },
    widgetsRow: {
      flexDirection: 'row',
      gap: 12,
      marginBottom: 16,
    },
    compactWidget: {
      flex: 1,
      backgroundColor: isDark ? '#374151' : '#f9fafb',
      borderRadius: 12,
      padding: 12,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 100,
    },
    taskWidget: {
      borderLeftWidth: 4,
      borderLeftColor: '#10b981',
    },
    messageWidget: {
      borderLeftWidth: 4,
      borderLeftColor: '#3b82f6',
    },
    compactWidgetTitle: {
      fontSize: 12,
      fontWeight: '600',
      color: isDark ? '#9ca3af' : '#6b7280',
      marginTop: 6,
      textAlign: 'center',
    },
    compactWidgetCount: {
      fontSize: 28,
      fontWeight: 'bold',
      color: isDark ? '#f9fafb' : '#1f2937',
      marginTop: 2,
    },
    compactWidgetLabel: {
      fontSize: 11,
      color: isDark ? '#9CA3AF' : '#6B7280',
      fontWeight: '600',
    },
    taskSummaryContent: {
      flexShrink: 1,
    },
    overduePill: {
      alignSelf: 'flex-start',
      marginTop: 4,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 7,
      backgroundColor: isDark ? '#7C2D12' : '#FFF2D8',
    },
    overduePillText: {
      color: isDark ? '#FCD34D' : '#B45309',
      fontSize: 10,
      fontWeight: '800',
    },
    eventsSection: {
      marginBottom: 8,
    },
    eventsSectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 12,
    },
    eventsSectionTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: isDark ? '#f9fafb' : '#1f2937',
    },
    eventItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: isDark ? '#374151' : '#f3f4f6',
    },
    eventContent: {
      flex: 1,
    },
    eventTitle: {
      fontSize: 14,
      fontWeight: '500',
      color: isDark ? '#f9fafb' : '#1f2937',
      marginBottom: 4,
    },
    eventTime: {
      fontSize: 13,
      color: '#7c3aed',
    },
    eventDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      marginLeft: 8,
    },
    noEventsText: {
      fontSize: 14,
      color: isDark ? '#6b7280' : '#9ca3af',
      fontStyle: 'italic',
      textAlign: 'center',
      paddingVertical: 12,
    },
    widget: {
      backgroundColor: isDark ? '#1f2937' : '#fff',
      borderRadius: 12,
      padding: 16,
      marginHorizontal: 16,
      marginBottom: 16,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.3 : 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    birthdayItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: isDark ? '#374151' : '#f3f4f6',
    },
    birthdayAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: '#7c3aed',
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    birthdayAvatarText: {
      fontSize: 20,
      fontWeight: 'bold',
      color: '#fff',
    },
    birthdayInfo: {
      flex: 1,
    },
    birthdayName: {
      fontSize: 16,
      fontWeight: '600',
      color: isDark ? '#f9fafb' : '#1f2937',
      marginBottom: 4,
    },
    birthdayDate: {
      fontSize: 14,
      color: isDark ? '#9ca3af' : '#6b7280',
    },
  });
}
