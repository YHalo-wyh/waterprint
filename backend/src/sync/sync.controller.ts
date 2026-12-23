import { Body, Controller, Get, Header, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { ImportConsentDto, PriceDto, QzxySyncDto } from './sync.dto';
import { SyncService } from './sync.service';

type SignedIn = { user: { sub: string; phone: string; jti: string } };

@Controller('sync')
@UseGuards(AuthGuard)
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Get('qzxy/saved')
  @Header('Cache-Control', 'no-store')
  saved(@Req() request: SignedIn) {
    return this.syncService.saved(request.user);
  }

  @Patch('qzxy/price')
  @Header('Cache-Control', 'no-store')
  price(@Req() request: SignedIn, @Body() body: PriceDto) {
    return this.syncService.setPrice(request.user, body.price);
  }

  @Post('qzxy/code')
  @Header('Cache-Control', 'no-store')
  code(@Req() request: SignedIn, @Body() body: ImportConsentDto) {
    return this.syncService.requestSms(request.user, body);
  }

  @Post('qzxy')
  @Header('Cache-Control', 'no-store')
  qzxy(@Req() request: SignedIn, @Body() body: QzxySyncDto) {
    return this.syncService.sync(request.user, body);
  }
}
