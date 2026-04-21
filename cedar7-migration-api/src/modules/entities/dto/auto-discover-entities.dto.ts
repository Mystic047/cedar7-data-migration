import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class AutoDiscoverEntitiesDto {
  @ApiProperty({
    required: false,
    default: 0.7,
    description: 'Minimum name-similarity score (0..1) to match a source table to a target table',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  matchThreshold?: number;

  @ApiProperty({
    required: false,
    default: false,
    description: 'If true, remove existing entities for the project before creating new ones',
  })
  @IsOptional()
  @IsBoolean()
  overwrite?: boolean;

  @ApiProperty({
    required: false,
    default: true,
    description: 'If true, skip source tables whose name begins with a system prefix (e.g. sys_, pg_, MSys)',
  })
  @IsOptional()
  @IsBoolean()
  skipSystemTables?: boolean;
}
