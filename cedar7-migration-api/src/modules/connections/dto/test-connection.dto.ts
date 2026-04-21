import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsString, Length, Max, Min } from 'class-validator';
import { DB_DIALECTS, type DbDialect } from '../../../common/types/connection';

export class TestConnectionDto {
  @ApiProperty({ enum: DB_DIALECTS })
  @IsEnum(DB_DIALECTS)
  dialect!: DbDialect;

  @ApiProperty() @IsString() @Length(1, 255) host!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(65535) port!: number;
  @ApiProperty() @IsString() @Length(1, 128) database!: string;
  @ApiProperty() @IsString() @Length(1, 128) username!: string;
  @ApiProperty() @IsString() password!: string;
}
