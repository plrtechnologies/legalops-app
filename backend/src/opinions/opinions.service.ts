import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Opinion, OpinionStatus } from './entities/opinion.entity';
import { OpinionRequest, OpinionRequestStatus } from '../opinion-requests/entities/opinion-request.entity';
import { OpinionRequestsService } from '../opinion-requests/opinion-requests.service';
import { IsOptional, IsString, IsObject } from 'class-validator';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuditContext } from '../audit-logs/audit-context';

export class CreateOpinionDto {
  @IsOptional() @IsString() summaryFindings?: string;
  @IsOptional() @IsString() titleChainAnalysis?: string;
  @IsOptional() @IsString() encumbranceAnalysis?: string;
  @IsOptional() @IsString() riskObservations?: string;
  @IsOptional() @IsString() finalOpinion?: string;
  @IsOptional() @IsObject() content?: Record<string, unknown>;
}

export class AddReviewCommentDto {
  @IsString() comment: string;
}

@Injectable()
export class OpinionsService {
  constructor(
    @InjectRepository(Opinion) private readonly repo: Repository<Opinion>,
    @InjectRepository(OpinionRequest) private readonly opinionRequestRepo: Repository<OpinionRequest>,
    private readonly auditLogs: AuditLogsService,
    private readonly opinionRequests: OpinionRequestsService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async createDraft(
    tenantId: string,
    opinionRequestId: string,
    draftedById: string,
    dto: CreateOpinionDto,
    audit: AuditContext,
  ): Promise<Opinion> {
    const req = await this.opinionRequestRepo.findOne({ where: { id: opinionRequestId, tenantId } });
    if (!req) throw new NotFoundException('Opinion request not found');
    const existing = await this.repo.find({ where: { tenantId, opinionRequestId } });
    const blocking = existing.find(
      (opinion) =>
        opinion.status === OpinionStatus.DRAFT ||
        opinion.status === OpinionStatus.SUBMITTED_FOR_REVIEW ||
        opinion.status === OpinionStatus.APPROVED ||
        opinion.status === OpinionStatus.ISSUED,
    );
    if (blocking) {
      throw new BadRequestException('A draft is already prepared for this request');
    }
    const latest = await this.repo.findOne({
      where: { tenantId, opinionRequestId },
      order: { version: 'DESC' },
    });
    const saved = await this.repo.save(
      this.repo.create({
        tenantId,
        opinionRequestId,
        draftedById,
        version: (latest?.version ?? 0) + 1,
        ...dto,
      }),
    );
    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion',
      entityId: saved.id,
      action: 'CREATED',
      newValues: { opinionRequestId, version: saved.version, status: saved.status },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
    await this.opinionRequests.applyWorkflowStatus(
      tenantId,
      opinionRequestId,
      OpinionRequestStatus.OPINION_DRAFTED,
      audit,
    );
    return saved;
  }

  async findByOpinionRequestId(tenantId: string, opinionRequestId: string): Promise<Opinion[]> {
    const req = await this.opinionRequestRepo.findOne({ where: { id: opinionRequestId, tenantId } });
    if (!req) throw new NotFoundException('Opinion request not found');
    await this.healDraftVersions(tenantId, opinionRequestId);
    await this.opinionRequests.healStatusFromOpinions(tenantId, opinionRequestId);
    return this.repo.find({
      where: { tenantId, opinionRequestId },
      order: { version: 'DESC' },
    });
  }

  private async healDraftVersions(tenantId: string, opinionRequestId: string): Promise<void> {
    const opinions = await this.repo.find({
      where: { tenantId, opinionRequestId },
      order: { createdAt: 'ASC' },
    });
    const versions = opinions.map((opinion) => opinion.version);
    if (new Set(versions).size === versions.length) return;
    for (let index = 0; index < opinions.length; index += 1) {
      const nextVersion = index + 1;
      if (opinions[index].version === nextVersion) continue;
      opinions[index].version = nextVersion;
      await this.repo.save(opinions[index]);
    }
  }

  async findOne(tenantId: string, id: string): Promise<Opinion> {
    const o = await this.repo.findOne({ where: { id, tenantId } });
    if (!o) throw new NotFoundException('Opinion not found');
    return o;
  }

  async update(tenantId: string, id: string, dto: CreateOpinionDto, audit: AuditContext): Promise<Opinion> {
    const o = await this.findOne(tenantId, id);
    if (o.status !== OpinionStatus.DRAFT) {
      throw new BadRequestException('This draft is locked and cannot be edited');
    }
    const fields = (Object.keys(dto) as (keyof CreateOpinionDto)[]).filter((k) => dto[k] !== undefined);
    Object.assign(o, dto);
    const saved = await this.repo.save(o);
    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion',
      entityId: id,
      action: 'UPDATED',
      newValues: { fields },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
    if (saved.status === OpinionStatus.DRAFT) {
      await this.opinionRequests.applyWorkflowStatus(
        tenantId,
        o.opinionRequestId,
        OpinionRequestStatus.OPINION_DRAFTED,
        audit,
      );
    }
    return saved;
  }

  async submitForReview(tenantId: string, id: string, audit: AuditContext): Promise<Opinion> {
    const o = await this.findOne(tenantId, id);
    if (o.status !== OpinionStatus.DRAFT) {
      throw new BadRequestException('Only a saved draft can be submitted for review');
    }
    const alreadySubmitted = await this.repo.findOne({
      where: {
        tenantId,
        opinionRequestId: o.opinionRequestId,
        status: OpinionStatus.SUBMITTED_FOR_REVIEW,
      },
    });
    if (alreadySubmitted) {
      throw new BadRequestException('A draft is already submitted for review');
    }
    const previous = o.status;
    o.status = OpinionStatus.SUBMITTED_FOR_REVIEW;
    const saved = await this.repo.save(o);
    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion',
      entityId: id,
      action: 'SUBMITTED_FOR_REVIEW',
      oldValues: { status: previous },
      newValues: { status: saved.status },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
    await this.opinionRequests.applyWorkflowStatus(
      tenantId,
      o.opinionRequestId,
      OpinionRequestStatus.UNDER_REVIEW,
      audit,
    );
    return saved;
  }

  async approve(tenantId: string, id: string, reviewerId: string, audit: AuditContext): Promise<Opinion> {
    const o = await this.findOne(tenantId, id);
    if (o.status !== OpinionStatus.SUBMITTED_FOR_REVIEW) {
      throw new BadRequestException('Only a draft submitted for review can be approved');
    }
    const previousStatus = o.status;
    const previousReviewerId = o.reviewedById;
    o.status = OpinionStatus.APPROVED;
    o.reviewedById = reviewerId;
    const saved = await this.repo.save(o);
    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion',
      entityId: id,
      action: 'APPROVED',
      oldValues: { status: previousStatus, reviewedById: previousReviewerId ?? null },
      newValues: { status: saved.status, reviewedById: reviewerId },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
    return saved;
  }

  async issue(tenantId: string, id: string, audit: AuditContext): Promise<Opinion> {
    const o = await this.findOne(tenantId, id);
    if (o.status !== OpinionStatus.APPROVED) throw new BadRequestException('Opinion must be approved before issuing');
    const previousStatus = o.status;
    o.status = OpinionStatus.ISSUED;
    o.issuedAt = new Date();
    const saved = await this.repo.save(o);
    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion',
      entityId: id,
      action: 'ISSUED',
      oldValues: { status: previousStatus },
      newValues: { status: saved.status, issuedAt: saved.issuedAt?.toISOString() },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });

    // Trigger notifications (fire-and-forget)
    this.notifications?.onOpinionIssued(saved).catch(() => {});

    await this.opinionRequests.applyWorkflowStatus(
      tenantId,
      o.opinionRequestId,
      OpinionRequestStatus.FINAL,
      audit,
    );

    return saved;
  }

  async addComment(
    tenantId: string,
    id: string,
    userId: string,
    dto: AddReviewCommentDto,
    audit: AuditContext,
  ): Promise<Opinion> {
    const o = await this.findOne(tenantId, id);
    if (o.status !== OpinionStatus.SUBMITTED_FOR_REVIEW) {
      throw new BadRequestException('Observations can only be added while the draft is under review');
    }
    const previousStatus = o.status;
    const comments = o.reviewComments ?? [];
    comments.push({ userId, comment: dto.comment, createdAt: new Date().toISOString() });
    o.reviewComments = comments;
    o.status = OpinionStatus.CHANGES_REQUESTED;
    const saved = await this.repo.save(o);
    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion',
      entityId: id,
      action: 'REVIEW_COMMENT_ADDED',
      oldValues: { status: previousStatus },
      newValues: { status: saved.status, commentPreview: dto.comment.slice(0, 200) },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
    const stillUnderReview = await this.repo.findOne({
      where: {
        tenantId,
        opinionRequestId: o.opinionRequestId,
        status: OpinionStatus.SUBMITTED_FOR_REVIEW,
      },
    });
    await this.opinionRequests.applyWorkflowStatus(
      tenantId,
      o.opinionRequestId,
      stillUnderReview ? OpinionRequestStatus.UNDER_REVIEW : OpinionRequestStatus.OPINION_DRAFTED,
      audit,
      { allowRegress: true },
    );
    return saved;
  }
}
