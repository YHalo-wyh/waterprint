import { Equals, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { REPORT_YEAR } from '../report-year';

export class CreateReportDto {
  @Equals(REPORT_YEAR, { message: '仅支持 2026 年的用水报告。' })
  year!: number;

  @IsOptional()
  @IsNumber()
  @Min(2)
  @Max(20)
  flow?: number;
}
