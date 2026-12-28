import { Injectable, ConflictException, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OpinionTemplate } from './entities/opinion-template.entity';
import { BankClient } from '../bank-clients/entities/bank-client.entity';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { STORAGE_DRIVER } from '../storage/storage.module';
import { StorageDriver } from '../storage/interfaces/storage-driver.interface';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';

export class CreateOpinionTemplateDto {
  @IsNotEmpty() @IsString() bankClientId: string;
  @IsNotEmpty() @IsString() name: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() loanType?: string;
  @IsOptional() @IsString() requiredDocuments?: string;
  @IsOptional() @IsString() isDefault?: string;
}

export class UpdateOpinionTemplateDto {
  @IsOptional() @IsString() bankClientId?: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() loanType?: string;
  @IsOptional() @IsString() requiredDocuments?: string;
  @IsOptional() @IsString() isDefault?: string;
  @IsOptional() @IsString() isActive?: string;
}

function parseDocNames(raw?: string): string[] | undefined {
  if (raw == null || raw === '') return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map((n) => String(n).trim()).filter(Boolean);
  } catch {
    return raw.split(',').map((n) => n.trim()).filter(Boolean);
  }
  return undefined;
}

function parseFlag(raw?: string): boolean | undefined {
  if (raw == null || raw === '') return undefined;
  return raw === 'true' || raw === '1';
}

function assertWordFile(file?: Express.Multer.File, required = false): void {
  if (!file) {
    if (required) throw new BadRequestException('Upload a Word template (.doc or .docx)');
    return;
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!['.doc', '.docx'].includes(ext)) {
    throw new BadRequestException('Template must be a Word file (.doc or .docx)');
  }
}

@Injectable()
export class OpinionTemplatesService {
  constructor(
    @InjectRepository(OpinionTemplate) private readonly repo: Repository<OpinionTemplate>,
    @InjectRepository(BankClient) private readonly bankRepo: Repository<BankClient>,
    @Inject(STORAGE_DRIVER) private readonly storage: StorageDriver,
  ) {}

  private async assertBankClient(tenantId: string, bankClientId: string): Promise<void> {
    const b = await this.bankRepo.findOne({ where: { id: bankClientId, tenantId } });
    if (!b) throw new BadRequestException('Bank client not found for this tenant');
  }

  async create(
    tenantId: string,
    dto: CreateOpinionTemplateDto,
    file?: Express.Multer.File,
  ): Promise<OpinionTemplate> {
    await this.assertBankClient(tenantId, dto.bankClientId);
    assertWordFile(file, true);
    const dup = await this.repo.findOne({
      where: { tenantId, bankClientId: dto.bankClientId, name: dto.name },
    });
    if (dup) throw new ConflictException('Template name already exists for this bank client');
    const stored = await this.storeWord(tenantId, dto.bankClientId, file!);
    return this.repo.save(
      this.repo.create({
        tenantId,
        bankClientId: dto.bankClientId,
        name: dto.name.trim(),
        description: dto.description,
        loanType: dto.loanType,
        requiredDocuments: parseDocNames(dto.requiredDocuments) ?? [],
        isDefault: parseFlag(dto.isDefault) ?? false,
        templateContent: { format: 'docx', originalFilename: file!.originalname },
        templateFileName: file!.originalname,
        templateStoragePath: stored.storagePath,
      }),
    );
  }

  findByBankClient(tenantId: string, bankClientId: string): Promise<OpinionTemplate[]> {
    return this.repo.find({
      where: { tenantId, bankClientId, isActive: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(tenantId: string, id: string): Promise<OpinionTemplate> {
    const t = await this.repo.findOne({ where: { id, tenantId } });
    if (!t) throw new NotFoundException('Opinion template not found');
    return t;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateOpinionTemplateDto,
    file?: Express.Multer.File,
  ): Promise<OpinionTemplate> {
    const t = await this.findOne(tenantId, id);
    assertWordFile(file, false);
    if (dto.name && dto.name !== t.name) {
      const dup = await this.repo.findOne({
        where: { tenantId, bankClientId: t.bankClientId, name: dto.name },
      });
      if (dup && dup.id !== id) throw new ConflictException('Template name already exists for this bank client');
    }
    if (dto.name) t.name = dto.name.trim();
    if (dto.description !== undefined) t.description = dto.description;
    if (dto.loanType !== undefined) t.loanType = dto.loanType;
    const docs = parseDocNames(dto.requiredDocuments);
    if (docs) t.requiredDocuments = docs;
    const isDefault = parseFlag(dto.isDefault);
    if (isDefault !== undefined) t.isDefault = isDefault;
    const isActive = parseFlag(dto.isActive);
    if (isActive !== undefined) t.isActive = isActive;
    if (file) {
      if (t.templateStoragePath) await this.storage.delete(t.templateStoragePath).catch(() => {});
      const stored = await this.storeWord(tenantId, t.bankClientId, file);
      t.templateFileName = file.originalname;
      t.templateStoragePath = stored.storagePath;
      t.templateContent = { format: 'docx', originalFilename: file.originalname };
    }
    return this.repo.save(t);
  }

  private async storeWord(tenantId: string, bankClientId: string, file: Express.Multer.File) {
    const ext = path.extname(file.originalname) || '.docx';
    return this.storage.upload(
      tenantId,
      `templates-${bankClientId}`,
      `${uuidv4()}${ext}`,
      file.buffer,
      file.mimetype,
    );
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const t = await this.findOne(tenantId, id);
    await this.repo.remove(t);
  }
}
