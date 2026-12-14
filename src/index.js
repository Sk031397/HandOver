import Resolver from '@forge/resolver';
import {
  getReview,
  recordDecision,
  addQuestion,
  resolveQuestion,
  reopenQuestion,
  bylineItems,
  isIssueKey,
  cleanText,
} from './core';

const resolver = new Resolver();

function issueKeyFrom(context) {
  const key = context?.extension?.issue?.key;
  if (!isIssueKey(key)) throw new Error('Open Stillpoint from a Jira work item.');
  return key;
}

const user = (context) => ({ accountId: context?.accountId });

resolver.define('getReview', ({ context }) => getReview(issueKeyFrom(context)));
resolver.define('recordDecision', ({ payload, context }) => recordDecision(issueKeyFrom(context), user(context), payload));
resolver.define('addQuestion', ({ payload, context }) => addQuestion(issueKeyFrom(context), user(context), payload));
resolver.define('resolveQuestion', ({ payload, context }) => resolveQuestion(issueKeyFrom(context), user(context), payload));
resolver.define('reopenQuestion', ({ payload, context }) => reopenQuestion(issueKeyFrom(context), user(context), payload));

/** One round trip for first paint: pick the surface from context and load its data. */
resolver.define('boot', async ({ context }) => {
  const type = context?.extension?.type || '';
  const siteUrl = context?.siteUrl || null;
  if (type.startsWith('confluence:')) {
    const pageId = context?.extension?.content?.id;
    return {
      surface: 'byline',
      pageId: pageId ? String(pageId) : null,
      siteUrl,
      issues: pageId ? await bylineItems(String(pageId)) : [],
    };
  }
  return { surface: 'issue', siteUrl, review: await getReview(issueKeyFrom(context)) };
});

export const handler = resolver.getDefinitions();

function rovoIssueKey(payload) {
  const fromInput = typeof payload?.issueKey === 'string' ? payload.issueKey.trim().toUpperCase() : '';
  if (isIssueKey(fromInput)) return fromInput;
  const url = payload?.context?.jira?.url || '';
  const fromUrl = url.match(/\/browse\/([A-Z][A-Z0-9_]+-\d+)/);
  if (fromUrl) return fromUrl[1];
  const ctxKey = payload?.context?.jira?.issueKey;
  if (isIssueKey(String(ctxKey || ''))) return String(ctxKey);
  return null;
}

const NEED_KEY = 'I need a Jira work item key (for example MKT-12). Open the work item or tell me its key.';

export async function getReviewContext(payload) {
  const key = rovoIssueKey(payload);
  if (!key) return NEED_KEY;
  const review = await getReview(key);
  // Return only what the agent may cite: no invented fields.
  return {
    issue: review.issue,
    briefs: review.briefs.map((b) =>
      b.readable ? { title: b.title, url: b.url, updatedAt: b.updatedAt, excerpt: b.excerpt } : { id: b.id, readable: false }
    ),
    decisions: review.record.decisions.map(({ text, rationale, byName, at }) => ({ text, rationale, byName, at })),
    openQuestions: review.record.questions
      .filter((q) => q.status === 'open')
      .map(({ text, byName, at }) => ({ text, byName, at })),
    resolvedQuestions: review.record.questions
      .filter((q) => q.status === 'resolved')
      .map(({ text, resolution, resolvedByName }) => ({ text, resolution, resolvedByName })),
    commentsWithQuestionsSinceLastDecision: review.suggestions,
    readiness: review.readiness,
  };
}
