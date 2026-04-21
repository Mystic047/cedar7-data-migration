import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class RunDryRunDto {
  @ApiProperty({ required: false, minimum: 1, maximum: 50, default: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  sampleSize?: number;

  @ApiProperty({ required: false, description: 'Limit the dry run to a single entity' })
  @IsOptional()
  @IsString()
  entityId?: string;
}
