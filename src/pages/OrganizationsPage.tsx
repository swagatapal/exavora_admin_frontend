import { Space, Tag, Typography } from 'antd';
import { ResourcePage } from '../components/ResourcePage';
import { SettingsForm } from '../components/SettingsForm';
import { Form, InputNumber, Row, Col } from 'antd';

/**
 * Coaching organizations (F22). Staff create a tenant and name its owner (an existing student account); the owner then
 * invites coaches and students with codes through the API. Seats count students only and cannot go below seats in use.
 * Suspending stops access for everyone without deleting anything.
 */
export function OrganizationsPage() {
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <ResourcePage cfg={{
        title: 'Coaching organizations',
        description: 'Groups run by a coaching institute. Turn the "Coaching organizations" feature on first. Seats do not grant a paid plan; billing is not part of this.',
        listUrl: '/admin/organizations',
        createLabel: 'New organization',
        columns: [
          { title: 'Name', dataIndex: 'name' },
          { title: 'Seats', width: 120, render: (_, r: any) => `${r.seatsUsed} / ${r.seatLimit}` },
          { title: 'Status', width: 120, render: (_, r: any) => <Tag color={r.status === 'active' ? 'green' : 'red'}>{r.status}</Tag> },
        ],
        toPayload: (v: any, editing: any) => (editing ? { name: v.name, seatLimit: v.seatLimit, status: v.status } : { name: v.name, seatLimit: v.seatLimit, ownerEmail: v.ownerEmail }),
        fields: [
          { name: 'name', label: 'Name', required: true },
          { name: 'seatLimit', label: 'Student seats', type: 'number', required: true },
          { name: 'ownerEmail', label: 'Owner\'s account email', required: true, hideOnEdit: true, help: 'Must already be a student account.' },
          { name: 'status', label: 'Status', type: 'select', options: [{ value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }] },
        ],
      }} />
      <SettingsForm settingKey="organizations" title="Organization rules">
        <Row gutter={16}>
          <Col xs={12} md={6}><Form.Item name="inviteDays" label="Invitation valid for (days)"><InputNumber min={1} max={90} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="maxInviteUses" label="Most uses per invitation"><InputNumber min={1} max={5000} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="maxAssignmentQuestions" label="Most questions per assignment"><InputNumber min={1} max={300} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="minCohort" label="Smallest group for an average"><InputNumber min={2} max={100} style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
        <Typography.Text type="secondary">Averages are hidden for groups smaller than this so one student's result cannot be read from them. Students who did not agree to share are never named.</Typography.Text>
      </SettingsForm>
    </Space>
  );
}
