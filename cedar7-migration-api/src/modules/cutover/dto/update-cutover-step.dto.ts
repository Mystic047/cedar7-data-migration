import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class UpdateCutoverStepDto {
  @ApiProperty({ required: false, enum: ['PENDING', 'IN_PROGRESS', 'DONE', 'BLOCKED'] })
  @IsOptional()
  @IsString()
  @IsIn(['PENDING', 'IN_PROGRESS', 'DONE', 'BLOCKED'])
  status?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  assignee?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  completedBy?: string;
}

export class CommitCutoverDto {
  @ApiProperty()
  @IsString()
  approvedBy!: string;
}
