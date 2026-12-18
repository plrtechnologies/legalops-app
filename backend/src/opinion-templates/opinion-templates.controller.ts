import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User, UserRole } from '../users/entities/user.entity';
import {
  OpinionTemplatesService,
  CreateOpinionTemplateDto,
  UpdateOpinionTemplateDto,
} from './opinion-templates.service';

@ApiTags('Opinion templates')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('opinion-templates')
export class OpinionTemplatesController {
  constructor(private readonly service: OpinionTemplatesService) {}

  @Post()
  @ApiConsumes('multipart/form-data')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FIRM_ADMIN, UserRole.SENIOR_ADVOCATE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }))
  create(
    @CurrentUser() user: User,
    @Body() dto: CreateOpinionTemplateDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.service.create(user.tenantId, dto, file);
  }

  @Get()
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.FIRM_ADMIN,
    UserRole.SENIOR_ADVOCATE,
    UserRole.PANEL_ADVOCATE,
    UserRole.PARALEGAL,
  )
  findAll(@CurrentUser() user: User, @Query('bankClientId') bankClientId?: string) {
    if (!bankClientId) return [];
    return this.service.findByBankClient(user.tenantId, bankClientId);
  }

  @Get(':id')
  @Roles(
    UserRole.SUPER_ADMIN,
    UserRole.FIRM_ADMIN,
    UserRole.SENIOR_ADVOCATE,
    UserRole.PANEL_ADVOCATE,
    UserRole.PARALEGAL,
  )
  findOne(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.findOne(user.tenantId, id);
  }

  @Patch(':id')
  @ApiConsumes('multipart/form-data')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FIRM_ADMIN, UserRole.SENIOR_ADVOCATE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }))
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateOpinionTemplateDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.service.update(user.tenantId, id, dto, file);
  }

  @Delete(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FIRM_ADMIN)
  remove(@CurrentUser() user: User, @Param('id') id: string) {
    return this.service.remove(user.tenantId, id);
  }
}
