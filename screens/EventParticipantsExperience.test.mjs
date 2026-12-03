import { readFileSync } from 'node:fs';
import { describe, expect, it, vi, afterEach } from 'vitest';
import ts from 'typescript';
import { format } from 'date-fns';
import { QueryClient, MutationCache } from '@tanstack/react-query';
import * as participants from '../lib/eventParticipants.js';
import * as reconciliation from '../lib/requestCalendarReconciliation.js';
import { prepareCalendarEvents, buildCalendarDayIndex, buildCalendarAgenda } from '../lib/calendarViewModel.js';
import { getMemberTaskSummary } from '../lib/dashboardTaskSummary.js';

// Real TSX expressions/callbacks, React element inspection and memory QueryClient.
// No RN runtime, API, DB, network, notification delivery or device is simulated as proof.
const paths = { Q: '../components/QuickCreateModal.tsx', C: './CalendarScreen.tsx', P: '../components/EventParticipants.tsx', D: './DashboardScreen.tsx', M: '../components/MemberSummaryModal.tsx', A: '../components/MemberAvatar.tsx' };
const source = Object.fromEntries(Object.entries(paths).map(([key, path]) => [key, ts.createSourceFile(path, readFileSync(new URL(path, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)]));
function collect(root, predicate) { const found = []; function visit(node) { if (predicate(node)) found.push(node); ts.forEachChild(node, visit); } visit(root); return found; }
const text = (key, node) => node.getText(source[key]);
function expression(key, name) {
  const node = collect(source[key], node => ts.isVariableDeclaration(node) && text(key, node.name) === name)[0];
  if (node?.initializer) return node.initializer;
  const fn = collect(source[key], node => ts.isFunctionDeclaration(node) && node.name?.text === name)[0];
  if (!fn) throw new Error(`Missing real expression ${key}/${name}`);
  return text(key, fn).replace(/^export /, '');
}
function evaluate(key, expression, bindings) {
  const code = ts.transpileModule(`const extracted = (${typeof expression === 'string' ? expression : text(key, expression)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None, jsx: ts.JsxEmit.React } }).outputText;
  return Function(...Object.keys(bindings), `${code}\nreturn extracted;`)(...Object.values(bindings));
}
const compile = (key, name, bindings) => evaluate(key, expression(key, name), bindings);
function effect(key, pattern) {
  const node = collect(source[key], node => ts.isCallExpression(node) && text(key, node.expression) === 'useEffect').find(node => pattern.test(text(key, node.arguments[0])));
  expect(node, `real effect ${key}/${pattern}`).toBeDefined(); return node;
}
const A = 101, B = 202, C = 303, F = 11;
const members = [
  { id: A, name: 'Alexandre', status: 'active', avatarType: 'upload', avatarUrl: 'https://invalid.test/avatar-a', userColor: '#123456' },
  { id: B, name: 'Jack', status: 'active', avatarType: 'emoji', avatarValue: 'J', userColor: '#654321' },
  { id: C, name: 'C', status: 'inactive' },
];
const event = extra => ({ id: 80, userId: A, familyId: F, title: 'Event', startDate: '2026-12-01 18:37:00', endDate: '2026-12-01 19:37:00', startTime: '2026-12-01 18:37:00', endTime: '2026-12-01 19:37:00', durationMinutes: 60, reminderMinutes: 25, isPrivate: 0, isUtc: 1, participantUserIds: [B], participants: [{ id: 9, userId: B, name: 'Jack', status: 'accepted', avatarType: 'emoji', avatarValue: 'J' }], ...extra });
const dateBindings = { format, eventDate: new Date(2026, 11, 1), eventEndDate: new Date(2026, 11, 1), startTime: new Date(2026, 11, 1, 18, 37), endTime: new Date(2026, 11, 1, 19, 37), isAllDay: false, isMultiDay: false, eventCategory: 'other', eventRecurrence: 'none', eventRecurrenceEndDate: null, eventReminder: '25', eventPrivate: false };
const t = (key, values = {}) => `${key}${Object.keys(values).length ? ':' + JSON.stringify(values) : ''}`;
function quick() {
  const guard = reconciliation.createRequestCalendarScopeGuard(), origin = guard.update(reconciliation.requestCalendarScope(A, F));
  const ui = { ids: [], title: 'Fixture', description: '', private: false, closed: 0, alerts: [] };
  const bindings = { ...participants, ...reconciliation, ...dateBindings, t, requestGuard: guard, requestScopeToken: origin,
    eventOpening: { current: null }, eventWasOpen: { current: false }, eventOpeningSequence: { current: 0 }, eventActionOrigins: new WeakMap(),
    visible: true, type: 'event', title: ui.title, description: ui.description, isPending: false,
    eventMembersReady: true, eventMembers: members, setEventParticipantIds: ids => { ui.ids = ids; }, setEventPrivate: value => { ui.private = value; },
    setTitle: value => { ui.title = value; }, setDescription: value => { ui.description = value; },
    onClose: vi.fn(() => { ui.closed++; }), Alert: { alert: vi.fn((...args) => ui.alerts.push(args)) },
    trpc: { events: { create: { useMutation: options => options } } }, utils: {},
    handleClose: vi.fn(() => { ui.closed++; bindings.eventOpening.current = null; }), reconcileRequestCalendar: vi.fn(async () => {}),
  };
  const callbacks = compile('Q', 'createEvent', bindings);
  const mutate = vi.fn(); bindings.createEvent = { isPending: false, mutate };
  const runEffect = (extra = {}) => evaluate('Q', effect('Q', /const open = visible && type === 'event'/).arguments[0], { ...bindings, ...extra })();
  const submit = (extra = {}) => compile('Q', 'handleSubmit', { ...bindings, eventParticipantIds: ui.ids, eventPrivate: ui.private, ...extra })();
  return { guard, origin, bindings, ui, runEffect, submit, callbacks, mutate };
}
function calendar(row = event()) {
  const guard = reconciliation.createRequestCalendarScopeGuard(), origin = guard.update(reconciliation.requestCalendarScope(A, F));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }), key = ['events.list'];
  queryClient.setQueryData(key, [row]);
  const list = { getData: () => queryClient.getQueryData(key), setData: (_input, updater) => queryClient.setQueryData(key, updater), queryOptions: () => ({ queryKey: key }) };
  const ui = { ids: null, edit: false, selected: null, alerts: [], form: null }, frames = [], mutations = [];
  const bindings = { ...participants, ...reconciliation, t, format, scopeGuard: guard, scopeToken: origin, eventOpening: { current: null },
    eventOpeningSequence: { current: 0 }, eventActionOrigins: new WeakMap(), editCleanupTimer: { current: null }, participantDraft: { current: { opening: null, ids: null, dirty: false } },
    eventActionable: true, selectedEvent: row, eventsAuthoritative: true, eventsQuery: { data: [row] }, isRestoring: false,
    calendarUtils: { events: { list } }, eventQueryClient: queryClient, activeFamily: { id: F }, user: { id: A }, memberById: new Map(members.map(member => [member.id, member])),
    participantMembersReady: true, participantMembers: members, editParticipantMembers: members, defaultReminderStr: '15',
    eventDate: new Date(2026, 11, 1), startTimeDate: new Date(2026, 11, 1, 18, 37), endTimeDate: new Date(2026, 11, 1, 19, 37),
    formData: { title: 'Edited', description: 'unchanged', category: 'other', recurrence: 'none', reminder: '25', isPrivate: false },
    setParticipantIds: ids => { ui.ids = ids; }, setSelectedEvent: row => { ui.selected = row; }, setEditModalOpen: open => { ui.edit = open; },
    requestAnimationFrame: frame => { frames.push(frame); }, clearTimeout: vi.fn(), setTimeout: vi.fn(),
    setEventDate: vi.fn(), setStartTimeDate: vi.fn(), setEndTimeDate: vi.fn(), setFormData: form => { ui.form = form; },
    parseLocalDate: value => new Date(String(value).replace(' ', 'T')), resetForm: vi.fn(),
    revalidateEvents: vi.fn(async () => {}), Alert: { alert: vi.fn((...args) => ui.alerts.push(args)) }, console: { error: vi.fn() },
    updateEvent: { isPending: false, mutate: (input, options) => mutations.push({ input, options }) }, deleteEvent: { isPending: false },
    trpc: { events: { update: { useMutation: options => options }, create: { useMutation: options => options } } },
  };
  bindings.closeEditModal = compile('C', 'closeEditModal', bindings);
  const open = row => compile('C', 'openEditModal', bindings)(row);
  const change = ids => compile('C', 'handleParticipantChange', bindings)(ids);
  const save = (extra = {}) => compile('C', 'handleUpdateEvent', { ...bindings, ...extra })();
  const hydrate = () => evaluate('C', effect('C', /draft\.ids !== null/).arguments[0], bindings)();
  return { guard, origin, bindings, ui, frames, mutations, queryClient, key, list, open, change, save, hydrate };
}
const initialTZ = process.env.TZ;
afterEach(() => { vi.useRealTimers(); if (initialTZ === undefined) delete process.env.TZ; else process.env.TZ = initialTZ; });

describe('Event Participants — real opening, submit, private and late callbacks', () => {
  it('self prechecked once at opening; removal, only B, refetch and re-render do not re-add A', () => {
    const h = quick(); h.runEffect(); expect(h.ui.ids).toEqual([A]);
    h.ui.ids = participants.toggleParticipant(h.ui.ids, B); h.ui.ids = participants.toggleParticipant(h.ui.ids, A);
    h.runEffect(); h.runEffect(); expect(h.ui.ids).toEqual([B]); h.submit();
    expect(h.mutate).toHaveBeenCalledTimes(1);
    const payload = h.mutate.mock.calls[0][0]; expect(payload).toEqual({ title: 'Fixture', description: undefined,
      startDate: '2026-12-01 18:37:00', endDate: '2026-12-01 19:37:00', durationMinutes: 60, category: 'other', recurrence: 'none', recurrenceEndDate: undefined,
      reminderMinutes: 25, isPrivate: 0, participantUserIds: [B], familyId: F, expectedUserId: A });
    expect(payload).not.toHaveProperty('userId'); expect(h.callbacks.onMutate(payload)).toBe(h.bindings.eventOpening.current);
    expect(() => h.callbacks.onMutate({ ...payload })).toThrow();
  });
  it('temporary empty accepted by state but save blocked; foreign/inactive IDs and loading blocked', () => {
    const h = quick(); h.runEffect();
    for (const ids of [[], [C], [999], [0], [1.5]]) { h.ui.ids = ids; h.submit(); }
    h.ui.ids = [B]; h.submit({ eventMembersReady: false });
    expect(h.mutate).not.toHaveBeenCalled(); expect(h.ui.alerts).toHaveLength(6);
  });
  it('close/type reset then same scope reopening prechecks self, no member-refetch dependency', () => {
    const h = quick(); h.runEffect(); h.ui.ids = [B]; h.runEffect({ visible: false }); expect(h.ui.ids).toEqual([]);
    h.runEffect(); expect(h.ui.ids).toEqual([A]); h.ui.ids = [B]; h.runEffect({ type: 'task' }); expect(h.ui.ids).toEqual([]);
    h.runEffect(); expect(h.ui.ids).toEqual([A]);
    expect(text('Q', effect('Q', /const open = visible && type === 'event'/).arguments[1])).toBe('[visible, type, requestScopeToken]');
  });
  it.each(['account', 'circle', 'unmount'])('%s change: old submit and mutation origin cannot write or touch new UI', async mode => {
    const h = quick(); h.runEffect(); h.ui.ids = [B]; h.submit(); const payload = h.mutate.mock.calls[0][0], context = h.callbacks.onMutate(payload);
    if (mode === 'unmount') h.guard.update(null); else h.guard.update(reconciliation.requestCalendarScope(mode === 'account' ? B : A, mode === 'circle' ? 22 : F));
    h.submit(); expect(h.mutate).toHaveBeenCalledTimes(1); expect(() => h.callbacks.onMutate(payload)).toThrow();
    await h.callbacks.onSuccess({}, payload, context); await h.callbacks.onError(new Error('late'), payload, context);
    expect(h.bindings.reconcileRequestCalendar).not.toHaveBeenCalled(); expect(h.ui.closed).toBe(0); expect(h.ui.alerts).toEqual([]);
    if (mode !== 'unmount') { h.runEffect(); expect(h.ui.ids).toEqual([]); expect(h.ui.closed).toBe(1); }
  });
  it('new opening same circle: old success refreshes but does not close or reset its draft', async () => {
    const h = quick(); h.runEffect(); h.submit(); const input = h.mutate.mock.calls[0][0], context = h.callbacks.onMutate(input);
    h.runEffect({ visible: false }); h.runEffect(); h.ui.ids = [B];
    await h.callbacks.onSuccess({}, input, context); await h.callbacks.onError(new Error('late'), input, context);
    expect(h.ui.ids).toEqual([B]); expect(h.ui.closed).toBe(0); expect(h.ui.alerts).toEqual([]);
    expect(h.bindings.reconcileRequestCalendar).toHaveBeenCalledWith(h.bindings.utils, h.origin, expect.any(Function), { eventsOnly: true });
  });
  it('private toggling picks only self, remains removable, never adds self at submit', () => {
    const h = quick(); h.runEffect(); h.ui.ids = [B]; compile('Q', 'handleEventPrivateChange', h.bindings)(true);
    expect(h.ui.ids).toEqual([A]); expect(h.ui.private).toBe(true); h.submit(); expect(h.mutate.mock.calls[0][0].participantUserIds).toEqual([A]);
    h.mutate.mockClear(); h.ui.ids = [B]; h.submit(); h.ui.ids = []; h.submit(); expect(h.mutate).not.toHaveBeenCalled();
    compile('Q', 'handleEventPrivateChange', h.bindings)(false); expect(h.ui.ids).toEqual([]);
  });
  it('mutation queued in real TanStack cache cannot reach mutationFn after scope changes', async () => {
    const h = quick(); h.runEffect(); h.submit(); const payload = h.mutate.mock.calls[0][0];
    let release, reached; const gate = new Promise(resolve => { release = resolve; }), ready = new Promise(resolve => { reached = resolve; });
    const client = new QueryClient({ mutationCache: new MutationCache({ onMutate: async () => { reached(); await gate; } }) });
    const mutationFn = vi.fn(async () => ({})), mutation = client.getMutationCache().build(client, { ...h.callbacks, mutationFn, retry: false });
    const result = mutation.execute(payload).catch(error => error); await ready; h.guard.update(null); release();
    expect(await result).toBeInstanceOf(Error); expect(mutationFn).not.toHaveBeenCalled(); client.clear();
  });
});

describe('Calendar edit — actual participants, omission, read-only and rollback', () => {
  it('opens from current cache not author or stale participant snapshot; never prechecks A', () => {
    const h = calendar(); h.open(event({ participantUserIds: [A], participants: [{ userId: A, status: 'invited' }] }));
    expect(h.ui.ids).toEqual([B]); expect(h.bindings.participantDraft.current.dirty).toBe(false);
    h.change([]); expect(h.ui.ids).toEqual([]); h.hydrate(); expect(h.ui.ids).toEqual([]);
  });
  it('replace exact only B, preserve author/source/UTC/reminder; rollback restores full profiles', async () => {
    process.env.TZ = 'Europe/Zurich'; const row = event({ participantUserIds: [A, B], participants: [{ userId: A, name: 'A', status: 'invited', avatarType: 'upload', avatarUrl: 'a' }, ...event().participants] });
    const h = calendar(row); h.open(row); h.change([B]); const before = h.list.getData()[0]; await h.save();
    const m = h.mutations[0]; expect(m.input).toEqual({ eventId: 80, title: 'Edited', description: 'unchanged', startDate: '2026-12-01 17:37:00', endDate: '2026-12-01 18:37:00', durationMinutes: 60, category: 'other', recurrence: 'none', reminderMinutes: 25, isPrivate: 0, isUtc: 1, familyId: F, expectedUserId: A, participantUserIds: [B] });
    expect(m.input).not.toHaveProperty('userId'); expect(h.list.getData()[0].userId).toBe(A); expect(h.list.getData()[0].participants.map(p => p.userId)).toEqual([B]);
    const callback = compile('C', 'updateEvent', h.bindings); expect(callback.onMutate(m.input).origin).toBe(h.origin); expect(() => callback.onMutate({ ...m.input })).toThrow();
    await m.options.onError(new Error('Network')); expect(h.list.getData()).toEqual([before]); expect(h.list.getData()[0].participants[0].avatarType).toBe('upload');
  });
  it('dirty empty/inactive draft blocks mutation and optimistic change', async () => {
    const h = calendar(); h.open(event()); const before = h.list.getData();
    h.change([]); await h.save(); h.change([C]); await h.save(); expect(h.mutations).toEqual([]); expect(h.list.getData()).toBe(before);
  });
  it('persisted known empty manual selection also blocks save without inventing the creator', async () => {
    const row = event({ participants: [], participantUserIds: [] }), h = calendar(row); h.open(row);
    expect(h.ui.ids).toEqual([]); await h.save(); expect(h.mutations).toEqual([]); expect(h.ui.alerts).toHaveLength(1);
  });
  it('private edit validates author-only selection without changing immutable author', async () => {
    const row = event({ isPrivate: 1, participants: [{ userId: A, name: 'A', status: 'accepted' }], participantUserIds: [A] }), h = calendar(row);
    h.open(row); expect(h.ui.ids).toEqual([A]); h.change([B]); await h.save({ formData: { ...h.bindings.formData, isPrivate: true } }); expect(h.mutations).toEqual([]);
    h.change([A]); await h.save({ formData: { ...h.bindings.formData, isPrivate: true } });
    expect(h.mutations[0].input.participantUserIds).toEqual([A]); expect(h.list.getData()[0].userId).toBe(A);
  });
  it('readonly import/request callback itself cannot edit the participant draft', () => {
    for (const extra of [{ relatedRequestId: 9 }, { icalUid: 'uid' }, { syncedCalendarId: 4 }]) {
      const row = event(extra), h = calendar(row); h.open(row); h.change([A]);
      expect(h.ui.ids).toEqual([B]); expect(h.bindings.participantDraft.current.dirty).toBe(false);
    }
  });
  it.each([{}, { relatedRequestId: 9 }, { icalUid: 'uid' }, { syncedCalendarId: 4 }, { calendarSubscriptionId: 5 }])('untouched %j omits participants; read-only dirty attempt also omitted', async extra => {
    const row = event(extra), h = calendar(row); h.open(row);
    if (Object.keys(extra).length) h.change([A]); await h.save();
    expect(h.mutations).toHaveLength(1); expect(h.mutations[0].input).not.toHaveProperty('participantUserIds');
    expect(h.list.getData()[0].participants).toEqual(row.participants); expect(h.list.getData()[0].userId).toBe(A);
    if (participants.eventParticipantsReadOnly(row) && !row.relatedRequestId) expect(h.mutations[0].input).not.toHaveProperty('recurrence');
  });
  it('unknown legacy cannot invent author; later projection fills only unknown/untouched once', async () => {
    const row = event({ participants: undefined, participantUserIds: undefined }), h = calendar(row); h.open(row); expect(h.ui.ids).toBeNull();
    await h.save(); expect(h.mutations[0].input).not.toHaveProperty('participantUserIds');
    h.open(row); h.bindings.selectedEvent = event(); h.hydrate(); expect(h.ui.ids).toEqual([B]);
    h.change([]); h.bindings.selectedEvent = event({ participantUserIds: [A], participants: [{ userId: A, status: 'invited' }] }); h.hydrate(); expect(h.ui.ids).toEqual([]);
  });
  it('fresh structurally-shared revision does not rollback participants, nor late callbacks after scope', async () => {
    const h = calendar(); h.open(event()); h.change([A]); await h.save(); const m = h.mutations[0], optimistic = h.list.getData();
    h.queryClient.setQueryData(h.key, structuredClone(optimistic)); await m.options.onError(new Error('Late'));
    expect(h.list.getData()).toBe(optimistic); expect(h.list.getData()[0].participantUserIds).toEqual([A]);
    h.guard.update(null); const before = h.list.getData(); h.bindings.revalidateEvents.mockClear(); await m.options.onSuccess(); await m.options.onError(new Error('Old'));
    expect(h.list.getData()).toBe(before); expect(h.bindings.revalidateEvents).not.toHaveBeenCalled();
  });
  it('late initialization frame cannot reset participant edits, close/reopening ignores old frame', () => {
    const h = calendar(); h.open(event()); h.change([]); h.frames[0](); expect(h.ui.ids).toEqual([]);
    h.open(event()); expect(h.ui.ids).toEqual([B]); h.guard.update(null); h.change([A]); expect(h.ui.ids).toEqual([B]);
  });
  it('old manual creation path has explicit self default and exact selected payload parity', async () => {
    const h = calendar(); h.bindings.createOpening = { current: null }; h.bindings.createModalOpen = true;
    let ids = []; h.bindings.setCreateParticipantIds = value => { ids = value; }; h.bindings.setCreateModalOpen = vi.fn();
    evaluate('C', effect('C', /createModalOpen && !createOpening.current/).arguments[0], h.bindings)(); expect(ids).toEqual([A]);
    const mutate = vi.fn(); await compile('C', 'handleCreateEvent', { ...h.bindings, createManualEvent: { isPending: false, mutate }, createParticipantIds: [B] })();
    expect(mutate).toHaveBeenCalledTimes(1); const payload = mutate.mock.calls[0][0]; expect(payload.participantUserIds).toEqual([B]); expect(payload.familyId).toBe(F); expect(payload.expectedUserId).toBe(A);
    expect(h.list.getData().at(-1).participants.map(p => p.userId)).toEqual([B]);
    const callbacks = compile('C', 'createManualEvent', h.bindings); expect(callbacks.onMutate(payload)).toBe(h.bindings.createOpening.current);
    h.guard.update(null); expect(() => callbacks.onMutate(payload)).toThrow();
  });
});

// Minimal React element factory, not a mock rewrite of the actual component functions.
const React = { createElement: (type, props, ...children) => ({ type, props: { ...props, children } }) };
const renderBindings = { ...participants, React, View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity', Image: 'Image', MemberAvatar: 'MemberAvatar', useTranslation: () => ({ t }), styles: new Proxy({}, { get: (_target, key) => key }) };
function elements(root, type) { const result = []; function visit(value) { if (Array.isArray(value)) return value.forEach(visit); if (!value || typeof value !== 'object') return; if (value.type === type) result.push(value); visit(value.props?.children); } visit(root); return result; }

describe('Controlled picker/rows/avatars — real rendered handlers and metadata', () => {
  it('picker controlled, deduplicates active profiles, click can remove self and leave empty', () => {
    const render = compile('P', 'EventParticipantPicker', renderBindings), onChange = vi.fn();
    const root = render({ members: [...members, members[0]], selectedIds: [A], onChange });
    const choices = elements(root, 'TouchableOpacity'); expect(choices).toHaveLength(2); expect(choices[0].props.accessibilityState.checked).toBe(true);
    choices[0].props.onPress(); expect(onChange).toHaveBeenCalledWith([]); choices[1].props.onPress(); expect(onChange).toHaveBeenLastCalledWith([A, B]);
    expect(elements(root, 'MemberAvatar').map(node => node.props.member.avatarType)).toEqual(['upload', 'emoji']);
    const onlySelf = render({ members, selectedIds: [A], onChange, isPrivate: true, authorId: A }); expect(elements(onlySelf, 'TouchableOpacity')).toHaveLength(1);
    const unavailable = render({ members, selectedIds: [], onChange, unavailable: true }); expect(elements(unavailable, 'TouchableOpacity').every(node => node.props.disabled)).toBe(true);
  });
  it('row shows actual profiles for imports too, overflow names accessible and unknown never author', () => {
    const render = compile('P', 'EventParticipantRow', renderBindings), memberById = new Map(members.map(member => [member.id, member]));
    const profiles = [...event().participants, { userId: A, name: 'A', status: 'invited', avatarType: 'upload', avatarUrl: 'photo', userColor: '#abc' }, { userId: 404, name: 'D', status: 'accepted' }];
    const root = render({ event: event({ icalUid: 'uid', participants: profiles }), memberById, max: 2 });
    expect(elements(root, 'MemberAvatar')).toHaveLength(2); expect(elements(root, 'MemberAvatar')[1].props.member).toMatchObject({ avatarType: 'upload', avatarUrl: 'photo', userColor: '#abc' });
    expect(root.props.accessibilityLabel).toContain('Jack, A, D'); expect(elements(root, 'Text').some(node => node.props.children.join('') === '+1')).toBe(true);
    expect(elements(render({ event: event({ participants: profiles }), memberById, showNames: true }), 'MemberAvatar')).toHaveLength(3);
    expect(render({ event: event({ participants: undefined, participantUserIds: undefined }), memberById })).toBeNull();
    const privateRoot = render({ event: event({ isPrivate: 1, participants: profiles }), memberById }); expect(elements(privateRoot, 'MemberAvatar').map(node => node.props.member.userId)).toEqual([A]);
  });
  it('MemberAvatar actual branches preserve upload/emoji/icon/initials fallback', () => {
    const avatar = compile('A', 'MemberAvatar', renderBindings);
    const uploaded = avatar({ member: members[0], size: 26 }); expect(uploaded.type).toBe('Image'); expect(uploaded.props.source.uri).toBe(members[0].avatarUrl);
    const emoji = avatar({ member: members[1], size: 18 }); expect(JSON.stringify(emoji)).toContain('J');
    const icon = avatar({ member: { name: 'Name', avatarType: 'icon', avatarValue: 'I' } }); expect(JSON.stringify(icon)).toContain('I');
    const urlOnly = avatar({ member: { name: 'Name', avatarUrl: 'photo' } }); expect(urlOnly.type).toBe('View'); expect(JSON.stringify(urlOnly)).toContain('N');
    expect(avatar({ member: null })).toBeNull();
  });
  it('provenance only from validated requestOrigin, approved only for status approved', () => {
    const render = compile('P', 'EventRequestOrigin', renderBindings); expect(render({ event: event({ relatedRequestId: 10 }) })).toBeNull();
    for (const status of ['pending', 'approved', 'rejected']) {
      const root = render({ event: event({ requestOrigin: { requestId: 10, requesterUserId: B, requesterName: 'Jack', status } }) });
      expect(JSON.stringify(root)).toContain(status === 'approved' ? 'eventParticipants.requestApproved' : 'eventParticipants.requestOrigin');
      if (status !== 'approved') expect(JSON.stringify(root)).not.toContain('requestApproved');
    }
    expect(render({ event: event({ requestOrigin: { requestId: 10, requesterUserId: B, status: 'unknown' } }) })).toBeNull();
  });
  it('all five Calendar card surfaces + detail use the shared row and no internal profile queries', () => {
    const rows = collect(source.C, node => ts.isJsxSelfClosingElement(node) && text('C', node.tagName) === 'EventParticipantRow'); expect(rows).toHaveLength(6);
    const origins = collect(source.C, node => ts.isJsxSelfClosingElement(node) && text('C', node.tagName) === 'EventRequestOrigin'); expect(origins).toHaveLength(6);
    expect(text('P', source.P)).not.toMatch(/useQuery|trpc|fetch\(/); expect(text('C', source.C)).toContain("t('eventParticipants.createdBy'");
    expect(text('C', source.C)).not.toContain('calendarSubscriptionId && (event as any).userId');
    expect(text('C', source.C)).toContain('selectedMembers.includes(event.userId)'); // author filter deliberately unchanged
  });
  it('creation and edit share the exact existing reminder dropdown/options including none', () => {
    const options = compile('Q', 'getReminderOptions', {})(key => key); expect(options.map(option => option.value)).toEqual(['0', '5', '15', '30', '60', '120', '1440', '10080']);
    for (const key of ['Q', 'C']) expect(collect(source[key], node => ts.isJsxSelfClosingElement(node) && text(key, node.tagName) === 'EventReminderField').length).toBeGreaterThan(0);
    const field = compile('Q', 'EventReminderField', { React, Dropdown: 'Dropdown', useTranslation: () => ({ t }), useMemo: fn => fn(), getReminderOptions: () => options, getStyles: () => ({}) });
    const onChange = vi.fn(), root = field({ value: '0', onChange, isDark: true }); expect(root.props.options).toBe(options); root.props.onChange('25'); expect(onChange).toHaveBeenCalledWith('25');
  });
});

describe('Personal event predicates and metadata preserved by existing date indexes', () => {
  it('normalization absence/dedup/status/private have no creator fallback', () => {
    expect(participants.getEventParticipantIds({ userId: A })).toBeNull(); expect(participants.isEventParticipant({ userId: A }, A)).toBe(false);
    expect(participants.getEventParticipantIds(event({ participants: [{ userId: B, status: 'declined' }, { userId: A }, { userId: 0, status: 'accepted' }] }))).toEqual([]);
    expect(participants.getEventParticipantIds({ participantUserIds: [B, B, 0, 1.5, '202'] })).toEqual([B]);
    expect(participants.isEventParticipant(event(), String(B))).toBe(true); expect(participants.isEventParticipant(event(), A)).toBe(false);
    expect(participants.getEventParticipantIds(event({ isPrivate: 1 }))).toEqual([]);
  });
  it('real Dashboard next and summary predicates include only participants, not visible author', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 1, 12));
    const rows = [event({ id: 1, startDate: '2026-12-01 13:00:00', isUtc: 0 }), event({ id: 2, startDate: '2026-12-01 14:00:00', isUtc: 0 }), event({ id: 3, startDate: '2026-12-01 12:30:00', participants: undefined, participantUserIds: undefined, isUtc: 0 })];
    const b = { ...participants, useMemo: fn => fn(), events: rows, user: { id: A }, parseLocalDate: value => new Date(value.replace(' ', 'T')), viewMode: 'day' };
    expect(compile('D', 'nextUpcomingEvent', b)).toBeUndefined();
    b.user = { id: B }; const next = compile('D', 'nextUpcomingEvent', b); expect(next.id).toBe(1);
    expect(compile('D', 'summaryEvents', { ...b, nextUpcomingEvent: next }).map(row => row.id)).toEqual([2]);
  });
  it('real member summary assigns event to B not creator A, Tasks/Points calculator unchanged', () => {
    const parse = compile('M', 'parseLocalDate', {}), isToday = compile('M', 'isToday', { parseLocalDate: parse });
    const summary = compile('M', 'getMemberDailySummary', { ...participants, getMemberTaskSummary, parseLocalDate: parse, isToday });
    const today = new Date(2026, 11, 1), row = event({ isUtc: 0 });
    expect(summary(A, [], [row], today).memberEvents).toEqual([]); expect(summary(B, [], [row], today).memberEvents).toEqual([row]);
    expect(summary(B, [], [event({ participants: undefined, participantUserIds: undefined })], today).memberEvents).toEqual([]);
  });
  it('existing UTC/ICS/native recurrence view models keep every participant/avatar/provenance field by reference', () => {
    const row = event({ icalUid: 'uid@invalid', calendarSubscriptionId: 9, requestOrigin: { requestId: 10, status: 'approved', requesterUserId: B }, startDate: '2026-12-01 18:37:00', endDate: '2026-12-01 19:37:00' }), before = structuredClone(row);
    const prepared = prepareCalendarEvents([row]), day = new Date(prepared[0].start); const index = buildCalendarDayIndex(prepared, [day]);
    const indexed = Object.values(index.byDay)[0][0]; expect(indexed.participants).toBe(row.participants); expect(indexed.requestOrigin).toBe(row.requestOrigin); expect(indexed.icalUid).toBe(row.icalUid);
    const agenda = buildCalendarAgenda(prepared, new Date(prepared[0].start.getTime() - 60000), [], []); expect(agenda[0].participants).toBe(row.participants);
    expect(row).toEqual(before); expect(prepared[0].start.toISOString()).toBe('2026-12-01T18:37:00.000Z');
    const native = event({ recurrence: 'daily' }); const p = prepareCalendarEvents([native]);
    const recurring = buildCalendarDayIndex(p, [new Date(p[0].start), new Date(p[0].start.getTime() + 86400000)]); expect(Object.values(recurring.byDay).every(rows => rows[0].participants === native.participants)).toBe(true);
  });
  it('all new keys exist with matching interpolation in five locales', () => {
    const locales = ['fr', 'en', 'de', 'es', 'it'].map(locale => JSON.parse(readFileSync(new URL(`../locales/${locale}.json`, import.meta.url), 'utf8')).eventParticipants);
    expect(Object.keys(locales[0])).toHaveLength(13);
    for (const locale of locales) { expect(Object.keys(locale)).toEqual(Object.keys(locales[0])); for (const [key, value] of Object.entries(locale)) { expect(value).toBeTruthy(); expect(value.match(/{{\w+}}/g)).toEqual(locales[0][key].match(/{{\w+}}/g)); } }
  });
});
