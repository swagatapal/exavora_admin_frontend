import { useState, type ReactNode } from 'react';
import { Alert, App, Button, Col, Collapse, Input, Modal, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import { CopyOutlined, ImportOutlined, RobotOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { post, useGet } from '../api/hooks';
import { errorMessage } from '../api/client';

export type ImportIssue = { path: string; message: string };
export type ImportResult = { imported?: boolean; errors: ImportIssue[]; warnings: ImportIssue[] };

/** One section's importer: its JSON shape, its ChatGPT prompt and how its preview looks. */
export type ImportConfig<R extends ImportResult> = {
  title: string;
  endpoint: string;
  /** a bare [ ... ] reply is wrapped as { [listKey]: [ ... ] } */
  listKey?: string;
  intro: ReactNode;
  /** called inside the open modal, so it may use hooks to load what the prompt lists (exams, subjects, allowed sites) */
  useGuide: () => { prompt: string; example: unknown; loading?: boolean; controls?: ReactNode };
  newCount: (r: R) => number;
  successText: (r: R) => string;
  renderPreview: (r: R) => ReactNode;
  /** list errors in the alert; off when the preview already shows them on each row */
  listErrors?: boolean;
  invalidate: string[];
  /** button text (default "Import JSON") */
  button?: string;
  /** after a successful import, e.g. to open what was made */
  onImported?: (r: R) => void;
};

const MAX_CHARS = 1_900_000; // the API takes 2 MB of JSON

/** Accepts what ChatGPT usually replies with: the JSON, maybe inside a ```json block with text around it. */
function parse(text: string, listKey?: string): { data?: unknown; error?: string } {
  const raw = text.trim();
  // only a fence at the start of a line wraps the reply: ``` inside a JSON string (code in a question) sits mid-line, as JSON strings hold no raw newlines
  const fenced = /^[[{]/.test(raw) ? null : raw.match(/^```[\w-]*[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```/m);
  const src = (fenced ? fenced[1] : raw).trim();
  if (!src) return { error: 'Paste the JSON first' };
  try {
    const data = JSON.parse(src);
    return { data: Array.isArray(data) && listKey ? { [listKey]: data } : data };
  } catch (e) {
    const msg = (e as Error).message;
    const pos = Number(msg.match(/position (\d+)/)?.[1]);
    if (!Number.isFinite(pos)) return { error: `Not valid JSON: ${msg}` };
    const before = src.slice(0, pos).split('\n');
    return { error: `Not valid JSON at line ${before.length}, column ${before[before.length - 1].length + 1}: ${msg.replace(/ in JSON at position \d+.*/, '')}. Common causes: a trailing comma, a missing comma, or “smart quotes”.` };
  }
}

export function IssueList({ items }: { items: ImportIssue[] }) {
  return <ul style={{ margin: 0, paddingInlineStart: 18, maxHeight: 220, overflow: 'auto' }}>{items.map((x, i) => <li key={i}>{x.path && <Typography.Text code>{x.path}</Typography.Text>} {x.message}</li>)}</ul>;
}

/** Every category as "A > B > C" (only target exams when `onlyTargets` and there are any). */
export function useCategoryPaths(onlyTargets = false) {
  const { data, isLoading } = useGet<any[]>('/admin/catalog/tree');
  const all: { path: string; kind: string }[] = [];
  const walk = (ns: any[], prefix: string) => ns.forEach((n) => { const p = prefix ? `${prefix} > ${n.name}` : n.name; all.push({ path: p, kind: n.kind }); walk(n.children ?? [], p); });
  walk(data ?? [], '');
  const targets = all.filter((n) => n.kind === 'exam_target');
  const list = (onlyTargets && targets.length ? targets : all).map((n) => n.path);
  return { paths: list, loading: isLoading };
}

/** Bulleted list for a prompt, cut at `max` lines. */
export const bullets = (items: string[], empty: string, max = 400) =>
  !items.length ? empty : items.slice(0, max).map((s) => `  - ${s}`).join('\n') + (items.length > max ? `\n  - … and ${items.length - max} more` : '');

function PromptPanel({ prompt, loading, controls }: { prompt: string; loading?: boolean; controls?: ReactNode }) {
  const { message } = App.useApp();
  const copy = async () => {
    try { await navigator.clipboard.writeText(prompt); message.success('Prompt copied: paste it into ChatGPT, then add your material at the end'); }
    catch { message.error('Your browser blocked copying: select the text and copy it'); }
  };
  return (
    <Space orientation="vertical" size={6} style={{ width: '100%' }}>
      {controls}
      <Space wrap>
        <Button type="primary" size="small" icon={<CopyOutlined />} onClick={copy} disabled={loading}>Copy prompt</Button>
        <Typography.Text type="secondary">It lists the exact names that already exist here, so ChatGPT uses them.</Typography.Text>
      </Space>
      <Input.TextArea readOnly value={loading ? 'Loading…' : prompt} rows={10} aria-label="ChatGPT prompt" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12 }} />
    </Space>
  );
}

function ImportBody<R extends ImportResult>({ cfg, onDone }: { cfg: ImportConfig<R>; onDone: () => void }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const guide = cfg.useGuide();
  const [text, setText] = useState('');
  const [parseError, setParseError] = useState<string>();
  const [result, setResult] = useState<R>();
  const [previewed, setPreviewed] = useState<string>(); // the text the preview belongs to
  const [busy, setBusy] = useState<'preview' | 'import'>();
  const [showPrompt, setShowPrompt] = useState(false);

  const stale = !!result && previewed !== text;
  const nothingNew = !!result && !result.errors.length && cfg.newCount(result) === 0;
  const canImport = !!result && !stale && !result.errors.length && !nothingNew;

  const send = async (dryRun: boolean) => {
    setParseError(undefined);
    if (text.length > MAX_CHARS) return setParseError('This JSON is too large for one import: split it into two or more parts.');
    const { data, error } = parse(text, cfg.listKey);
    if (error) { setResult(undefined); return setParseError(error); }
    setBusy(dryRun ? 'preview' : 'import');
    try {
      const r: R = await post(cfg.endpoint, { data, dryRun });
      setPreviewed(text);
      if (dryRun || !r.imported) {
        setResult(r);
        if (!dryRun) message.warning('Nothing was saved: something changed since the preview. Check the errors below.');
        return;
      }
      message.success(cfg.successText(r));
      for (const prefix of cfg.invalidate) qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && (q.queryKey[0] as string).startsWith(prefix) });
      onDone();
      cfg.onImported?.(r);
    } catch (e) {
      setResult(undefined);
      setParseError(errorMessage(e)); // the whole paste was refused (wrong shape, too many items)
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <>
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <Alert type="info" showIcon title="Paste JSON, check the preview, then import"
          description={<>{cfg.intro} Nothing is saved until you press Import, and then all of it is saved together or none of it. What already exists is skipped, never changed or duplicated, so pasting the same JSON twice is safe.</>}
          action={<Space orientation="vertical">
            <Button size="small" icon={<RobotOutlined />} onClick={() => setShowPrompt((v) => !v)} aria-expanded={showPrompt}>{showPrompt ? 'Hide' : 'Show'} ChatGPT prompt</Button>
            <Button size="small" disabled={guide.loading} onClick={() => { setText(JSON.stringify(guide.example, null, 2)); setResult(undefined); setParseError(undefined); }}>Insert example</Button>
          </Space>} />
        {showPrompt && <PromptPanel prompt={guide.prompt} loading={guide.loading} controls={guide.controls} />}
        <Input.TextArea value={text} onChange={(e) => setText(e.target.value)} rows={result ? 8 : 14} spellCheck={false} aria-label="JSON to import"
          placeholder="Paste ChatGPT's reply here" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12 }} />
        {parseError && <Alert type="error" showIcon title={parseError} />}
        {stale && <Alert type="warning" showIcon title="The JSON changed after the preview. Press Preview again before importing." />}
        {result && (
          <>
            {result.errors.length > 0 && (
              <Alert type="error" showIcon title={`${result.errors.length} error(s): fix them in the JSON and preview again`}
                description={cfg.listErrors === false ? 'Each row marked Error below says what to fix.' : <IssueList items={result.errors} />} />
            )}
            {nothingNew && <Alert type="success" showIcon title="Everything in this JSON already exists: there is nothing to import." />}
            {result.warnings.length > 0 && (
              <Collapse size="small" items={[{ key: 'w', label: <Typography.Text type="warning">{result.warnings.length} warning(s): these will not stop the import</Typography.Text>, children: <IssueList items={result.warnings} /> }]} />
            )}
            {cfg.renderPreview(result)}
          </>
        )}
      </Space>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
        <Button onClick={onDone}>Cancel</Button>
        <Button onClick={() => send(true)} loading={busy === 'preview'} disabled={busy === 'import'}>{result ? 'Preview again' : 'Preview'}</Button>
        <Button type="primary" onClick={() => send(false)} loading={busy === 'import'} disabled={!canImport || busy === 'preview'}>Import</Button>
      </div>
    </>
  );
}

/** "Import JSON" button and its paste → preview → import modal. */
export function JsonImport<R extends ImportResult>({ cfg }: { cfg: ImportConfig<R> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button icon={<ImportOutlined />} onClick={() => setOpen(true)}>{cfg.button ?? 'Import JSON'}</Button>
      <Modal open={open} onCancel={() => setOpen(false)} title={cfg.title} width={1000} destroyOnHidden mask={{ closable: false }} footer={null}>
        <ImportBody cfg={cfg} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}

// ---------- list imports (stories, notices, decks): one row per item ----------

export type ListRow = { index: number; title: string; status: 'new' | 'exists' | 'error'; messages: string[]; details: string[] };
export type ListReport<X = object> = ImportResult & {
  summary: { new: number; existing: number; errors: number };
  rows: (ListRow & X)[];
};

const ROW_TAG = { new: <Tag color="green">New</Tag>, exists: <Tag>Exists · skipped</Tag>, error: <Tag color="error">Error</Tag> };

/** `expand` shows more of a row (e.g. a question as students see it) under the row. */
export function ListPreview<X>({ r, noun, expand, existing = 'Already exist (skipped)' }: { r: ListReport<X>; noun: string; expand?: (row: ListRow & X) => ReactNode; existing?: string }) {
  return (
    <>
      <Row gutter={[12, 12]}>
        <Col xs={8}><Statistic title={`New ${noun}`} value={r.summary.new} /></Col>
        <Col xs={8}><Statistic title={existing} value={r.summary.existing} /></Col>
        <Col xs={8}><Statistic title="With errors" value={r.summary.errors} styles={r.summary.errors ? { content: { color: 'var(--ant-color-error)' } } : undefined} /></Col>
      </Row>
      <Table<ListRow & X> size="small" rowKey="index" dataSource={r.rows} pagination={r.rows.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
        expandable={expand && { expandedRowRender: expand, rowExpandable: (x) => x.status !== 'error' }}
        columns={[
          { title: '#', width: 48, render: (_, x) => x.index + 1 },
          { title: 'Item', render: (_, x) => (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <Typography.Text strong>{x.title}</Typography.Text>
              {x.details.length > 0 && <Space size={[4, 4]} wrap>{x.details.map((d) => <Tag key={d} style={{ marginInlineEnd: 0 }}>{d}</Tag>)}</Space>}
              {x.messages.map((m, i) => <Typography.Text key={i} type={x.status === 'error' ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>{m}</Typography.Text>)}
            </div>
          ) },
          { title: 'Result', width: 140, render: (_, x) => ROW_TAG[x.status] },
        ]} />
    </>
  );
}
