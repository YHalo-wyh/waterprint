import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  Put,
  Req,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { IsBase64, MaxLength } from 'class-validator';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard } from './auth.guard';

class AvatarDto {
  @IsBase64()
  @MaxLength(940000)
  image!: string;
}

@Controller('auth/avatar')
export class AvatarController {
  constructor(private readonly db: PrismaService) {}

  @Get(':key')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'public, max-age=300')
  async get(@Param('key') avatarKey: string) {
    const user = await this.db.user.findUnique({ where: { avatarKey }, select: { avatar: true } });
    if (!user?.avatar) throw new NotFoundException('头像不存在');
    return new StreamableFile(Buffer.from(user.avatar), { type: 'image/webp' });
  }

  @UseGuards(AuthGuard)
  @Put()
  async upload(@Body() body: AvatarDto, @Req() request: any) {
    let avatar: Uint8Array<ArrayBuffer>;
    try {
      const bytes = Buffer.from(body.image, 'base64');
      const type = bytes.subarray(0, 4).toString('hex');
      if (
        !type.startsWith('ffd8ff') &&
        type !== '89504e47' &&
        !(type === '52494646' && bytes.toString('ascii', 8, 12) === 'WEBP')
      )
        throw new Error();
      const input = sharp(bytes, { limitInputPixels: 4096 * 4096 });
      const meta = await input.metadata();
      if (!['jpeg', 'webp', 'png'].includes(meta.format ?? '') || (meta.pages ?? 1) !== 1) throw new Error();
      avatar = new Uint8Array(
        await input.rotate().resize(192, 192, { fit: 'cover' }).webp({ quality: 85 }).toBuffer(),
      );
    } catch {
      throw new BadRequestException('请选择清晰的 JPG、PNG 或 WebP 静态图片。');
    }
    return this.db.user.update({
      where: { id: request.user.sub },
      data: { avatarKey: randomUUID(), avatar },
      select: { avatarKey: true },
    });
  }

  @UseGuards(AuthGuard)
  @Delete()
  remove(@Req() request: any) {
    return this.db.user.update({
      where: { id: request.user.sub },
      data: { avatarKey: null, avatar: null },
      select: { avatarKey: true },
    });
  }
}
