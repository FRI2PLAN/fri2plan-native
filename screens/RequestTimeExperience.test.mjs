import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ts from 'typescript';
import { format } from 'date-fns';
import * as requestDates from '../lib/requestDate.js';
import { prepareCalendarEvents } from '../lib/calendarViewModel.js';
import * as reconciliation from '../lib/requestCalendarReconciliation.js';
import * as participants from '../lib/eventParticipants.js';

// Même technique que RequestCalendarReconciliation.test.mjs : expressions/handlers
// TSX réels compilés par l’AST, bindings mémoire seulement, sans montage RN/API.
const paths = { Requests: './RequestsScreen.tsx', Calendar: './CalendarScreen.tsx', Quick: '../components/QuickCreateModal.tsx' };
const sources = Object.fromEntries(Object.entries(paths).map(([key, path]) => [key, ts.createSourceFile(path, readFileSync(new URL(path, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)]));
const text = (key, node) => node.getText(sources[key]);
function collect(root, predicate) { const found = []; function visit(node) { if (predicate(node)) found.push(node); ts.forEachChild(node, visit); } visit(root); return found; }
function evaluate(key, node, bindings) {
  const code = ts.transpileModule(`const extracted = (${text(key, node)});`, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None } }).outputText;
  return Function(...Object.keys(bindings), `${code}\nreturn extracted;`)(...Object.values(bindings));
}
function handler(key, name, bindings) {
  const declaration = collect(sources[key], node => ts.isVariableDeclaration(node) && text(key, node.name) === name)[0];
  expect(declaration?.initializer, `vrai handler ${key}/${name}`).toBeDefined();
  return evaluate(key, declaration.initializer, bindings);
}
function requestedDateExpression(argument) {
  const call = collect(sources.Requests, node => ts.isCallExpression(node) && text('Requests', node.expression) === 'formatRequestDate' && text('Requests', node.arguments[0]) === argument)[0];
  expect(call, `affichage réel de ${argument} via formatRequestDate`).toBeDefined();
  return call;
}
function picker(mode) {
  const node = collect(sources.Requests, node => ts.isJsxSelfClosingElement(node) && text('Requests', node.tagName) === 'DateTimePicker').find(node => node.attributes.properties.some(attribute => ts.isJsxAttribute(attribute) && text('Requests', attribute.name) === 'mode' && attribute.initializer?.text === mode));
  expect(node, `picker ${mode} réel`).toBeDefined();
  const change = node.attributes.properties.find(attribute => ts.isJsxAttribute(attribute) && text('Requests', attribute.name) === 'onChange');
  return change.initializer.expression;
}
const initialTimezone = process.env.TZ;
afterEach(() => { if (initialTimezone === undefined) delete process.env.TZ; else process.env.TZ = initialTimezone; });
const dates = [
  ['2026-01-15', '2026-01-15T09:37:00.000Z'], ['2026-07-15', '2026-07-15T08:37:00.000Z'],
  ['2026-03-29', '2026-03-29T08:37:00.000Z'], ['2026-10-25', '2026-10-25T09:37:00.000Z'],
];

describe('Requêtes — véritables expressions d’affichage carte et détail', () => {
  it.each([['requestedDate', 'request.requestedDate'], ['selectedRequestedDate', 'selectedRequest?.requestedDate']])('%s est bien la valeur dérivée affichée dans le JSX réel', (name, argument) => {
    const declaration = collect(sources.Requests, node => ts.isVariableDeclaration(node) && text('Requests', node.name) === name && node.initializer && text('Requests', node.initializer) === `formatRequestDate(${argument})`)[0];
    expect(declaration, `dérivation réelle ${name}`).toBeDefined();
    const rendered = collect(sources.Requests, node => ts.isJsxExpression(node) && node.expression && text('Requests', node.expression) === name);
    expect(rendered.length, `${name} utilisé comme texte JSX`).toBeGreaterThan(0);
  });
  it.each(dates)('%s : SQL UTC / ISO Z / Date donnent le même 10h37 local dans les deux vues', (_day, iso) => {
    process.env.TZ = 'Europe/Zurich';
    for (const value of [iso.slice(0, 19).replace('T', ' '), iso, new Date(iso)]) {
      const bindings = { ...requestDates, request: { requestedDate: value }, selectedRequest: { requestedDate: value } };
      const expected = format(new Date(iso), 'dd/MM/yyyy HH:mm');
      expect(evaluate('Requests', requestedDateExpression('request.requestedDate'), bindings)).toBe(expected);
      expect(evaluate('Requests', requestedDateExpression('selectedRequest?.requestedDate'), bindings)).toBe(expected);
    }
  });
});

describe('Requêtes — vrais onChange et handleCreate, Date local envoyé sans déplacement', () => {
  it.each(dates.flatMap(([day, iso]) => ['android', 'ios'].map(platform => [day, iso, platform])))('%s / %s / %s', (day, iso, platform) => {
    process.env.TZ = 'Europe/Zurich';
    const picked = new Date(`${day}T10:37:00`), setFormDate = vi.fn(), setShowDatePicker = vi.fn(), setShowTimePicker = vi.fn();
    expect(picked.toISOString()).toBe(iso);
    const bindings = { ...requestDates, Platform: { OS: platform }, formDate: picked, setFormDate, setShowDatePicker, setShowTimePicker };
    evaluate('Requests', picker('date'), bindings)({ type: 'set' }, picked);
    expect(setFormDate.mock.calls.at(-1)[0].getTime()).toBe(picked.getTime());
    evaluate('Requests', picker('time'), bindings)({ type: 'set' }, picked);
    const chosen = setFormDate.mock.calls.at(-1)[0];
    expect(chosen.getTime()).toBe(picked.getTime()); expect(chosen.getMinutes()).toBe(37);
    const opening = { origin: { familyId: 11, userId: 101 }, opening: 1 }, actionOrigins = new WeakMap(), mutate = vi.fn();
    handler('Requests', 'handleCreate', { ...requestDates, formDate: chosen, formType: 'outing', formTitle: ' Fixture ', formDescription: '', createOpening: { current: opening }, createStillCurrent: () => true, actionOrigins, createRequest: { isPending: false, mutate }, Alert: { alert: vi.fn() }, t: key => key })();
    expect(mutate).toHaveBeenCalledTimes(1);
    const payload = mutate.mock.calls[0][0];
    expect(payload).toMatchObject({ title: 'Fixture', familyId: 11, expectedUserId: 101 });
    expect(payload.requestedDate).toBeInstanceOf(Date); expect(payload.requestedDate.toISOString()).toBe(iso);
    expect(actionOrigins.get(payload)).toBe(opening); expect(chosen.toISOString()).toBe(iso);
  });
  it.each(['android', 'ios'].flatMap(platform => ['date', 'time'].map(mode => [platform, mode])))('%s / %s annulé sans Date : ne remplace pas la sélection', (platform, mode) => {
    const setFormDate = vi.fn();
    evaluate('Requests', picker(mode), { ...requestDates, Platform: { OS: platform }, formDate: new Date('2026-01-15T09:37:00Z'), setFormDate, setShowDatePicker: vi.fn(), setShowTimePicker: vi.fn() })({ type: 'dismissed' }, undefined);
    expect(setFormDate).not.toHaveBeenCalled();
  });
  it.each(['2026-01-15T09:37:00Z', '2026-07-15T08:37:00Z'])('QuickCreate submit réel conserve aussi le Date %s', iso => {
    const date = new Date(iso), origin = { familyId: 11, userId: 101 }, opening = { origin, opening: 1 }, actionOrigins = new WeakMap(), mutate = vi.fn();
    handler('Quick', 'handleSubmit', { ...requestDates, type: 'request', title: ' Fixture ', description: '', requestType: 'outing', requestDate: date, requestOpening: { current: opening }, requestGuard: { isCurrent: candidate => candidate === origin }, requestActionOrigins: actionOrigins, createRequest: { isPending: false, mutate }, Alert: { alert: vi.fn() }, t: key => key })();
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0].requestedDate).toBe(date);
    expect(date.toISOString()).toBe(new Date(iso).toISOString());
    expect(actionOrigins.get(mutate.mock.calls[0][0])).toBe(opening);
  });
});

function calendarEdit(event, iso) {
  const origin = { familyId: 11, userId: 101 }, opening = { origin, eventId: event.id, opening: 1 }, mutate = vi.fn(), cache = { rows: [event] };
  const utils = { events: { list: { getData: () => cache.rows, setData: (_input, update) => { cache.rows = update(cache.rows); }, queryOptions: () => ({ queryKey: ['events.list'] }) } } };
  const local = new Date(iso), end = new Date(local.getTime() + 60 * 60 * 1000);
  const run = handler('Calendar', 'handleUpdateEvent', {
    ...reconciliation, ...participants, ...requestDates, format, participantDraft: { current: { opening, ids: null, dirty: false } }, eventActionOrigins: new WeakMap(), participantMembersReady: true, editParticipantMembers: [], memberById: new Map(), scopeGuard: { isCurrent: value => value === origin }, eventOpening: { current: opening }, eventOpeningSequence: { current: 1 }, eventActionable: true,
    selectedEvent: event, eventDate: local, startTimeDate: local, endTimeDate: end,
    formData: { title: 'Edited fixture', description: '', category: 'outing', recurrence: 'none', reminder: '25', isPrivate: false },
    updateEvent: { isPending: false, mutate }, deleteEvent: { isPending: false }, calendarUtils: utils, eventQueryClient: { getQueryState: () => ({ dataUpdateCount: 1 }) },
    closeEditModal: vi.fn(() => 1), revalidateEvents: vi.fn(), Alert: { alert: vi.fn() }, t: key => key, console: { error: vi.fn() },
  });
  return { run, mutate, cache };
}
describe('Calendrier — projection UTC lue puis vrai handler d’édition', () => {
  it.each(dates)('%s 10h37 Zurich reste le même instant à sauvegarde', async (_day, iso) => {
    process.env.TZ = 'Europe/Zurich';
    const raw = { id: 80, familyId: 11, userId: 101, relatedRequestId: 10, title: 'Fixture', startDate: iso, endDate: new Date(new Date(iso).getTime() + 60 * 60 * 1000).toISOString(), durationMinutes: 60, isUtc: 1, isPrivate: 0 };
    const [prepared] = prepareCalendarEvents([raw]);
    expect(prepared.start.toISOString()).toBe(iso); expect(prepared.start.getHours()).toBe(10); expect(prepared.start.getMinutes()).toBe(37);
    const before = structuredClone(raw), h = calendarEdit(prepared.event, iso); await h.run();
    expect(h.mutate).toHaveBeenCalledTimes(1);
    const payload = h.mutate.mock.calls[0][0];
    expect(payload).toMatchObject({ eventId: 80, isUtc: 1, startDate: iso.slice(0, 19).replace('T', ' '), durationMinutes: 60, reminderMinutes: 25 });
    expect(h.cache.rows[0].isUtc).toBe(1); expect(raw).toEqual(before);
  });
  it.each([{}, { relatedRequestId: 10 }, { icalUid: 'fixture@invalid.test', calendarSubscriptionId: 9 }, { syncedCalendarId: 9 }])('lecture manuelle locale / lien seul / ICS / Google %j : ne déduit pas UTC du lien ou de la source', extra => {
    process.env.TZ = 'Europe/Zurich';
    const raw = { id: 80, startDate: '2026-07-15 10:37:00', endDate: '2026-07-15 11:37:00', isUtc: 0, ...extra }, before = structuredClone(raw);
    const [prepared] = prepareCalendarEvents([raw]);
    expect(prepared.start.getHours()).toBe(10); expect(prepared.start.getMinutes()).toBe(37); expect(prepared.start.toISOString()).toBe('2026-07-15T08:37:00.000Z');
    expect(prepared.event.isUtc).toBe(0); expect(raw).toEqual(before);
  });
});
