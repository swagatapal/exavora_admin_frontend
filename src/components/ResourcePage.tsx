import { ReactNode, useState } from 'react';
import { Button, Calendar, Card, Drawer, Form, FormInstance, Popconfirm, Space, Table, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useAction, useGet, del, patch, post, put } from '../api/hooks';
import { datesToForm, datesToPayload, Field, FieldItem } from './FormFields';
import { useAuth } from '../auth/AuthContext';

export interface ResourceConfig<T = any> {
  title: string;
  /** Singular name for the drawer heading ('New notice'); defaults to the title without a trailing 's'. */
  itemName?: string;
  /** Starting values of the create form. */
  newValues?: Record<string, any>;
  description?: ReactNode;
  listUrl: string;
  createUrl?: string;
  updateUrl?: (row: T) => string;
  updateMethod?: 'patch' | 'put';
  deleteUrl?: (row: T) => string;
  deleteLabel?: string;
  columns: ColumnsType<T>;
  fields: Field[];
  permission?: string;
  toForm?: (row: T) => Record<string, any>;
  toPayload?: (values: Record<string, any>, editing: T | null) => Record<string, any>;
  rowActions?: (row: T) => ReactNode;
  toolbar?: ReactNode;
  params?: Record<string, unknown>;
  drawerWidth?: number;
  createLabel?: string;
  /** Read-only context shown above the form fields when editing a row. */
  formHeader?: (row: T) => ReactNode;
  /** Fetch the full record before editing (when the list returns a summary). */
  loadRow?: (row: T) => Promise<T>;
  /** Extra controls above the fields; gets the form so they can fill values in. */
  formExtra?: (form: FormInstance) => ReactNode;
  /** Month calendar above the table: click a date to create on it, click an entry to edit it. */
  calendar?: { covers: (row: T, day: Dayjs) => boolean; label: (row: T) => string; newValues: (day: Dayjs) => Record<string, any> };
}

/** Table + create/edit drawer for any REST resource. Works with both plain arrays and paged responses. */
export function ResourcePage<T extends { _id?: string }>({ cfg }: { cfg: ResourceConfig<T> }) {
  const { can } = useAuth();
  const [page, setPage] = useState({ page: 1, limit: 20 });
  const [editing, setEditing] = useState<T | null>(null);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const { data, isLoading } = useGet<any>(cfg.listUrl, { ...page, ...cfg.params });
  const rows: T[] = Array.isArray(data) ? data : data?.items ?? [];
  const paged = data && !Array.isArray(data) && 'total' in data;
  const allowed = !cfg.permission || can(cfg.permission);
  // shortcut: calendar shows the first 200 rows of the list; add a month filter to the API when there are more.
  const { data: calData } = useGet<any>(cfg.calendar ? cfg.listUrl : null, { limit: 200 });
  const calRows: T[] = calData?.items ?? [];
  const base = cfg.listUrl.split('?')[0];

  const save = useAction(
    (values: Record<string, any>) => {
      const body = cfg.toPayload ? cfg.toPayload(datesToPayload(values, cfg.fields), editing) : datesToPayload(values, cfg.fields);
      if (editing) {
        const url = cfg.updateUrl ? cfg.updateUrl(editing) : `${base}/${editing._id}`;
        return cfg.updateMethod === 'put' ? put(url, body) : patch(url, body);
      }
      return post(cfg.createUrl ?? base, body);
    },
    { success: 'Saved', invalidate: [base] },
  );
  const remove = useAction((row: T) => del(cfg.deleteUrl ? cfg.deleteUrl(row) : `${base}/${row._id}`), { success: 'Done', invalidate: [base] });

  const openForm = async (row: T | null, preset?: Record<string, any>) => {
    if (row && cfg.loadRow) row = await cfg.loadRow(row);
    setEditing(row);
    form.resetFields();
    if (row) form.setFieldsValue(datesToForm(cfg.toForm ? cfg.toForm(row) : (row as any), cfg.fields));
    else form.setFieldsValue({ ...cfg.newValues, ...preset });
    setOpen(true);
  };

  const showActions = allowed && (cfg.fields.length || cfg.rowActions || cfg.deleteUrl !== undefined);
  const columns: ColumnsType<T> = [
    ...cfg.columns,
    ...(showActions
      ? [{
          title: 'Actions', key: 'actions', width: 1, fixed: 'right' as const, render: (_: unknown, row: T) => (
            <Space wrap={false}>
              {cfg.fields.length > 0 && <Tooltip title="Edit" placement="bottom"><Button size="small" icon={<EditOutlined />} onClick={() => openForm(row)} aria-label="Edit" /></Tooltip>}
              {cfg.rowActions?.(row)}
              {cfg.deleteUrl !== undefined && (
                <Popconfirm title={`${cfg.deleteLabel ?? 'Delete'} this item?`} onConfirm={() => remove.mutate(row)}
                  okText={cfg.deleteLabel ?? 'Delete'} okButtonProps={{ danger: true }} cancelText="Cancel">
                  <Tooltip title={cfg.deleteLabel ?? 'Delete'} placement="bottom"><Button size="small" danger icon={<DeleteOutlined />} aria-label={cfg.deleteLabel ?? 'Delete'} /></Tooltip>
                </Popconfirm>
              )}
            </Space>
          ),
        }]
      : []),
  ];

  return (
    <Card
      title={<Space direction="vertical" size={0}><Typography.Title level={4} style={{ margin: 0 }}>{cfg.title}</Typography.Title>{cfg.description && <Typography.Text type="secondary">{cfg.description}</Typography.Text>}</Space>}
      extra={<Space>{cfg.toolbar}{allowed && cfg.createUrl !== '' && cfg.fields.length > 0 && <Button type="primary" icon={<PlusOutlined />} onClick={() => openForm(null)}>{cfg.createLabel ?? 'Add'}</Button>}</Space>}
    >
      {cfg.calendar && (
        <Calendar
          onSelect={(day, info) => { if (info.source === 'date' && allowed) openForm(null, cfg.calendar!.newValues(day)); }}
          cellRender={(day, info) => info.type !== 'date' ? null : calRows.filter((r) => cfg.calendar!.covers(r, day)).map((r) => (
            <Button key={r._id} type="link" size="small" block style={{ textAlign: 'left', paddingInline: 0, overflow: 'hidden' }}
              onClick={(e) => { e.stopPropagation(); if (allowed) openForm(r); }}>{cfg.calendar!.label(r)}</Button>
          ))} />
      )}
      <Table<T> rowKey={(r: any) => r._id ?? r.key ?? r.code} loading={isLoading} dataSource={rows} columns={columns} scroll={{ x: true }} sticky={{ offsetHeader: 64 }}
        pagination={paged ? { current: page.page, pageSize: page.limit, total: data.total, showSizeChanger: true, showTotal: (t) => `${t.toLocaleString('en-IN')} total`, onChange: (p, l) => setPage({ page: p, limit: l }) } : false} />
      <Drawer title={`${editing ? 'Edit' : 'New'} ${cfg.itemName ?? cfg.title.replace(/s$/, '')}`} width={cfg.drawerWidth ?? 560} open={open} onClose={() => setOpen(false)} destroyOnHidden
        footer={<Space style={{ display: 'flex', justifyContent: 'flex-end' }}><Button onClick={() => setOpen(false)}>Cancel</Button><Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button></Space>}>
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v, { onSuccess: () => setOpen(false) })}>
          {editing && cfg.formHeader?.(editing)}
          {cfg.formExtra?.(form)}
          {cfg.fields.filter((f) => !(editing && f.hideOnEdit) && !(!editing && f.hideOnCreate)).map((f) => <FieldItem key={f.name} f={f} />)}
        </Form>
      </Drawer>
    </Card>
  );
}
