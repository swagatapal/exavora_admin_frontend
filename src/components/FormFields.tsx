import { ReactNode, useEffect, useRef, useState } from 'react';
import { Button, DatePicker, Form, Input, InputNumber, Select, Space, Switch, Upload, App, Image } from 'antd';
import { MinusCircleOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { api, errorMessage } from '../api/client';
import { useQuery } from '@tanstack/react-query';
import { useGet } from '../api/hooks';

export type FieldType =
  | 'text' | 'textarea' | 'number' | 'switch' | 'select' | 'multiselect' | 'tags' | 'date' | 'day' | 'remote' | 'remoteMulti' | 'students' | 'questions' | 'image' | 'list' | 'password';

export interface Field {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  options?: { label: string; value: string | number | boolean }[];
  remote?: { url: string; labelKey?: string; valueKey?: string; params?: Record<string, unknown> };
  fields?: Field[]; // for type 'list'
  help?: ReactNode;
  placeholder?: string;
  hideOnEdit?: boolean;
  hideOnCreate?: boolean;
  min?: number;
  span?: 'half';
}

/** Flattens tree/paged/array API shapes into select options. */
function toOptions(data: any, labelKey = 'name', valueKey = '_id'): { label: string; value: string }[] {
  const rows: any[] = Array.isArray(data) ? data : data?.items ?? data?.plans ?? [];
  const out: { label: string; value: string }[] = [];
  const walk = (list: any[], prefix = '') => {
    for (const r of list) {
      out.push({ label: prefix + (r[labelKey] ?? r.title ?? r.name ?? r.code ?? r[valueKey]), value: r[valueKey] });
      if (Array.isArray(r.children) && r.children.length) walk(r.children, prefix + (r[labelKey] ?? r.name) + ' › ');
    }
  };
  walk(rows);
  return out;
}

export function RemoteSelect({ url, labelKey, valueKey, params, multiple, ...rest }: { url: string; labelKey?: string; valueKey?: string; params?: Record<string, unknown>; multiple?: boolean; value?: any; onChange?: (v: any) => void; placeholder?: string; allowClear?: boolean; style?: React.CSSProperties }) {
  const { data, isLoading } = useGet(url, params ?? { limit: 200 });
  const options = toOptions(data, labelKey, valueKey);
  // A saved value can be missing from the list (unpublished, or past the 200 limit): look it up so we show its name, not its id.
  const ids: unknown[] = multiple ? rest.value ?? [] : rest.value ? [rest.value] : [];
  const missing = data ? ids.filter((id): id is string => typeof id === 'string' && !options.some((o) => o.value === id)) : [];
  const { data: found } = useQuery({
    queryKey: [url, 'lookup', missing],
    enabled: missing.length > 0,
    queryFn: () => Promise.all(missing.map((id) => api.get(`${url.split('?')[0]}/${id}`).then((r) => r.data).catch(() => null))),
  });
  const extra = found ? missing.map((id, i) => {
    const r = found[i];
    if (!r || typeof r !== 'object') return { value: id, label: `Unavailable (…${id.slice(-6)})` };
    const name = r[labelKey ?? 'name'] ?? r.title ?? r.name ?? r.code ?? id;
    const off = params?.status && r.status && r.status !== params.status ? ` (${r.status})` : '';
    return { value: id, label: `${name}${off}` };
  }) : [];
  return (
    <Select showSearch optionFilterProp="label" loading={isLoading} mode={multiple ? 'multiple' : undefined} allowClear
      options={[...options, ...extra]} {...rest} />
  );
}

/** Search published questions by text and pick several; the form value stays a list of ids. */
export function QuestionSelect({ value = [], onChange }: { value?: string[]; onChange?: (v: string[]) => void }) {
  const [opts, setOpts] = useState<{ label: string; value: string }[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const search = async (q: string) => {
    const { data } = await api.get('/admin/questions', { params: { status: 'published', search: q || undefined, limit: 20 } });
    const list = (data.items ?? []).map((x: any) => ({ value: x._id as string, label: String(x.translations?.en?.text ?? x._id).replace(/\s+/g, ' ').slice(0, 90) }));
    setOpts(list);
    setNames((n) => ({ ...n, ...Object.fromEntries(list.map((o: any) => [o.value, o.label])) }));
  };
  useEffect(() => { search(''); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const all = [...opts, ...value.filter((v) => !opts.some((o) => o.value === v)).map((v) => ({ value: v, label: names[v] ?? `Question …${v.slice(-6)}` }))];
  return <Select mode="multiple" showSearch filterOption={false} onSearch={search} options={all} value={value} onChange={onChange} placeholder="Search published questions by text" />;
}

export const studentLabel = (s: any) => (s.name ? `${s.name} · ${s.email ?? s.phone ?? ''}` : s.email ?? s.phone ?? String(s._id));

/** Pick students by searching the server (name, email or phone), so any student can be found, not only the newest 200. */
export function StudentSelect({ value, onChange, multiple, placeholder, style }: { value?: any; onChange?: (v: any) => void; multiple?: boolean; placeholder?: string; style?: React.CSSProperties }) {
  const [opts, setOpts] = useState<{ label: string; value: string }[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const search = async (q: string) => {
    const n = ++seq.current;
    setBusy(true);
    try {
      const { data } = await api.get('/admin/students', { params: { search: q.trim() || undefined, limit: 20 } });
      if (n !== seq.current) return; // a newer search has started: drop this stale result
      const list = (data.items ?? []).map((x: any) => ({ value: String(x._id), label: studentLabel(x) }));
      setOpts(list);
      setNames((m) => ({ ...m, ...Object.fromEntries(list.map((o: any) => [o.value, o.label])) }));
    } catch { /* keep the previous options */ } finally { if (n === seq.current) setBusy(false); }
  };
  useEffect(() => { search(''); return () => clearTimeout(timer.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const picked: string[] = multiple ? value ?? [] : value ? [value] : [];
  const all = [...opts, ...picked.filter((v) => !opts.some((o) => o.value === v)).map((v) => ({ value: v, label: names[v] ?? `Student …${String(v).slice(-6)}` }))];
  return (
    <Select mode={multiple ? 'multiple' : undefined} showSearch filterOption={false} allowClear loading={busy} options={all} value={value} onChange={onChange} style={style}
      placeholder={placeholder ?? 'Search by name, email or phone'} notFoundContent={busy ? 'Searching…' : 'No students match'}
      onSearch={(q) => { clearTimeout(timer.current); timer.current = setTimeout(() => search(q), 250); }} />
  );
}

export function ImageInput({ value, onChange }: { value?: string; onChange?: (v: string) => void }) {
  const { message } = App.useApp();
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      {value && <Image src={value} height={80} />}
      <Space.Compact style={{ width: '100%' }}>
        <Input value={value} onChange={(e) => onChange?.(e.target.value)} placeholder="https://… or upload" />
        <Upload showUploadList={false} accept="image/png,image/jpeg,image/webp,image/gif"
          customRequest={async ({ file, onSuccess, onError }) => {
            try {
              const fd = new FormData();
              fd.append('file', file as Blob);
              const { data } = await api.post('/admin/media', fd);
              onChange?.(data.url);
              onSuccess?.(data);
            } catch (e) {
              message.error(errorMessage(e));
              onError?.(e as Error);
            }
          }}>
          <Button icon={<UploadOutlined />}>Upload</Button>
        </Upload>
      </Space.Compact>
    </Space>
  );
}

function control(f: Field) {
  switch (f.type) {
    case 'textarea': return <Input.TextArea rows={4} placeholder={f.placeholder} />;
    case 'password': return <Input.Password />;
    case 'number': return <InputNumber style={{ width: '100%' }} min={f.min} />;
    case 'switch': return <Switch />;
    case 'select': return <Select options={f.options} allowClear placeholder={f.placeholder} />;
    case 'multiselect': return <Select mode="multiple" options={f.options} />;
    case 'tags': return <Select mode="tags" tokenSeparators={[',']} placeholder={f.placeholder ?? 'Type and press enter'} />;
    case 'date': return <DatePicker showTime style={{ width: '100%' }} />;
    case 'day': return <DatePicker style={{ width: '100%' }} placeholder={f.placeholder} />;
    case 'remote': return <RemoteSelect {...f.remote!} placeholder={f.placeholder} />;
    case 'remoteMulti': return <RemoteSelect {...f.remote!} multiple placeholder={f.placeholder} />;
    case 'students': return <StudentSelect multiple placeholder={f.placeholder} />;
    case 'questions': return <QuestionSelect />;
    case 'image': return <ImageInput />;
    default: return <Input placeholder={f.placeholder} />;
  }
}

export function FieldItem({ f, prefix = [] }: { f: Field; prefix?: (string | number)[] }) {
  const name = [...prefix, f.name];
  if (f.type === 'list') {
    return (
      <Form.Item label={f.label} help={f.help}>
        <Form.List name={name}>
          {(items, { add, remove }) => (
            <>
              {items.map((item) => (
                <Space key={item.key} align="start" wrap style={{ display: 'flex', marginBottom: 8 }}>
                  {f.fields!.map((sub) => (
                    <Form.Item key={sub.name} name={[item.name, sub.name]} rules={sub.required ? [{ required: true, message: `${sub.label} is required` }] : undefined}
                      valuePropName={sub.type === 'switch' ? 'checked' : 'value'} style={{ minWidth: sub.type === 'textarea' ? 320 : 140, marginBottom: 0 }}>
                      {sub.type === 'textarea' ? <Input.TextArea rows={2} placeholder={sub.label} /> : sub.type === 'number' ? <InputNumber placeholder={sub.label} min={sub.min} /> : control({ ...sub, placeholder: sub.label })}
                    </Form.Item>
                  ))}
                  <MinusCircleOutlined aria-label="Remove row" onClick={() => remove(item.name)} style={{ marginTop: 8 }} />
                </Space>
              ))}
              <Button type="dashed" onClick={() => add()} icon={<PlusOutlined />}>Add</Button>
            </>
          )}
        </Form.List>
      </Form.Item>
    );
  }
  return (
    <Form.Item name={name} label={f.label} help={f.help} valuePropName={f.type === 'switch' ? 'checked' : 'value'}
      rules={f.required ? [{ required: true, message: `${f.label} is required` }] : undefined}>
      {control(f)}
    </Form.Item>
  );
}

/** ISO strings ↔ dayjs for date fields (top level and inside lists). */
export function datesToForm(values: Record<string, any>, fields: Field[]) {
  const out = { ...values };
  for (const f of fields) {
    if ((f.type === 'date' || f.type === 'day') && out[f.name]) out[f.name] = dayjs(out[f.name]);
  }
  return out;
}
export function datesToPayload(values: Record<string, any>, fields: Field[]) {
  const out = { ...values };
  for (const f of fields) {
    if (f.type === 'date' && out[f.name]) out[f.name] = (out[f.name] as dayjs.Dayjs).toISOString();
    // calendar day (no time zone shift): sent as YYYY-MM-DD, empty = null
    if (f.type === 'day') out[f.name] = out[f.name] ? (out[f.name] as dayjs.Dayjs).format('YYYY-MM-DD') : null;
  }
  return out;
}
