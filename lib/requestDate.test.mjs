import { afterEach, describe, expect, it } from 'vitest';
import { parseRequestDate, formatRequestDate } from './requestDate.js';

// Le helper de production, pas une reproduction du parser ou du formatter.
// Aucun réseau, RN, picker monté, paquet installé ou date globale modifiée.
const initialTimezone = process.env.TZ;
afterEach(() => { if (initialTimezone === undefined) delete process.env.TZ; else process.env.TZ = initialTimezone; });

const instantCases = [
  ['SQL UTC hiver', '2026-01-15 09:37:12', '2026-01-15T09:37:12.000Z'],
  ['SQL UTC été', '2026-07-15 08:37:12', '2026-07-15T08:37:12.000Z'],
  ['SQL minutes', '2026-01-15 09:37', '2026-01-15T09:37:00.000Z'],
  ['SQL fractions', '2026-01-15 09:37:12.456', '2026-01-15T09:37:12.456Z'],
  ['ISO naïf historique UTC', '2026-01-15T09:37:12', '2026-01-15T09:37:12.000Z'],
  ['ISO Z', '2026-01-15T09:37:12Z', '2026-01-15T09:37:12.000Z'],
  ['offset positif hiver', '2026-01-15T10:37:12+01:00', '2026-01-15T09:37:12.000Z'],
  ['offset positif été', '2026-07-15T10:37:12+02:00', '2026-07-15T08:37:12.000Z'],
  ['offset négatif', '2026-01-15T04:37:12-05:00', '2026-01-15T09:37:12.000Z'],
  ['offset positif compact', '2026-07-15T10:37:12+0200', '2026-07-15T08:37:12.000Z'],
  ['offset négatif compact', '2026-01-15T04:37:12-0500', '2026-01-15T09:37:12.000Z'],
  ['offset fractionnaire', '2026-01-15T15:22:12+05:45', '2026-01-15T09:37:12.000Z'],
  ['passage mois offset positif', '2026-02-01T00:15:00+01:00', '2026-01-31T23:15:00.000Z'],
  ['passage mois offset négatif', '2026-01-31T23:45:00-05:00', '2026-02-01T04:45:00.000Z'],
  ['année bissextile valide', '2028-02-29 09:37:12', '2028-02-29T09:37:12.000Z'],
];

describe('requestDate — le requestedDate SQL sans Z est déjà un instant UTC', () => {
  for (const timezone of ['UTC', 'Europe/Zurich', 'America/New_York', 'Asia/Kathmandu', 'Pacific/Auckland']) {
    it.each(instantCases)(`${timezone} / %s`, (_label, value, expected) => {
      process.env.TZ = timezone;
      expect(parseRequestDate(value)).toBeInstanceOf(Date);
      expect(parseRequestDate(value).toISOString()).toBe(expected);
    });
  }
  it('Date conserve son instant et ne modifie pas l’objet fourni', () => {
    process.env.TZ = 'Europe/Zurich';
    const value = new Date('2026-07-15T08:37:12.456Z'), before = value.getTime();
    expect(parseRequestDate(value).getTime()).toBe(before);
    expect(value.getTime()).toBe(before);
    expect(formatRequestDate(value)).toBe('15/07/2026 10:37');
    expect(value.getTime()).toBe(before);
  });
  it.each([null, undefined, '', 'not-a-date', '2026-02-29 10:00:00', '2026-02-30T10:00:00Z', '2026-13-01 10:00:00', '2026-01-00 10:00:00', '2026-01-15 25:00:00', '2026-01-15 10:60:00', '2026-01-15 10:00:60', '2026-01-15T10:00:00+25:00', '2026-01-15T10:00:00-05:99', new Date(NaN), {}, NaN])('absent/invalide %j : aucune date courante ou normalisation trompeuse', value => {
    expect(parseRequestDate(value)).toBeNull();
    expect(formatRequestDate(value)).toBe('');
  });
});

const localCases = [
  ['Europe/Zurich', '2026-01-15 09:00:00', '15/01/2026 10:00'],
  ['Europe/Zurich', '2026-07-15 08:00:00', '15/07/2026 10:00'],
  ['Europe/Zurich', '2026-01-15 09:37:00', '15/01/2026 10:37'],
  ['Europe/Zurich', '2026-07-15 08:37:00', '15/07/2026 10:37'],
  ['Europe/Zurich', '2026-01-31 23:15:00', '01/02/2026 00:15'],
  ['Europe/Zurich', '2026-07-31 22:15:00', '01/08/2026 00:15'],
  // Heures normales, non ambiguës, autour des deux changements DST.
  ['Europe/Zurich', '2026-03-28 09:37:00', '28/03/2026 10:37'],
  ['Europe/Zurich', '2026-03-29 08:37:00', '29/03/2026 10:37'],
  ['Europe/Zurich', '2026-10-24 08:37:00', '24/10/2026 10:37'],
  ['Europe/Zurich', '2026-10-25 09:37:00', '25/10/2026 10:37'],
  ['America/New_York', '2026-01-15 15:37:00', '15/01/2026 10:37'],
  ['America/New_York', '2026-07-15 14:37:00', '15/07/2026 10:37'],
  ['Asia/Kathmandu', '2026-01-15 04:52:00', '15/01/2026 10:37'],
  ['Pacific/Auckland', '2026-01-14 21:37:00', '15/01/2026 10:37'],
  ['UTC', '2026-01-15 09:37:00', '15/01/2026 09:37'],
];
describe('requestDate — affichage local, saisons, minutes et frontières calendrier', () => {
  it.each(localCases)('%s / %s → %s', (timezone, value, expected) => {
    process.env.TZ = timezone;
    expect(formatRequestDate(value)).toBe(expected);
    expect(formatRequestDate(parseRequestDate(value))).toBe(expected);
    expect(formatRequestDate(parseRequestDate(value).toISOString())).toBe(expected);
  });
});
