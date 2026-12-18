import { useState } from 'react';
import { Button, Col, Form, Input, Modal, Row, Segmented, Select, Space, Tag, Tooltip, Typography } from 'antd';
import { AimOutlined, CheckCircleOutlined, CheckOutlined, EditOutlined, EnvironmentOutlined, LinkOutlined, SafetyCertificateOutlined, SendOutlined, StopOutlined, TeamOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { ResourcePage } from '../components/ResourcePage';
import { NoticesImport } from '../components/SectionImports';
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

/** Label/date grid; past dates fade, the next upcoming one is highlighted with a countdown. */
function KeyDates({ dates }: { dates?: any[] }) {
  const list = (dates ?? []).filter((d) => d.kind !== 'notification');
  if (!list.length) return <Typography.Text type="secondary">No dates yet</Typography.Text>;
  const now = dayjs();
  const next = list.filter((d) => d.at && dayjs(d.at).isAfter(now)).sort((a, b) => dayjs(a.at).valueOf() - dayjs(b.at).valueOf())[0];
  const days = next ? dayjs(next.at).startOf('day').diff(now.startOf('day'), 'day') : 0;
  return (
    <dl className="ex-dates">
      {list.map((d, i) => {
        const cls = d === next ? 'next' : d.at && dayjs(d.at).isBefore(now) ? 'past' : undefined;
        return [
          <dt key={`t${i}`} className={cls}>{kindLabel(d.kind)}</dt>,
          <dd key={`d${i}`} className={cls}>
            {d.at ? <>{dayjs(d.at).format('DD MMM YYYY')}<span className="ex-time">{dayjs(d.at).format('HH:mm')}</span></> : <i>To be announced</i>}
            {d.tentative && <Tag variant="filled" style={{ marginInline: '6px 0', fontSize: 11, lineHeight: '18px' }}>tentative</Tag>}
            {d === next && <Tag color="processing" variant="filled" style={{ marginInline: '6px 0', fontSize: 11, lineHeight: '18px' }}>{days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}</Tag>}
          </dd>,
        ];
      })}
    </dl>
  );
}

/**
 * Opportunity radar (F08): official notices entered by hand (no scraping). Draft → reviewed by a second person (sets
 * "last verified") → published. Changing a published notice needs an amendment note and tells everyone following it.
 */
export function OpportunitiesPage() {
  const [status, setStatus] = useState<string>('all');
  const [cancelling, setCancelling] = useState<any>(null);
  const [note, setNote] = useState('');
  const { data: settings } = useGet<any>('/admin/settings');
  const { user, can } = useAuth();
  const quals = (settings?.radar?.qualifications ?? []).map((q: string) => ({ value: q, label: q }));
  const inv = { invalidate: ['/admin/opportunities'] };
  const review = useAction((id: string) => post(`/admin/opportunities/${id}/review`, {}), { success: 'Reviewed', ...inv });
  const approve = useAction((id: string) => post(`/admin/opportunities/${id}/approve`, {}), { success: 'Approved and published', ...inv });
  const publish = useAction((id: string) => post(`/admin/opportunities/${id}/publish`, {}), { success: 'Published', ...inv });
  const cancel = useAction(({ id, note }: { id: string; note: string }) => post(`/admin/opportunities/${id}/cancel`, { note }), { success: 'Cancelled; followers notified', ...inv });

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }} className="ex-opps">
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
        toolbar: <Space wrap><Segmented value={status} onChange={(v) => setStatus(String(v))} options={['all', 'draft', 'reviewed', 'published', 'cancelled'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} /><NoticesImport /></Space>,
        columns: [
          { title: 'Notice', render: (_, r: any) => (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 260 }}>
              <Typography.Text strong>{r.title}</Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.authority}{r.noticeId ? ` · No. ${r.noticeId}` : ''}</Typography.Text>
              <Space size={4} wrap>
                <Tag icon={<AimOutlined />} style={{ marginInlineEnd: 0 }}>{r.targetId?.name ?? 'No target exam'}</Tag>
                {r.jurisdiction && <Tag icon={<EnvironmentOutlined />} style={{ marginInlineEnd: 0 }}>{r.jurisdiction}</Tag>}
              </Space>
            </div>
          ) },
          { title: 'Key dates', width: 330, render: (_, r: any) => <KeyDates dates={r.dates} /> },
          { title: 'Status', width: 230, render: (_, r: any) => (
            <div className="ex-meta">
              <Space size={6}><Tag className="ex-status" color={STATUS_COLOR[r.status]} style={{ marginInlineEnd: 0 }}>{r.status}</Tag><Typography.Text type="secondary" style={{ fontSize: 12 }}>v{r.version}</Typography.Text></Space>
              {r.lastVerifiedAt && <Tooltip title={fmtDate(r.lastVerifiedAt)}><span><SafetyCertificateOutlined />Verified {dayjs(r.lastVerifiedAt).format('DD MMM YYYY')}</span></Tooltip>}
              {r.updatedBy?.name && <span><EditOutlined />Edited by {r.updatedBy.name}</span>}
              {r.reviewedBy?.name && <span><CheckCircleOutlined />Reviewed by {r.reviewedBy.name}</span>}
              {r.status === 'published' && <span><TeamOutlined />{r.followers ?? 0} following</span>}
            </div>
          ) },
        ],
        rowActions: (r: any) => (
          <Space>
            <Tooltip title="Open official notice" placement="bottom">
              <Button size="small" icon={<LinkOutlined />} href={r.sourceUrl} target="_blank" rel="noreferrer noopener" aria-label="Open official notice" />
            </Tooltip>
            {r.status === 'draft' && <Button size="small" icon={<CheckOutlined />} disabled={r.updatedBy?._id === user?._id} title={r.updatedBy?._id === user?._id ? 'Another person must review your edit' : undefined} onClick={() => review.mutate(r._id)}>Review</Button>}
            {can('*') && r.status === 'draft' && <Button size="small" type="primary" icon={<CheckCircleOutlined />} onClick={() => approve.mutate(r._id)}>Approve</Button>}
            {r.status === 'reviewed' && <Button size="small" type="primary" icon={<SendOutlined />} onClick={() => publish.mutate(r._id)}>Publish</Button>}
            {r.status === 'published' && <Button size="small" danger icon={<StopOutlined />} onClick={() => { setNote(''); setCancelling(r); }}>Cancel notice</Button>}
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
