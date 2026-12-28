import { useEffect, useState } from 'react';
import { Button, Modal, Spin, Typography } from 'antd';
import { documentsApi } from '../../services/api';

const { Text } = Typography;

interface DocumentViewerProps {
  opinionRequestId: string;
  documentId: string;
  filename: string;
  mimeType?: string;
  open: boolean;
  onClose: () => void;
}

function isWordFile(filename: string, mimeType?: string): boolean {
  const name = filename.toLowerCase();
  const mime = (mimeType ?? '').toLowerCase();
  return name.endsWith('.docx') || mime.includes('wordprocessingml');
}

export default function DocumentViewer({
  opinionRequestId,
  documentId,
  filename,
  mimeType,
  open,
  onClose,
}: DocumentViewerProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [html, setHtml] = useState('');
  const [fileUrl, setFileUrl] = useState<string | null>(null);

  const isPdf = mimeType === 'application/pdf' || filename.toLowerCase().endsWith('.pdf');
  const isImage = mimeType?.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(filename);
  const isWord = isWordFile(filename, mimeType);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    setError('');
    setHtml('');
    setFileUrl(null);

    const load = async () => {
      try {
        if (isWord) {
          const res = await documentsApi.getPreview(opinionRequestId, documentId);
          if (!cancelled) setHtml(res.data.html || '');
          return;
        }
        const res = await documentsApi.getFile(opinionRequestId, documentId);
        objectUrl = URL.createObjectURL(res.data);
        if (!cancelled) setFileUrl(objectUrl);
      } catch {
        if (!cancelled) setError('Could not open this document.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, opinionRequestId, documentId, isWord]);

  const downloadFile = async () => {
    const res = await documentsApi.getFile(opinionRequestId, documentId);
    const url = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      title={filename}
      open={open}
      onCancel={onClose}
      footer={
        <Button onClick={() => void downloadFile()}>Download</Button>
      }
      width={900}
      styles={{ body: { minHeight: 500 } }}
    >
      {loading && (
        <div style={{ minHeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Spin size="large" />
        </div>
      )}
      {!loading && error && <Text type="danger">{error}</Text>}
      {!loading && html && (
        <>
          <style>{`
            .uploaded-document-page h1, .uploaded-document-page h2, .uploaded-document-page h3 { margin: 0 0 10px; }
            .uploaded-document-page p { margin: 0 0 8px; }
            .uploaded-document-page table { border-collapse: collapse; width: 100%; margin: 8px 0 16px; }
            .uploaded-document-page td, .uploaded-document-page th { border: 1px solid #d9d9d9; padding: 6px 8px; text-align: left; }
            .uploaded-document-page ul, .uploaded-document-page ol { margin: 0 0 8px 1.3em; }
          `}</style>
          <div
            className="uploaded-document-page"
            style={{
              maxHeight: 640,
              overflow: 'auto',
              padding: '28px 36px',
              background: '#fff',
              border: '1px solid #f0f0f0',
              fontFamily: '"Times New Roman", Times, serif',
              fontSize: 15,
              lineHeight: 1.5,
            }}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </>
      )}
      {!loading && fileUrl && isPdf && (
        <iframe src={fileUrl} style={{ width: '100%', height: 600, border: 'none' }} title={filename} />
      )}
      {!loading && fileUrl && isImage && (
        <img src={fileUrl} alt={filename} style={{ maxWidth: '100%', maxHeight: 600 }} />
      )}
      {!loading && fileUrl && !isPdf && !isImage && (
        <Text>This file type cannot be shown on the page. Use Download to open it.</Text>
      )}
    </Modal>
  );
}
