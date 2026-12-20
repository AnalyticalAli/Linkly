import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyRecheck, atHour, blurImage, cleanUrl, DAY, dueForReview, extractUrls, linkType, nextReview, normalizeUrl, pendingReminders, safetyBadge, visibleLinks, safetyFields, searchLinks } from './logic.ts';
import type { Link } from './types.ts';

const link = (over: Partial<Link>): Link => ({
  id: 'a', url: 'https://example.com/x', normalizedUrl: 'example.com/x', preview: null, previewStatus: 'ready',
  titleOverride: null, type: 'website', status: 'to_read', archived: false, note: '', tags: [], source: 'paste',
  folderIds: [], createdAt: 0, updatedAt: 0, lastOpenedAt: null, reviewAfter: null, ...over,
});

test('cleanUrl adds https, drops the fragment and refuses non-web input', () => {
  assert.equal(cleanUrl(' github.com/expo/expo#readme '), 'https://github.com/expo/expo');
  assert.equal(cleanUrl('example.com:8080/a'), 'https://example.com:8080/a');
  for (const bad of ['', 'hello', 'two words.com', 'javascript:alert(1)', 'mailto:a@b.co', 'ftp://a.co']) assert.equal(cleanUrl(bad), null, bad);
});

test('normalizeUrl matches the same video shared twice but keeps real parameters', () => {
  const key = (u: string) => normalizeUrl(cleanUrl(u)!);
  assert.equal(key('https://www.youtube.com/watch?v=abc&si=1'), key('youtube.com/watch?v=abc&si=2&utm_source=x'));
  assert.notEqual(key('https://youtube.com/watch?v=abc'), key('https://youtube.com/watch?v=abd'));
  assert.equal(key('https://a.co/b/'), key('http://a.co/b'));
});

test('extractUrls finds links in chat text', () => {
  assert.deepEqual(extractUrls('see https://a.co/x, and (https://b.co/y). again https://a.co/x'), ['https://a.co/x', 'https://b.co/y']);
  assert.deepEqual(extractUrls('https://en.wikipedia.org/wiki/Set_(mathematics)'), ['https://en.wikipedia.org/wiki/Set_(mathematics)']);
  assert.deepEqual(extractUrls('no links'), []);
});

test('linkType maps the API types', () => {
  const p = (type: string, domain = 'a.co', tags: string[] = []) => linkType({ type, domain, tags });
  assert.equal(linkType({ type: 'video.short', tags: [], domain: 'youtube.com' }), 'video');
  assert.deepEqual([p('repository'), p('video'), p('article'), p('website', 'docs.python.org'), p('music')], ['repo', 'video', 'article', 'doc', 'website']);
});

test('nextReview is always a later Sunday at 9:00', () => {
  const sunday = new Date(2026, 11, 13, 9).getTime();
  assert.equal(nextReview(new Date(2026, 11, 10, 12).getTime()), sunday);
  assert.equal(nextReview(sunday - 1), sunday);
  assert.equal(nextReview(sunday), new Date(2026, 11, 20, 9).getTime());
  assert.equal(nextReview(sunday - 1, 2), new Date(2026, 11, 27, 9).getTime());
});

test('dueForReview skips opened, archived, recent and kept links', () => {
  const now = 100 * DAY;
  const old = { createdAt: now - 7 * DAY };
  const due = dueForReview([
    link({ id: 'due', ...old }),
    link({ id: 'snoozed-until-now', ...old, reviewAfter: now }),
    link({ id: 'kept', ...old, reviewAfter: now + 1 }),
    link({ id: 'opened', ...old, lastOpenedAt: 1 }),
    link({ id: 'archived', ...old, archived: true }),
    link({ id: 'new', createdAt: now - 7 * DAY + 1 }),
  ], now);
  assert.deepEqual(due.map((l) => l.id), ['due', 'snoozed-until-now']);
});

test('atHour counts calendar days, also across a month end', () => {
  const evening = new Date(2026, 11, 30, 22, 45).getTime();
  assert.equal(atHour(evening, 0, 23), new Date(2026, 11, 30, 23).getTime());
  assert.equal(atHour(evening, 2, 9), new Date(2027, 0, 1, 9).getTime());
});

test('pendingReminders keeps future ones, soonest first', () => {
  const links = [
    link({ id: 'later', remindAt: 30 }), link({ id: 'soon', remindAt: 20 }), link({ id: 'past', remindAt: 10 }),
    link({ id: 'archived', remindAt: 20, archived: true }), link({ id: 'removed', remindAt: null }), link({ id: 'never-set' }),
  ];
  assert.deepEqual(pendingReminders(links, 10).map((l) => l.id), ['soon', 'later']);
});

test('searchLinks combines words with filters and hides archived links', () => {
  const links = [
    link({ id: '1', titleOverride: 'React hooks', tags: ['react'], type: 'video' }),
    link({ id: '2', note: 'React exam', status: 'done' }),
    link({ id: '3', titleOverride: 'React', archived: true }),
  ];
  const ids = (q: string, f = {}) => searchLinks(links, q, f).map((l) => l.id);
  assert.deepEqual(ids('REACT'), ['1', '2']);
  assert.deepEqual(ids('react hooks'), ['1']);
  assert.deepEqual(ids('react', { status: 'done' }), ['2']);
  assert.deepEqual(ids('', { status: 'archived' }), ['3']);
  assert.deepEqual(ids('#react', { type: 'video', tag: 'react' }), ['1']);
});

test('safetyBadge: nothing for safe or unknown, amber or red shield with the first reason otherwise', () => {
  assert.equal(safetyBadge(link({ safety: 'safe' })), null);
  assert.equal(safetyBadge(link({ safety: 'unknown' })), null);
  assert.equal(safetyBadge(link({})), null, 'saved before scanning existed');
  assert.deepEqual(safetyBadge(link({ safety: 'warning', reasons: ['Bare IP', 'Spammy'] })), { tone: 'warning', reason: 'Bare IP' });
  assert.deepEqual(safetyBadge(link({ safety: 'danger', reasons: [] })), { tone: 'danger', reason: 'This site is flagged as dangerous.' });
});

test('blurImage: dangerous and adult links only', () => {
  assert.equal(blurImage(link({ safety: 'danger' })), true);
  assert.equal(blurImage(link({ safety: 'safe', adult: true })), true);
  assert.equal(blurImage(link({ safety: 'warning' })), false);
  assert.equal(blurImage(link({})), false);
});

test('safetyFields: a scan becomes the link fields; no scan is unknown', () => {
  assert.deepEqual(safetyFields({ verdict: 'warning', reasons: ['x'], adult: true, display: null, finalUrl: 'https://a.co/', pending: false }), { safety: 'warning', reasons: ['x'], adult: true, checkedUrl: 'https://a.co/' });
  assert.deepEqual(safetyFields(null), { safety: 'unknown', reasons: [], adult: false });
});

test('applyRecheck keeps warnings from what was pasted and replaces lookup results', () => {
  const pasted = 'The address has an @ that can hide the real site.';
  const saved = link({ safety: 'warning', reasons: [pasted] });
  assert.deepEqual(applyRecheck(saved, { verdict: 'danger', reasons: ['Google Web Risk lists this site for malware.'], adult: false }), {
    safety: 'danger', reasons: ['Google Web Risk lists this site for malware.', pasted], adult: false,
  });
  // A site cleaned up: the Google reason goes, the pasted one stays, so it's a warning again.
  const flagged = link({ safety: 'danger', reasons: ['Google Web Risk lists this site for malware.', pasted] });
  assert.deepEqual(applyRecheck(flagged, { verdict: 'safe', reasons: [], adult: false }), { safety: 'warning', reasons: [pasted], adult: false });
  // A check that finished after saving.
  assert.deepEqual(applyRecheck(link({ safety: 'unknown', reasons: [] }), { verdict: 'safe', reasons: [], adult: true }), { safety: 'safe', reasons: [], adult: true });
  assert.equal(applyRecheck(link({ safety: 'safe', reasons: [], adult: false }), { verdict: 'safe', reasons: [], adult: false }), null);
});

test('visibleLinks hides adult links only while the setting is on', () => {
  const links = [link({ id: 'a' }), link({ id: 'b', adult: true }), link({ id: 'c', adult: false })];
  assert.deepEqual(visibleLinks(links, true).map((l) => l.id), ['a', 'c']);
  assert.deepEqual(visibleLinks(links, false).map((l) => l.id), ['a', 'b', 'c']);
  // With it off, adult links show, blurred.
  assert.equal(blurImage(visibleLinks(links, false)[1]), true);
});
