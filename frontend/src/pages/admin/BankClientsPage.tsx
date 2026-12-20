
import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Switch,
  Space,
  Typography,
  message,
  Tag,
  Popconfirm,
} from 'antd';

import {
  PlusOutlined,
  DeleteOutlined,
} from '@ant-design/icons';

import { useNavigate } from 'react-router-dom';

import { bankClientsApi } from '../../services/api';
import { useAuthStore } from '../../store/auth.store';
import { canDeleteBankClients } from '../../lib/tenant-roles';

const { Title } = Typography;

export default function BankClientsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [modalOpen, setModalOpen] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [countryCode] = useState('+91');

  const [form] = Form.useForm();

  // =====================================
  // USER PERMISSION
  // =====================================

  const { user } = useAuthStore();

  const canDelete = canDeleteBankClients(user?.roles);

  // =====================================
  // FETCH BANK CLIENTS
  // =====================================

  const { data, isLoading } = useQuery({
    queryKey: ['bank-clients'],
    queryFn: () => bankClientsApi.list().then((r) => r.data),
  });

  // =====================================
  // SEARCH BANK CLIENTS
  // =====================================

  const filteredData = useMemo(() => {
    return (data ?? []).filter((bank: any) =>
      bank.name?.toLowerCase().includes(searchText.toLowerCase())
    );
  }, [data, searchText]);

  // =====================================
  // CREATE BANK CLIENT
  // =====================================

  const createMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      bankClientsApi.create(values),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bank-clients'] });

      setModalOpen(false);
      form.resetFields();

      message.success('Bank Client created successfully');
    },

    onError: (error: any) => {
      console.error('Bank Client Creation Error:', error);
      console.error('HTTP Status:', error.response?.status);
      console.error('Backend Response:', error.response?.data);

      const serverMessage = error.response?.data?.message;

      message.error(
        Array.isArray(serverMessage)
          ? serverMessage.join(', ')
          : serverMessage || 'Unable to create Bank Client'
      );
    },
  });

  // =====================================
  // DELETE BANK CLIENT
  // =====================================

  const deleteMutation = useMutation({
    mutationFn: (id: string) => bankClientsApi.remove(id),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bank-clients'] });

      message.success('Bank Client deleted successfully');
    },

    onError: (error: any) => {
      console.error('Bank Client Delete Error:', error);
      console.error('Backend Response:', error.response?.data);

      const serverMessage = error.response?.data?.message;

      message.error(
        Array.isArray(serverMessage)
          ? serverMessage.join(', ')
          : serverMessage || 'Unable to delete Bank Client'
      );
    },
  });

  // =====================================
  // SAVE BANK CLIENT
  // =====================================

  const handleSave = (values: Record<string, any>) => {
    const payload = {
      ...values,

      // Send only the 10-digit phone number.
      // Country code is displayed separately.
      contactPhone: values.contactPhone || undefined,
    };

    console.log('Bank Client Request Payload:', payload);

    createMutation.mutate(payload);
  };

  // =====================================
  // TABLE COLUMNS
  // =====================================

  const columns = [
    {
      title: 'Code',
      dataIndex: 'code',
      key: 'code',
    },
    {
      title: 'Bank Name',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: 'Branch',
      dataIndex: 'branch',
      key: 'branch',
    },
    {
      title: 'Contact',
      dataIndex: 'contactEmail',
      key: 'contactEmail',
    },
    {
      title: 'Notify Bank',
      dataIndex: 'notifyBankOnCompletion',
      key: 'notifyBank',
      render: (value: boolean) => (
        <Tag color={value ? 'green' : 'default'}>
          {value ? 'Yes' : 'No'}
        </Tag>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',

      render: (_: any, record: any) => (
        <Space wrap>

          {/* CUSTOMERS BUTTON */}

          <Button
            size="small"
            onClick={() =>
              navigate(
                `/admin/bank-clients/${record.id}/end-customers`
              )
            }
          >
            Customers
          </Button>

          {/* TEMPLATES BUTTON */}

          <Button
            size="small"
            onClick={() =>
              navigate(
                `/admin/bank-clients/${record.id}/templates`
              )
            }
          >
            Templates
          </Button>

          {/* DELETE BUTTON - PERMISSION BASED */}

          {canDelete && (
            <Popconfirm
              title="Delete Bank Client?"
              description={
                `Are you sure you want to delete ${record.name}?`
              }
              okText="Delete"
              cancelText="Cancel"
              okButtonProps={{ danger: true }}
              onConfirm={() =>
                deleteMutation.mutate(String(record.id))
              }
            >
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
                loading={
                  deleteMutation.isPending &&
                  deleteMutation.variables === String(record.id)
                }
              >
                Delete
              </Button>
            </Popconfirm>
          )}

        </Space>
      ),
    },
  ];

  // =====================================
  // PAGE UI
  // =====================================

  return (
    <>
      {/* PAGE HEADING */}

      <Space
        style={{
          justifyContent: 'space-between',
          width: '100%',
          marginBottom: 16,
        }}
      >
        <Title level={3} style={{ margin: 0 }}>
          Bank Clients
        </Title>

        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            form.resetFields();
            setModalOpen(true);
          }}
        >
          Add Bank Client
        </Button>
      </Space>

      {/* SEARCH BANK NAME */}

      <Input.Search
        placeholder="Search by Bank Name"
        allowClear
        value={searchText}
        onChange={(e) => setSearchText(e.target.value)}
        style={{
          width: 300,
          marginBottom: 16,
        }}
      />

      {/* BANK CLIENT TABLE */}

      <Table
        loading={isLoading}
        dataSource={filteredData}
        columns={columns}
        rowKey="id"
      />

      {/* ADD BANK CLIENT MODAL */}

      <Modal
        title="Add Bank Client"
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        okText="Save"
        cancelText="Cancel"
        confirmLoading={createMutation.isPending}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
        >

          {/* BANK CODE */}

          <Form.Item
            name="code"
            label="Bank Code"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Please enter Bank Code',
              },
            ]}
          >
            <Input placeholder="E.x. SBI001" />
          </Form.Item>

          {/* BANK NAME */}

          <Form.Item
            name="name"
            label="Bank Name"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Please enter Bank Name',
              },
            ]}
          >
            <Input placeholder="E.x. SBI/HDFC/ICICI" />
          </Form.Item>

          {/* BRANCH LOCATION */}

          <Form.Item
            name="branch"
            label="Branch Location"
          >
            <Input placeholder="E.x. Srikakulam Main Branch" />
          </Form.Item>

          {/* CONTACT NAME */}

          <Form.Item
            name="contactName"
            label="Contact Name"
          >
            <Input placeholder="E.x. Person Name" />
          </Form.Item>

          {/* CONTACT EMAIL */}

          <Form.Item
            name="contactEmail"
            label="Contact Email"
            rules={[
              {
                type: 'email',
                message: 'Please enter a valid email address',
              },
            ]}
          >
            <Input placeholder="E.x. contact@gmail.com" />
          </Form.Item>

          {/* CONTACT PHONE */}

          <Form.Item
            name="contactPhone"
            label="Contact Phone"
            rules={[
              {
                pattern: /^\d{10}$/,
                message: 'Enter a valid 10-digit mobile number',
              },
            ]}
          >
            <Input
              addonBefore={countryCode}
              maxLength={10}
              placeholder="e.g. 9448154862"
            />
          </Form.Item>

          {/* NOTIFY BANK */}

          <Form.Item
            name="notifyBankOnCompletion"
            label="Notify Bank on Completion"
            valuePropName="checked"
            initialValue={false}
          >
            <Switch />
          </Form.Item>

          {/* NOTIFY END CUSTOMER */}

          <Form.Item
            name="notifyEndCustomerOnCompletion"
            label="Notify End Customer on Completion"
            valuePropName="checked"
            initialValue={false}
          >
            <Switch />
          </Form.Item>

        </Form>
      </Modal>
    </>
  );
}
