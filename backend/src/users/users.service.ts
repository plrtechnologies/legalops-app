import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { User, UserRole } from './entities/user.entity';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString } from 'class-validator';
import { KeycloakAdminService } from '../auth/keycloak-admin.service';

export class CreateUserDto {
  @IsString() keycloakId: string;
  @IsEmail() email: string;
  @IsString() firstName: string;
  @IsString() lastName: string;
  @IsEnum(UserRole) role: UserRole;
  @IsOptional() @IsBoolean() isActive?: boolean;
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
    @InjectRepository(User) private readonly repo: Repository<User>,
    private readonly keycloakAdmin: KeycloakAdminService,
  ) {}

  async findAll(tenantId: string): Promise<User[]> {
    return this.repo.find({
      where: { tenantId },
      order: { firstName: 'ASC', lastName: 'ASC' },
    });
  }

  async findOne(tenantId: string, id: string): Promise<User> {
    const user = await this.repo.findOne({ where: { id, tenantId } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async create(tenantId: string, dto: CreateUserDto): Promise<User> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.repo.findOne({ where: { tenantId, email: ILike(email) } });
    if (existing) throw new ConflictException('User with this email already exists');

    await this.keycloakAdmin.syncUserRole(dto.keycloakId, dto.role);
    return this.repo.save(this.repo.create({ tenantId, ...dto, email }));
  }

  async update(tenantId: string, id: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.findOne(tenantId, id);
    if (dto.role && dto.role !== user.role) {
      await this.keycloakAdmin.syncUserRole(user.keycloakId, dto.role);
    }
    Object.assign(user, dto);
    return this.repo.save(user);
  }

  async deactivate(tenantId: string, id: string): Promise<User> {
    const user = await this.findOne(tenantId, id);
    user.isActive = false;
    return this.repo.save(user);
  }

  async resetPassword(tenantId: string, id: string): Promise<void> {
    const user = await this.findOne(tenantId, id);
    await this.keycloakAdmin.sendPasswordResetEmail(user.keycloakId);
  }
}
