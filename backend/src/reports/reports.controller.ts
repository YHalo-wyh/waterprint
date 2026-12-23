import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CreateReportDto } from './reports.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @UseGuards(AuthGuard)
  @Post()
  create(@Req() request: any, @Body() body: CreateReportDto) {
    return this.reports.create(request.user, body);
  }

  @UseGuards(AuthGuard)
  @Post('links')
  link(@Req() request: any, @Body() body: CreateReportDto) {
    return this.reports.create(request.user, body, true);
  }

  @UseGuards(AuthGuard)
  @Post('links/revoke')
  revokeLinks(@Req() request: any) {
    return this.reports.revokeLinks(request.user.sub);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.reports.get(id);
  }

  @UseGuards(AuthGuard)
  @Post(':id/withdraw')
  withdraw(@Param('id') id: string, @Req() request: any) {
    return this.reports.withdraw(id, request.user.sub);
  }

  @UseGuards(AuthGuard)
  @Post(':id/publish')
  publish(@Param('id') id: string, @Req() request: any) {
    return this.reports.publish(id, request.user.sub);
  }
}
