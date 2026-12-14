import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';

const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const MAX_TEXT = 2000;
const MAX_ITEMS = 200;
const EXCERPT_LEN = 300;

export const isIssueKey = (v) => typeof v === 'string' && ISSUE_KEY.test(v);

export function cleanText(v, max = MAX_TEXT) {
  if (typeof v !== 'string') return '';
  return v.replace(/\s+/g, ' ').trim().slice(0, max);
}

const recordKey = (issueKey) => `record:${issueKey}`;
const pageIndexKey = (pageId) => `page:${pageId}`;

async function loadRecord(issueKey) {
  const r = await kvs.get(recordKey(issueKey));
  return {
    decisions: Array.isArray(r?.decisions) ? r.decisions : [],
    questions: Array.isArray(r?.questions) ? r.questions : [],
  };
}

const saveRecord = (issueKey, record) => kvs.set(recordKey(issueKey), record);

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

async function jira(path) {
  const res = await api.asUser().requestJira(path);
  if (!res.ok) throw new Error(`Jira request failed (${res.status}).`);
  return res.json();
}

async function displayName(accountId) {
  try {
    const me = await jira(route`/rest/api/3/myself`);
    return me.displayName || accountId;
  } catch {
    return accountId;
  }
}

/** Collect the plain text from an Atlassian Document Format node. */
function adfText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  const inner = (node.content || []).map(adfText).join(node.type === 'doc' ? '\n' : ' ');
  return inner;
}

async function pageIdsFor(issueKey) {
  let links = [];
  try {
    links = await jira(route`/rest/api/3/issue/${issueKey}/remotelink`);
  } catch {
    return [];
  }
  const ids = new Set();
  for (const l of links) {
    const m = String(l?.object?.url || '').match(/\/wiki\/.*?\/pages\/(\d+)/);
    if (m) ids.add(m[1]);
  }
  return [...ids];
}

async function loadBrief(id) {
  try {
    const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=storage`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return { id, readable: false };
    const p = await res.json();
    const html = p?.body?.storage?.value || '';
    const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ');
    const base = p?._links?.base || '';
    return {
      id,
      readable: true,
      title: p.title,
      url: p?._links?.webui ? `${base}${p._links.webui}` : null,
      updatedAt: p?.version?.createdAt || null,
      excerpt: cleanText(text, EXCERPT_LEN),
    };
  } catch {
    return { id, readable: false };
  }
}

async function commentsWithQuestions(issueKey, since) {
  let data;
  try {
    data = await jira(route`/rest/api/3/issue/${issueKey}/comment?orderBy=-created&maxResults=50`);
  } catch {
    return [];
  }
  return (data.comments || [])
    .filter((c) => !since || new Date(c.created) > new Date(since))
    .map((c) => ({ id: c.id, author: c.author?.displayName, text: cleanText(adfText(c.body), 300) }))
    .filter((c) => c.text.includes('?'));
}

function readinessOf(record, suggestions) {
  const open = record.questions.filter((q) => q.status === 'open').length;
  const reasons = [];
  if (record.decisions.length === 0) reasons.push('no decision recorded');
  if (open > 0) reasons.push(`${open} open question${open === 1 ? '' : 's'}`);
  if (suggestions.length > 0) reasons.push(`${suggestions.length} comment${suggestions.length === 1 ? '' : 's'} with unrecorded questions`);
  return {
    ready: reasons.length === 0,
    summary: reasons.length ? reasons.join(', ') : 'Decisions recorded and no open questions',
  };
}

export async function getReview(issueKey) {
  if (!isIssueKey(issueKey)) throw new Error('Invalid work item key.');
  const [issue, record, pageIds] = await Promise.all([
    jira(route`/rest/api/3/issue/${issueKey}?fields=summary,status`),
    loadRecord(issueKey),
    pageIdsFor(issueKey),
  ]);
  const briefs = await Promise.all(pageIds.slice(0, 10).map(loadBrief));
  const lastDecision = record.decisions.reduce((m, d) => (!m || d.at > m ? d.at : m), null);
  const suggestions = await commentsWithQuestions(issueKey, lastDecision);
  return {
    issue: {
      key: issueKey,
      summary: issue.fields?.summary || '',
      status: issue.fields?.status?.name || '',
    },
    briefs,
    record,
    suggestions,
    readiness: readinessOf(record, suggestions),
  };
}

/** Remember which issues cite a Confluence page so the byline can list them. */
async function indexPages(issueKey) {
  for (const pageId of await pageIdsFor(issueKey)) {
    const keys = (await kvs.get(pageIndexKey(pageId))) || [];
    if (!keys.includes(issueKey)) await kvs.set(pageIndexKey(pageId), [...keys, issueKey].slice(-MAX_ITEMS));
  }
}

export async function recordDecision(issueKey, user, { text, rationale } = {}) {
  const t = cleanText(text);
  if (!t) throw new Error('A decision needs text.');
  const record = await loadRecord(issueKey);
  if (record.decisions.length >= MAX_ITEMS) throw new Error('Decision limit reached for this work item.');
  record.decisions.push({
    id: newId(),
    text: t,
    rationale: cleanText(rationale),
    by: user.accountId,
    byName: await displayName(user.accountId),
    at: new Date().toISOString(),
  });
  await saveRecord(issueKey, record);
  await indexPages(issueKey);
  return { ok: true };
}

export async function addQuestion(issueKey, user, { text } = {}) {
  const t = cleanText(text);
  if (!t) throw new Error('A question needs text.');
  const record = await loadRecord(issueKey);
  if (record.questions.length >= MAX_ITEMS) throw new Error('Question limit reached for this work item.');
  record.questions.push({
    id: newId(),
    text: t,
    status: 'open',
    by: user.accountId,
    byName: await displayName(user.accountId),
    at: new Date().toISOString(),
  });
  await saveRecord(issueKey, record);
  return { ok: true };
}

async function updateQuestion(issueKey, id, change) {
  const record = await loadRecord(issueKey);
  const q = record.questions.find((x) => x.id === id);
  if (!q) throw new Error('Question not found.');
  Object.assign(q, await change(q));
  await saveRecord(issueKey, record);
  return { ok: true };
}

export function resolveQuestion(issueKey, user, { id, resolution } = {}) {
  return updateQuestion(issueKey, id, async () => ({
    status: 'resolved',
    resolution: cleanText(resolution),
    resolvedBy: user.accountId,
    resolvedByName: await displayName(user.accountId),
    resolvedAt: new Date().toISOString(),
  }));
}

export function reopenQuestion(issueKey, user, { id } = {}) {
  return updateQuestion(issueKey, id, async () => ({
    status: 'open',
    resolution: null,
    resolvedBy: null,
    resolvedByName: null,
    resolvedAt: null,
  }));
}

/** Issues that cite this Confluence page, with their decision counts. */
export async function bylineItems(pageId) {
  const keys = ((await kvs.get(pageIndexKey(pageId))) || []).filter(isIssueKey);
  const items = await Promise.all(
    keys.map(async (key) => {
      const record = await loadRecord(key);
      return {
        key,
        decisions: record.decisions.map(({ text, rationale, byName, at }) => ({ text, rationale, byName, at })),
        openQuestions: record.questions.filter((q) => q.status === 'open').length,
      };
    })
  );
  return items.filter((i) => i.decisions.length || i.openQuestions);
}
