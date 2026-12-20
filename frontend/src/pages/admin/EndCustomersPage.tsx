
import { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Space,
  Typography,
  message,
  Descriptions,
} from 'antd';
import {
  PlusOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons';
import { endCustomersApi } from '../../services/api';

const { Title } = Typography;

export default function EndCustomersPage() {
  const { bankClientId } = useParams<{ bankClientId: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [searchText, setSearchText] = useState('');

  const [form] = Form.useForm();

  // Fetch End Customers
  const { data, isLoading } = useQuery({
    queryKey: ['end-customers', bankClientId],
    queryFn: () =>
      endCustomersApi.list(bankClientId).then((r) => r.data),
    enabled: !!bankClientId,
  });

  // Search by customer name
  const filteredData = useMemo(() => {
    const search = searchText.toLowerCase().trim();

    return (data ?? []).filter((customer: any) =>
      String(customer.name ?? '').toLowerCase().includes(search)
    );
  }, [data, searchText]);

  // Create Customer
  const createMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      endCustomersApi.create({
        ...values,
        phone: values.phone ? `+91${values.phone}` : undefined,
        bankClientId,
      }),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ['end-customers', bankClientId],
      });

      setModalOpen(false);
      form.resetFields();
      message.success('End Customer created successfully');
    },
    onError: () => {
      message.error('Unable to create End Customer');
    },
  });

  // Update Customer
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      values,
    }: {
      id: string;
      values: Record<string, unknown>;
    }) =>
      endCustomersApi.update(id, {
        ...values,
        phone: values.phone ? `+91${values.phone}` : undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ['end-customers', bankClientId],
      });

      setModalOpen(false);
      setEditingId(null);
      form.resetFields();
      message.success('End Customer updated successfully');
    },
    onError: () => {
      message.error('Unable to update End Customer');
    },
  });

  // Open form for editing
  const handleEdit = async (record: any) => {
    try {
      const response = await endCustomersApi.get(record.id);
      const customer = response.data;

      // Remove +91 from the saved number before displaying it
      let phone = String(customer.phone ?? '');

      if (phone.startsWith('+91')) {
        phone = phone.substring(3);
      } else if (phone.startsWith('91') && phone.length === 12) {
        phone = phone.substring(2);
      }

      setEditingId(record.id);

      form.setFieldsValue({
        ...customer,
        phone,
      });

      setModalOpen(true);
    } catch {
      message.error('Unable to load customer details');
    }
  };

  // Open View Details
  const handleView = async (record: any) => {
    try {
      const response = await endCustomersApi.get(record.id);
      setSelectedCustomer(response.data);
      setViewOpen(true);
    } catch {
      message.error('Unable to load customer details');
    }
  };

  // Save or Update
  const handleSave = (values: Record<string, unknown>) => {
    if (editingId) {
      updateMutation.mutate({
        id: editingId,
        values,
      });
    } else {
      createMutation.mutate(values);
    }
  };

  // Close form
  const handleCancel = () => {
    setModalOpen(false);
    setEditingId(null);
    form.resetFields();
  };

  // Table columns
  const columns = [
    {
      title: 'Customer Name',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: 'Email',
      dataIndex: 'email',
      key: 'email',
    },
    {
      title: 'Phone',
      dataIndex: 'phone',
      key: 'phone',
      render: (phone: string) =>
        phone && !phone.startsWith('+') ? `+91 ${phone}` : phone,
    },
    {
      title: 'PAN Number',
      dataIndex: 'panNumber',
      key: 'panNumber',
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: any, record: any) => (
        <Space>
          <Button
            size="small"
            onClick={() => handleView(record)}
          >
            View
          </Button>

          <Button
            size="small"
            onClick={() => handleEdit(record)}
          >
            Edit
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <>
      {/* Page Header */}
      <Space
        style={{
          width: '100%',
          justifyContent: 'space-between',
          marginBottom: 20,
        }}
      >
        <Space>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate(-1)}
          >
            Back
          </Button>

          <Title level={3} style={{ margin: 0 }}>
            End Customers
          </Title>
        </Space>

        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditingId(null);
            form.resetFields();
            setModalOpen(true);
          }}
        >
          Add Customer
        </Button>
      </Space>

      {/* Search */}
      <Input.Search
        placeholder="Search by customer name"
        allowClear
        value={searchText}
        onChange={(e) => setSearchText(e.target.value)}
        style={{
          width: 350,
          maxWidth: '100%',
          marginBottom: 16,
        }}
      />

      {/* Customer Table */}
      <Table
        loading={isLoading}
        dataSource={filteredData}
        columns={columns}
        rowKey="id"
        scroll={{ x: true }}
      />

      {/* Add / Edit Customer Modal */}
      <Modal
        title={editingId ? 'Edit End Customer' : 'Add End Customer'}
        open={modalOpen}
        onCancel={handleCancel}
        onOk={() => form.submit()}
        okText="Save"
        cancelText="Cancel"
        confirmLoading={
          createMutation.isPending || updateMutation.isPending
        }
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSave}
        >
          <Form.Item
            name="name"
            label="Customer Name"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Please enter customer name',
              },
            ]}
          >
            <Input placeholder="Enter Customer Name" />
          </Form.Item>

          <Form.Item
            name="email"
            label="Email Address"
            rules={[
              {
                required: true,
                message: 'Please enter email address',
              },
              {
                type: 'email',
                message: 'Please enter a valid email address',
              },
            ]}
          >
            <Input placeholder="Enter Email Address" />
          </Form.Item>

          <Form.Item
            name="phone"
            label="Mobile Number"
            rules={[
              {
                required: true,
                message: 'Please enter mobile number',
              },
              {
                pattern: /^[6-9]\d{9}$/,
                message: 'Enter a valid 10-digit Indian mobile number',
              },
            ]}
          >
            <Input
              addonBefore="+91"
              maxLength={10}
              placeholder="Enter 10-digit mobile number"
            />
          </Form.Item>

          <Form.Item
            name="panNumber"
            label="PAN Number"
            normalize={(value) => value?.toUpperCase()}
            rules={[
              {
                pattern: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
                message: 'Enter a valid PAN number (e.g. ABCDE1234F)',
              },
            ]}
          >
            <Input
              placeholder="Enter 10-character PAN Number"
              maxLength={10}
            />
          </Form.Item>

          <Form.Item
            name="aadhaarNumber"
            label="Aadhaar Number"
            rules={[
              {
                pattern: /^\d{12}$/,
                message: 'Aadhaar must contain exactly 12 digits',
              },
            ]}
          >
            <Input
              placeholder="Enter 12-digit Aadhaar Number"
              maxLength={12}
            />
          </Form.Item>

          <Form.Item
            name="address"
            label="Address"
          >
            <Input.TextArea
              rows={3}
              placeholder="Enter Complete Address"
              showCount
              maxLength={500}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* View Customer Details Modal */}
      <Modal
        title="End Customer Details"
        open={viewOpen}
        onCancel={() => {
          setViewOpen(false);
          setSelectedCustomer(null);
        }}
        footer={[
          <Button
            key="close"
            onClick={() => {
              setViewOpen(false);
              setSelectedCustomer(null);
            }}
          >
            Close
          </Button>,
        ]}
        width={650}
      >
        {selectedCustomer && (
          <Descriptions bordered column={1}>
            <Descriptions.Item label="Customer Name">
              {selectedCustomer.name || '-'}
            </Descriptions.Item>

            <Descriptions.Item label="Email Address">
              {selectedCustomer.email || '-'}
            </Descriptions.Item>

            <Descriptions.Item label="Mobile Number">
              {selectedCustomer.phone
                ? selectedCustomer.phone.startsWith('+')
                  ? selectedCustomer.phone
                  : `+91 ${selectedCustomer.phone}`
                : '-'}
            </Descriptions.Item>

            <Descriptions.Item label="PAN Number">
              {selectedCustomer.panNumber || '-'}
            </Descriptions.Item>

            <Descriptions.Item label="Aadhaar Number">
              {selectedCustomer.aadhaarNumber
                ? `XXXX XXXX ${String(
                    selectedCustomer.aadhaarNumber
                  ).slice(-4)}`
                : '-'}
            </Descriptions.Item>

            <Descriptions.Item label="Address">
              {selectedCustomer.address || '-'}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </>
  );
}
