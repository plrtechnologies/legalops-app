// // import { useState } from 'react';
// // import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
// // import { Table, Button, Modal, Form, Input, Select, Tag, Space, Typography, message, Switch } from 'antd';
// // import { PlusOutlined } from '@ant-design/icons';
// // import { usersApi } from '../../services/api';
// // import dayjs from 'dayjs';

// // const { Title } = Typography;

// // const ROLES = [
// //   { value: 'firm_admin', label: 'Firm Admin' },
// //   { value: 'senior_advocate', label: 'Senior Advocate' },
// //   { value: 'panel_advocate', label: 'Panel Advocate' },
// //   { value: 'paralegal', label: 'Paralegal' },
// //   { value: 'tenant_branding_manager', label: 'Branding Manager' },
// // ];

// // const ROLE_COLORS: Record<string, string> = {
// //   firm_admin: 'red', senior_advocate: 'blue', panel_advocate: 'green',
// //   paralegal: 'default', tenant_branding_manager: 'orange',
// // };

// // export default function UsersPage() {
// //   const qc = useQueryClient();
// //   const [modalOpen, setModalOpen] = useState(false);
// //   const [editUser, setEditUser] = useState<any>(null);
// //   const [form] = Form.useForm();

// //   const { data: users, isLoading } = useQuery({
// //     queryKey: ['users'],
// //     queryFn: () => usersApi.list().then((r) => r.data),
// //   });

// //   const createMutation = useMutation({
// //     mutationFn: (values: Record<string, unknown>) => usersApi.create(values),
// //     onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); setModalOpen(false); form.resetFields(); message.success('User created'); },
// //   });

// //   const updateMutation = useMutation({
// //     mutationFn: ({ id, ...data }: any) => usersApi.update(id, data),
// //     onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); setEditUser(null); form.resetFields(); message.success('User updated'); },
// //   });

// //   const columns = [
// //     { title: 'Name', key: 'name', render: (_: any, r: any) => `${r.firstName} ${r.lastName}` },
// //     { title: 'Email', dataIndex: 'email', key: 'email' },
// //     {
// //       title: 'Role', dataIndex: 'role', key: 'role',
// //       render: (role: string) => <Tag color={ROLE_COLORS[role]}>{role?.replace(/_/g, ' ')}</Tag>,
// //     },
// //     {
// //       title: 'Active', dataIndex: 'isActive', key: 'isActive',
// //       render: (v: boolean) => <Tag color={v ? 'green' : 'red'}>{v ? 'Active' : 'Inactive'}</Tag>,
// //     },
// //     {
// //       title: 'Last Login', dataIndex: 'lastLoginAt', key: 'lastLoginAt',
// //       render: (v: string) => v ? dayjs(v).format('DD MMM YYYY HH:mm') : '—',
// //     },
// //     {
// //       title: 'Actions', key: 'actions',
// //       render: (_: any, r: any) => (
// //         <Button size="small" onClick={() => { setEditUser(r); form.setFieldsValue(r); }}>Edit</Button>
// //       ),
// //     },
// //   ];

// //   return (
// //     <>
// //       <Space style={{ justifyContent: 'space-between', width: '100%', marginBottom: 16 }}>
// //         <Title level={3} style={{ margin: 0 }}>User Management</Title>
// //         <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>Add User</Button>
// //       </Space>

// //       <Table loading={isLoading} dataSource={users ?? []} columns={columns} rowKey="id" />

// //       <Modal
// //         title="Add User"
// //         open={modalOpen}
// //         onCancel={() => { setModalOpen(false); form.resetFields(); }}
// //         onOk={() => form.submit()}
// //         confirmLoading={createMutation.isPending}
// //       >
// //         <Form form={form} layout="vertical" onFinish={(v) => createMutation.mutate(v)}>
// //           <Form.Item name="keycloakId" label="Keycloak ID" rules={[{ required: true }]}>
// //             <Input />
// //           </Form.Item>
// //           <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email' }]}>
// //             <Input />
// //           </Form.Item>
// //           <Form.Item name="firstName" label="First Name" rules={[{ required: true }]}>
// //             <Input />
// //           </Form.Item>
// //           <Form.Item name="lastName" label="Last Name" rules={[{ required: true }]}>
// //             <Input />
// //           </Form.Item>
// //           <Form.Item name="role" label="Role" rules={[{ required: true }]}>
// //             <Select options={ROLES} />
// //           </Form.Item>
// //         </Form>
// //       </Modal>

// //       <Modal
// //         title="Edit User"
// //         open={!!editUser}
// //         onCancel={() => { setEditUser(null); form.resetFields(); }}
// //         onOk={() => form.submit()}
// //         confirmLoading={updateMutation.isPending}
// //       >
// //         <Form form={form} layout="vertical" onFinish={(v) => updateMutation.mutate({ id: editUser?.id, ...v })}>
// //           <Form.Item name="firstName" label="First Name"><Input /></Form.Item>
// //           <Form.Item name="lastName" label="Last Name"><Input /></Form.Item>
// //           <Form.Item name="role" label="Role"><Select options={ROLES} /></Form.Item>
// //           <Form.Item name="isActive" label="Active" valuePropName="checked"><Switch /></Form.Item>
// //         </Form>
// //       </Modal>
// //     </>
// //   );
// // }

// import { useMemo, useState } from 'react';
// import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
// import {
//   Table,
//   Button,
//   Modal,
//   Form,
//   Input,
//   Select,
//   Tag,
//   Space,
//   Typography,
//   message,
//   Switch,
//   Card,
//   Row,
//   Col,
//   Drawer,
//   Descriptions,
//   Avatar,
//   Dropdown,
//   Tooltip,
//   Empty,
// } from 'antd';
// import type { ColumnsType, MenuProps } from 'antd';
// import {
//   PlusOutlined,
//   SearchOutlined,
//   EyeOutlined,
//   EditOutlined,
//   MoreOutlined,
//   UserOutlined,
//   ReloadOutlined,
//   LockOutlined,
//   MailOutlined,
//   DeleteOutlined,
//   StopOutlined,
// } from '@ant-design/icons';
// import { usersApi } from '../../services/api';
// import dayjs from 'dayjs';

// const { Title, Text } = Typography;

// interface UserRecord {
//   id: string;
//   firstName?: string;
//   lastName?: string;
//   email?: string;
//   role?: string;
//   isActive?: boolean;
//   lastLoginAt?: string | null;
//   createdAt?: string | null;
//   [key: string]: any;
// }

// const ROLES = [
//   { value: 'firm_admin', label: 'Firm Admin' },
//   { value: 'senior_advocate', label: 'Senior Advocate' },
//   { value: 'panel_advocate', label: 'Panel Advocate' },
//   { value: 'paralegal', label: 'Paralegal' },
//   { value: 'tenant_branding_manager', label: 'Branding Manager' },
// ];

// const ROLE_COLORS: Record<string, string> = {
//   firm_admin: 'red',
//   senior_advocate: 'blue',
//   panel_advocate: 'green',
//   paralegal: 'default',
//   tenant_branding_manager: 'orange',
// };

// const formatDate = (value?: string | null) =>
//   value ? dayjs(value).format('DD MMM YYYY') : '—';

// const getUserName = (user: UserRecord) =>
//   `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Unnamed User';

// export default function UsersPage() {
//   const queryClient = useQueryClient();

//   const [addOpen, setAddOpen] = useState(false);
//   const [editUser, setEditUser] = useState<UserRecord | null>(null);
//   const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null);

//   const [searchText, setSearchText] = useState('');
//   const [roleFilter, setRoleFilter] = useState<string | undefined>();
//   const [statusFilter, setStatusFilter] = useState<string | undefined>();

//   const [addForm] = Form.useForm();
//   const [editForm] = Form.useForm();

//   // Fetch users
//   const {
//     data: users = [],
//     isLoading,
//     isError,
//     refetch,
//   } = useQuery<UserRecord[]>({
//     queryKey: ['users'],
//     queryFn: async () => {
//       const response = await usersApi.list();
//       const data = response.data;

//       // Supports both array and paginated API responses.
//       if (Array.isArray(data)) return data;
//       return data?.items ?? data?.users ?? [];
//     },
//   });

//   // Create user
//   const createMutation = useMutation({
//     mutationFn: (values: Record<string, unknown>) =>
//       usersApi.create(values),

//     onSuccess: () => {
//       queryClient.invalidateQueries({ queryKey: ['users'] });
//       setAddOpen(false);
//       addForm.resetFields();
//       message.success('User created successfully');
//     },

//     onError: () => {
//       message.error('Unable to create user. Please try again.');
//     },
//   });

//   // Update user
//   const updateMutation = useMutation({
//     mutationFn: ({
//       id,
//       ...data
//     }: {
//       id: string;
//       [key: string]: any;
//     }) => usersApi.update(id, data),

//     onSuccess: () => {
//       queryClient.invalidateQueries({ queryKey: ['users'] });
//       setEditUser(null);
//       editForm.resetFields();
//       message.success('User updated successfully');
//     },

//     onError: () => {
//       message.error('Unable to update user.');
//     },
//   });

//   // Deactivate user
//   const deactivateMutation = useMutation({
//     mutationFn: (id: string) => usersApi.deactivate(id),

//     onSuccess: () => {
//       queryClient.invalidateQueries({ queryKey: ['users'] });
//       message.success('User deactivated successfully');
//     },

//     onError: () => {
//       message.error('Unable to deactivate user.');
//     },
//   });

//   // Search and filters
//   const filteredUsers = useMemo(() => {
//     return users.filter((user) => {
//       const fullName = getUserName(user).toLowerCase();
//       const email = (user.email ?? '').toLowerCase();
//       const search = searchText.toLowerCase();

//       const matchesSearch =
//         fullName.includes(search) || email.includes(search);

//       const matchesRole =
//         !roleFilter || user.role === roleFilter;

//       const matchesStatus =
//         !statusFilter ||
//         (statusFilter === 'active'
//           ? user.isActive === true
//           : user.isActive === false);

//       return matchesSearch && matchesRole && matchesStatus;
//     });
//   }, [users, searchText, roleFilter, statusFilter]);

//   const totalUsers = users.length;
//   const activeUsers = users.filter((user) => user.isActive === true).length;
//   const inactiveUsers = users.filter((user) => user.isActive === false).length;

//   const openAddModal = () => {
//     addForm.resetFields();
//     addForm.setFieldsValue({
//       isActive: true,
//       sendWelcomeEmail: true,
//       enableTwoFactor: false,
//     });
//     setAddOpen(true);
//   };

//   const openEditModal = (user: UserRecord) => {
//     editForm.resetFields();
//     editForm.setFieldsValue({
//       firstName: user.firstName,
//       lastName: user.lastName,
//       email: user.email,
//       role: user.role,
//       isActive: user.isActive,
//     });
//     setEditUser(user);
//   };

//   const handleAddUser = (values: Record<string, any>) => {
//     // Welcome email and 2FA are UI options only until their APIs are available.
//     const { sendWelcomeEmail, enableTwoFactor, ...apiValues } = values;
//     createMutation.mutate(apiValues);
//   };

//   const handleEditUser = (values: Record<string, any>) => {
//     if (!editUser) return;

//     updateMutation.mutate({
//       id: editUser.id,
//       ...values,
//     });
//   };

//   const confirmDeactivate = (user: UserRecord) => {
//     Modal.confirm({
//       title: 'Deactivate User?',
//       content: `Are you sure you want to deactivate ${getUserName(user)}?`,
//       okText: 'Deactivate',
//       okButtonProps: { danger: true },
//       cancelText: 'Cancel',
//       onOk: () => deactivateMutation.mutateAsync(user.id),
//     });
//   };

//   // Additional menu actions currently have no connected API.
//   const handleUnavailableAction = (action: string) => {
//     message.info(`${action} UI is ready. Backend integration is pending.`);
//   };

//   const getActionMenu = (user: UserRecord): MenuProps => ({
//     items: [
//       {
//         key: 'reset',
//         label: 'Reset Password',
//         icon: <LockOutlined />,
//       },
//       {
//         key: 'welcome',
//         label: 'Send Welcome Email',
//         icon: <MailOutlined />,
//       },
//       {
//         key: 'deactivate',
//         label: user.isActive ? 'Deactivate User' : 'User Inactive',
//         icon: <StopOutlined />,
//         disabled: !user.isActive,
//         danger: true,
//       },
//       {
//         key: 'delete',
//         label: 'Delete User',
//         icon: <DeleteOutlined />,
//         danger: true,
//       },
//     ],
//     onClick: ({ key }) => {
//       if (key === 'deactivate') {
//         confirmDeactivate(user);
//       } else if (key === 'reset') {
//         handleUnavailableAction('Reset Password');
//       } else if (key === 'welcome') {
//         handleUnavailableAction('Welcome Email');
//       } else if (key === 'delete') {
//         handleUnavailableAction('Delete User');
//       }
//     },
//   });

//   const columns: ColumnsType<UserRecord> = [
//     {
//       title: 'Name',
//       key: 'name',
//       render: (_, user) => (
//         <Space>
//           <Avatar icon={<UserOutlined />} />
//           <Text strong>{getUserName(user)}</Text>
//         </Space>
//       ),
//     },
//     {
//       title: 'Email',
//       dataIndex: 'email',
//       key: 'email',
//     },
//     {
//       title: 'Role',
//       dataIndex: 'role',
//       key: 'role',
//       render: (role?: string) => (
//         <Tag color={ROLE_COLORS[role ?? ''] ?? 'default'}>
//           {role?.replace(/_/g, ' ') ?? '—'}
//         </Tag>
//       ),
//     },
//     {
//       title: 'Status',
//       dataIndex: 'isActive',
//       key: 'status',
//       render: (active?: boolean) => (
//         <Tag color={active ? 'success' : 'error'}>
//           {active ? 'Active' : 'Inactive'}
//         </Tag>
//       ),
//     },
//     {
//       title: 'Last Login',
//       dataIndex: 'lastLoginAt',
//       key: 'lastLoginAt',
//       render: (value?: string | null) =>
//         value
//           ? dayjs(value).format('DD MMM YYYY, HH:mm')
//           : 'Never Logged In',
//     },
//     {
//       title: 'Created Date',
//       dataIndex: 'createdAt',
//       key: 'createdAt',
//       render: (value?: string | null) => formatDate(value),
//     },
//     {
//       title: 'Actions',
//       key: 'actions',
//       align: 'center',
//       render: (_, user) => (
//         <Space size="small">
//           <Tooltip title="View User Details">
//             <Button
//               type="text"
//               icon={<EyeOutlined />}
//               onClick={() => setSelectedUser(user)}
//             />
//           </Tooltip>

//           <Tooltip title="Edit User">
//             <Button
//               type="text"
//               icon={<EditOutlined />}
//               onClick={() => openEditModal(user)}
//             />
//           </Tooltip>

//           <Dropdown
//             menu={getActionMenu(user)}
//             trigger={['click']}
//             placement="bottomRight"
//           >
//             <Button
//               type="text"
//               icon={<MoreOutlined />}
//             />
//           </Dropdown>
//         </Space>
//       ),
//     },
//   ];

//   return (
//     <div style={{ padding: 24 }}>
//       {/* Page Header */}
//       <Row
//         justify="space-between"
//         align="middle"
//         style={{ marginBottom: 24 }}
//       >
//         <Col>
//           <Title level={3} style={{ margin: 0 }}>
//             User Management
//           </Title>
//           <Text type="secondary">
//             Manage users, roles and account status
//           </Text>
//         </Col>

//         <Col>
//           <Space>
//             <Button
//               icon={<ReloadOutlined />}
//               onClick={() => refetch()}
//             >
//               Refresh
//             </Button>

//             <Button
//               type="primary"
//               icon={<PlusOutlined />}
//               onClick={openAddModal}
//             >
//               Add User
//             </Button>
//           </Space>
//         </Col>
//       </Row>

//       {/* Summary Cards */}
//       <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
//         <Col xs={24} sm={8}>
//           <Card>
//             <Text type="secondary">Total Users</Text>
//             <Title level={2} style={{ margin: '8px 0 0' }}>
//               {totalUsers}
//             </Title>
//           </Card>
//         </Col>

//         <Col xs={24} sm={8}>
//           <Card>
//             <Text type="secondary">Active Users</Text>
//             <Title
//               level={2}
//               style={{ color: '#389e0d', margin: '8px 0 0' }}
//             >
//               {activeUsers}
//             </Title>
//           </Card>
//         </Col>

//         <Col xs={24} sm={8}>
//           <Card>
//             <Text type="secondary">Inactive Users</Text>
//             <Title
//               level={2}
//               style={{ color: '#cf1322', margin: '8px 0 0' }}
//             >
//               {inactiveUsers}
//             </Title>
//           </Card>
//         </Col>
//       </Row>

//       {/* Search and Filters */}
//       <Card style={{ marginBottom: 24 }}>
//         <Row gutter={[12, 12]}>
//           <Col xs={24} md={10}>
//             <Input
//               allowClear
//               prefix={<SearchOutlined />}
//               placeholder="Search by name or email"
//               value={searchText}
//               onChange={(e) => setSearchText(e.target.value)}
//             />
//           </Col>

//           <Col xs={24} md={7}>
//             <Select
//               allowClear
//               style={{ width: '100%' }}
//               placeholder="Filter by Role"
//               options={ROLES}
//               value={roleFilter}
//               onChange={setRoleFilter}
//             />
//           </Col>

//           <Col xs={24} md={7}>
//             <Select
//               allowClear
//               style={{ width: '100%' }}
//               placeholder="Filter by Status"
//               value={statusFilter}
//               onChange={setStatusFilter}
//               options={[
//                 { label: 'Active', value: 'active' },
//                 { label: 'Inactive', value: 'inactive' },
//               ]}
//             />
//           </Col>
//         </Row>
//       </Card>

//       {/* Users Table */}
//       <Card>
//         {isError ? (
//           <Empty
//             description="Unable to load users. Please refresh."
//           >
//             <Button type="primary" onClick={() => refetch()}>
//               Retry
//             </Button>
//           </Empty>
//         ) : (
//           <Table<UserRecord>
//             rowKey="id"
//             columns={columns}
//             dataSource={filteredUsers}
//             loading={isLoading}
//             scroll={{ x: 1000 }}
//             pagination={{
//               pageSize: 10,
//               showSizeChanger: true,
//               pageSizeOptions: ['10', '25', '50'],
//               showTotal: (total) => `Total ${total} users`,
//             }}
//           />
//         )}
//       </Card>

//       {/* Add User Modal */}
//       <Modal
//         title="Add New User"
//         open={addOpen}
//         onCancel={() => {
//           setAddOpen(false);
//           addForm.resetFields();
//         }}
//         onOk={() => addForm.submit()}
//         okText="Create User"
//         cancelText="Cancel"
//         confirmLoading={createMutation.isPending}
//         destroyOnHidden
//       >
//         <Form
//           form={addForm}
//           layout="vertical"
//           onFinish={handleAddUser}
//         >
//           <Form.Item
//             name="email"
//             label="Email Address"
//             rules={[
//               { required: true, message: 'Please enter email address' },
//               { type: 'email', message: 'Enter a valid email address' },
//             ]}
//           >
//             <Input placeholder="Enter email address" />
//           </Form.Item>

//           <Row gutter={12}>
//             <Col span={12}>
//               <Form.Item
//                 name="firstName"
//                 label="First Name"
//                 rules={[{ required: true, message: 'Enter first name' }]}
//               >
//                 <Input placeholder="First name" />
//               </Form.Item>
//             </Col>

//             <Col span={12}>
//               <Form.Item
//                 name="lastName"
//                 label="Last Name"
//                 rules={[{ required: true, message: 'Enter last name' }]}
//               >
//                 <Input placeholder="Last name" />
//               </Form.Item>
//             </Col>
//           </Row>

//           <Form.Item
//             name="role"
//             label="Role"
//             rules={[{ required: true, message: 'Please select a role' }]}
//           >
//             <Select placeholder="Select user role" options={ROLES} />
//           </Form.Item>

//           <Form.Item
//             name="isActive"
//             label="Account Status"
//             valuePropName="checked"
//           >
//             <Switch checkedChildren="Active" unCheckedChildren="Inactive" />
//           </Form.Item>

//           <Card size="small" title="Additional Options">
//             <Form.Item
//               name="sendWelcomeEmail"
//               label="Send Welcome Email"
//               valuePropName="checked"
//               style={{ marginBottom: 12 }}
//             >
//               <Switch />
//             </Form.Item>

//             <Form.Item
//               name="enableTwoFactor"
//               label="Enable Two-Factor Authentication"
//               valuePropName="checked"
//               style={{ marginBottom: 0 }}
//             >
//               <Switch />
//             </Form.Item>
//           </Card>
//         </Form>
//       </Modal>

//       {/* Edit User Modal */}
//       <Modal
//         title="Edit User"
//         open={!!editUser}
//         onCancel={() => {
//           setEditUser(null);
//           editForm.resetFields();
//         }}
//         onOk={() => editForm.submit()}
//         okText="Save Changes"
//         cancelText="Cancel"
//         confirmLoading={updateMutation.isPending}
//         destroyOnHidden
//       >
//         <Form
//           form={editForm}
//           layout="vertical"
//           onFinish={handleEditUser}
//         >
//           <Form.Item
//             name="email"
//             label="Email Address"
//           >
//             <Input disabled />
//           </Form.Item>

//           <Row gutter={12}>
//             <Col span={12}>
//               <Form.Item
//                 name="firstName"
//                 label="First Name"
//                 rules={[{ required: true }]}
//               >
//                 <Input />
//               </Form.Item>
//             </Col>

//             <Col span={12}>
//               <Form.Item
//                 name="lastName"
//                 label="Last Name"
//                 rules={[{ required: true }]}
//               >
//                 <Input />
//               </Form.Item>
//             </Col>
//           </Row>

//           <Form.Item
//             name="role"
//             label="Role"
//             rules={[{ required: true }]}
//           >
//             <Select options={ROLES} />
//           </Form.Item>

//           <Form.Item
//             name="isActive"
//             label="Account Status"
//             valuePropName="checked"
//           >
//             <Switch checkedChildren="Active" unCheckedChildren="Inactive" />
//           </Form.Item>
//         </Form>

//         <Button
//           block
//           icon={<LockOutlined />}
//           style={{ marginTop: 8 }}
//           onClick={() => handleUnavailableAction('Reset Password')}
//         >
//           Reset Password
//         </Button>
//       </Modal>

//       {/* User Details Drawer */}
//       <Drawer
//         title="User Details"
//         open={!!selectedUser}
//         onClose={() => setSelectedUser(null)}
//         width={480}
//         extra={
//           selectedUser && (
//             <Button
//               type="primary"
//               icon={<EditOutlined />}
//               onClick={() => {
//                 const user = selectedUser;
//                 setSelectedUser(null);
//                 openEditModal(user);
//               }}
//             >
//               Edit
//             </Button>
//           )
//         }
//       >
//         {selectedUser && (
//           <>
//             <div style={{ textAlign: 'center', marginBottom: 24 }}>
//               <Avatar
//                 size={72}
//                 icon={<UserOutlined />}
//                 style={{ marginBottom: 12 }}
//               />

//               <Title level={4} style={{ margin: 0 }}>
//                 {getUserName(selectedUser)}
//               </Title>

//               <Text type="secondary">
//                 {selectedUser.email}
//               </Text>

//               <div style={{ marginTop: 12 }}>
//                 <Tag color={ROLE_COLORS[selectedUser.role ?? ''] ?? 'default'}>
//                   {selectedUser.role?.replace(/_/g, ' ') ?? '—'}
//                 </Tag>

//                 <Tag color={selectedUser.isActive ? 'success' : 'error'}>
//                   {selectedUser.isActive ? 'Active' : 'Inactive'}
//                 </Tag>
//               </div>
//             </div>

//             <Descriptions bordered column={1} size="small">
//               <Descriptions.Item label="First Name">
//                 {selectedUser.firstName ?? '—'}
//               </Descriptions.Item>

//               <Descriptions.Item label="Last Name">
//                 {selectedUser.lastName ?? '—'}
//               </Descriptions.Item>

//               <Descriptions.Item label="Email">
//                 {selectedUser.email ?? '—'}
//               </Descriptions.Item>

//               <Descriptions.Item label="Role">
//                 {selectedUser.role?.replace(/_/g, ' ') ?? '—'}
//               </Descriptions.Item>

//               <Descriptions.Item label="Account Status">
//                 {selectedUser.isActive ? 'Active' : 'Inactive'}
//               </Descriptions.Item>

//               <Descriptions.Item label="Created Date">
//                 {formatDate(selectedUser.createdAt)}
//               </Descriptions.Item>

//               <Descriptions.Item label="Last Login">
//                 {selectedUser.lastLoginAt
//                   ? dayjs(selectedUser.lastLoginAt).format('DD MMM YYYY, HH:mm')
//                   : 'Never Logged In'}
//               </Descriptions.Item>
//             </Descriptions>
//           </>
//         )}
//       </Drawer>
//     </div>
//   );
// }










import { useMemo, useState } from 'react';
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';

import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Select,
  Tag,
  Space,
  Typography,
  message,
  Switch,
  Card,
  Row,
  Col,
  Drawer,
  Dropdown,
  Avatar,
  Tooltip,
  Divider,
} from 'antd';

import type { MenuProps, TableProps } from 'antd';

import {
  PlusOutlined,
  SearchOutlined,
  EyeOutlined,
  EditOutlined,
  MoreOutlined,
  UserOutlined,
  ReloadOutlined,
  TeamOutlined,
  CheckCircleOutlined,
  StopOutlined,
  LockOutlined,
  MailOutlined,
  DeleteOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons';

import dayjs from 'dayjs';
import { usersApi } from '../../services/api';

const { Title, Text } = Typography;

interface UserRecord {
  id: string;
  keycloakId?: string;
  firstName?: string;
  lastName?: string;
  email: string;
  role: string;
  isActive: boolean;
  phone?: string;
  createdBy?: string;
  createdAt?: string;
  lastLoginAt?: string;
}

const ROLES = [
  { value: 'firm_admin', label: 'Firm Admin' },
  { value: 'senior_advocate', label: 'Senior Advocate' },
  { value: 'panel_advocate', label: 'Panel Advocate' },
  { value: 'paralegal', label: 'Paralegal' },
  {
    value: 'tenant_branding_manager',
    label: 'Tenant Branding Manager',
  },
];

const ROLE_COLORS: Record<string, string> = {
  firm_admin: 'red',
  senior_advocate: 'blue',
  panel_advocate: 'green',
  paralegal: 'purple',
  tenant_branding_manager: 'orange',
};

const getFullName = (user: UserRecord) => {
  return `${user.firstName || ''} ${user.lastName || ''}`.trim() || '—';
};

const formatDate = (date?: string) => {
  return date ? dayjs(date).format('DD MMM YYYY') : '—';
};

const formatDateTime = (date?: string) => {
  return date ? dayjs(date).format('DD MMM YYYY, hh:mm A') : 'Never Logged In';
};

export default function UsersPage() {
  const queryClient = useQueryClient();

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserRecord | null>(null);
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null);

  const [searchText, setSearchText] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [pageSize, setPageSize] = useState(10);

  const [addForm] = Form.useForm();
  const [editForm] = Form.useForm();

  // Fetch users
  const {
    data: users = [],
    isLoading,
    isFetching,
  } = useQuery<UserRecord[]>({
    queryKey: ['users'],
    queryFn: async () => {
      const response = await usersApi.list();
      const data = response.data;

      if (Array.isArray(data)) return data;
      if (Array.isArray(data?.items)) return data.items;
      if (Array.isArray(data?.users)) return data.users;

      return [];
    },
  });

  // Create user
  const createMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      usersApi.create(values),

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });

      setAddModalOpen(false);
      addForm.resetFields();

      message.success('User created successfully');
    },

    onError: () => {
      message.error('Unable to create user. Please try again.');
    },
  });

  // Update user
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      ...data
    }: Record<string, unknown> & { id: string }) =>
      usersApi.update(id, data),

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });

      setEditUser(null);
      editForm.resetFields();

      message.success('User updated successfully');
    },

    onError: () => {
      message.error('Unable to update user.');
    },
  });

  // Deactivate user
  const deactivateMutation = useMutation({
    mutationFn: (id: string) => usersApi.deactivate(id),

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setSelectedUser(null);
      message.success('User deactivated successfully');
    },

    onError: () => {
      message.error('Unable to deactivate user.');
    },
  });

  // Search and filter
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const search = searchText.toLowerCase();

      const matchesSearch =
        getFullName(user).toLowerCase().includes(search) ||
        user.email?.toLowerCase().includes(search);

      const matchesRole =
        roleFilter === 'all' || user.role === roleFilter;

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && user.isActive) ||
        (statusFilter === 'inactive' && !user.isActive);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, searchText, roleFilter, statusFilter]);

  const activeCount = users.filter((user) => user.isActive).length;
  const inactiveCount = users.length - activeCount;

  // Open edit modal
  const openEditModal = (user: UserRecord) => {
    setEditUser(user);

    editForm.setFieldsValue({
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      isActive: user.isActive,
    });
  };

  // Close modal with unsaved changes confirmation
  const closeAddModal = () => {
    if (addForm.isFieldsTouched()) {
      Modal.confirm({
        title: 'Discard unsaved changes?',
        icon: <InfoCircleOutlined />,
        content:
          'You have unsaved changes. Are you sure you want to close this form?',
        okText: 'Discard',
        cancelText: 'Keep Editing',
        okButtonProps: { danger: true },

        onOk: () => {
          setAddModalOpen(false);
          addForm.resetFields();
        },
      });
    } else {
      setAddModalOpen(false);
      addForm.resetFields();
    }
  };

  const closeEditModal = () => {
    if (editForm.isFieldsTouched()) {
      Modal.confirm({
        title: 'Discard unsaved changes?',
        content:
          'You have unsaved changes. Are you sure you want to close this form?',
        okText: 'Discard',
        cancelText: 'Keep Editing',

        onOk: () => {
          setEditUser(null);
          editForm.resetFields();
        },
      });
    } else {
      setEditUser(null);
      editForm.resetFields();
    }
  };

  // Add user submit
  const handleCreateUser = (values: Record<string, unknown>) => {
    const {
      enableTwoFactor,
      ...apiValues
    } = values;

    // 2FA is kept as a UI option until backend support is confirmed.
    createMutation.mutate(apiValues);
  };

  // Edit user submit
  const handleUpdateUser = (values: Record<string, unknown>) => {
    if (!editUser) return;

    updateMutation.mutate({
      id: editUser.id,
      ...values,
    });
  };

  // User actions menu
  const getUserMenu = (user: UserRecord): MenuProps => ({
    items: [
      {
        key: 'reset',
        icon: <LockOutlined />,
        label: 'Reset Password',
      },
      {
        key: 'deactivate',
        icon: <StopOutlined />,
        label: user.isActive ? 'Deactivate User' : 'Activate User',
      },
      {
        key: 'delete',
        icon: <DeleteOutlined />,
        label: 'Delete User',
        danger: true,
      },
      {
        key: 'welcome',
        icon: <MailOutlined />,
        label: 'Send Welcome Email',
      },
    ],

    onClick: ({ key }) => {
      if (key === 'deactivate') {
        if (!user.isActive) {
          message.info(
            'Activate User API is not available yet.'
          );
          return;
        }

        Modal.confirm({
          title: 'Deactivate User?',
          content: `Are you sure you want to deactivate ${getFullName(user)}?`,
          okText: 'Deactivate',
          okButtonProps: { danger: true },

          onOk: () => deactivateMutation.mutate(user.id),
        });
      }

      if (key === 'reset') {
        message.info(
          'Password reset API integration is pending.'
        );
      }

      if (key === 'delete') {
        message.info(
          'Delete API is not available. Deactivation is recommended.'
        );
      }

      if (key === 'welcome') {
        message.info(
          'Welcome email API integration is pending.'
        );
      }
    },
  });

  // Table columns
  const columns: TableProps<UserRecord>['columns'] = [
    {
      title: 'Name',
      key: 'name',
      render: (_, user) => (
        <Space>
          <Avatar
            size="small"
            icon={<UserOutlined />}
            style={{ backgroundColor: '#1677ff' }}
          />
          <Text strong>{getFullName(user)}</Text>
        </Space>
      ),
    },

    {
      title: 'Email',
      dataIndex: 'email',
      key: 'email',
    },

    {
      title: 'Role',
      dataIndex: 'role',
      key: 'role',
      render: (role: string) => (
        <Tag color={ROLE_COLORS[role] || 'default'}>
          {role?.replace(/_/g, ' ')}
        </Tag>
      ),
    },

    {
      title: 'Status',
      dataIndex: 'isActive',
      key: 'status',
      render: (active: boolean) => (
        <Tag color={active ? 'success' : 'default'}>
          {active ? '● Active' : '● Inactive'}
        </Tag>
      ),
    },

    {
      title: 'Last Login',
      dataIndex: 'lastLoginAt',
      key: 'lastLoginAt',
      render: (date?: string) => formatDateTime(date),
    },

    {
      title: 'Created Date',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date?: string) => formatDate(date),
    },

    {
      title: 'Actions',
      key: 'actions',
      width: 120,

      render: (_, user) => (
        <Space size="small">
          <Tooltip title="View Details">
            <Button
              type="text"
              icon={<EyeOutlined />}
              onClick={() => setSelectedUser(user)}
            />
          </Tooltip>

          <Tooltip title="Edit User">
            <Button
              type="text"
              icon={<EditOutlined />}
              onClick={() => openEditModal(user)}
            />
          </Tooltip>

          <Dropdown
            menu={getUserMenu(user)}
            trigger={['click']}
            placement="bottomRight"
          >
            <Button
              type="text"
              icon={<MoreOutlined />}
            />
          </Dropdown>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 4 }}>

      {/* PAGE HEADER */}
      <Row
        align="middle"
        justify="space-between"
        style={{ marginBottom: 20 }}
      >
        <Col>
          <Space>
            <TeamOutlined
              style={{ fontSize: 25, color: '#1677ff' }}
            />
            <Title level={3} style={{ margin: 0 }}>
              User Management
            </Title>
          </Space>
        </Col>

        <Col>
          <Space>
            <Button
              icon={<ReloadOutlined />}
              loading={isFetching}
              onClick={() =>
                queryClient.invalidateQueries({
                  queryKey: ['users'],
                })
              }
            >
              Refresh
            </Button>

            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setAddModalOpen(true)}
            >
              Add User
            </Button>
          </Space>
        </Col>
      </Row>

      {/* SUMMARY CARDS */}
      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Space>
              <Avatar
                icon={<TeamOutlined />}
                style={{ backgroundColor: '#e6f4ff', color: '#1677ff' }}
              />
              <div>
                <Text type="secondary">Total Users</Text>
                <Title level={3} style={{ margin: 0 }}>
                  {users.length}
                </Title>
              </div>
            </Space>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card size="small">
            <Space>
              <Avatar
                icon={<CheckCircleOutlined />}
                style={{ backgroundColor: '#f6ffed', color: '#52c41a' }}
              />
              <div>
                <Text type="secondary">Active Users</Text>
                <Title level={3} style={{ margin: 0 }}>
                  {activeCount}
                </Title>
              </div>
            </Space>
          </Card>
        </Col>

        <Col xs={24} sm={8}>
          <Card size="small">
            <Space>
              <Avatar
                icon={<StopOutlined />}
                style={{ backgroundColor: '#fff2f0', color: '#ff4d4f' }}
              />
              <div>
                <Text type="secondary">Inactive Users</Text>
                <Title level={3} style={{ margin: 0 }}>
                  {inactiveCount}
                </Title>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>

      {/* SEARCH AND FILTERS */}
      <Card size="small" style={{ marginBottom: 16 }}>
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} md={10}>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Search by name or email..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </Col>

          <Col xs={12} md={6}>
            <Select
              style={{ width: '100%' }}
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'all', label: 'All Roles' },
                ...ROLES,
              ]}
            />
          </Col>

          <Col xs={12} md={6}>
            <Select
              style={{ width: '100%' }}
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All Status' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
          </Col>

          <Col xs={24} md={2}>
            <Button
              block
              onClick={() => {
                setSearchText('');
                setRoleFilter('all');
                setStatusFilter('all');
              }}
            >
              Clear
            </Button>
          </Col>
        </Row>
      </Card>

      {/* USERS TABLE */}
      <Card
        size="small"
        title="Registered Users"
        extra={
          <Space>
            <Text type="secondary">Rows per page:</Text>

            <Select
              value={pageSize}
              style={{ width: 85 }}
              onChange={setPageSize}
              options={[
                { value: 10, label: '10' },
                { value: 25, label: '25' },
                { value: 50, label: '50' },
              ]}
            />
          </Space>
        }
      >
        <Table<UserRecord>
          rowKey="id"
          columns={columns}
          dataSource={filteredUsers}
          loading={isLoading}
          size="middle"
          scroll={{ x: 900 }}
          pagination={{
            pageSize,
            showSizeChanger: false,
            showTotal: (total, range) =>
              `Showing ${range[0]} – ${range[1]} of ${total} users`,
          }}
        />
      </Card>

      {/* ADD USER MODAL */}
      <Modal
        title={
          <Space>
            <TeamOutlined style={{ color: '#1677ff' }} />
            Add User
          </Space>
        }
        open={addModalOpen}
        onCancel={closeAddModal}
        footer={null}
        width={650}
        destroyOnHidden
      >
        <Divider />

        <Form
          form={addForm}
          layout="vertical"
          onFinish={handleCreateUser}
          initialValues={{
            isActive: true,
            sendWelcomeEmail: true,
            enableTwoFactor: false,
          }}
        >
          <Title level={5}>User Information</Title>

          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="email"
                label="Email"
                rules={[
                  { required: true, message: 'Email is required' },
                  { type: 'email', message: 'Enter a valid email' },
                ]}
              >
                <Input placeholder="Enter Email ID" />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item
                name="firstName"
                label="First Name"
                rules={[
                  { required: true, message: 'First name is required' },
                ]}
              >
                <Input placeholder="Enter First Name" />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item
                name="lastName"
                label="Last Name"
                rules={[
                  { required: true, message: 'Last name is required' },
                ]}
              >
                <Input placeholder="Enter Last Name" />
              </Form.Item>
            </Col>

            <Col xs={24} md={12}>
              <Form.Item
                name="role"
                label="Role"
                rules={[
                  { required: true, message: 'Please select a role' },
                ]}
              >
                <Select
                  placeholder="Select Role"
                  options={ROLES}
                />
              </Form.Item>
            </Col>
          </Row>

          <Text type="secondary" style={{ fontSize: 12 }}>
            Role assignment is restricted to authorized Firm Admins.
          </Text>

          <Divider />

          <Title level={5}>Account Status</Title>

          <Form.Item
            name="isActive"
            label="Active"
            valuePropName="checked"
          >
            <Switch checkedChildren="Active" unCheckedChildren="Inactive" />
          </Form.Item>

          <Divider />

          <Title level={5}>Other Settings</Title>

          <Form.Item
            name="sendWelcomeEmail"
            label="Send Welcome Email"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name="enableTwoFactor"
            label={
              <Space>
                Enable 2FA
                <Tooltip title="Requires backend and authentication provider support.">
                  <InfoCircleOutlined />
                </Tooltip>
              </Space>
            }
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Divider />

          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={closeAddModal}>
                Cancel
              </Button>

              <Button
                type="primary"
                htmlType="submit"
                loading={createMutation.isPending}
              >
                Save
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      {/* EDIT USER MODAL */}
      <Modal
        title={
          <Space>
            <EditOutlined />
            Edit User
          </Space>
        }
        open={!!editUser}
        onCancel={closeEditModal}
        footer={null}
        width={550}
        destroyOnHidden
      >
        <Form
          form={editForm}
          layout="vertical"
          onFinish={handleUpdateUser}
        >
          <Form.Item label="Email">
            <Input
              value={editUser?.email}
              disabled
            />
          </Form.Item>

          <Form.Item
            name="firstName"
            label="First Name"
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="lastName"
            label="Last Name"
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="role"
            label="Role"
            rules={[{ required: true }]}
          >
            <Select options={ROLES} />
          </Form.Item>

          <Form.Item
            name="isActive"
            label="Account Status"
            valuePropName="checked"
          >
            <Switch checkedChildren="Active" unCheckedChildren="Inactive" />
          </Form.Item>

          <Divider />

          <div style={{ textAlign: 'right' }}>
            <Space>
              <Button onClick={closeEditModal}>
                Cancel
              </Button>

              <Button
                type="primary"
                htmlType="submit"
                loading={updateMutation.isPending}
              >
                Save Changes
              </Button>
            </Space>
          </div>
        </Form>
      </Modal>

      {/* USER DETAILS DRAWER */}
      <Drawer
        title="User Details"
        placement="right"
        width={400}
        open={!!selectedUser}
        onClose={() => setSelectedUser(null)}
      >
        {selectedUser && (
          <>
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <Avatar
                size={76}
                icon={<UserOutlined />}
                style={{ backgroundColor: '#1677ff' }}
              />

              <Title level={4} style={{ marginTop: 12, marginBottom: 4 }}>
                {getFullName(selectedUser)}
              </Title>

              <Text type="secondary">
                {selectedUser.email}
              </Text>

              <div style={{ marginTop: 10 }}>
                <Tag color={selectedUser.isActive ? 'success' : 'default'}>
                  {selectedUser.isActive ? 'Active' : 'Inactive'}
                </Tag>
              </div>
            </div>

            <Divider />

            <Space direction="vertical" style={{ width: '100%' }} size="middle">
              <Row justify="space-between">
                <Text strong>Role</Text>
                <Tag color={ROLE_COLORS[selectedUser.role] || 'default'}>
                  {selectedUser.role?.replace(/_/g, ' ')}
                </Tag>
              </Row>

              <Row justify="space-between">
                <Text strong>Phone</Text>
                <Text>{selectedUser.phone || '—'}</Text>
              </Row>

              <Row justify="space-between">
                <Text strong>Created By</Text>
                <Text>{selectedUser.createdBy || '—'}</Text>
              </Row>

              <Row justify="space-between">
                <Text strong>Created Date</Text>
                <Text>{formatDateTime(selectedUser.createdAt)}</Text>
              </Row>

              <Row justify="space-between">
                <Text strong>Last Login</Text>
                <Text>{formatDateTime(selectedUser.lastLoginAt)}</Text>
              </Row>
            </Space>

            <Divider />

            <Button
              block
              onClick={() => setSelectedUser(null)}
            >
              Close
            </Button>
          </>
        )}
      </Drawer>

    </div>
  );
}


