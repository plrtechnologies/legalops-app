
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from './entities/user.entity';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsBoolean,
} from 'class-validator';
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
  @IsOptional() @IsBoolean() isActive?: boolean;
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
      module: 'USERS',
      status: 'SUCCESS',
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

    const roleChanged =
      dto.role !== undefined && dto.role !== oldValues.role;

    const activeChanged =
      dto.isActive !== undefined && dto.isActive !== oldValues.isActive;

    Object.assign(user, dto);

    const updatedUser = await this.repo.save(user);

    const newValues = { ...dto };

    if (roleChanged) {
      await this.auditLogs.record({
        tenantId,
        entityType: 'user',
        entityId: updatedUser.id,
        action: 'ROLE_CHANGED',
        module: 'USERS',
        status: 'SUCCESS',
        oldValues,
        newValues,
        ...audit,
      });
    }

    if (activeChanged) {
      await this.auditLogs.record({
        tenantId,
        entityType: 'user',
        entityId: updatedUser.id,
        action: dto.isActive ? 'ACTIVATED' : 'DEACTIVATED',
        module: 'USERS',
        status: 'SUCCESS',
        oldValues,
        newValues,
        ...audit,
      });
    }

    if (!roleChanged && !activeChanged) {
      await this.auditLogs.record({
        tenantId,
        entityType: 'user',
        entityId: updatedUser.id,
        action: 'UPDATED',
        module: 'USERS',
        status: 'SUCCESS',
        oldValues,
        newValues,
        ...audit,
      });
    }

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
      module: 'USERS',
      status: 'SUCCESS',
      oldValues,
      newValues: {
        isActive: false,
      },
      ...audit,
    });

    return updatedUser;
  }
}
