import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const screen = readFileSync(new URL('./DashboardScreen.tsx', import.meta.url), 'utf8');
const memberSummaryModal = readFileSync(new URL('../components/MemberSummaryModal.tsx', import.meta.url), 'utf8');
const fr = JSON.parse(readFileSync(new URL('../locales/fr.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../locales/en.json', import.meta.url), 'utf8'));
const de = JSON.parse(readFileSync(new URL('../locales/de.json', import.meta.url), 'utf8'));
const es = JSON.parse(readFileSync(new URL('../locales/es.json', import.meta.url), 'utf8'));
const italian = JSON.parse(readFileSync(new URL('../locales/it.json', import.meta.url), 'utf8'));

describe('Accueil — expérience familiale et chargement progressif', () => {
  it('laisse le tableau de bord se précharger derrière le sas familial affiché au niveau supérieur', () => {
    expect(screen).not.toContain('FamilyLoadingScreen');
    expect(screen).not.toContain('isInitialLoading');
    expect(screen).toContain('<FavoritesBar');
  });

  it('présente les repères de la famille et la prochaine action', () => {
    expect(screen).toContain("t('dashboard.nextAppointment')");
    expect(screen).toContain('nextUpcomingEvent');
    expect(screen).toContain('summaryEvents.map');
    expect(screen).toContain("setViewMode('week')");
    expect(screen).toContain('.slice(0, 3)');
    expect(screen).toContain("t('dashboard.todayWithCircle'");
    expect(screen).toContain('heroGreetingRow');
    expect(screen).toContain("t('dashboard.greetingHello', { name: user?.name || '' })");
    expect(screen).toContain("flexWrap: 'wrap'");
    expect(screen).toContain("familyAvatarCluster: {");
    expect(screen).toContain("justifyContent: 'center'");
    expect(screen).toContain("width: '100%'");
    expect(screen).toContain('greetingText');
  });

  it('dispose des nouveaux libellés dans les trois langues', () => {
    for (const locale of [fr, en, de]) {
      expect(locale.dashboard.todayAtHome).toBeTruthy();
      expect(locale.dashboard.todayWithCircle).toContain('{{name}}');
      expect(locale.dashboard.nextUp).toBeTruthy();
      expect(locale.dashboard.greetingHello).toContain('{{name}}');
    }
  });

  it('rend les avatars personnalisés cliquables et évite les clés dupliquées entre cercles', () => {
    expect(screen).toContain("import MemberAvatar from '../components/MemberAvatar'");
    expect(screen).toContain('visibleFamilyMembers');
    expect(screen).toContain('seenMemberIds.has(memberId)');
    expect(screen).toContain('dashboard-member-${activeFamily?.id ?? \'none\'}-${member.id}');
    expect(screen).toContain('onPress={() => setSelectedMember(member)}');
  });

  it('déclenche la transition globale avant de remplacer le cercle actif', () => {
    expect(screen).toContain('beginCircleTransition');
    expect(screen).toContain('beginCircleTransition();');
    expect(screen).not.toContain('circleTransitionScreen');
  });

  it('présente le résumé individuel et conserve la croix de fermeture en bas', () => {
    expect(memberSummaryModal).toContain('getMemberDailySummary');
    expect(memberSummaryModal).toContain('getMemberTaskSummary');
    expect(memberSummaryModal).toContain('summary.overdueTasks');
    expect(memberSummaryModal).toContain('task.memberStatus');
    expect(memberSummaryModal).toContain('isEventParticipant(event, memberId)');
    expect(memberSummaryModal).toContain("{currentMember.name || ''}");
    expect(memberSummaryModal).toContain("t('dashboard.today')");
    expect(memberSummaryModal).toContain('onTouchStart={handleSwipeStart}');
    expect(memberSummaryModal).toContain('onTouchEnd={handleSwipeEnd}');
    expect(memberSummaryModal).toContain('style={styles.summaryScroll}');
    expect(memberSummaryModal).toContain('summary.memberTasks.slice(0, 5)');
    expect(memberSummaryModal).toContain('summary.overdueTasks.slice(0, 5)');
    expect(memberSummaryModal).toContain('summary.memberEvents.slice(0, 5)');
    expect(memberSummaryModal).toContain('summary.completedTasks.slice(0, 5)');
    expect(memberSummaryModal).toContain("marginTop: 'auto'");
    expect(memberSummaryModal).toContain('Math.abs(horizontalDistance) < 45');
    expect(memberSummaryModal).toContain('styles.stackCard');
    expect(memberSummaryModal).toContain("shiftMember(horizontalDistance < 0 ? 1 : -1)");
    expect(memberSummaryModal).not.toContain('memberSummaryTitle');
    expect(memberSummaryModal).toContain('Pressable style={StyleSheet.absoluteFill} onPress={onClose}');
    expect(memberSummaryModal).toContain('style={styles.closeButton}');
    expect(memberSummaryModal).toContain('<Text style={styles.closeIcon}>✕</Text>');
  });

  it('traduit les sections du résumé individuel dans les cinq langues', () => {
    for (const locale of [fr, en, de, es, italian]) {
      expect(locale.dashboard.memberSummaryTitle).toContain('{{name}}');
      expect(locale.dashboard.memberTasks).toBeTruthy();
      expect(locale.dashboard.memberPoints).toBeTruthy();
      expect(locale.dashboard.memberEvents).toBeTruthy();
      expect(locale.dashboard.memberAchievements).toBeTruthy();
      expect(locale.dashboard.tasksToday).toBeTruthy();
      expect(locale.dashboard.tasksThisWeek).toBeTruthy();
      expect(locale.dashboard.tasksOverdue).toContain('{{count}}');
    }
  });

  it('relie le résumé principal au calcul personnel qui inclut les tâches communes et les retards', () => {
    expect(screen).toContain('getMemberTaskSummary(user?.id, tasks as any[], new Date(), viewMode)');
    expect(screen).toContain('taskSummary.pendingTaskCount');
    expect(screen).toContain('taskSummary.overdueTaskCount');
    expect(screen).toContain("t('dashboard.tasksOverdue'");
  });

  it('passe la liste des membres à la fenêtre afin de permettre le balayage entre cartes', () => {
    expect(screen).toContain('familyMembers={visibleFamilyMembers}');
  });

  it('aligne les raccourcis Paramètres et Centre d’aide sur les pages actives', () => {
    expect(screen).toContain("{ id: 'settings', name: t('navigation.settings'), icon: '⚙️', pageIndex: 12 }");
    expect(screen).toContain("{ id: 'help', name: t('navigation.help'), icon: '❓', pageIndex: 13 }");
    expect(screen).not.toContain("{ id: 'settings', name: t('navigation.settings'), icon: '⚙️', pageIndex: 13 }");
  });
});
