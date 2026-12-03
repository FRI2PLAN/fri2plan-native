import { readFileSync } from 'node:fs';
import { describe, expect, it, vi, afterEach } from 'vitest';
import ts from 'typescript';
import { format } from 'date-fns';
import * as participants from '../lib/eventParticipants.js';
import * as reconciliation from '../lib/requestCalendarReconciliation.js';

// AST des callbacks RÉELS de l'écran, sans réécrire les handlers. TypeScript est
// déjà installé côté mobile. Aucun montage RN, démarrage app, API, DB ou appareil.
const screenText = readFileSync(new URL('./CalendarScreen.tsx', import.meta.url), 'utf8');
const source = ts.createSourceFile('CalendarScreen.tsx', screenText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const text = node => node.getText(source);
function collect(root, predicate) {
  const found = [];
  function visit(node) { if (predicate(node)) found.push(node); ts.forEachChild(node, visit); }
  visit(root); return found;
}
function expression(name) {
  const node = collect(source, node => ts.isVariableDeclaration(node) && text(node.name) === name)[0];
  if (!node?.initializer) throw new Error(`Callback réel introuvable : ${name}`);
  return node.initializer;
}
const autoFocus = collect(source, node => ts.isCallExpression(node) && text(node.expression) === 'useFocusEffect')
  .find(node => text(node.arguments[0]).includes('const autoSync ='));
if (!autoFocus) throw new Error('Effet de focus natif réel introuvable');
function evaluate(node, bindings) {
  const code = ts.transpileModule(`const extracted = (${text(node)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React },
  }).outputText;
  return Function(...Object.keys(bindings), `${code}\nreturn extracted;`)(...Object.values(bindings));
}
const compile = (name, bindings) => evaluate(expression(name), bindings);
const A = 101, B = 202, F = 11, OTHER_F = 22;
const oldLastSync = '2020-01-01T00:00:00.000Z';
const calendarId = 'phone-calendar';
const nativeEvent = extra => ({ id: 'phone-event', title: 'Événement natif', notes: 'Notes originales',
  startDate: new Date(2026, 11, 2, 18, 37), endDate: new Date(2026, 11, 2, 19, 22),
  allDay: false, calendarId, ...extra });
const locales = Object.fromEntries(['fr', 'en', 'de', 'es', 'it'].map(locale => [locale,
  JSON.parse(readFileSync(new URL(`../locales/${locale}.json`, import.meta.url), 'utf8'))]));
function translate(locale, key, values = {}) {
  const value = key.split('.').reduce((result, part) => result?.[part], locales[locale]);
  if (typeof value !== 'string') throw new Error(`Traduction absente : ${locale}/${key}`);
  return value.replace(/\{\{(\w+)\}\}/g, (original, name) => Object.hasOwn(values, name) ? String(values[name]) : original);
}
const flush = () => new Promise(resolve => setImmediate(resolve));
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }
function harness(options = {}) {
  const guard = reconciliation.createRequestCalendarScopeGuard();
  const origin = guard.update(reconciliation.requestCalendarScope(options.userId ?? A, options.familyId ?? F,
    options.isReady ?? true, options.transitioning ?? false));
  const ui = { importing: false, syncing: false, connected: { calendarId, title: 'Téléphone', lastSync: oldLastSync } };
  const connected = () => ({ calendarId, title: 'Téléphone', lastSync: oldLastSync });
  const bindings = {
    scopeGuard: guard, scopeToken: origin, user: { id: options.userId ?? A }, activeFamily: { id: 999 }, ctxFamilyId: options.familyId ?? F,
    format, connectedNativeCalendar: connected(), nativeCalendars: [{ id: calendarId, title: 'Téléphone' }],
    getConnectedCalendar: vi.fn(options.connected || (async () => connected())),
    requestCalendarPermissions: vi.fn(options.permission || (async () => true)),
    importEventsFromNative: vi.fn(options.import || (async () => options.events || [nativeEvent()])),
    getNativeEventId: vi.fn(options.mapping || (async () => null)),
    createEvent: { mutateAsync: vi.fn(options.create || (async () => ({ eventId: 80 }))) },
    saveConnectedCalendar: vi.fn(async () => {}), updateLastSync: vi.fn(async () => {}),
    setConnectedNativeCalendar: vi.fn(value => { ui.connected = value; }), setNativeCalendarModal: vi.fn(),
    setNativeCalendarImporting: vi.fn(value => { ui.importing = value; }), setNativeSyncing: vi.fn(value => { ui.syncing = value; }),
    refetch: vi.fn(async () => ({ data: [] })), Alert: { alert: vi.fn() },
    t: vi.fn((key, values) => translate(options.locale || 'fr', key, values)),
    useCallback: (callback, dependencies) => { ui.dependencies = dependencies; return callback; },
  };
  const focus = () => evaluate(autoFocus.arguments[0], { ...bindings });
  const handler = path => path === 'auto' ? focus() : compile(path === 'import' ? 'handleImportNativeCalendar' : 'handleSyncNativeCalendar', { ...bindings });
  async function run(path) {
    const fn = handler(path);
    if (path === 'auto') { const cleanup = fn(); await flush(); return cleanup; }
    await fn(calendarId);
  }
  function change(mode) {
    const next = mode === 'unmount' ? null : reconciliation.requestCalendarScope(mode === 'account' ? B : A, mode === 'circle' ? OTHER_F : F,
      mode !== 'notReady', mode === 'transition');
    bindings.scopeToken = guard.update(next);
    bindings.user = { id: mode === 'account' ? B : A };
    bindings.ctxFamilyId = mode === 'circle' ? OTHER_F : F;
  }
  return { guard, origin, ui, bindings, handler, focus, run, change };
}
const paths = ['auto', 'import', 'sync'];
const initialTZ = process.env.TZ;
afterEach(() => { vi.useRealTimers(); if (initialTZ === undefined) delete process.env.TZ; else process.env.TZ = initialTZ; });

for (const path of paths) {
  describe(`Import natif ${path} — vrais handlers/payloads`, () => {
    it.each(['UTC', 'Europe/Zurich'])('créateur explicite, cercle actif et dates/heures inchangées en %s', async tz => {
      process.env.TZ = tz;
      vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 2, 12));
      const h = harness(); await h.run(path);
      expect(h.bindings.createEvent.mutateAsync).toHaveBeenCalledTimes(1);
      const payload = h.bindings.createEvent.mutateAsync.mock.calls[0][0];
      expect(payload).toEqual({ title: 'Événement natif', description: 'Notes originales',
        startDate: '2026-12-02 18:37:00', endDate: '2026-12-02 19:22:00', durationMinutes: 45,
        category: 'other', reminderMinutes: 15, isPrivate: 0, participantUserIds: [A], familyId: F, expectedUserId: A });
      for (const key of ['userId', 'icalUid', 'isUtc', 'syncedCalendarId', 'calendarSubscriptionId', 'relatedRequestId']) expect(payload).not.toHaveProperty(key);
      const [id, start, end] = h.bindings.importEventsFromNative.mock.calls[0];
      expect(id).toBe(calendarId); expect(format(start, 'yyyy-MM-dd HH:mm:ss')).toBe('2026-11-02 12:00:00');
      expect(format(end, 'yyyy-MM-dd HH:mm:ss')).toBe('2027-03-02 12:00:00');
      expect(h.bindings.updateLastSync).toHaveBeenCalledTimes(1); expect(h.bindings.updateLastSync).toHaveBeenCalledWith(calendarId);
      expect(h.bindings.refetch).toHaveBeenCalledTimes(1);
    });
    it('conserve durée fallback 60, notes vides et date minuit de l’événement all-day', async () => {
      const row = nativeEvent({ notes: undefined, allDay: true, startDate: new Date(2026, 11, 2), endDate: new Date(2026, 11, 2) });
      const h = harness({ events: [row] }); await h.run(path);
      expect(h.bindings.createEvent.mutateAsync.mock.calls[0][0]).toMatchObject({ description: '', startDate: '2026-12-02 00:00:00', endDate: '2026-12-02 00:00:00', durationMinutes: 60 });
    });
    it('ne change ni le lookup de mapping ni le saut des événements déjà importés', async () => {
      const h = harness({ events: [nativeEvent({ id: undefined }), nativeEvent({ id: 'new' })], mapping: async id => id === '' ? 'existing' : null });
      await h.run(path);
      expect(h.bindings.getNativeEventId.mock.calls).toEqual([[''], ['new']]);
      expect(h.bindings.createEvent.mutateAsync).toHaveBeenCalledTimes(1); expect(h.bindings.updateLastSync).toHaveBeenCalledTimes(1);
    });
    it.each([
      ['compte absent', { userId: 0 }], ['cercle absent', { familyId: 0 }],
      ['contexte non prêt', { isReady: false }], ['transition de cercle', { transitioning: true }],
    ])('%s : aucun appel import, mutation, stockage ou bilan de succès', async (_label, options) => {
      const h = harness(options); await h.run(path);
      for (const spy of [h.bindings.getConnectedCalendar, h.bindings.requestCalendarPermissions, h.bindings.importEventsFromNative,
        h.bindings.createEvent.mutateAsync, h.bindings.updateLastSync, h.bindings.saveConnectedCalendar, h.bindings.refetch, h.bindings.Alert.alert]) expect(spy).not.toHaveBeenCalled();
      expect(h.ui.importing).toBe(false); expect(h.ui.syncing).toBe(false);
    });
    it('échec total non masqué, aucun lastSync réussi ni connexion enregistrée', async () => {
      const h = harness({ create: async () => { throw new Error('Import refusé'); } }); await h.run(path);
      expect(h.bindings.createEvent.mutateAsync).toHaveBeenCalledTimes(1);
      expect(h.bindings.updateLastSync).not.toHaveBeenCalled(); expect(h.bindings.saveConnectedCalendar).not.toHaveBeenCalled();
      expect(h.ui.connected.lastSync).toBe(oldLastSync);
      if (path === 'auto') expect(h.bindings.Alert.alert).not.toHaveBeenCalled();
      else expect(h.bindings.Alert.alert.mock.calls).toEqual([[translate('fr', 'common.error'), translate('fr', 'calendar.importFailedMessage', { count: 0, failedCount: 1 })]]);
      expect(h.ui.importing).toBe(false); expect(h.ui.syncing).toBe(false);
    });
    it('échec partiel compté, poursuit les autres événements sans avancer lastSync', async () => {
      const h = harness({ events: [nativeEvent({ title: 'fails' }), nativeEvent({ title: 'succeeds' })],
        create: async payload => { if (payload.title === 'fails') throw new Error('Import refusé'); return { eventId: 81 }; } });
      await h.run(path);
      expect(h.bindings.createEvent.mutateAsync).toHaveBeenCalledTimes(2); expect(h.bindings.refetch).toHaveBeenCalledTimes(1);
      expect(h.bindings.updateLastSync).not.toHaveBeenCalled(); expect(h.bindings.saveConnectedCalendar).not.toHaveBeenCalled();
      if (path === 'auto') expect(h.bindings.Alert.alert).not.toHaveBeenCalled();
      else expect(h.bindings.Alert.alert.mock.calls).toEqual([[translate('fr', 'common.error'), translate('fr', 'calendar.importPartialMessage', { count: 1, failedCount: 1 })]]);
    });
    it('exception de lecture ne produit aucun succès ni lastSync', async () => {
      const h = harness({ import: async () => { throw new Error('Lecture indisponible'); } }); await h.run(path);
      expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled(); expect(h.bindings.updateLastSync).not.toHaveBeenCalled();
      expect(h.bindings.refetch).not.toHaveBeenCalled();
      if (path === 'auto') expect(h.bindings.Alert.alert).not.toHaveBeenCalled();
      else expect(h.bindings.Alert.alert.mock.calls[0][0]).not.toBe('✓');
      expect(h.ui.importing).toBe(false); expect(h.ui.syncing).toBe(false);
    });
    it.each(['account', 'circle', 'transition', 'notReady', 'unmount'])('contexte %s changé pendant la lecture : aucune écriture', async mode => {
      const gate = deferred(), h = harness({ import: () => gate.promise });
      const result = h.run(path); await flush(); h.change(mode); gate.resolve([nativeEvent()]); await result; await flush();
      expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled(); expect(h.bindings.updateLastSync).not.toHaveBeenCalled();
      expect(h.bindings.saveConnectedCalendar).not.toHaveBeenCalled(); expect(h.bindings.refetch).not.toHaveBeenCalled();
      expect(h.bindings.setConnectedNativeCalendar).not.toHaveBeenCalled(); expect(h.bindings.Alert.alert).not.toHaveBeenCalled();
    });
    it('changement de cercle pendant lookup mapping : vérifie le contexte juste avant mutateAsync', async () => {
      const gate = deferred(), h = harness({ mapping: () => gate.promise });
      const result = h.run(path); await flush(); h.change('circle'); gate.resolve(null); await result; await flush();
      expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled(); expect(h.bindings.updateLastSync).not.toHaveBeenCalled();
    });
    it.each(['account', 'circle'])('contexte capturé : après mutation en vol puis changement %s, stoppe le lot et le faux succès', async mode => {
      const gate = deferred(), h = harness({ events: [nativeEvent(), nativeEvent({ id: 'second' })], create: () => gate.promise });
      const result = h.run(path); await flush();
      const payload = h.bindings.createEvent.mutateAsync.mock.calls[0][0];
      expect(payload).toMatchObject({ participantUserIds: [A], expectedUserId: A, familyId: F });
      h.change(mode); gate.resolve({ eventId: 80 }); await result; await flush();
      expect(payload).toMatchObject({ participantUserIds: [A], expectedUserId: A, familyId: F });
      expect(h.bindings.createEvent.mutateAsync).toHaveBeenCalledTimes(1); expect(h.bindings.updateLastSync).not.toHaveBeenCalled();
      expect(h.bindings.saveConnectedCalendar).not.toHaveBeenCalled(); expect(h.bindings.refetch).not.toHaveBeenCalled();
      expect(h.bindings.Alert.alert).not.toHaveBeenCalled(); expect(h.bindings.setConnectedNativeCalendar).not.toHaveBeenCalled();
    });
    it('ancien callback conservé ne prend pas le compte/cercle du nouveau rendu', async () => {
      const h = harness(), oldHandler = h.handler(path); h.change('account');
      if (path === 'auto') { oldHandler(); await flush(); } else await oldHandler(calendarId);
      expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled();
      await h.run(path);
      expect(h.bindings.createEvent.mutateAsync.mock.calls[0][0]).toMatchObject({ participantUserIds: [B], expectedUserId: B, familyId: F });
    });
  });
}

describe('Focus auto-sync et bilan traduit natif', () => {
  it('cleanup focus annule la lecture en vol et dépend du token du rendu, pas d’un useCallback vide', async () => {
    const gate = deferred(), h = harness({ import: () => gate.promise });
    const cleanup = h.focus()(); await flush();
    expect(h.ui.dependencies).toContain(h.origin); expect(h.ui.dependencies).toContain(h.bindings.createEvent.mutateAsync);
    cleanup(); gate.resolve([nativeEvent()]); await flush();
    expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled(); expect(h.bindings.updateLastSync).not.toHaveBeenCalled();
    expect(h.bindings.refetch).not.toHaveBeenCalled();
  });
  it.each(['account', 'circle'])('nouveau focus après changement %s utilise explicitement le nouveau contexte', async mode => {
    const gate = deferred(), h = harness({ connected: () => gate.promise });
    const cleanup = h.focus()(); await flush(); h.change(mode); cleanup();
    gate.resolve({ calendarId, lastSync: oldLastSync }); await flush();
    expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled();
    await h.run('auto');
    expect(h.bindings.createEvent.mutateAsync.mock.calls[0][0]).toMatchObject({ participantUserIds: [mode === 'account' ? B : A],
      expectedUserId: mode === 'account' ? B : A, familyId: mode === 'circle' ? OTHER_F : F });
  });
  it('sync récente conserve le comportement existant sans import ni nouveau lastSync', async () => {
    const h = harness({ connected: async () => ({ calendarId, lastSync: new Date().toISOString() }) }); await h.run('auto');
    expect(h.bindings.requestCalendarPermissions).not.toHaveBeenCalled(); expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled();
    expect(h.bindings.updateLastSync).not.toHaveBeenCalled();
  });
  it('auto silencieux conserve le dernier succès après erreur et peut retenter au focus suivant', async () => {
    const h = harness(); h.bindings.createEvent.mutateAsync.mockRejectedValueOnce(new Error('Refus'));
    const cleanup = await h.run('auto'); cleanup(); expect(h.bindings.updateLastSync).not.toHaveBeenCalled();
    expect(h.ui.connected.lastSync).toBe(oldLastSync); await h.run('auto');
    expect(h.bindings.createEvent.mutateAsync).toHaveBeenCalledTimes(2); expect(h.bindings.updateLastSync).toHaveBeenCalledTimes(1);
    expect(h.bindings.Alert.alert).not.toHaveBeenCalled();
  });
  it.each(['auto', 'sync'])('%s : permission refusée empêche toute écriture et lastSync', async path => {
    const h = harness({ permission: async () => false }); await h.run(path);
    expect(h.bindings.importEventsFromNative).not.toHaveBeenCalled(); expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled();
    expect(h.bindings.updateLastSync).not.toHaveBeenCalled(); expect(h.ui.syncing).toBe(false);
  });
  it('sync manuelle sans calendrier connecté ne fait aucun appel', async () => {
    const h = harness(); h.bindings.connectedNativeCalendar = null; await h.run('sync');
    expect(h.bindings.requestCalendarPermissions).not.toHaveBeenCalled(); expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled();
  });
  it('sync manuelle réellement à jour (tous déjà mappés) garde succès et lastSync', async () => {
    const h = harness({ mapping: async () => 'existing' }); await h.run('sync');
    expect(h.bindings.createEvent.mutateAsync).not.toHaveBeenCalled(); expect(h.bindings.updateLastSync).toHaveBeenCalledTimes(1);
    expect(h.bindings.Alert.alert.mock.calls).toEqual([['✓', 'Calendrier à jour.']]);
  });
  it.each(['fr', 'en', 'de', 'es', 'it'])('bilan natif partiel et échec traduit en %s sans prétendre être ICS', async locale => {
    for (const path of ['import', 'sync']) {
      for (const partial of [false, true]) {
        const h = harness({ locale, events: [nativeEvent({ title: 'fails' }), ...(partial ? [nativeEvent({ title: 'succeeds' })] : [])],
          create: async payload => { if (payload.title === 'fails') throw new Error('Refus'); return { eventId: 81 }; } });
        await h.run(path); const [title, message] = h.bindings.Alert.alert.mock.calls[0];
        expect(title).toBe(translate(locale, 'common.error')); expect(message).toBe(translate(locale,
          partial ? 'calendar.importPartialMessage' : 'calendar.importFailedMessage', { count: partial ? 1 : 0, failedCount: 1 }));
        expect(title + message).not.toMatch(/ICS|\{\{|calendar\./); expect(h.bindings.updateLastSync).not.toHaveBeenCalled();
      }
    }
  });
});

describe('Sélection manuelle [B] — pas de fallback global auteur', () => {
  it('handler manuel réel conserve exactement [B] même après import natif [A]', async () => {
    const h = harness(); await h.run('import');
    const members = [{ id: A, name: 'A', status: 'active' }, { id: B, name: 'B', status: 'active' }];
    let list = [];
    const mutate = vi.fn();
    const manualBindings = { ...h.bindings, ...participants, createOpening: { current: { origin: h.origin } }, createParticipantIds: [B],
      createManualEvent: { isPending: false, mutate }, participantMembersReady: true, participantMembers: members,
      formData: { title: 'Manuel pour B', description: '', category: 'other', recurrence: 'none', reminder: '25', isPrivate: false },
      eventDate: new Date(2026, 11, 2), startTimeDate: new Date(2026, 11, 2, 18, 37), endTimeDate: new Date(2026, 11, 2, 19, 22),
      memberById: new Map(members.map(member => [member.id, member])), calendarUtils: { events: { list: {
        setData: (_input, updater) => { list = updater(list); },
      } } }, eventActionOrigins: new WeakMap(), setCreateModalOpen: vi.fn(), resetForm: vi.fn(), revalidateEvents: vi.fn(),
    };
    await compile('handleCreateEvent', manualBindings)();
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0]).toMatchObject({ participantUserIds: [B], expectedUserId: A, familyId: F });
    expect(list[0].participants.map(member => member.userId)).toEqual([B]);
    expect(h.bindings.createEvent.mutateAsync.mock.calls[0][0].participantUserIds).toEqual([A]);
  });
});
