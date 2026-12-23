import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CommunityService, NewMessage } from './community.service';

@Controller('community')
@UseGuards(AuthGuard)
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Header('Cache-Control', 'private, no-store')
  @Get()
  feed(
    @Req() request: any,
    @Query('limit') limit?: string,
    @Query('sort') sort?: string,
    @Query('mine') mine?: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.community.feed(
      Number(limit || 12),
      request.user.sub,
      sort === 'popular',
      mine === '1',
      cursor,
    );
  }

  @Header('Cache-Control', 'private, no-store')
  @Get('rankings')
  rankings(@Req() request: any) {
    return this.community.rankings(request.user.sub);
  }

  @Sse('events')
  events(@Req() request: any) {
    return this.community.events(request.user.sub);
  }

  @Header('Cache-Control', 'private, no-store')
  @Get('messages')
  messages(
    @Req() request: any,
    @Query('reportId') reportId?: string,
    @Query('scope') scope?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.community.messages(request.user.sub, reportId, scope, Number(limit || 20), cursor);
  }

  @Post('messages')
  send(@Req() request: any, @Body() body: NewMessage) {
    return this.community.send(request.user.sub, body);
  }

  @Delete('messages/:id')
  remove(@Param('id') id: string, @Req() request: any) {
    return this.community.remove(id, request.user.sub);
  }

  @Post('messages/:id/flag')
  flag(@Param('id') id: string, @Req() request: any) {
    return this.community.flag(id, request.user.sub);
  }

  @Delete('messages/:id/flag')
  clearFlags(@Param('id') id: string, @Req() request: any) {
    return this.community.clearFlags(id, request.user.sub);
  }

  @Post('messages/:id/like')
  messageLike(@Param('id') id: string, @Req() request: any) {
    return this.community.messageLike(id, request.user.sub, true);
  }

  @Delete('messages/:id/like')
  messageUnlike(@Param('id') id: string, @Req() request: any) {
    return this.community.messageLike(id, request.user.sub, false);
  }

  @Post(':id/like')
  like(@Param('id') id: string, @Req() request: any) {
    return this.community.like(id, request.user.sub, true);
  }

  @Delete(':id/like')
  unlike(@Param('id') id: string, @Req() request: any) {
    return this.community.like(id, request.user.sub, false);
  }
}
