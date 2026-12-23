import { SyncModule } from '../sync/sync.module';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

@Module({ imports: [AuthModule, SyncModule], controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
