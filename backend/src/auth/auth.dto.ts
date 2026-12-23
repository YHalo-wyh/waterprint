import { Equals, IsOptional, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class RequestCodeDto {
  @Equals(true, { message: '请先阅读并同意《数据授权与隐私保护协议》。' })
  consent!: boolean;

  @Matches(/^1[3-9]\d{9}$/, { message: '请输入 11 位手机号。' })
  phone!: string;

  @Equals('qzxy', { message: '请使用趣智校园登录。' })
  provider!: string;
}

export class VerifyCodeDto extends RequestCodeDto {
  @Matches(/^\d{6}$/, { message: '请输入 6 位短信验证码。' })
  code!: string;
}

export class PasswordLoginDto extends RequestCodeDto {
  @IsString()
  @Matches(/\S/, { message: '请输入趣智校园密码。' })
  @MaxLength(128)
  password!: string;
}

export class UpdateProfileDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(24)
  nickname!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60, { message: '签名最多 60 字。' })
  signature?: string;
}
