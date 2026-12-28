import { Injectable, NotFoundException, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Document, DocumentType } from './entities/document.entity';
import { OpinionRequest, OpinionRequestStatus } from '../opinion-requests/entities/opinion-request.entity';
import { OpinionRequestsService } from '../opinion-requests/opinion-requests.service';
import { STORAGE_DRIVER } from '../storage/storage.module';
import { StorageDriver } from '../storage/interfaces/storage-driver.interface';
import { DocumentPipelineService } from '../document-pipeline/document-pipeline.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { AuditContext } from '../audit-logs/audit-context';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';
import { extractWordHtml, isWordDocument } from '../common/extract-word-text';

@Injectable()
export class DocumentsService {
  constructor(
    @InjectRepository(Document) private readonly repo: Repository<Document>,
    @InjectRepository(OpinionRequest) private readonly opinionRequestRepo: Repository<OpinionRequest>,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
    private readonly pipeline: DocumentPipelineService,
    private readonly auditLogs: AuditLogsService,
    private readonly opinionRequests: OpinionRequestsService,
  ) {}

  async upload(
    tenantId: string,
    opinionRequestId: string,
    file: Express.Multer.File,
    documentType: DocumentType,
    uploadedById: string,
    audit: AuditContext,
    documentLabel?: string,
  ): Promise<Document> {
    const req = await this.opinionRequestRepo.findOne({ where: { id: opinionRequestId, tenantId } });
    if (!req) throw new NotFoundException('Opinion request not found');

    const ext = path.extname(file.originalname);
    const filename = `${uuidv4()}${ext}`;

    const { storagePath } = await this.storage.upload(
      tenantId,
      opinionRequestId,
      filename,
      file.buffer,
      file.mimetype,
    );

    const doc = await this.repo.save(
      this.repo.create({
        tenantId,
        opinionRequestId,
        originalFilename: file.originalname,
        storagePath,
        mimeType: file.mimetype,
        fileSize: file.size,
        documentType,
        documentLabel: documentLabel?.trim() || undefined,
        uploadedById,
      }),
    );

    await this.auditLogs.record({
      tenantId,
      entityType: 'document',
      entityId: doc.id,
      action: 'UPLOADED',
      newValues: {
        opinionRequestId,
        originalFilename: file.originalname,
        documentType,
      },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });

    this.pipeline.process(doc, file.buffer, file.mimetype).catch(() => {});

    await this.opinionRequests.applyWorkflowStatus(
      tenantId,
      opinionRequestId,
      OpinionRequestStatus.DOCUMENTS_PENDING,
      audit,
    );

    return doc;
  }

  async findByOpinionRequestId(tenantId: string, opinionRequestId: string): Promise<Document[]> {
    const req = await this.opinionRequestRepo.findOne({ where: { id: opinionRequestId, tenantId } });
    if (!req) throw new NotFoundException('Opinion request not found');
    const rows = await this.repo.find({
      where: { tenantId, opinionRequestId },
      order: { createdAt: 'ASC' },
    });
    const kept: Document[] = [];
    let removedLegacy = false;
    for (const doc of rows) {
      const unlabeledOther = doc.documentType === DocumentType.OTHER && !doc.documentLabel;
      if (!unlabeledOther) {
        kept.push(doc);
        continue;
      }
      removedLegacy = true;
      await this.storage.delete(doc.storagePath).catch(() => {});
      await this.repo.remove(doc);
    }
    if (removedLegacy) {
      await this.syncStatusFromDocuments(tenantId, opinionRequestId, kept.length);
    }
    return kept;
  }

  async getSignedUrl(tenantId: string, documentId: string): Promise<string> {
    const doc = await this.repo.findOne({ where: { id: documentId, tenantId } });
    if (!doc) throw new NotFoundException('Document not found');
    return this.storage.getSignedUrl(doc.storagePath, 3600);
  }

  async getFile(
    tenantId: string,
    documentId: string,
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const doc = await this.repo.findOne({ where: { id: documentId, tenantId } });
    if (!doc) throw new NotFoundException('Document not found');
    const buffer = await this.storage.download(doc.storagePath);
    return {
      buffer,
      mimeType: doc.mimeType || 'application/octet-stream',
      filename: doc.originalFilename || 'document',
    };
  }

  async getPreview(
    tenantId: string,
    documentId: string,
  ): Promise<{ filename: string; mimeType: string; kind: 'html' | 'file'; html?: string }> {
    const file = await this.getFile(tenantId, documentId);
    if (isWordDocument(file.filename, file.mimeType) && file.filename.toLowerCase().endsWith('.docx')) {
      const html = await extractWordHtml(file.buffer);
      return { filename: file.filename, mimeType: file.mimeType, kind: 'html', html };
    }
    return { filename: file.filename, mimeType: file.mimeType, kind: 'file' };
  }

  async remove(tenantId: string, documentId: string, audit: AuditContext): Promise<void> {
    const doc = await this.repo.findOne({ where: { id: documentId, tenantId } });
    if (!doc) throw new NotFoundException('Document not found');
    const requestId = doc.opinionRequestId;
    await this.auditLogs.record({
      tenantId,
      entityType: 'document',
      entityId: documentId,
      action: 'DELETED',
      oldValues: {
        opinionRequestId: requestId,
        originalFilename: doc.originalFilename,
      },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
    await this.storage.delete(doc.storagePath).catch(() => {});
    await this.repo.delete({ id: documentId, tenantId });
    const remaining = await this.repo.count({ where: { tenantId, opinionRequestId: requestId } });
    await this.syncStatusFromDocuments(tenantId, requestId, remaining, audit);
  }

  private async syncStatusFromDocuments(
    tenantId: string,
    requestId: string,
    remaining: number,
    audit?: AuditContext,
  ): Promise<void> {
    const request = await this.opinionRequestRepo.findOne({ where: { id: requestId, tenantId } });
    if (!request) return;
    if (
      request.status === OpinionRequestStatus.FINAL ||
      request.status === OpinionRequestStatus.REJECTED
    ) {
      return;
    }
    if (remaining === 0) {
      await this.opinionRequests.applyWorkflowStatus(
        tenantId,
        requestId,
        OpinionRequestStatus.DRAFT,
        audit,
        { allowRegress: true },
      );
      return;
    }
    await this.opinionRequests.applyWorkflowStatus(
      tenantId,
      requestId,
      OpinionRequestStatus.DOCUMENTS_PENDING,
      audit,
    );
  }
}
