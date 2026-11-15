import { useEffect, ReactNode } from 'react';
import { Button, Card, Form } from 'antd';
import { put, useAction, useGet } from '../api/hooks';

/** Edits one settings document (`/admin/settings/:key`). Children are Form.Items bound to fields of the value. */
export function SettingsForm({ settingKey, title, children, extra }: { settingKey: string; title: ReactNode; children: ReactNode; extra?: ReactNode }) {
  const [form] = Form.useForm();
  const { data, isLoading } = useGet<any>('/admin/settings');
  const save = useAction((value: any) => put(`/admin/settings/${settingKey}`, { value }), { success: 'Settings saved', invalidate: ['/admin/settings'] });
  useEffect(() => {
    if (data?.[settingKey]) form.setFieldsValue(Array.isArray(data[settingKey]) ? { list: data[settingKey] } : data[settingKey]);
  }, [data, settingKey, form]);
  return (
    <Card title={title} loading={isLoading} extra={extra}>
      <Form form={form} layout="vertical" onFinish={(v) => save.mutate(Array.isArray(data?.[settingKey]) ? v.list : { ...data?.[settingKey], ...v })}>
        {children}
        <Button type="primary" htmlType="submit" loading={save.isPending}>Save</Button>
      </Form>
    </Card>
  );
}
