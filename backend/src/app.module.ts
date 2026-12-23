import { Controller, Get, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { CommunityModule } from './community/community.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportsModule } from './reports/reports.module';
import { SyncModule } from './sync/sync.module';

@Controller('health')
class HealthController {
  @Get()
  get() { return { ok: true, service: 'waterprint-nest-fastify', database: 'postgresql' }; }
}

@Module({ imports: [PrismaModule, AuthModule, ReportsModule, CommunityModule, SyncModule], controllers: [HealthController] })
export class AppModule {}
