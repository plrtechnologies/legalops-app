import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Space, Table, Tag, Typography, Spin, message } from 'antd';
import { opinionRequestsApi, opinionsApi } from '../../services/api';
import dayjs from 'dayjs';

const { Title, Text } = Typography;

type SavedDraft = {
  id: string;
  version?: number;
  status: string;
  updatedAt?: string;
  createdAt?: string;
  aiGenerated?: boolean;
  content?: unknown;
  finalOpinion?: string;
  reviewComments?: Array<{ comment: string; createdAt?: string }>;
};

function observationText(row: SavedDraft): string {
  const comments = row.reviewComments?.map((c) => c.comment?.trim()).filter(Boolean) ?? [];
  return comments.join('\n') || '—';
}

function draftStatusLabel(status: string): string {
  if (status === 'DRAFT') return 'Saved';
  if (status === 'CHANGES_REQUESTED') return 'Disabled';
  return status.replace(/_/g, ' ');
}

function draftStatusColor(status: string): string {
  if (status === 'DRAFT') return 'green';
  if (status === 'CHANGES_REQUESTED') return 'red';
  if (status === 'SUBMITTED_FOR_REVIEW') return 'blue';
  if (status === 'APPROVED' || status === 'ISSUED') return 'green';
  return 'default';
}

export default function SavedDraftsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: req, isLoading } = useQuery({
    queryKey: ['opinion-request', id],
    queryFn: () => opinionRequestsApi.get(id!).then((r) => r.data),
    enabled: !!id,
  });

  const { data: opinions } = useQuery({
    queryKey: ['opinions', id],
    queryFn: () => opinionsApi.list(id!).then((r) => r.data as SavedDraft[]),
    enabled: !!id,
  });

  const drafts = (opinions ?? []).filter(
    (row) => row.aiGenerated || row.finalOpinion || row.content,
  );
  const reviewInProgress = drafts.some(
    (row) =>
      row.status === 'SUBMITTED_FOR_REVIEW' ||
      row.status === 'APPROVED' ||
      row.status === 'ISSUED',
  );

  const submitMutation = useMutation({
    mutationFn: (opinionId: string) => opinionsApi.submit(id!, opinionId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['opinions', id] });
      qc.invalidateQueries({ queryKey: ['opinion-request', id] });
      qc.invalidateQueries({ queryKey: ['opinion-requests'] });
      message.success('Draft submitted for review');
    },
    onError: (err: unknown) => {
      const apiMessage = (err as { response?: { data?: { message?: string | string[] } } })?.response
        ?.data?.message;
      const text = Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage;
      message.error(text || 'Could not submit the draft for review');
    },
  });

  if (isLoading) return <Spin />;
  if (!req) return <Text>Opinion request not found</Text>;

  return (
    <>
      <Space style={{ marginBottom: 8 }} wrap>
        <Title level={4} style={{ margin: 0 }}>
          Request: {req.referenceNumber}
        </Title>
        <Tag>{String(req.status ?? '').replace(/_/g, ' ')}</Tag>
      </Space>
      <Text type="secondary" style={{ display: 'block', marginBottom: 24 }}>
        {[req.bankClient?.name, req.endCustomer?.name, req.loanType].filter(Boolean).join('    ')}
      </Text>

      <Space align="baseline" style={{ marginBottom: 12 }}>
        <Title level={5} style={{ margin: 0 }}>
          Saved drafts
        </Title>
        <Text type="secondary">{drafts.length}</Text>
      </Space>

      <Table<SavedDraft>
        dataSource={drafts}
        rowKey="id"
        size="small"
        pagination={false}
        locale={{ emptyText: 'No saved drafts yet' }}
        onRow={(row) =>
          row.status === 'CHANGES_REQUESTED'
            ? { style: { opacity: 0.65, background: '#fafafa' } }
            : {}
        }
        columns={[
          {
            title: 'Draft',
            key: 'draft',
            render: (_, row) => `Opinion draft v${row.version ?? 1}`,
          },
          {
            title: 'Template',
            key: 'template',
            render: () => req.template?.name ?? '—',
          },
          {
            title: 'Saved',
            key: 'saved',
            render: (_, row) =>
              row.updatedAt || row.createdAt
                ? dayjs(row.updatedAt || row.createdAt).format('DD MMM YYYY HH:mm')
                : '—',
          },
          {
            title: 'Status',
            dataIndex: 'status',
            render: (s: string) => (
              <Tag color={draftStatusColor(s)}>{draftStatusLabel(s)}</Tag>
            ),
          },
          {
            title: 'Observation points',
            key: 'observations',
            render: (_, row) => (
              <Text style={{ whiteSpace: 'pre-wrap' }}>{observationText(row)}</Text>
            ),
          },
          {
            title: '',
            key: 'actions',
            render: (_, row) => (
              <Space>
                <Button
                  disabled={row.status === 'CHANGES_REQUESTED'}
                  onClick={() =>
                    navigate(`/opinion-requests/${id}/opinions/${row.id}`)
                  }
                >
                  Open
                </Button>
                {row.status === 'DRAFT' && !reviewInProgress && (
                  <Button
                    type="primary"
                    loading={submitMutation.isPending}
                    onClick={() => submitMutation.mutate(row.id)}
                  >
                    Submit for review
                  </Button>
                )}
              </Space>
            ),
          },
        ]}
      />
      <Text type="secondary" style={{ display: 'block', marginTop: 8, marginBottom: 16 }}>
        Open shows the saved wording. Submit for review sends a saved draft to the advocate.
        If the advocate is not satisfied, observation points are stored on that draft and the
        draft stays locked.
      </Text>
      <Button onClick={() => navigate(`/opinion-requests/${id}`)}>Back</Button>
    </>
  );
}
