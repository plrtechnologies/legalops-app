
import { useMemo, useState } from 'react';
import {
  Table,
  Typography,
  Space,
  Form,
  DatePicker,
  Select,
  Input,
  Button,
  Tag,
  Tooltip,
  Modal,
  Descriptions,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { SearchOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import dayjs, { type Dayjs } from 'dayjs';
import { reportsApi, type AuditLogRow } from '../../services/api';

const { Title, Text } = Typography;

const ENTITY_TYPES = [
  
  { value: 'opinion_request', label: 'Opinion Requests' },
  { value: 'bank_client', label: 'Bank Clients' },
  { value: 'user', label: 'Users' },
  { value: 'audit_log', label: 'Audit Logs' },
  { value: 'report', label: 'Reports' },
  { value: 'tenant', label: 'Tenant Settings' },
];
const ACTION_TYPES: Record<string, { value: string; label: string }[]> = {
  opinion_request: [
    { value: 'CREATED', label: 'Created' },
    { value: 'UPDATED', label: 'Updated' },
    { value: 'DELETED', label: 'Deleted' },
    { value: 'ASSIGNED', label: 'Assigned' },
    { value: 'STATUS_CHANGED', label: 'Status Changed' },
  ],
  bank_client: [
    { value: 'CREATED', label: 'Created' },
    { value: 'UPDATED', label: 'Updated' },
    { value: 'DELETED', label: 'Deleted' },
  ],
  user: [
    { value: 'CREATED', label: 'Created' },
    { value: 'UPDATED', label: 'Updated' },
    { value: 'ROLE_CHANGED', label: 'Role Changed' },
    { value: 'DEACTIVATED', label: 'Deactivated' },
  ],
  audit_log: [
    { value: 'VIEWED', label: 'Viewed' },
    { value: 'EXPORTED', label: 'Exported' },
  ],
  report: [
    { value: 'EXPORTED', label: 'Exported' },
  ],
  tenant: [
    { value: 'SETTINGS_UPDATED', label: 'Settings Updated' },
    { value: 'BRANDING_UPDATED', label: 'Branding Updated' },
  ],
};

const MODULE_LABELS: Record<string, string> = {
  opinion_request: 'Opinion Requests',
  bank_client: 'Bank Clients',
  user: 'Users',
  audit_log: 'Audit Logs',
  report: 'Reports',
  tenant: 'Tenant Settings',
  document: 'Opinion Requests',
  opinion: 'Opinion Requests',
};

const ENTITY_LABELS: Record<string, string> = {
  opinion_request: 'Opinion Request',
  document: 'Document',
  opinion: 'Opinion',
  tenant: 'Tenant',
  bank_client: 'Bank Clients',
  user: 'Users',
};

const ACTION_LABELS: Record<string, string> = {
  CREATED: 'Created',
  UPDATED: 'Updated',
  DELETED: 'Deleted',
  DEACTIVATED: 'Deactivated',
  ROLE_CHANGED: 'Role Changed',
  ASSIGNED: 'Assigned',
  STATUS_CHANGED: 'Status Changed',
  SUBMITTED: 'Submitted',
  SUBMITTED_FOR_REVIEW: 'Submitted for Review',
  APPROVED: 'Approved',
  ISSUED: 'Issued',
  EXPORTED: 'Exported',
  SETTINGS_UPDATED: 'Settings Updated',
  BRANDING_UPDATED: 'Branding Updated',
  VIEWED: 'Viewed',
};

function jsonPreview(
  v: Record<string, unknown> | null | undefined,
): string {
  if (v == null || Object.keys(v).length === 0) return '—';

  try {
    return JSON.stringify(v);
  } catch {
    return '—';
  }
}

function formatEntityType(value: string): string {
  return ENTITY_LABELS[value] ??
    value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatAction(value: string): string {
  return ACTION_LABELS[value.toUpperCase()] ??
    value.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AuditLogsReportPage() {
  const [form] = Form.useForm();
  const [selectedEntityType, setSelectedEntityType] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

 const [query, setQuery] = useState<{
  from?: string;
  to?: string;
  entityType?: string;
  action?: string;
  module?: string;
  status?: 'SUCCESS' | 'FAILED';
  userId?: string;
}>({});

  const offset = (page - 1) * pageSize;

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['reports', 'audit-logs', query, page, pageSize],
    queryFn: () =>
      reportsApi
        .auditLogs({
          ...query,
          limit: pageSize,
          offset,
        })
        .then((r) => r.data),
  });

  const onSearch = (values: {
  startDate?: Dayjs;
  endDate?: Dayjs;
  entityType?: string;
  action?: string;
  module?: string;
  status?: 'SUCCESS' | 'FAILED';
  userId?: string;
}) => {
  setPage(1);

  setQuery({
    from: values.startDate
      ? values.startDate.startOf('day').toISOString()
      : undefined,

    to: values.endDate
      ? values.endDate.endOf('day').toISOString()
      : undefined,

    entityType: values.entityType || undefined,
    action: values.action || undefined,
    module: values.module || undefined,
    status: values.status || undefined,
    userId: values.userId?.trim() || undefined,
  });
};

  const columns: ColumnsType<AuditLogRow> = useMemo(
    () => [
      {
        title: 'When',
        dataIndex: 'createdAt',
        key: 'createdAt',
        width: 180,
        render: (d: string) =>
          dayjs(d).isValid()
            ? dayjs(d).format('DD MMM YYYY HH:mm:ss')
            : '—',
      },
      {
  title: 'Module',
  dataIndex: 'module',
  key: 'module',
  render: (module: string | null) => (
    <Text>
      {module
        ? module.replace(/_/g, ' ')
        : '—'}
    </Text>
  ),
},
      {
        title: 'Record Type',
        key: 'entity',
        width: 200,
        render: (_, row) => (
          <Space direction="vertical" size={0}>
            <Tag color="purple">
              {formatEntityType(row.entityType)}
            </Tag>

            <Text
              type="secondary"
              style={{ fontSize: 12 }}
              copyable={{ text: row.entityId }}
            >
              {row.entityId
                ? `${row.entityId.slice(0, 8)}…`
                : '—'}
            </Text>
          </Space>
        ),
      },
      {
        title: 'Action',
        dataIndex: 'action',
        key: 'action',
        width: 160,
        render: (action: string) => (
          <Tag color="blue">
            {formatAction(action)}
          </Tag>
        ),
      },
      {
        title: 'User',
        key: 'user',
        width: 220,
        render: (_, row) => (
          <Space direction="vertical" size={0}>
            <Text style={{ fontSize: 13 }}>
              {row.userEmail || 'Unknown user'}
            </Text>

            <Text
              type="secondary"
              style={{ fontSize: 12 }}
              copyable={row.userId ? { text: row.userId } : false}
            >
              {row.userId || '—'}
            </Text>
          </Space>
        ),
      },
      {
        title: 'IP Address',
        dataIndex: 'ipAddress',
        key: 'ip',
        width: 130,
        render: (ip: string | null) => ip ?? '—',
      },
      {
        title: 'Details',
        key: 'details',
        ellipsis: true,
        render: (_, row) => {
          const oldV = jsonPreview(row.oldValues);
          const newV = jsonPreview(row.newValues);

          const text = [
            oldV !== '—' ? `Old: ${oldV}` : '',
            newV !== '—' ? `New: ${newV}` : '',
          ]
            .filter(Boolean)
            .join(' | ');

          return (
            <Tooltip
              title={
                <pre
                  style={{
                    maxWidth: 480,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {text}
                </pre>
              }
            >
              <Text
                ellipsis
                style={{
                  maxWidth: 320,
                  display: 'block',
                }}
              >
                {text || '—'}
              </Text>
            </Tooltip>
          );
        },
      },
      {
  title: 'Status',
  key: 'status',
  width: 120,
  render: (_, row) => {
    const status = row.status;

    if (!status) return '—';

    const color =
  status === 'SUCCESS'
    ? 'success'
    : status === 'FAILED'
      ? 'error'
      : 'warning';

return <Tag color={color}>{status}</Tag>;

  },
},
{
  title: 'View Details',
  key: 'viewDetails',
  render: (_, row) => (
    <Button type="link" onClick={() => setSelectedLog(row)}>
      View Details →
    </Button>
  ),
},


    ],
    [],
  );

  return (
    <>
      <Title level={4} style={{ marginTop: 0 }}>
        Audit Logs
      </Title>

      <Text type="secondary">
        Compliance trail for your firm (filtered by your tenant).
      </Text>

      <Form
  form={form}
  layout="inline"
  onFinish={onSearch}
  style={{
    marginTop: 20,
    marginBottom: 16,
    rowGap: 12,
    flexWrap: 'wrap',
  }}
>
  <Form.Item name="entityType" label="Entity Type">
  <Select
    allowClear
    placeholder="All Entities"
    style={{ width: 180 }}
    options={ENTITY_TYPES}
    onChange={(value) => {
      const entityType = value || '';
      setSelectedEntityType(entityType);
      form.setFieldValue('action', undefined);
    }}
  />
</Form.Item>

<Form.Item name="action" label="Action">
  <Select
    allowClear
    placeholder="All Actions"
    style={{ width: 180 }}
    options={
      selectedEntityType
        ? ACTION_TYPES[selectedEntityType] ?? []
        : Object.values(ACTION_TYPES).flat().filter(
            (item, index, arr) =>
              arr.findIndex((x) => x.value === item.value) === index,
          )
    }
  />
</Form.Item>
<Form.Item name="module" label="Module">
  <Select
    allowClear
    placeholder="All Modules"
    style={{ width: 180 }}
    options={[
      { value: 'OPINION_REQUESTS', label: 'Opinion Requests' },
      { value: 'OPINIONS', label: 'Opinions' },
      { value: 'BANK_CLIENTS', label: 'Bank Clients' },
      { value: 'USERS', label: 'Users' },
    ]}
  />
</Form.Item>

<Form.Item name="status" label="Status">
  <Select
    allowClear
    placeholder="All Statuses"
    style={{ width: 150 }}
    options={[
      { value: 'SUCCESS', label: 'Success' },
      { value: 'FAILED', label: 'Failed' },
    ]}
  />
</Form.Item>
  <Form.Item name="userId" label="User ID">
    <Input
      placeholder="Enter User ID"
      style={{ width: 180 }}
      allowClear
    />
  </Form.Item>

  <Form.Item name="startDate" label="Start Date">
    <DatePicker placeholder="Select start date" />
  </Form.Item>

  <Form.Item name="endDate" label="End Date">
    <DatePicker placeholder="Select end date" />
  </Form.Item>

  <Form.Item>
    <Button
      type="primary"
      htmlType="submit"
      icon={<SearchOutlined />}
      loading={isFetching}
    >
      Apply Filters
    </Button>
  </Form.Item>
</Form>

      <Table<AuditLogRow>
        rowKey="id"
        loading={isLoading}
        columns={columns}
        dataSource={data?.items ?? []}
        scroll={{ x: 1100 }}
        pagination={{
          current: page,
          pageSize,
          total: data?.total ?? 0,
          showSizeChanger: true,
          pageSizeOptions: [10, 25, 50, 100],
          onChange: (p, ps) => {
            setPage(p);
            setPageSize(ps);
          },
        }}
      />
            <Modal
        title="Audit Log Details"
        open={!!selectedLog}
        onCancel={() => setSelectedLog(null)}
        footer={[
          <Button key="close" onClick={() => setSelectedLog(null)}>
            Close
          </Button>,
        ]}
        width={750}
      >
        {selectedLog && (
          <Descriptions bordered column={1} size="small">
            <Descriptions.Item label="Date & Time">
              {dayjs(selectedLog.createdAt).format('DD MMM YYYY HH:mm:ss')}
            </Descriptions.Item>

            <Descriptions.Item label="Entity Type">
              {formatEntityType(selectedLog.entityType)}
            </Descriptions.Item>

            <Descriptions.Item label="Module">
               {selectedLog.module || '—'}
            </Descriptions.Item>

            <Descriptions.Item label="Entity ID">
              {selectedLog.entityId || '—'}
            </Descriptions.Item>

            <Descriptions.Item label="Action">
              {formatAction(selectedLog.action)}
            </Descriptions.Item>

            <Descriptions.Item label="User Email">
              {selectedLog.userEmail || '—'}
            </Descriptions.Item>

            <Descriptions.Item label="User ID">
              {selectedLog.userId || '—'}
            </Descriptions.Item>

            <Descriptions.Item label="IP Address">
              {selectedLog.ipAddress || '—'}
            </Descriptions.Item>

            <Descriptions.Item label="Status">
              {selectedLog.status || '—'}
            </Descriptions.Item>

            <Descriptions.Item label="Old Values">
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                {JSON.stringify(selectedLog.oldValues, null, 2) || '—'}
              </pre>
            </Descriptions.Item>

            <Descriptions.Item label="New Values">
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                {JSON.stringify(selectedLog.newValues, null, 2) || '—'}
              </pre>
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </>
  );
}
