
import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BankClient } from './entities/bank-client.entity';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsBoolean,
} from 'class-validator';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { AuditContext } from '../audit-logs/audit-context';

export class CreateBankClientDto {
  @IsNotEmpty() @IsString() code: string;
  @IsNotEmpty() @IsString() name: string;
  @IsOptional() @IsString() branch?: string;
  @IsOptional() @IsString() contactName?: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() contactPhone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateBankClientDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() branch?: string;
  @IsOptional() @IsString() contactName?: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() contactPhone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsBoolean() notifyBankOnCompletion?: boolean;
  @IsOptional() @IsBoolean() notifyEndCustomerOnCompletion?: boolean;
}

@Injectable()
export class BankClientsService {
  constructor(
    @InjectRepository(BankClient)
    private readonly repo: Repository<BankClient>,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async create(
    tenantId: string,
    dto: CreateBankClientDto,
    audit: AuditContext,
  ): Promise<BankClient> {
    const dup = await this.repo.findOne({
      where: { tenantId, code: dto.code },
    });

    if (dup) {
      throw new ConflictException(
        'Bank client code already exists for this tenant',
      );
    }

    const saved = await this.repo.save(
      this.repo.create({ tenantId, ...dto }),
    );

    await this.auditLogs.record({
      tenantId,
      entityType: 'bank_client',
      entityId: saved.id,
      action: 'CREATED',
      module: 'BANK_CLIENTS',
      status: 'SUCCESS',
      newValues: {
        code: saved.code,
        name: saved.name,
        branch: saved.branch,
      },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });

    return saved;
  }

  findAll(tenantId: string): Promise<BankClient[]> {
    return this.repo.find({
      where: { tenantId },
      order: { name: 'ASC' },
    });
  }

  async findOne(tenantId: string, id: string): Promise<BankClient> {
    const b = await this.repo.findOne({ where: { id, tenantId } });

    if (!b) {
      throw new NotFoundException('Bank client not found');
    }

    return b;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateBankClientDto,
    audit: AuditContext,
  ): Promise<BankClient> {
    const b = await this.findOne(tenantId, id);

    const oldValues = {
      name: b.name,
      branch: b.branch,
      contactName: b.contactName,
      contactEmail: b.contactEmail,
      contactPhone: b.contactPhone,
      address: b.address,
      defaultTemplateId: b.defaultTemplateId,
      notifyBankOnCompletion: b.notifyBankOnCompletion,
      notifyEndCustomerOnCompletion: b.notifyEndCustomerOnCompletion,
      endCustomerNotificationEmailTemplate:
        b.endCustomerNotificationEmailTemplate,
      bankNotificationEmailTemplate: b.bankNotificationEmailTemplate,
      isActive: b.isActive,
    };

    const isActiveChanged =
      dto.isActive !== undefined && dto.isActive !== oldValues.isActive;

    Object.assign(b, dto);

    const saved = await this.repo.save(b);

    const action = isActiveChanged
      ? dto.isActive
        ? 'ACTIVATED'
        : 'DEACTIVATED'
      : 'UPDATED';

    await this.auditLogs.record({
      tenantId,
      entityType: 'bank_client',
      entityId: id,
      action,
      module: 'BANK_CLIENTS',
      status: 'SUCCESS',
      oldValues,
      newValues: { ...dto },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });

    return saved;
  }

  async remove(
    tenantId: string,
    id: string,
    audit: AuditContext,
  ): Promise<void> {
    const b = await this.findOne(tenantId, id);

    await this.repo.remove(b);

    await this.auditLogs.record({
      tenantId,
      entityType: 'bank_client',
      entityId: id,
      action: 'DELETED',
      module: 'BANK_CLIENTS',
      status: 'SUCCESS',
      oldValues: {
        code: b.code,
        name: b.name,
        branch: b.branch,
      },
      userId: audit.userId,
      userEmail: audit.userEmail,
      ipAddress: audit.ipAddress,
    });
  }
}
