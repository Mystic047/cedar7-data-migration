import { Module } from '@nestjs/common';
import { SignoffController } from './signoff.controller';
import { SignoffService } from './signoff.service';

@Module({
  controllers: [SignoffController],
  providers: [SignoffService],
  exports: [SignoffService],
})
export class SignoffModule {}
