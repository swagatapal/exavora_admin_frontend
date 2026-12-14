import { useState } from 'react';
import { Button, Col, Form, Input, Modal, Row, Segmented, Select, Space, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { ResourcePage } from '../components/ResourcePage';
import { fmtDate } from '../components/common';
import { post, useAction, useGet } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import { SettingsForm } from '../components/SettingsForm';

const STATUS_COLOR: Record<string, string> = { draft: 'default', reviewed: 'blue', published: 'green', cancelled: 'red' };
const DATE_KINDS = [['notification', 'Notification'], ['application_start', 'Applications open'], ['application_end', 'Last date to apply'], ['admit_card', 'Admit card'], ['exam', 'Exam'], ['result', 'Result']];
const kindLabel = (k: string) => DATE_KINDS.find(([v]) => v === k)?.[1] ?? k;
const toDay = (v: any) => (v ? dayjs(v) : undefined);
// day fields reach toPayload as 'YYYY-MM-DD' strings (datesToPayload), list dates as dayjs: dayjs() takes both
const toIso = (v: any) => (v ? dayjs(v).toISOString() : null);

/**
 * Opportunity radar (F08): official notices entered by hand (no scraping). Draft → reviewed by a second person (sets
 * "last verified") → published. Changing a published notice needs an amendment note and tells everyone following it.
 */
export function OpportunitiesPage() {
  const [status, setStatus] = useState<string>('all');
  const [cancelling, setCancelling] = useState<any>(null);
  const [note, setNote] = useState('');
  const { data: settings } = useGet<any>('/admin/settings');
  const { user } = useAuth();
  const quals = (settings?.radar?.qualifications ?? []).map((q: string) => ({ value: q, label: q }));
  const inv = { invalidate: ['/admin/opportunities'] };
  const review = useAction((id: string) => post(`/admin/opportunities/${id}/review`, {}), { success: 'Reviewed', ...inv });
  const publish = useAction((id: string) => post(`/admin/opportunities/${id}/publish`, {}), { success: 'Published', ...inv });
  const cancel = useAction(({ id, note }: { id: string; note: string }) => post(`/admin/opportunities/${id}/cancel`, { note }), { success: 'Cancelled; followers notified', ...inv });

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <ResourcePage cfg={{
        title: 'Exam opportunities',
        itemName: 'notice',
        description: 'Official exam notices. Use only the authority\'s own links.',
        // an empty date shows to students as "to be announced"; delete the rows a notice does not have
        newValues: { dates: ['application_start', 'application_end', 'admit_card', 'exam', 'result'].map((kind) => ({ kind })) },
        listUrl: '/admin/opportunities',
        params: status === 'all' ? {} : { status },
        createLabel: 'New notice',
        drawerWidth: 760,
        toolbar: <Segmented value={status} onChange={(v) => setStatus(String(v))} options={['all', 'draft', 'reviewed', 'published', 'cancelled'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} />,
        columns: [
          { title: 'Notice', render: (_, r: any) => <Space direction="vertical" size={0}><Typography.Text strong>{r.title}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.authority}{r.noticeId ? ` · ${r.noticeId}` : ''} · {r.targetId?.name ?? '—'} · {r.jurisdiction}</Typography.Text></Space> },
          { title: 'Key dates', width: 220, render: (_, r: any) => <Space direction="vertical" size={0}>{(r.dates ?? []).filter((d: any) => d.kind !== 'notification').map((d: any) => <Typography.Text key={d.kind} style={{ fontSize: 12 }}>{kindLabel(d.kind)}: {d.at ? fmtDate(d.at) : 'TBA'}{d.tentative ? ' (tentative)' : ''}</Typography.Text>)}</Space> },
          { title: 'Status', width: 170, render: (_, r: any) => <Space direction="vertical" size={0}><Tag color={STATUS_COLOR[r.status]}>{r.status} · v{r.version}</Tag><Typography.Text type="secondary" style={{ fontSize: 12 }}>edited by {r.updatedBy?.name ?? '—'}{r.reviewedBy ? ` · reviewed by ${r.reviewedBy.name}` : ''}</Typography.Text>{r.lastVerifiedAt ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>verified {fmtDate(r.lastVerifiedAt)}</Typography.Text> : null}{r.status === 'published' ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.followers} following</Typography.Text> : null}</Space> },
        ],
        rowActions: (r: any) => (
          <Space>
            <a href={r.sourceUrl} target="_blank" rel="noreferrer noopener">Source</a>
            {r.status === 'draft' && <Button size="small" disabled={r.updatedBy?._id === user?._id} title={r.updatedBy?._id === user?._id ? 'Another person must review your edit' : undefined} onClick={() => review.mutate(r._id)}>Review</Button>}
            {r.status === 'reviewed' && <Button size="small" type="primary" onClick={() => publish.mutate(r._id)}>Publish</Button>}
            {r.status === 'published' && <Button size="small" danger onClick={() => { setNote(''); setCancelling(r); }}>Cancel notice</Button>}
          </Space>
        ),
        toForm: (r: any) => ({
          ...r, targetId: r.targetId?._id ?? r.targetId, sourcePublishedAt: toDay(r.sourcePublishedAt),
          dates: (r.dates ?? []).map((d: any) => ({ ...d, at: toDay(d.at) })),
          minAge: r.criteria?.minAge, maxAge: r.criteria?.maxAge, ageAsOn: toDay(r.criteria?.ageAsOn), qualifications: r.criteria?.qualifications ?? [],
          relaxations: r.criteria?.relaxations ?? [], otherConditions: r.criteria?.otherConditions, amendmentNote: undefined,
        }),
        toPayload: (v: any) => ({
          title: v.title, authority: v.authority, noticeId: v.noticeId || undefined, jurisdiction: v.jurisdiction || undefined, targetId: v.targetId, timezone: v.timezone || undefined,
          sourceUrl: v.sourceUrl, applyUrl: v.applyUrl || undefined, sourcePublishedAt: toIso(v.sourcePublishedAt) ?? undefined, amendmentNote: v.amendmentNote || undefined,
          dates: (v.dates ?? []).map((d: any) => ({ kind: d.kind, at: toIso(d.at), tentative: !!d.tentative, note: d.note || undefined })),
          criteria: {
            minAge: v.minAge ?? undefined, maxAge: v.maxAge ?? undefined, ageAsOn: toIso(v.ageAsOn) ?? undefined, qualifications: v.qualifications ?? [],
            relaxations: (v.relaxations ?? []).filter((x: any) => x?.category), otherConditions: v.otherConditions || undefined,
          },
        }),
        fields: [
          { name: 'title', label: 'Title', required: true, placeholder: 'CTET December 2026' },
          { name: 'authority', label: 'Conducting authority', required: true, span: 'half' },
          { name: 'noticeId', label: 'Notice number', span: 'half' },
          { name: 'targetId', label: 'Target exam', type: 'remote', required: true, remote: { url: '/admin/catalog/tree' }, span: 'half' },
          { name: 'jurisdiction', label: 'Region', placeholder: 'All India / Haryana', span: 'half' },
          { name: 'sourceUrl', label: 'Official notice link', required: true, help: 'https on an allowed official domain (Settings below).' },
          { name: 'applyUrl', label: 'Official application link' },
          { name: 'sourcePublishedAt', label: 'Notice published on', type: 'day', span: 'half' },
          { name: 'timezone', label: 'Timezone', placeholder: 'Asia/Kolkata', span: 'half' },
          {
            name: 'dates', label: 'Dates (leave the date empty for "to be announced")', type: 'list',
            fields: [
              { name: 'kind', label: 'Date', type: 'select', required: true, options: DATE_KINDS.map(([value, label]) => ({ value, label })) },
              { name: 'at', label: 'When', type: 'date' },
              { name: 'tentative', label: 'Tentative', type: 'switch' },
              { name: 'note', label: 'Note' },
            ],
          },
          { name: 'minAge', label: 'Minimum age', type: 'number', span: 'half' },
          { name: 'maxAge', label: 'Maximum age', type: 'number', span: 'half' },
          { name: 'ageAsOn', label: 'Age counted on', type: 'day', span: 'half' },
          { name: 'qualifications', label: 'Qualifications (any one)', type: 'multiselect', options: quals, span: 'half' },
          { name: 'relaxations', label: 'Upper-age relaxations', type: 'list', fields: [{ name: 'category', label: 'Category code', required: true }, { name: 'years', label: 'Years', type: 'number', required: true }, { name: 'note', label: 'Note' }] },
          { name: 'otherConditions', label: 'Other conditions (shown to students, not checked)', type: 'textarea' },
          { name: 'amendmentNote', label: 'What changed (required when editing a published notice; followers are notified)', type: 'textarea', hideOnEdit: false },
        ],
      }} />
      <Modal open={!!cancelling} title={`Cancel "${cancelling?.title}"?`} okText="Cancel notice" okButtonProps={{ danger: true, disabled: !note.trim() }}
        onOk={() => { cancel.mutate({ id: cancelling._id, note }); setCancelling(null); }} onCancel={() => setCancelling(null)}>
        <Typography.Paragraph type="secondary">{cancelling?.followers ?? 0} student(s) who saved it or set reminders will be notified with this reason.</Typography.Paragraph>
        <Input.TextArea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason, as stated by the authority" />
      </Modal>
      <SettingsForm settingKey="radar" title="Radar rules">
        <Row gutter={16}>
          <Col xs={24} md={12}><Form.Item name="allowedDomains" label="Allowed official domains (sub-domains included)"><Select mode="tags" tokenSeparators={[',', ' ']} /></Form.Item></Col>
          <Col xs={24} md={6}><Form.Item name="reminderDaysBefore" label="Reminder days before a date"><Select mode="multiple" options={[0, 1, 2, 3, 5, 7, 10, 14, 30].map((n) => ({ value: n, label: n === 0 ? 'On the day' : n === 1 ? '1 day' : `${n} days` }))} /></Form.Item></Col>
          <Col xs={24} md={6}><Form.Item name="qualifications" label="Qualification codes"><Select mode="tags" tokenSeparators={[',']} /></Form.Item></Col>
        </Row>
        <Typography.Text type="secondary">Reminders go only to students who chose them, for firm (non-tentative) dates. Eligibility checks are preliminary and store nothing.</Typography.Text>
      </SettingsForm>
    </Space>
  );
}
