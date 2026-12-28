import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Typography,
  Descriptions,
  Tag,
  Button,
  Upload,
  Space,
  Table,
  Spin,
  Select,
  Popconfirm,
  message,
} from 'antd';
import { UploadOutlined, EyeOutlined, RobotOutlined, DeleteOutlined } from '@ant-design/icons';
import { opinionRequestsApi, documentsApi, opinionsApi } from '../../services/api';
import DocumentViewer from '../../components/documents/DocumentViewer';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

const STATUS_COLORS: Record<string, string> = {
  DRAFT: 'default',
  DOCUMENTS_PENDING: 'gold',
  UNDER_REVIEW: 'blue',
  OPINION_DRAFTED: 'cyan',
  FINAL: 'green',
  REJECTED: 'red',
};

type RequestDoc = {
  id: string;
  originalFilename: string;
  documentType?: string;
  documentLabel?: string;
  createdAt: string;
  mimeType?: string;
};

function documentTypeFromLabel(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('sale deed')) return 'SALE_DEED';
  if (n.includes('encumbrance') || n === 'ec') return 'EC';
  if (n.includes('title')) return 'TITLE_CERTIFICATE';
  if (n.includes('tax')) return 'PROPERTY_TAX';
  if (n.includes('mortgage')) return 'MORTGAGE_DEED';
  if (n.includes('will')) return 'WILL_DEED';
  if (n.includes('gift')) return 'GIFT_DEED';
  if (n.includes('partition')) return 'PARTITION_DEED';
  if (n.includes('relinquish')) return 'RELINQUISHMENT_DEED';
  return 'OTHER';
}

function normalizeName(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

const DOCUMENT_NAMES: Record<string, string> = {
  SALE_DEED: 'Sale deed',
  MORTGAGE_DEED: 'Mortgage deed',
  TITLE_CERTIFICATE: 'Title certificate',
  EC: 'Encumbrance certificate',
  PROPERTY_TAX: 'Property tax receipt',
  WILL_DEED: 'Will deed',
  GIFT_DEED: 'Gift deed',
  PARTITION_DEED: 'Partition deed',
  RELINQUISHMENT_DEED: 'Relinquishment deed',
};

function documentDisplayName(row: RequestDoc): string {
  if (row.documentLabel?.trim()) return row.documentLabel.trim();
  if (row.documentType && row.documentType !== 'OTHER' && DOCUMENT_NAMES[row.documentType]) {
    return DOCUMENT_NAMES[row.documentType];
  }
  return '—';
}

function isLegacyUnlabeled(row: RequestDoc): boolean {
  return !row.documentLabel?.trim() && (!row.documentType || row.documentType === 'OTHER');
}

export default function OpinionRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [selectedDoc, setSelectedDoc] = useState<string>();
  const [viewDoc, setViewDoc] = useState<{ id: string; filename: string; mimeType?: string } | null>(null);

  useEffect(() => {
    setSelectedDoc(undefined);
  }, [id]);

  const { data: req, isLoading } = useQuery({
    queryKey: ['opinion-request', id],
    queryFn: () => opinionRequestsApi.get(id!).then((r) => r.data),
    enabled: !!id,
  });

  const { data: docs } = useQuery({
    queryKey: ['documents', id],
    queryFn: () => documentsApi.list(id!).then((r) => r.data as RequestDoc[]),
    enabled: !!id,
  });

  const { data: opinions } = useQuery({
    queryKey: ['opinions', id],
    queryFn: () => opinionsApi.list(id!).then((r) => r.data),
    enabled: !!id,
  });

  const requiredDocuments: string[] = useMemo(() => {
    const fromColumn = req?.template?.requiredDocuments;
    if (Array.isArray(fromColumn) && fromColumn.length) return fromColumn.filter(Boolean);
    const fromJson = req?.template?.templateContent?.requiredDocuments;
    if (Array.isArray(fromJson) && fromJson.length) return fromJson.filter(Boolean);
    return [];
  }, [req]);

  const visibleDocs = useMemo(
    () => (docs ?? []).filter((doc) => !isLegacyUnlabeled(doc)),
    [docs],
  );

  const uploadedLabels = useMemo(() => {
    const names = new Set<string>();
    for (const doc of visibleDocs) {
      const label = normalizeName(documentDisplayName(doc));
      if (label && label !== '—') names.add(label);
    }
    return names;
  }, [visibleDocs]);

  const allRequiredUploaded =
    requiredDocuments.length > 0 &&
    requiredDocuments.every((name) => uploadedLabels.has(normalizeName(name)));

  const opinionRows = (opinions as { id: string; status: string; version?: number }[] | undefined) ?? [];
  const draftOpinion = opinionRows.find((o) => o.status === 'DRAFT');
  const latestOpinion = opinionRows[0];
  const reviewOpinion =
    opinionRows.find((o) => o.status === 'SUBMITTED_FOR_REVIEW') ??
    opinionRows.find((o) => o.status === 'APPROVED' || o.status === 'ISSUED');
  const draftAlreadyPrepared = Boolean(draftOpinion || reviewOpinion);
  const canGenerateDraft =
    allRequiredUploaded &&
    !draftAlreadyPrepared &&
    (!latestOpinion || latestOpinion.status === 'CHANGES_REQUESTED');

  const uploadMutation = useMutation({
    mutationFn: ({ file, documentType, documentLabel }: { file: File; documentType: string; documentLabel: string }) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('documentType', documentType);
      fd.append('documentLabel', documentLabel);
      return documentsApi.upload(id!, fd);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['documents', id] });
      qc.invalidateQueries({ queryKey: ['opinion-request', id] });
      qc.invalidateQueries({ queryKey: ['opinion-requests'] });
      setSelectedDoc(undefined);
      message.success('Document uploaded');
    },
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      if (draftOpinion) {
        await opinionsApi.generateDraft(id!, draftOpinion.id);
        return draftOpinion.id;
      }
      const created = await opinionsApi.create(id!, {});
      await opinionsApi.generateDraft(id!, created.data.id);
      return created.data.id as string;
    },
    onSuccess: (opinionId) => {
      qc.removeQueries({ queryKey: ['opinion', opinionId] });
      qc.invalidateQueries({ queryKey: ['opinions', id] });
      qc.invalidateQueries({ queryKey: ['opinion-request', id] });
      qc.invalidateQueries({ queryKey: ['opinion-requests'] });
      navigate(`/opinion-requests/${id}/opinions/${opinionId}`);
    },
    onError: (err: unknown) => {
      const apiMessage = (err as { response?: { data?: { message?: string | string[] } } })?.response
        ?.data?.message;
      const text = Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage;
      message.error(text || 'Could not generate the AI draft');
    },
  });

  const removeMutation = useMutation({
    mutationFn: (docId: string) => documentsApi.remove(id!, docId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['documents', id] });
      qc.invalidateQueries({ queryKey: ['opinion-request', id] });
      qc.invalidateQueries({ queryKey: ['opinion-requests'] });
      message.success('Document removed');
    },
    onError: () => message.error('Could not remove the document'),
  });

  if (isLoading) return <Spin />;
  if (!req) return <Text>Opinion request not found</Text>;

  const docColumns = [
    { title: 'Filename', dataIndex: 'originalFilename' },
    {
      title: 'Document',
      key: 'document',
      render: (_: unknown, row: RequestDoc) => documentDisplayName(row),
    },
    {
      title: 'Uploaded',
      dataIndex: 'createdAt',
      render: (d: string) => dayjs(d).format('DD MMM YYYY'),
    },
    {
      title: '',
      key: 'action',
      render: (_: unknown, row: RequestDoc) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setViewDoc({ id: row.id, filename: row.originalFilename, mimeType: row.mimeType })}
          >
            View
          </Button>
          <Popconfirm
            title="Remove this document?"
            description="It will be deleted from the request and the database."
            okText="Remove"
            cancelText="Cancel"
            onConfirm={() => removeMutation.mutate(row.id)}
          >
            <Button
              type="link"
              size="small"
              danger
              icon={<DeleteOutlined />}
              loading={removeMutation.isPending}
            >
              Remove
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}>
        <Title level={4} style={{ margin: 0 }}>
          Request: {req.referenceNumber}
          <Tag color={STATUS_COLORS[req.status]} style={{ marginLeft: 12 }}>
            {req.status.replace(/_/g, ' ')}
          </Tag>
        </Title>
        <Button onClick={() => navigate('/opinion-requests')}>Back</Button>
      </Space>

      <Descriptions bordered size="small" column={2} style={{ marginBottom: 24 }}>
        <Descriptions.Item label="Bank client">{req.bankClient?.name ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Borrower">{req.endCustomer?.name ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Loan type">{req.loanType}</Descriptions.Item>
        <Descriptions.Item label="Loan amount">{req.loanAmount ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Branch code">{req.branchCode ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Due date">
          {req.dueDate ? dayjs(req.dueDate).format('DD MMM YYYY') : '—'}
        </Descriptions.Item>
        <Descriptions.Item label="Property" span={2}>
          {req.propertyLocation ?? '—'}
        </Descriptions.Item>
      </Descriptions>

      <Title level={5} style={{ color: '#1677ff', marginBottom: 4 }}>
        Documents ({visibleDocs.length})
      </Title>
      <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
        {req.template?.name ? `From ${req.template.name}` : 'No opinion template on this request'}
      </Text>

      <Space style={{ marginBottom: 16 }} wrap>
        <Select
          style={{ width: 280 }}
          placeholder="Select document"
          value={selectedDoc}
          onChange={setSelectedDoc}
          options={requiredDocuments.map((name) => ({
            value: name,
            label: name,
            disabled: uploadedLabels.has(normalizeName(name)),
          }))}
          disabled={!requiredDocuments.length}
        />
        <Upload
          disabled={!selectedDoc}
          customRequest={({ file, onSuccess: onOk, onError: onFail }) => {
            if (!selectedDoc) return;
            uploadMutation.mutate(
              {
                file: file as File,
                documentType: documentTypeFromLabel(selectedDoc),
                documentLabel: selectedDoc,
              },
              {
                onSuccess: () => onOk?.('ok'),
                onError: (err) => onFail?.(err as Error),
              },
            );
          }}
          showUploadList={false}
        >
          <Button
            icon={<UploadOutlined />}
            loading={uploadMutation.isPending}
            disabled={!selectedDoc}
            type={selectedDoc ? 'primary' : 'default'}
            style={selectedDoc ? { background: '#1f1f1f', borderColor: '#1f1f1f' } : undefined}
          >
            Upload document
          </Button>
        </Upload>
        <Button
          type="primary"
          icon={<RobotOutlined />}
          disabled={!canGenerateDraft}
          loading={generateMutation.isPending}
          onClick={() => generateMutation.mutate()}
        >
          Generate AI draft
        </Button>
        {(reviewOpinion || draftOpinion || latestOpinion) && (
          <Button
            type={reviewOpinion ? 'primary' : 'default'}
            onClick={() => {
              const target = reviewOpinion ?? draftOpinion ?? latestOpinion;
              if (!target) return;
              navigate(`/opinion-requests/${id}/opinions/${target.id}`);
            }}
          >
            Open draft
          </Button>
        )}
        {opinionRows.length > 0 && (
          <Button onClick={() => navigate(`/opinion-requests/${id}/saved-drafts`)}>
            Saved drafts
          </Button>
        )}
      </Space>

      {reviewOpinion && (
        <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
          {reviewOpinion.status === 'ISSUED'
            ? 'This opinion has been issued. Open the draft to read the issued wording.'
            : reviewOpinion.status === 'APPROVED'
              ? 'This draft is approved. Open it to issue the opinion.'
              : 'This request is under review. Open the draft to approve it, or to record observation points.'}
        </Text>
      )}

      {!requiredDocuments.length && (
        <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
          Select document lists the names saved on this request&apos;s template. Open Bank Clients →
          Templates → Edit and add the required documents for {req.template?.name ?? 'this template'}.
        </Text>
      )}

      <Table
        dataSource={visibleDocs}
        columns={docColumns}
        rowKey="id"
        size="small"
        locale={{ emptyText: 'No documents yet' }}
      />

      {viewDoc && (
        <DocumentViewer
          opinionRequestId={id!}
          documentId={viewDoc.id}
          filename={viewDoc.filename}
          mimeType={viewDoc.mimeType}
          open={!!viewDoc}
          onClose={() => setViewDoc(null)}
        />
      )}
    </>
  );
}
