import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, QueryFailedError, Repository } from 'typeorm';
import {
  OpinionRequest,
  OpinionRequestStatus,
  OpinionRequestPriority,
} from './entities/opinion-request.entity';
import { EndCustomer } from '../end-customers/entities/end-customer.entity';
import { BankClient } from '../bank-clients/entities/bank-client.entity';
import { OpinionTemplate } from '../opinion-templates/entities/opinion-template.entity';
import { User, UserRole } from '../users/entities/user.entity';
import { IsNotEmpty, IsOptional, IsString, IsDateString, IsEnum, IsObject } from 'class-validator';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { AuditContext } from '../audit-logs/audit-context';

export class CreateOpinionRequestDto {
  @IsNotEmpty() @IsString() bankClientId: string;
  @IsNotEmpty() @IsString() endCustomerId: string;
  @IsNotEmpty() @IsString() loanType: string;
  @IsOptional() @IsString() loanAmount?: string;
  @IsOptional() @IsString() propertyLocation?: string;
  @IsOptional() @IsString() branchCode?: string;
  @IsNotEmpty() @IsString() templateId: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsEnum(OpinionRequestPriority, { message: 'Invalid priority' }) priority?: OpinionRequestPriority;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
}

const STATUS_RANK: Record<OpinionRequestStatus, number> = {
  [OpinionRequestStatus.DRAFT]: 0,
  [OpinionRequestStatus.DOCUMENTS_PENDING]: 1,
  [OpinionRequestStatus.OPINION_DRAFTED]: 2,
  [OpinionRequestStatus.UNDER_REVIEW]: 3,
  [OpinionRequestStatus.FINAL]: 4,
  [OpinionRequestStatus.REJECTED]: 4,
};

@Injectable()
export class OpinionRequestsService {
  constructor(
    @InjectRepository(OpinionRequest) private readonly repo: Repository<OpinionRequest>,
    @InjectRepository(EndCustomer) private readonly endRepo: Repository<EndCustomer>,
    @InjectRepository(BankClient) private readonly bankRepo: Repository<BankClient>,
    @InjectRepository(OpinionTemplate) private readonly templateRepo: Repository<OpinionTemplate>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async create(
    tenantId: string,
    createdById: string,
    dto: CreateOpinionRequestDto,
    audit: AuditContext,
  ): Promise<OpinionRequest> {
    const bank = await this.bankRepo.findOne({ where: { id: dto.bankClientId, tenantId } });
    if (!bank) throw new BadRequestException('Bank client not found');

    const end = await this.endRepo.findOne({ where: { id: dto.endCustomerId, tenantId } });
    if (!end) throw new BadRequestException('End customer not found');
    if (end.bankClientId !== dto.bankClientId) {
      throw new BadRequestException('End customer does not belong to the selected bank client');
    }

    const tpl = await this.templateRepo.findOne({
      where: { id: dto.templateId, tenantId, bankClientId: dto.bankClientId },
    });
    if (!tpl) throw new BadRequestException('Template not found for this bank client');

    for (let attempt = 0; attempt < 5; attempt++) {
      const referenceNumber = await this.nextReferenceNumber(tenantId);
      try {
        const saved = await this.repo.save(
          this.repo.create({
            tenantId,
            createdById,
            ...dto,
            referenceNumber,
            dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
            status: OpinionRequestStatus.DRAFT,
          }),
        );

        await this.auditLogs.record({
          tenantId,
          entityType: 'opinion_request',
          entityId: saved.id,
          action: 'CREATED',
          newValues: {
            referenceNumber,
            status: saved.status,
            bankClientId: dto.bankClientId,
            endCustomerId: dto.endCustomerId,
            loanType: dto.loanType,
          },
          userId: audit.userId,
          userEmail: audit.userEmail,
          ipAddress: audit.ipAddress,
        });

        return saved;
      } catch (error) {
        if (!this.isReferenceConflict(error) || attempt === 4) throw error;
      }
    }

    throw new BadRequestException('Could not assign a reference number');
  }

  private async nextReferenceNumber(tenantId: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `OP-${year}-`;
    const rows = await this.repo.find({
      where: { tenantId, referenceNumber: Like(`${prefix}%`) },
      select: { id: true, referenceNumber: true },
    });
    let max = 0;
    const pattern = new RegExp(`^OP-${year}-(\\d+)$`);
    for (const row of rows) {
      const match = pattern.exec(row.referenceNumber);
      if (!match) continue;
      const value = Number(match[1]);
      if (value > max) max = value;
    }
    return `${prefix}${String(max + 1).padStart(4, '0')}`;
  }

  private isReferenceConflict(error: unknown): boolean {
    return (
      error instanceof QueryFailedError &&
      (error as QueryFailedError & { driverError?: { code?: string } }).driverError?.code === '23505'
    );
  }

  async findAll(tenantId: string): Promise<OpinionRequest[]> {
    await this.repo.query(
      `UPDATE opinion_requests r
       SET status = 'DRAFT'
       WHERE r."tenantId" = $1
         AND r.status = 'DOCUMENTS_PENDING'
         AND NOT EXISTS (SELECT 1 FROM documents d WHERE d."opinionRequestId" = r.id)`,
      [tenantId],
    );
    await this.repo.query(
      `UPDATE opinion_requests r
       SET status = 'UNDER_REVIEW'
       WHERE r."tenantId" = $1
         AND r.status NOT IN ('UNDER_REVIEW', 'FINAL', 'REJECTED')
         AND EXISTS (
           SELECT 1 FROM opinions o
           WHERE o."opinionRequestId" = r.id
             AND o.status = 'SUBMITTED_FOR_REVIEW'
         )`,
      [tenantId],
    );
    return this.repo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      relations: ['bankClient', 'endCustomer', 'assignedLawyer', 'createdBy'],
    });
  }

  async findOne(tenantId: string, id: string): Promise<OpinionRequest> {
    const r = await this.repo.findOne({
      where: { id, tenantId },
      relations: ['bankClient', 'endCustomer', 'template', 'documents', 'opinions', 'assignedLawyer', 'createdBy'],
    });
    if (!r) throw new NotFoundException('Opinion request not found');
    await this.healStatusFromOpinions(tenantId, id, r);
    return r;
  }

  async healStatusFromOpinions(
    tenantId: string,
    id: string,
    request?: OpinionRequest,
  ): Promise<void> {
    const r = request ?? (await this.repo.findOne({ where: { id, tenantId }, relations: ['opinions'] }));
    if (!r || r.status === OpinionRequestStatus.FINAL || r.status === OpinionRequestStatus.REJECTED) return;
    const opinions = r.opinions ?? [];
    if (opinions.some((opinion) => opinion.status === 'ISSUED')) {
      r.status = OpinionRequestStatus.FINAL;
      await this.repo.save(r);
      return;
    }
    if (
      opinions.some((opinion) => opinion.status === 'SUBMITTED_FOR_REVIEW') &&
      r.status !== OpinionRequestStatus.UNDER_REVIEW
    ) {
      r.status = OpinionRequestStatus.UNDER_REVIEW;
      await this.repo.save(r);
    }
  }

  async updateStatus(
    tenantId: string,
    id: string,
    status: OpinionRequestStatus,
    audit: AuditContext,
  ): Promise<OpinionRequest> {
    const r = await this.findOne(tenantId, id);
    const previous = r.status;
    r.status = status;
    const saved = await this.repo.save(r);

    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion_request',
      entityId: id,
      action: 'STATUS_CHANGED',
      oldValues: { status: previous },
      newValues: { status },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });

    return saved;
  }

  /** Moves the request along the workflow. Does not overwrite FINAL. Later steps win unless allowRegress. */
  async applyWorkflowStatus(
    tenantId: string,
    id: string,
    next: OpinionRequestStatus,
    audit?: AuditContext,
    options?: { allowRegress?: boolean },
  ): Promise<void> {
    const r = await this.repo.findOne({ where: { id, tenantId } });
    if (!r) return;
    if (r.status === next) return;
    if (r.status === OpinionRequestStatus.FINAL) return;
    if (r.status === OpinionRequestStatus.REJECTED && !options?.allowRegress) return;
    if (!options?.allowRegress && STATUS_RANK[next] < STATUS_RANK[r.status]) return;

    const previous = r.status;
    r.status = next;
    await this.repo.save(r);

    if (!audit) return;
    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion_request',
      entityId: id,
      action: 'STATUS_CHANGED',
      oldValues: { status: previous },
      newValues: { status: next },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
  }

  async assign(tenantId: string, id: string, lawyerId: string, audit: AuditContext): Promise<OpinionRequest> {
    const r = await this.findOne(tenantId, id);
    const assignee = await this.userRepo.findOne({ where: { id: lawyerId, tenantId, isActive: true } });
    if (!assignee) {
      throw new BadRequestException('Assigned lawyer not found for this tenant');
    }

    const allowedAssigneeRoles = [UserRole.SENIOR_ADVOCATE, UserRole.PANEL_ADVOCATE];
    if (!allowedAssigneeRoles.includes(assignee.role)) {
      throw new BadRequestException('Assigned user must be a senior advocate or panel advocate');
    }

    const previous = r.assignedLawyerId;
    r.assignedLawyerId = lawyerId;
    const saved = await this.repo.save(r);

    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion_request',
      entityId: id,
      action: 'ASSIGNED',
      oldValues: { assignedLawyerId: previous ?? null },
      newValues: { assignedLawyerId: lawyerId },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });

    return saved;
  }

  async remove(tenantId: string, id: string, audit: AuditContext): Promise<void> {
    const r = await this.findOne(tenantId, id);
    await this.auditLogs.record({
      tenantId,
      entityType: 'opinion_request',
      entityId: id,
      action: 'DELETED',
      oldValues: { referenceNumber: r.referenceNumber, status: r.status },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
    await this.repo.remove(r);
  }
}
