import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateMappingDto {
  @ApiProperty({ example: 'WO_ID' })
  @IsString()
  sourceField!: string;

  @ApiProperty({ example: 'id' })
  @IsString()
  targetField!: string;

  @ApiProperty({ required: false, example: 'identity' })
  @IsOptional()
  @IsString()
  transformRule?: string;

  @ApiProperty({ required: false, type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  transformArgs?: Record<string, unknown>;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  requiredFlag?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  defaultValue?: string;
}
