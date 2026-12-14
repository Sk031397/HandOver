import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString() : '');

function Readiness({ readiness }) {
  if (!readiness) return null;
  const ready = readiness.ready ?? readiness.status === 'ready';
  return (
    <Inline space="space.100" alignBlock="center">
      <Lozenge appearance={ready ? 'success' : 'inprogress'} isBold>
        {ready ? 'Ready' : 'Not ready'}
      </Lozenge>
      {readiness.summary ? <Text>{readiness.summary}</Text> : null}
    </Inline>
  );
}

function Briefs({ briefs }) {
  if (!briefs?.length) return <Text>No linked Confluence briefs.</Text>;
  return (
    <Stack space="space.150">
      {briefs.map((b, i) =>
        b.readable ? (
          <Box key={b.id || i}>
            <Link href={b.url} openNewTab>
              {b.title}
            </Link>
            <Text>Updated {fmtDate(b.updatedAt)}</Text>
            {b.excerpt ? <Text>{b.excerpt}</Text> : null}
          </Box>
        ) : (
          <Text key={b.id || i}>A linked page can't be read with your permissions.</Text>
        )
      )}
    </Stack>
  );
}

function Decisions({ decisions, onRecord, busy }) {
  const [text, setText] = useState('');
  const [rationale, setRationale] = useState('');
  const submit = async () => {
    if (!text.trim()) return;
    await onRecord({ text: text.trim(), rationale: rationale.trim() });
    setText('');
    setRationale('');
  };
  return (
    <Stack space="space.200">
      {decisions.length === 0 ? <Text>No decisions recorded yet.</Text> : null}
      {decisions.map((d, i) => (
        <Box key={d.id || i}>
          <Text>
            <Strong>{d.text}</Strong>
          </Text>
          {d.rationale ? <Text>{d.rationale}</Text> : null}
          <Text>
            {d.byName} Â· {fmtDate(d.at)}
          </Text>
        </Box>
      ))}
      <Textfield
        placeholder="Decision"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <TextArea
        placeholder="Rationale (optional)"
        value={rationale}
        onChange={(e) => setRationale(e.target.value)}
      />
      <Inline>
        <Button appearance="primary" isDisabled={busy || !text.trim()} onClick={submit}>
          Record decision
        </Button>
      </Inline>
    </Stack>
  );
}

function Questions({ questions, onAdd, onResolve, onReopen, busy }) {
  const [text, setText] = useState('');
  const [resolving, setResolving] = useState(null);
  const [resolution, setResolution] = useState('');

  const add = async () => {
    if (!text.trim()) return;
    await onAdd({ text: text.trim() });
    setText('');
  };
  const resolve = async (id) => {
    await onResolve({ id, resolution: resolution.trim() });
    setResolving(null);
    setResolution('');
  };

  return (
    <Stack space="space.200">
      {questions.length === 0 ? <Text>No questions yet.</Text> : null}
      {questions.map((q, i) => {
        const open = q.status === 'open';
        return (
          <Box key={q.id || i}>
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={open ? 'inprogress' : 'success'}>{open ? 'Open' : 'Resolved'}</Lozenge>
              <Text>{q.text}</Text>
            </Inline>
            {!open && q.resolution ? <Text>Resolution: {q.resolution}</Text> : null}
            {open && resolving === q.id ? (
              <Stack space="space.100">
                <Textfield
                  placeholder="Resolution"
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                />
                <Inline space="space.100">
                  <Button appearance="primary" isDisabled={busy} onClick={() => resolve(q.id)}>
                    Resolve
                  </Button>
                  <Button appearance="subtle" onClick={() => setResolving(null)}>
                    Cancel
                  </Button>
                </Inline>
              </Stack>
            ) : open ? (
              <Button appearance="subtle" onClick={() => setResolving(q.id)}>
                Resolve
              </Button>
            ) : (
              <Button appearance="subtle" isDisabled={busy} onClick={() => onReopen({ id: q.id })}>
                Reopen
              </Button>
            )}
          </Box>
        );
      })}
      <Textfield
        placeholder="Add a question"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Inline>
        <Button isDisabled={busy || !text.trim()} onClick={add}>
          Add question
        </Button>
      </Inline>
    </Stack>
  );
}

function Suggestions({ suggestions }) {
  if (!suggestions?.length) return null;
  return (
    <SectionMessage title="Comments with questions since the last decision" appearance="information">
      <Stack space="space.050">
        {suggestions.map((s, i) => (
          <Text key={s.id || i}>{typeof s === 'string' ? s : s.text || s.excerpt}</Text>
        ))}
      </Stack>
    </SectionMessage>
  );
}

function Byline({ issues }) {
  if (!issues.length) return <Text>No decisions recorded for this page yet.</Text>;
  return (
    <Stack space="space.200">
      {issues.map((i) => (
        <Box key={i.key}>
          <Heading size="small">{i.key}</Heading>
          {i.openQuestions ? <Lozenge appearance="inprogress">{i.openQuestions} open</Lozenge> : null}
          {i.decisions.map((d, n) => (
            <Text key={n}>
              <Strong>{d.text}</Strong> {d.byName} · {fmtDate(d.at)}
            </Text>
          ))}
        </Box>
      ))}
    </Stack>
  );
}

function App() {
  const [review, setReview] = useState(null);
  const [byline, setByline] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    invoke('boot')
      .then((res) => (res.surface === 'byline' ? setByline(res.issues) : setReview(res.review)))
      .catch((e) => setError(e.message || String(e)));
  }, []);

  // Run a mutation, then refresh the review from the backend.
  const mutate = useCallback(async (fn, payload) => {
    setBusy(true);
    setError(null);
    try {
      await invoke(fn, payload);
      const res = await invoke('boot');
      setReview(res.review);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  if (byline) return <Byline issues={byline} />;

  if (error && !review) {
    return (
      <SectionMessage appearance="error" title="Could not load HandOver">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }
  if (!review) return <Spinner label="Loading" />;

  const { issue, briefs = [], record = {}, suggestions = [], readiness } = review;
  const decisions = record.decisions || [];
  const questions = record.questions || [];
  const openCount = questions.filter((q) => q.status === 'open').length;

  return (
    <Stack space="space.200">
      {error ? (
        <SectionMessage appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}
      <Heading size="medium">{issue?.key ? `${issue.key} handover` : 'Handover'}</Heading>
      <Readiness readiness={readiness} />
      <Suggestions suggestions={suggestions} />
      <Tabs id="handover-tabs">
        <TabList>
          <Tab>Decisions ({decisions.length})</Tab>
          <Tab>Questions ({openCount} open)</Tab>
          <Tab>Briefs ({briefs.length})</Tab>
        </TabList>
        <TabPanel>
          <Decisions
            decisions={decisions}
            busy={busy}
            onRecord={(p) => mutate('recordDecision', p)}
          />
        </TabPanel>
        <TabPanel>
          <Questions
            questions={questions}
            busy={busy}
            onAdd={(p) => mutate('addQuestion', p)}
            onResolve={(p) => mutate('resolveQuestion', p)}
            onReopen={(p) => mutate('reopenQuestion', p)}
          />
        </TabPanel>
        <TabPanel>
          <Briefs briefs={briefs} />
        </TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
