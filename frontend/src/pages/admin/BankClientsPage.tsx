
import { useState } from 'react';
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
  Switch,
  Space,
  Typography,
  message,
  Tag,
  Popconfirm,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { bankClientsApi } from '../../services/api';

const { Title } = Typography;

interface BankClient {
  id: string;
  code: string;
  name: string;
  branch?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  notifyBankOnCompletion?: boolean;
  notifyEndCustomerOnCompletion?: boolean;
}

export default function BankClientsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] =
    useState<BankClient | null>(null);

  const [form] = Form.useForm();

  const { data, isLoading } = useQuery({
    queryKey: ['bank-clients'],
    queryFn: () => bankClientsApi.list().then((r) => r.data),
  });

  // CREATE BANK CLIENT
  const createMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      bankClientsApi.create(values),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bank-clients'] });
      closeModal();
      message.success('Bank client created successfully');
    },

    onError: () => {
      message.error('Failed to create bank client');
    },
  });

  // UPDATE BANK CLIENT
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      values,
    }: {
      id: string;
      values: Record<string, unknown>;
    }) => bankClientsApi.update(id, values),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bank-clients'] });
      closeModal();
      message.success('Bank client updated successfully');
    },

    onError: () => {
      message.error('Failed to update bank client');
    },
  });

  // DELETE BANK CLIENT
  const deleteMutation = useMutation({
    mutationFn: (id: string) => bankClientsApi.remove(id),

    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bank-clients'] });
      message.success('Bank client deleted successfully');
    },

    onError: () => {
      message.error('Failed to delete bank client');
    },
  });

  // OPEN ADD MODAL
  const handleAdd = () => {
    setEditingClient(null);
    form.resetFields();
    setModalOpen(true);
  };

  // OPEN EDIT MODAL
  const handleEdit = (record: BankClient) => {
    setEditingClient(record);

    form.setFieldsValue({
      code: record.code,
      name: record.name,
      branch: record.branch,
      contactName: record.contactName,
      contactEmail: record.contactEmail,
      contactPhone: record.contactPhone,
      notifyBankOnCompletion:
        record.notifyBankOnCompletion ?? false,
      notifyEndCustomerOnCompletion:
        record.notifyEndCustomerOnCompletion ?? false,
    });

    setModalOpen(true);
  };

  // CLOSE MODAL
  const closeModal = () => {
    setModalOpen(false);
    setEditingClient(null);
    form.resetFields();
  };

  // SUBMIT CREATE OR UPDATE
  const handleSubmit = (values: Record<string, unknown>) => {
    if (editingClient) {
      const { code, ...updateValues } = values;

      updateMutation.mutate({
        id: editingClient.id,
        values: updateValues,
      });
    } else {
      createMutation.mutate(values);
    }
  };

  // TABLE COLUMNS
  const columns = [
    {
      title: 'Code',
      dataIndex: 'code',
      key: 'code',
    },
    {
      title: 'Name',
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
      render: (_: unknown, record: BankClient) => (
        <Space>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            Edit
          </Button>

          <Popconfirm
            title="Delete Bank Client"
            description={`Are you sure you want to delete ${record.name}?`}
            onConfirm={() => deleteMutation.mutate(record.id)}
            okText="Yes, Delete"
            cancelText="Cancel"
            okButtonProps={{ danger: true }}
          >
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              loading={
                deleteMutation.isPending &&
                deleteMutation.variables === record.id
              }
            >
              Delete
            </Button>
          </Popconfirm>

          <Button
            size="small"
            onClick={() =>
              navigate(
                `/admin/bank-clients/${record.id}/end-customers`,
              )
            }
          >
            Customers
          </Button>

          <Button
            size="small"
            onClick={() =>
              navigate(
                `/admin/bank-clients/${record.id}/templates`,
              )
            }
          >
            Templates
          </Button>
        </Space>
      ),
    },
  ];

  const saving =
    createMutation.isPending || updateMutation.isPending;

  return (
    <>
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
          onClick={handleAdd}
        >
          Add Bank Client
        </Button>
      </Space>

      <Table
        loading={isLoading}
        dataSource={data ?? []}
        columns={columns}
        rowKey="id"
      />

      <Modal
        title={editingClient ? 'Edit Bank Client' : 'Add Bank Client'}
        open={modalOpen}
        onCancel={closeModal}
        onOk={() => form.submit()}
        confirmLoading={saving}
        okText={editingClient ? 'Save Changes' : 'Create'}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
        >
          <Form.Item
            name="code"
            label="Code"
            rules={[
              {
                required: true,
                message: 'Please enter bank code',
              },
            ]}
          >
            <Input disabled={!!editingClient} />
          </Form.Item>

          <Form.Item
            name="name"
            label="Name"
            rules={[
              {
                required: true,
                message: 'Please enter bank name',
              },
            ]}
          >
            <Input />
          </Form.Item>

          <Form.Item name="branch" label="Branch">
            <Input />
          </Form.Item>

          <Form.Item name="contactName" label="Contact Name">
            <Input />
          </Form.Item>

          <Form.Item name="contactEmail" label="Contact Email">
            <Input />
          </Form.Item>

          <Form.Item name="contactPhone" label="Contact Phone">
            <Input />
          </Form.Item>

          <Form.Item
            name="notifyBankOnCompletion"
            label="Notify Bank on Completion"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>

          <Form.Item
            name="notifyEndCustomerOnCompletion"
            label="Notify End Customer on Completion"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
