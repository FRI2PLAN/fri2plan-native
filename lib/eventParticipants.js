// Pure participant projection/draft helpers. Visibility and authorship are independent.
export function normalizeParticipantUserIds(values) {
  return [...new Set((Array.isArray(values) ? values : []).filter(id => Number.isSafeInteger(id) && id > 0))];
}

export function getEventParticipantIds(event) {
  if (!event) return null;
  let ids;
  if (Array.isArray(event.participants)) {
    ids = normalizeParticipantUserIds(event.participants
      .filter(person => person && ['invited', 'accepted'].includes(person.status))
      .map(person => person.userId));
  } else if (Array.isArray(event.participantUserIds)) {
    ids = normalizeParticipantUserIds(event.participantUserIds);
  } else return null; // Legacy is unknown: never invent the creator's participation.
  return event.isPrivate === 1 || event.isPrivate === true ? ids.filter(id => id === event.userId) : ids;
}

export function isEventParticipant(event, userId) {
  const id = typeof userId === 'string' && /^\d+$/.test(userId) ? Number(userId) : userId;
  return !!id && (getEventParticipantIds(event) || []).includes(id);
}

export function activeParticipantMembers(members) {
  const seen = new Set();
  return (Array.isArray(members) ? members : []).filter(member => {
    if (member?.status !== 'active' || !Number.isSafeInteger(member.id) || member.id <= 0 || seen.has(member.id)) return false;
    seen.add(member.id); return true;
  });
}

export function validateParticipantSelection(ids, members, authorId, isPrivate) {
  const normalized = normalizeParticipantUserIds(ids);
  if (!Array.isArray(ids) || !normalized.length || normalized.length !== ids.length) return false;
  const allowed = new Set(activeParticipantMembers(members).map(member => member.id));
  return normalized.every(id => allowed.has(id) && (!isPrivate || id === authorId));
}

export function eventParticipantsReadOnly(event) {
  return !!(event?.icalUid || event?.calendarSubscriptionId || event?.syncedCalendarId || event?.relatedRequestId || event?.requestOrigin);
}

export function getEventParticipantProfiles(event, memberById = new Map()) {
  const ids = getEventParticipantIds(event) || [];
  const profiles = new Map((Array.isArray(event?.participants) ? event.participants : [])
    .filter(person => person && ['invited', 'accepted'].includes(person.status))
    .map(person => [person.userId, person]));
  return ids.map(userId => ({ ...memberById.get(userId), ...profiles.get(userId), userId }));
}

// Optimistic replacement must not continue displaying profiles removed from the draft.
export function participantSelectionProjection(event, ids, memberById = new Map()) {
  const known = new Map(getEventParticipantProfiles(event, memberById).map(person => [person.userId, person]));
  return {
    participantUserIds: normalizeParticipantUserIds(ids),
    participants: normalizeParticipantUserIds(ids).map(userId => ({
      ...memberById.get(userId), ...known.get(userId), userId,
      status: known.get(userId)?.status || 'invited',
    })),
  };
}

export function toggleParticipant(ids, userId) {
  const current = normalizeParticipantUserIds(ids);
  return current.includes(userId) ? current.filter(id => id !== userId) : normalizeParticipantUserIds([...current, userId]);
}

export function validatedRequestOrigin(event) {
  const origin = event?.requestOrigin;
  if (!origin || !Number.isSafeInteger(origin.requestId) || origin.requestId <= 0 ||
      !Number.isSafeInteger(origin.requesterUserId) || origin.requesterUserId <= 0 ||
      !['pending', 'approved', 'rejected'].includes(origin.status)) return null;
  return origin;
}
