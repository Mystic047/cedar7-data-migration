import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CryptoService } from '../../common/crypto/crypto.service';
import type { CreateProjectDto } from './dto/create-project.dto';
import type { UpdateProjectDto } from './dto/update-project.dto';

const SECRET_FIELDS = ['sourcePassword', 'targetPassword'] as const;

type ProjectRecord = { [k: string]: unknown; sourcePassword?: string | null; targetPassword?: string | null };

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
  ) {}

  private stripSecrets<T extends ProjectRecord>(project: T): Omit<T, 'sourcePassword' | 'targetPassword'> & { hasSourcePassword: boolean; hasTargetPassword: boolean } {
    const { sourcePassword, targetPassword, ...rest } = project;
    return {
      ...rest,
      hasSourcePassword: Boolean(sourcePassword),
      hasTargetPassword: Boolean(targetPassword),
    };
  }

  private encryptSecrets<T extends Partial<Record<(typeof SECRET_FIELDS)[number], string | undefined>>>(data: T): T {
    const out = { ...data };
    for (const field of SECRET_FIELDS) {
      const v = out[field];
      if (typeof v === 'string' && v.length > 0) {
        (out as Record<string, string>)[field] = this.crypto.encrypt(v);
      }
    }
    return out;
  }

  async list(status?: string) {
    const projects = await this.prisma.client.migrationProject.findMany({
      where: status ? { status: status as never } : undefined,
      orderBy: { updatedAt: 'desc' },
    });
    return projects.map((p) => this.stripSecrets(p));
  }

  async findOne(id: string) {
    const project = await this.prisma.client.migrationProject.findUnique({ where: { id } });
    if (!project) throw new NotFoundException(`Project ${id} not found`);
    return this.stripSecrets(project);
  }

  async create(dto: CreateProjectDto, createdBy: string) {
    const data = this.encryptSecrets(dto);
    const project = await this.prisma.client.migrationProject.create({
      data: {
        ...data,
        targetType: data.targetType ?? 'postgres',
        createdBy,
      },
    });
    return this.stripSecrets(project);
  }

  async update(id: string, dto: UpdateProjectDto) {
    const existing = await this.prisma.client.migrationProject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Project ${id} not found`);
    const data = this.encryptSecrets(dto);
    const project = await this.prisma.client.migrationProject.update({ where: { id }, data });
    return this.stripSecrets(project);
  }

  async remove(id: string) {
    const existing = await this.prisma.client.migrationProject.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Project ${id} not found`);
    if (existing.status !== 'DRAFT') {
      throw new BadRequestException('Only DRAFT projects can be deleted');
    }
    await this.prisma.client.migrationProject.delete({ where: { id } });
    return { deleted: true, id };
  }

  /** Internal: fetch decrypted connection config for the connection-probe layer. */
  async getConnectionConfig(id: string, side: 'source' | 'target') {
    const project = await this.prisma.client.migrationProject.findUnique({ where: { id } });
    if (!project) throw new NotFoundException(`Project ${id} not found`);
    const prefix = side === 'source' ? 'source' : 'target';
    const host = project[`${prefix}Host` as const];
    const port = project[`${prefix}Port` as const];
    const database = project[`${prefix}Database` as const];
    const username = project[`${prefix}Username` as const];
    const passwordEnc = project[`${prefix}Password` as const];
    if (!host || !port || !database || !username) {
      throw new BadRequestException(`Project ${id} has no ${side} connection configured`);
    }
    return {
      dialect: side === 'source' ? project.sourceType : project.targetType,
      host,
      port,
      database,
      username,
      password: passwordEnc ? this.crypto.decrypt(passwordEnc) : '',
    };
  }
}
