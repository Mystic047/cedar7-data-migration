import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateEntityDto {
  @ApiProperty({ example: 'WorkOrder' })
  @IsString()
  entityName!: string;

  @ApiProperty({ example: 'dbo.tbl_work_order' })
  @IsString()
  sourceObject!: string;

  @ApiProperty({ example: 'public.work_orders' })
  @IsString()
  targetObject!: string;

  @ApiProperty({ required: false, minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sequenceNo?: number;

  @ApiProperty({ required: false, default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
