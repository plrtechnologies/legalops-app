import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { usersApi, type ManagedUser } from '../../services/api';

const { Title } = Typography;

const ROLES = [
  { value: 'firm_admin', label: 'Firm Admin' },
  { value: 'senior_advocate', label: 'Senior Advocate' },
  { value: 'panel_advocate', label: 'Panel Advocate' },
  { value: 'paralegal', label: 'Paralegal' },
  { value: 'tenant_branding_manager', label: 'Branding Manager' },
];

const STATUS_OPTIONS = [
  { value: true, label: 'Active' },
  { value: false, label: 'Inactive' },
];

const ROLE_COLORS: Record<string, string> = {
  firm_admin: 'red',
  senior_advocate: 'blue',
  panel_advocate: 'green',
  paralegal: 'default',
  tenant_branding_manager: 'orange',
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error !== 'object' || error === null || !('response' in error)) return fallback;
  const response = (error as { response?: { data?: { message?: unknown } } }).response;
  const detail = response?.data?.message;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.join(', ');
  return fallback;
}

export default function UsersPage() {
  const queryClient = useQueryClient();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editUser, setEditUser] = useState<ManagedUser | null>(null);
  const [createForm] = Form.useForm();
  const [editForm] = Form.useForm();

  const {
    data: users,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await usersApi.list()).data,
  });

  const createMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => usersApi.create(values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setCreateModalOpen(false);
      createForm.resetFields();
      message.success('User created successfully');
    },
    onError: (error: unknown) => {
      const errorMessage = getErrorMessage(error, 'Could not create user');
      if (errorMessage.toLowerCase().includes('already exists')) {
        createForm.setFields([{ name: 'email', errors: [errorMessage] }]);
      }
      message.error(errorMessage);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...data }: {
      id: string;
      firstName?: string;
      lastName?: string;
      role?: string;
      isActive?: boolean;
    }) => usersApi.update(id, data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      setEditUser(null);
      editForm.resetFields();
      message.success('User updated successfully');
    },
    onError: (error: unknown) => {
      message.error(getErrorMessage(error, 'Could not update user'));
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: (id: string) => usersApi.resetPassword(id),
    onSuccess: (_, id) => {
      const user = users?.find((item) => item.id === id);
      message.success(`Password reset email sent${user?.email ? ` to ${user.email}` : ''}`);
    },
    onError: (error: unknown) => {
      message.error(getErrorMessage(error, 'Could not send password reset email'));
    },
  });

  const columns = [
    {
      title: 'Name',
      key: 'name',
      render: (_: unknown, user: ManagedUser) => `${user.firstName} ${user.lastName}`,
    },
    { title: 'Email', dataIndex: 'email', key: 'email' },
    {
      title: 'Role',
      dataIndex: 'role',
      key: 'role',
      render: (role: string) => (
        <Tag color={ROLE_COLORS[role]}>{role?.replace(/_/g, ' ')}</Tag>
      ),
    },
    {
      title: 'Status',
      dataIndex: 'isActive',
      key: 'isActive',
      render: (active: boolean) => (
        <Tag color={active ? 'green' : 'red'}>{active ? 'Active' : 'Inactive'}</Tag>
      ),
    },
    {
      title: 'Last Login',
      dataIndex: 'lastLoginAt',
      key: 'lastLoginAt',
      render: (value?: string | null) => value ? dayjs(value).format('DD MMM YYYY HH:mm') : '—',
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: unknown, user: ManagedUser) => (
        <Space>
          <Button
            size="small"
            onClick={() => {
              editForm.resetFields();
              editForm.setFieldsValue(user);
              setEditUser(user);
            }}
          >
            Edit
          </Button>
          <Button
            size="small"
            loading={resetPasswordMutation.isPending && resetPasswordMutation.variables === user.id}
            onClick={() => Modal.confirm({
              title: 'Send password reset email?',
              content: `A password reset link will be sent to ${user.email}.`,
              okText: 'Send email',
              onOk: () => resetPasswordMutation.mutateAsync(user.id).catch(() => undefined),
            })}
          >
            Reset password
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Space style={{ justifyContent: 'space-between', width: '100%', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>User Management</Title>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          disabled={isLoading}
          onClick={() => {
            createForm.resetFields();
            setCreateModalOpen(true);
          }}
        >
          Add User
        </Button>
      </Space>

      {isError && (
        <Alert
          type="error"
          showIcon
          message="Could not load users"
          action={<Button size="small" onClick={() => refetch()}>Retry</Button>}
          style={{ marginBottom: 16 }}
        />
      )}

      <Table<ManagedUser>
        loading={isLoading}
        dataSource={users ?? []}
        columns={columns}
        rowKey="id"
        scroll={{ x: 900 }}
      />

      <Modal
        title="Add User"
        open={createModalOpen}
        onCancel={() => {
          setCreateModalOpen(false);
          createForm.resetFields();
        }}
        onOk={() => createForm.submit()}
        confirmLoading={createMutation.isPending}
      >
        <Form
          form={createForm}
          layout="vertical"
          initialValues={{ isActive: true }}
          onFinish={(values) => createMutation.mutate(values)}
        >
          <Form.Item name="keycloakId" label="Keycloak ID" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="email"
            label="Email"
            normalize={(value: string) => value?.trim().toLowerCase()}
            rules={[
              { required: true, type: 'email' },
              {
                validator: async (_, value: string | undefined) => {
                  const normalizedEmail = value?.trim().toLowerCase();
                  if (normalizedEmail && users?.some(
                    (user) => user.email.trim().toLowerCase() === normalizedEmail,
                  )) {
                    throw new Error('A user with this email already exists');
                  }
                },
              },
            ]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="firstName" label="First Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="lastName" label="Last Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="role" label="Role" rules={[{ required: true }]}>
            <Select options={ROLES} />
          </Form.Item>
          <Form.Item name="isActive" label="Status">
            <Select options={STATUS_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Edit User"
        open={!!editUser}
        onCancel={() => {
          setEditUser(null);
          editForm.resetFields();
        }}
        onOk={() => editForm.submit()}
        confirmLoading={updateMutation.isPending}
      >
        <Form
          form={editForm}
          layout="vertical"
          onFinish={(values) => {
            if (editUser) updateMutation.mutate({ id: editUser.id, ...values });
          }}
        >
          <Form.Item name="firstName" label="First Name"><Input /></Form.Item>
          <Form.Item name="lastName" label="Last Name"><Input /></Form.Item>
          <Form.Item name="role" label="Role">
            <Select options={ROLES} />
          </Form.Item>
          <Form.Item name="isActive" label="Status">
            <Select options={STATUS_OPTIONS} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
