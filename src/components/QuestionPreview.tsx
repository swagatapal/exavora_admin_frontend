import { Alert, Card, Space, Table, Tabs, Tag } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';
import { RichPreview } from './RichPreview';

// Absolute difficulty scale shared by every exam. Tag by how long a prepared student needs, not by which exam the question came from.
export const BAND_INFO = [
  'Foundation · under 30s · basic formula, one step · SSC MTS/Group D, diagnostics',
  'Standard · 30–60s · 1–2 steps · TCS NQT, Infosys, Wipro, SSC CGL T1, IBPS Clerk',
  'Moderate · 1–2 min · needs a trick · TCS Digital, SSC CGL T2, Bank PO prelims, easy CAT',
  'Hard · 2–3 min · strong concepts, several steps · CAT, XAT, TCS Prime, PO mains',
  'Elite · 3+ min · top 5–10% only · top CAT/XAT percentile sets',
];
export const TYPES = [
  { value: 'single', label: 'Single correct' }, { value: 'multiple', label: 'Multiple correct' }, { value: 'numerical', label: 'Numerical' },
  { value: 'assertion_reason', label: 'Assertion & reason' }, { value: 'match', label: 'Match the following' }, { value: 'passage', label: 'Passage based' },
];

/** Renders the question exactly as students will see it (per language), including the answer key. */
export function QuestionPreview({ values, langs }: { values: any; langs: string[] }) {
  return (
    <Tabs items={langs.map((l) => {
      const t = values?.translations?.[l] ?? {};
      const correct: string[] = values?.correctOptions ?? [];
      return {
        key: l, label: l.toUpperCase(), children: (
          <Space orientation="vertical" style={{ width: '100%' }}>
            {t.passage && <Card size="small" title="Passage"><RichPreview text={t.passage} /></Card>}
            <RichPreview text={t.text} />
            {values?.imageUrl && <img src={values.imageUrl} alt="" style={{ maxWidth: '100%' }} />}
            {t.assertion && <div><b>Assertion (A):</b> <RichPreview text={t.assertion} /><b>Reason (R):</b> <RichPreview text={t.reason} /></div>}
            {t.matchLeft?.length > 0 && (
              <Table size="small" pagination={false} rowKey="i" dataSource={Array.from({ length: Math.max(t.matchLeft.length, t.matchRight?.length ?? 0) }, (_, i) => ({ i, l: t.matchLeft[i], r: t.matchRight?.[i] }))}
                columns={[{ title: 'Column I', render: (_: unknown, r: any) => r.l && `${String.fromCharCode(65 + r.i)}. ${r.l}` }, { title: 'Column II', render: (_: unknown, r: any) => r.r && `${['I','II','III','IV','V','VI','VII','VIII'][r.i]}. ${r.r}` }]} />
            )}
            {values?.type === 'numerical'
              ? <Tag color="green">Answer: {values?.numericalAnswer?.value} ± {values?.numericalAnswer?.tolerance ?? 0}</Tag>
              : (t.options ?? []).map((o: any) => (
                <Card key={o.key} size="small" className={`ex-option${correct.includes(o.key) ? ' ex-option-correct' : ''}`}>
                  <span className="ex-option-key">({o.key})</span>
                  <div className="ex-option-body">
                    <div style={{ flex: 1, minWidth: 0 }}><RichPreview text={o.text} /></div>
                    {o.imageUrl && <img src={o.imageUrl} alt="" style={{ height: 60 }} />}
                    {correct.includes(o.key) && <Tag color="success" icon={<CheckCircleFilled />} style={{ marginInlineEnd: 0 }}>Correct</Tag>}
                  </div>
                </Card>
              ))}
            {t.explanation && <Alert type="info" title="Explanation" description={<RichPreview text={t.explanation} />} />}
          </Space>
        ),
      };
    })} />
  );
}

