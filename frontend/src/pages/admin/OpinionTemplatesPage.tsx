import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Table, Button, Modal, Form, Input, Switch, Space, Typography, Tag, Upload, message } from 'antd';
import { PlusOutlined, MinusCircleOutlined, UploadOutlined } from '@ant-design/icons';
import { opinionTemplatesApi } from '../../services/api';
import type { UploadFile } from 'antd/es/upload/interface';
import axios from 'axios';

const { Title } = Typography;

type TemplateRow = {
  id: string;
  name: string;
  description?: string;
  loanType?: string;
  requiredDocuments?: string[];
  templateFileName?: string;
  isDefault?: boolean;
  isActive?: boolean;
};

function isWordFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return name.endsWith('.doc') || name.endsWith('.docx');
}

export default function OpinionTemplatesPage() {
  const { bankClientId } = useParams<{ bankClientId: string }>();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<TemplateRow | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [wordFile, setWordFile] = useState<File | null>(null);
  const [form] = Form.useForm();

  const { data, isLoading } = useQuery({
    queryKey: ['opinion-templates', bankClientId],
    queryFn: () => opinionTemplatesApi.list(bankClientId!).then((r) => r.data as TemplateRow[]),
    enabled: !!bankClientId,
  });

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
    setWordFile(null);
    form.resetFields();
  };

  const openCreate = () => {
    setEditing(null);
    setWordFile(null);
    form.resetFields();
    form.setFieldsValue({ requiredDocuments: [''], isDefault: false, templateFileName: '' });
    setModalOpen(true);
  };

  const openEdit = (row: TemplateRow) => {
    setEditing(row);
    setWordFile(null);
    form.setFieldsValue({
      name: row.name,
      description: row.description,
      loanType: row.loanType,
      requiredDocuments: row.requiredDocuments?.length ? row.requiredDocuments : [''],
      templateFileName: row.templateFileName || '',
      isDefault: row.isDefault,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => {
      const docs = ((values.requiredDocuments as string[]) ?? []).map((n) => n.trim()).filter(Boolean);
      const fd = new FormData();
      if (!editing) fd.append('bankClientId', bankClientId!);
      fd.append('name', String(values.name ?? ''));
      fd.append('description', String(values.description ?? ''));
      fd.append('loanType', String(values.loanType ?? ''));
      fd.append('requiredDocuments', JSON.stringify(docs));
      fd.append('isDefault', values.isDefault ? 'true' : 'false');
      if (wordFile) fd.append('file', wordFile);
      if (editing) return opinionTemplatesApi.update(editing.id, fd);
      return opinionTemplatesApi.create(fd);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['opinion-templates', bankClientId] });
      closeModal();
      message.success(editing ? 'Template saved' : 'Template saved');
    },
    onError: (err: unknown) => {
      const detail = axios.isAxiosError(err)
        ? (err.response?.data as { message?: string | string[] })?.message
        : undefined;
      const text = Array.isArray(detail) ? detail.join(', ') : detail;
      message.error(text || 'Could not save the template');
    },
  });

  const columns = [
    { title: 'Name', dataIndex: 'name', key: 'name' },
    { title: 'Loan Type', dataIndex: 'loanType', key: 'loanType' },
    {
      title: 'Word template',
      dataIndex: 'templateFileName',
      key: 'templateFileName',
      render: (v: string | undefined) => v || '—',
    },
    {
      title: 'Required documents',
      key: 'requiredDocuments',
      render: (_: unknown, row: TemplateRow) =>
        row.requiredDocuments?.length ? row.requiredDocuments.join(', ') : '—',
    },
    {
      title: 'Default',
      dataIndex: 'isDefault',
      key: 'isDefault',
      render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'Yes' : 'No'}</Tag>,
    },
    {
      title: '',
      key: 'action',
      render: (_: unknown, row: TemplateRow) => (
        <Button size="small" onClick={() => openEdit(row)}>
          Edit
        </Button>
      ),
    },
  ];

  const fileList: UploadFile[] = wordFile
    ? [{ uid: 'word', name: wordFile.name, status: 'done' }]
    : [];

  return (
    <>
      <Space style={{ justifyContent: 'space-between', width: '100%', marginBottom: 16 }}>
        <Title level={3} style={{ margin: 0 }}>
          Opinion Templates
        </Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          Add Template
        </Button>
      </Space>
      <Table loading={isLoading} dataSource={data ?? []} columns={columns} rowKey="id" />

      <Modal
        title={editing ? 'Edit Template' : 'Add Template'}
        open={modalOpen}
        onCancel={closeModal}
        footer={[
          <Button key="cancel" onClick={closeModal}>
            Cancel
          </Button>,
          <Button key="save" type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>
            Save
          </Button>,
        ]}
        width={700}
      >
        <Form form={form} layout="vertical" onFinish={(v) => saveMutation.mutate(v)}>
          <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Enter a name' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input />
          </Form.Item>
          <Form.Item name="loanType" label="Loan Type">
            <Input />
          </Form.Item>
          <Form.Item label="Required documents" required>
            <Form.List
              name="requiredDocuments"
              rules={[
                {
                  validator: async (_, names: string[]) => {
                    const filled = (names ?? []).map((n) => n?.trim()).filter(Boolean);
                    if (!filled.length) return Promise.reject(new Error('Add at least one document'));
                  },
                },
              ]}
            >
              {(fields, { add, remove }, { errors }) => (
                <>
                  {fields.map((field) => (
                    <Space key={field.key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                      <Form.Item
                        {...field}
                        rules={[{ required: true, message: 'Enter a document name' }]}
                        style={{ marginBottom: 0, flex: 1 }}
                      >
                        <Input placeholder="e.g. Sale deed" style={{ width: 360 }} />
                      </Form.Item>
                      {fields.length > 1 && <MinusCircleOutlined onClick={() => remove(field.name)} />}
                    </Space>
                  ))}
                  <Button type="dashed" onClick={() => add()} icon={<PlusOutlined />}>
                    Add a document
                  </Button>
                  <Form.ErrorList errors={errors} />
                </>
              )}
            </Form.List>
          </Form.Item>
          <Form.Item
            label="Template Content (Word)"
            required
            extra="Upload the bank's opinion format as a .doc or .docx file."
          >
            <Space align="start" style={{ width: '100%' }}>
              <Form.Item
                name="templateFileName"
                noStyle
                rules={[
                  {
                    validator: async () => {
                      if (wordFile) return;
                      if (editing?.templateFileName) return;
                      return Promise.reject(new Error('Upload a Word template'));
                    },
                  },
                ]}
              >
                <Input readOnly placeholder="No file selected" style={{ width: 360 }} />
              </Form.Item>
              <Upload
                accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                maxCount={1}
                fileList={fileList}
                beforeUpload={(file) => {
                  if (!isWordFile(file)) {
                    message.error('Upload a Word file (.doc or .docx)');
                    return Upload.LIST_IGNORE;
                  }
                  setWordFile(file);
                  form.setFieldsValue({ templateFileName: file.name });
                  return false;
                }}
                onRemove={() => {
                  setWordFile(null);
                  form.setFieldsValue({ templateFileName: editing?.templateFileName || '' });
                }}
                showUploadList={false}
              >
                <Button type="primary" icon={<UploadOutlined />}>
                  Upload template
                </Button>
              </Upload>
            </Space>
          </Form.Item>
          <Form.Item name="isDefault" label="Default Template" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
