import { Equals, ValidateIf, IsNumber, Min, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { REPORT_YEAR } from '../report-year';

export class ImportConsentDto {
  @Equals(REPORT_YEAR, { message: '仅支持 2026 年的用水报告。' })
  year!: number;

  @Equals(true, { message: '请先阅读并同意《数据授权与隐私保护协议》。' })
  consent!: boolean;
}

export class PriceDto {
  @ValidateIf((_object, value) => value !== null)
  @IsNumber({ allowInfinity: false, allowNaN: false }, { message: '请填写有效的每升水价。' })
  @Min(0.000001, { message: '水价不能低于 0.000001 元/升。' })
  price!: number | null;
}

export class QzxySyncDto extends ImportConsentDto {
  @IsOptional()
  @IsNumber()
  @Min(0.000001, { message: '请填写有效的每升水价。' })
  price?: number;

  @IsOptional()
  @Equals(true)
  useLogin?: boolean;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: '请输入六位趣智校园短信验证码。' })
  smsCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  @Matches(/\S/, { message: '请输入趣智校园密码。' })
  password?: string;
}
