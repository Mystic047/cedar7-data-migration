import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class SignProjectDto {
  @ApiProperty({ description: 'Name or email of the approver' })
  @IsString()
  approver!: string;

  @ApiProperty({ enum: ['APPROVED', 'REJECTED', 'CONDITIONAL'] })
  @IsString()
  @IsIn(['APPROVED', 'REJECTED', 'CONDITIONAL'])
  decision!: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  comments?: string;
}
