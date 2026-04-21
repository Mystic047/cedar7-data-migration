import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

export enum JobRunTypeDto {
  DRY_RUN = 'DRY_RUN',
  FULL = 'FULL',
  DELTA = 'DELTA',
}

export class StartJobDto {
  @ApiProperty({ enum: JobRunTypeDto, default: JobRunTypeDto.FULL })
  @IsEnum(JobRunTypeDto)
  runType!: JobRunTypeDto;
}
