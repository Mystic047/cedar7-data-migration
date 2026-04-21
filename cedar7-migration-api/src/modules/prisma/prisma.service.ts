import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '../../generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private _client: PrismaClient;

  constructor(private readonly configService: ConfigService) {
    const connectionString = this.configService.get<string>('DATABASE_URL');
    const adapter = new PrismaPg({ connectionString });
    this._client = new PrismaClient({ adapter });
  }

  get client(): PrismaClient {
    return this._client;
  }

  async onModuleInit(): Promise<void> {
    // PrismaPg adapter connects on first query — no explicit $connect needed
  }

  async onModuleDestroy(): Promise<void> {
    await this._client.$disconnect();
  }
}
