import { Module } from '@nestjs/common';
import { CutoverController } from './cutover.controller';
import { CutoverService } from './cutover.service';

@Module({
  controllers: [CutoverController],
  providers: [CutoverService],
  exports: [CutoverService],
})
export class CutoverModule {}
