
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from './entities/user.entity';
import { IsEmail, IsEnum, IsOptional, IsString } from 'class-validator';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { AuditContext } from '../audit-logs/audit-context';

export class CreateUserDto {
  @IsString() keycloakId: string;
  @IsEmail() email: string;
  @IsString() firstName: string;
  @IsString() lastName: string;
  @IsEnum(UserRole) role: UserRole;
}

export class UpdateUserDto {
  @IsOptional() @IsString() firstName?: string;
  @IsOptional() @IsString() lastName?: string;
  @IsOptional() @IsEnum(UserRole) role?: UserRole;
  @IsOptional() isActive?: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly repo: Repository<User>,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async findAll(tenantId: string): Promise<User[]> {
    return this.repo.find({
      where: { tenantId },
      order: { firstName: 'ASC', lastName: 'ASC' },
    });
  }

  async findOne(tenantId: string, id: string): Promise<User> {
    const user = await this.repo.findOne({
      where: { id, tenantId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async create(
    tenantId: string,
    dto: CreateUserDto,
    audit: AuditContext,
  ): Promise<User> {
    const existing = await this.repo.findOne({
      where: { tenantId, email: dto.email },
    });

    if (existing) {
      throw new ConflictException(
        'User with this email already exists',
      );
    }

    const user = await this.repo.save(
      this.repo.create({ tenantId, ...dto }),
    );

    await this.auditLogs.record({
      tenantId,
      entityType: 'user',
      entityId: user.id,
      action: 'CREATED',
      newValues: {
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
      ...audit,
    });

    return user;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateUserDto,
    audit: AuditContext,
  ): Promise<User> {
    const user = await this.findOne(tenantId, id);

    const oldValues = {
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      isActive: user.isActive,
    };

    Object.assign(user, dto);

    const updatedUser = await this.repo.save(user);

    await this.auditLogs.record({
      tenantId,
      entityType: 'user',
      entityId: updatedUser.id,
      action: 'UPDATED',
      oldValues,
      newValues: { ...dto },
      ...audit,
    });

    return updatedUser;
  }

  async deactivate(
    tenantId: string,
    id: string,
    audit: AuditContext,
  ): Promise<User> {
    const user = await this.findOne(tenantId, id);

    const oldValues = {
      isActive: user.isActive,
    };

    user.isActive = false;

    const updatedUser = await this.repo.save(user);

    await this.auditLogs.record({
      tenantId,
      entityType: 'user',
      entityId: updatedUser.id,
      action: 'DEACTIVATED',
      oldValues,
      newValues: {
        isActive: false,
      },
      ...audit,
    });

    return updatedUser;
  }
}
