import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Space, Tag, Typography, Spin, Input, message } from 'antd';
import { opinionRequestsApi, documentsApi, opinionsApi } from '../../services/api';
import { useAuthStore } from '../../store/auth.store';
import dayjs from 'dayjs';

const { Title, Text, Paragraph } = Typography;
const { TextArea } = Input;

type DraftSection = { key: string; title: string; body: string };

const DRAFT_DOC_STYLE: CSSProperties = {
  fontFamily: '"Times New Roman", Times, serif',
  fontSize: 15,
  lineHeight: 1.5,
  color: '#111',
  maxWidth: 760,
  padding: '36px 44px',
  background: '#fff',
  border: '1px solid #e8e8e8',
  marginBottom: 24,
};

function documentName(doc: { documentLabel?: string; documentType?: string; originalFilename?: string }): string {
  if (doc.documentLabel?.trim()) return doc.documentLabel.trim();
  return doc.originalFilename || doc.documentType || 'Document';
}

function sectionsFromOpinion(
  opinion: Record<string, unknown>,
  request: Record<string, any> | undefined,
  docs: Array<{ documentLabel?: string; documentType?: string; originalFilename?: string }>,
): DraftSection[] {
  const saved = (opinion.content as { sections?: DraftSection[] } | undefined)?.sections;
  if (Array.isArray(saved) && saved.length) return saved.map((s) => ({ ...s, body: s.body ?? '' }));

  const fromDocs = docs.map((doc, index) => ({
    key: `doc-${index}`,
    title: `${index + 1}.  ${documentName(doc)}`,
    body: '',
  }));
  if (fromDocs.length) return fromDocs;
  return [
    {
      key: 'empty',
      title: request?.template?.name || 'Draft',
      body: String(opinion.finalOpinion || ''),
    },
  ];
}

export default function OpinionsPage() {
  const { opinionRequestId, opinionId } = useParams<{ opinionRequestId: string; opinionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const requestedViewOnly = searchParams.get('view') === '1';
  const [editing, setEditing] = useState(false);
  const [sections, setSections] = useState<DraftSection[]>([]);
  const [draftHtml, setDraftHtml] = useState('');
  const [observations, setObservations] = useState('');
  const draftRef = useRef<HTMLDivElement>(null);
  const user = useAuthStore((s) => s.user);
  const canReview =
    user?.roles?.includes('senior_advocate') ||
    user?.roles?.includes('firm_admin') ||
    user?.roles?.includes('super_admin');

  const { data: opinion, isLoading } = useQuery({
    queryKey: ['opinion', opinionId],
    queryFn: () => opinionsApi.get(opinionRequestId!, opinionId!).then((r) => r.data),
    enabled: !!opinionId,
  });

  const { data: request } = useQuery({
    queryKey: ['opinion-request', opinionRequestId],
    queryFn: () => opinionRequestsApi.get(opinionRequestId!).then((r) => r.data),
    enabled: !!opinionRequestId,
  });

  const { data: docs } = useQuery({
    queryKey: ['documents', opinionRequestId],
    queryFn: () => documentsApi.list(opinionRequestId!).then((r) => r.data),
    enabled: !!opinionRequestId,
  });

  const savedHtml = (opinion?.content as { html?: string } | undefined)?.html || '';

  useEffect(() => {
    if (!opinion) return;
    setSections(sectionsFromOpinion(opinion, request, docs ?? []));
    setDraftHtml(savedHtml);
  }, [opinion, request, docs, savedHtml]);

  useEffect(() => {
    if (!draftRef.current || editing) return;
    draftRef.current.innerHTML = draftHtml;
  }, [draftHtml, editing]);

  const templateLabel = useMemo(() => {
    const fileName = request?.template?.templateFileName as string | undefined;
    if (fileName) return fileName;
    const name = request?.template?.name as string | undefined;
    if (!name) return 'Bank opinion template';
    return name.toLowerCase().endsWith('.docx') ? name : `${name}.docx`;
  }, [request]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const html = draftRef.current?.innerHTML || draftHtml;
      const byKey = Object.fromEntries(sections.map((s) => [s.key, s.body]));
      return opinionsApi.update(opinionRequestId!, opinionId!, {
        summaryFindings: byKey.summary || byKey.property || sections[2]?.body,
        titleChainAnalysis: byKey.title,
        encumbranceAnalysis: byKey.encumbrance,
        riskObservations: byKey.risk,
        finalOpinion: byKey.opinion || sections[sections.length - 1]?.body,
        content: html
          ? { format: 'template-html', html, sections }
          : { sections },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['opinion', opinionId] });
      qc.invalidateQueries({ queryKey: ['opinions', opinionRequestId] });
      qc.invalidateQueries({ queryKey: ['opinion-request', opinionRequestId] });
      qc.invalidateQueries({ queryKey: ['opinion-requests'] });
      setEditing(false);
      message.success('Draft saved');
      navigate(`/opinion-requests/${opinionRequestId}/saved-drafts`);
    },
  });

  const observeMutation = useMutation({
    mutationFn: (comment: string) => opinionsApi.addComment(opinionRequestId!, opinionId!, comment),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['opinion', opinionId] });
      qc.invalidateQueries({ queryKey: ['opinions', opinionRequestId] });
      qc.invalidateQueries({ queryKey: ['opinion-request', opinionRequestId] });
      qc.invalidateQueries({ queryKey: ['opinion-requests'] });
      setObservations('');
      message.success('Observation points saved. This draft is now locked.');
    },
    onError: (err: unknown) => {
      const apiMessage = (err as { response?: { data?: { message?: string | string[] } } })?.response
        ?.data?.message;
      const text = Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage;
      message.error(text || 'Could not save observation points');
    },
  });

  const approveMutation = useMutation({
    mutationFn: () => opinionsApi.approve(opinionRequestId!, opinionId!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['opinion', opinionId] });
      qc.invalidateQueries({ queryKey: ['opinions', opinionRequestId] });
      qc.invalidateQueries({ queryKey: ['opinion-request', opinionRequestId] });
      qc.invalidateQueries({ queryKey: ['opinion-requests'] });
      message.success('Draft approved');
    },
    onError: (err: unknown) => {
      const apiMessage = (err as { response?: { data?: { message?: string | string[] } } })?.response
        ?.data?.message;
      const text = Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage;
      message.error(text || 'Could not approve the draft');
    },
  });

  const issueMutation = useMutation({
    mutationFn: () => opinionsApi.issue(opinionRequestId!, opinionId!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['opinion', opinionId] });
      qc.invalidateQueries({ queryKey: ['opinions', opinionRequestId] });
      qc.invalidateQueries({ queryKey: ['opinion-request', opinionRequestId] });
      qc.invalidateQueries({ queryKey: ['opinion-requests'] });
      message.success('Opinion issued');
    },
    onError: (err: unknown) => {
      const apiMessage = (err as { response?: { data?: { message?: string | string[] } } })?.response
        ?.data?.message;
      const text = Array.isArray(apiMessage) ? apiMessage.join(', ') : apiMessage;
      message.error(text || 'Could not issue the opinion');
    },
  });

  if (isLoading) return <Spin />;
  if (!opinion) return <Text>Opinion not found</Text>;
  if (!draftHtml && !sections.length) return <Spin />;

  const locked = opinion.status !== 'DRAFT';
  const canEditDraft = opinion.status === 'DRAFT';
  const underReview = opinion.status === 'SUBMITTED_FOR_REVIEW';

  return (
    <>
      <Space align="center" style={{ marginBottom: 8 }} wrap>
        <Title level={4} style={{ margin: 0 }}>
          Opinion draft v{opinion.version}
        </Title>
        <Tag color="blue">
          {opinion.status === 'DRAFT' && opinion.aiGenerated
            ? 'AI DRAFT'
            : String(opinion.status).replace(/_/g, ' ')}
        </Tag>
      </Space>
      <Text type="secondary" style={{ display: 'block', marginBottom: 16 }}>
        Request {request?.referenceNumber ?? ''}
        {request?.bankClient?.name ? `    ·    ${request.bankClient.name}` : ''}
        {request?.loanType ? `    ·    ${request.loanType}` : ''}
        {request?.endCustomer?.name ? `    ·    ${request.endCustomer.name}` : ''}
      </Text>

      <div
        style={{
          background: '#fafafa',
          border: '1px solid #f0f0f0',
          borderRadius: 8,
          padding: '10px 16px',
          marginBottom: 24,
        }}
      >
        <Text type="secondary">Word template</Text>
        <Text strong style={{ marginLeft: 16 }}>
          {templateLabel}
        </Text>
      </div>

      {draftHtml ? (
        <>
          <style>{`
            .template-draft h1 { text-align: center; font-size: 20px; margin: 0 0 8px; }
            .template-draft h2 { text-align: center; font-size: 16px; margin: 0 0 18px; }
            .template-draft h3 { font-size: 15px; margin: 20px 0 8px; }
            .template-draft p { margin: 0 0 8px; }
            .template-draft ul, .template-draft ol { margin: 0 0 8px 1.3em; padding: 0; }
            .template-draft li { margin: 3px 0; }
            .template-draft a { color: inherit; text-decoration: none; }
          `}</style>
          <div
            ref={draftRef}
            className="template-draft"
            contentEditable={editing && canEditDraft}
            suppressContentEditableWarning
            style={{
              ...DRAFT_DOC_STYLE,
              outline: editing ? '1px solid #1677ff' : undefined,
            }}
          />
        </>
      ) : (
        sections.map((section, index) => (
          <div key={section.key} style={{ marginBottom: 20 }}>
            <Text strong style={{ display: 'block', marginBottom: 6 }}>
              {section.title.startsWith(`${index + 1}`) ? section.title : `${index + 1}.  ${section.title.replace(/^\d+\.\s*/, '')}`}
            </Text>
            {editing && canEditDraft ? (
              <TextArea
                rows={3}
                value={section.body}
                onChange={(e) =>
                  setSections((current) =>
                    current.map((item) => (item.key === section.key ? { ...item, body: e.target.value } : item)),
                  )
                }
              />
            ) : (
              <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>{section.body || '—'}</Paragraph>
            )}
          </div>
        ))
      )}

      {canEditDraft ? (
        <Space>
          <Button onClick={() => navigate(`/opinion-requests/${opinionRequestId}`)}>Back</Button>
          <Button
            onClick={() => {
              if (editing && savedHtml) setDraftHtml(savedHtml);
              setEditing((v) => !v);
            }}
          >
            {editing ? 'Cancel' : 'Edit'}
          </Button>
          <Button
            type="primary"
            loading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            style={{ background: '#1f1f1f', borderColor: '#1f1f1f' }}
          >
            Save draft
          </Button>
        </Space>
      ) : (
        <Button
          onClick={() =>
            requestedViewOnly && !locked
              ? navigate(`/opinion-requests/${opinionRequestId}/opinions/${opinionId}`)
              : navigate(`/opinion-requests/${opinionRequestId}/saved-drafts`)
          }
        >
          Back
        </Button>
      )}

      {opinion.reviewComments?.length > 0 && (
        <div style={{ marginTop: 32 }}>
          <Title level={5}>Observation points</Title>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
            This draft is locked. The advocate recorded these points and it cannot be edited.
          </Text>
          {opinion.reviewComments.map((c: { comment: string; createdAt: string }, i: number) => (
            <Paragraph key={i} style={{ whiteSpace: 'pre-wrap' }}>
              <Text type="secondary">{dayjs(c.createdAt).format('DD MMM YYYY HH:mm')} — </Text>
              {c.comment}
            </Paragraph>
          ))}
        </div>
      )}

      {underReview && canReview && (
        <div style={{ marginTop: 24 }}>
          <Button
            type="primary"
            loading={approveMutation.isPending}
            onClick={() => approveMutation.mutate()}
            style={{ marginBottom: 24 }}
          >
            Approve
          </Button>
          <Title level={5}>Observation points</Title>
          <TextArea
            rows={4}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            placeholder="Write observation points"
          />
          <Button
            type="primary"
            style={{ marginTop: 12 }}
            disabled={!observations.trim()}
            loading={observeMutation.isPending}
            onClick={() => observeMutation.mutate(observations.trim())}
          >
            Save observations and lock draft
          </Button>
        </div>
      )}

      {opinion.status === 'APPROVED' && canReview && (
        <div style={{ marginTop: 24 }}>
          <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
            This draft is approved. Issue it to complete the opinion request.
          </Text>
          <Button type="primary" loading={issueMutation.isPending} onClick={() => issueMutation.mutate()}>
            Issue
          </Button>
        </div>
      )}

      {opinion.status === 'ISSUED' && (
        <Text type="secondary" style={{ display: 'block', marginTop: 24 }}>
          This opinion has been issued.
        </Text>
      )}
    </>
  );
}
