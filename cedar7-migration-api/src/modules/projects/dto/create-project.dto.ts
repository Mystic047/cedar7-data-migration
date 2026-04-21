import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';
import { DB_DIALECTS, type DbDialect } from '../../../common/types/connection';

export class CreateProjectDto {
  @ApiProperty({ example: 'Cedar7 → Zentrix Cloud Migration' })
  @IsString()
  @Length(1, 200)
  name!: string;

  @ApiProperty({ enum: DB_DIALECTS })
  @IsEnum(DB_DIALECTS)
  sourceType!: DbDialect;

  @ApiPropertyOptional({ default: 'postgres' })
  @IsOptional()
  @IsString()
  targetType?: string = 'postgres';

  // Source connection (optional at create time)
  @ApiPropertyOptional() @IsOptional() @IsString() sourceHost?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(65535) sourcePort?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() sourceDatabase?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() sourceUsername?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() sourcePassword?: string;

  // Target connection (optional at create time)
  @ApiPropertyOptional() @IsOptional() @IsString() targetHost?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(65535) targetPort?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() targetDatabase?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() targetUsername?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() targetPassword?: string;
}
