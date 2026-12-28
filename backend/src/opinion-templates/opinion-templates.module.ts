import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OpinionTemplate } from './entities/opinion-template.entity';
import { BankClient } from '../bank-clients/entities/bank-client.entity';
import { OpinionTemplatesService } from './opinion-templates.service';
import { OpinionTemplatesController } from './opinion-templates.controller';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [TypeOrmModule.forFeature([OpinionTemplate, BankClient]), StorageModule],
  providers: [OpinionTemplatesService],
  controllers: [OpinionTemplatesController],
  exports: [OpinionTemplatesService],
})
export class OpinionTemplatesModule {}
