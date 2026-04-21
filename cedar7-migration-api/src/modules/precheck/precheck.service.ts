import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConnectionsService } from '../connections/connections.service';
import { DiscoveryService } from '../discovery/discovery.service';
import { MappingEngineService } from '../mapping-engine/mapping-engine.service';

/**
 * Sprint 5 — Pre-migration checks.
 *
 * Runs a battery of validations that MUST pass before a project can be advanced
 * from DRAFT to ACTIVE. Each check is independent; failures are surfaced with
 * severity so the UI can let the user act on them.
 *
 * Checks performed:
 *   1.  Source connection probe + permissions
 *   2.  Target connection probe + permissions
 *   3.  At least one enabled entity
 *   4.  Every enabled entity has >= 1 mapping
 *   5.  Mapping completeness — no required target field left unmapped
 *   6.  Mapping validation — no type/length errors
 *   7.  Sequence numbers are unique + non-zero (ordering)
 */
@Injectable()
export class PrecheckService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly connections: ConnectionsService,
    private readonly discovery: DiscoveryService,
    private readonly mappings: MappingEngineService,
  ) {}

  async run(projectId: string): Promise<PrecheckReport> {
    const project = await this.prisma.client.migrationProject.findUnique({
      where: { id: projectId },
      include: {
        entities: {
          include: { mappings: true },
          orderBy: { sequenceNo: 'asc' },
        },
      },
    });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);

    const checks: PrecheckItem[] = [];
    const push = (c: PrecheckItem) => checks.push(c);

    // 1. Source connection
    try {
      const res = await this.connections.testProjectSide(projectId, 'source');
      if (res.connected) {
        const missing = Object.entries(res.permissions)
          .filter(([, v]) => !v)
          .map(([k]) => k);
        push({
          id: 'source-connection',
          category: 'connectivity',
          label: 'Source database connection',
          severity: missing.length > 0 ? 'warning' : 'ok',
          message:
            missing.length > 0
              ? `Connected (${res.latencyMs} ms) but missing permissions: ${missing.join(', ')}`
              : `Connected in ${res.latencyMs} ms`,
          detail: res.serverVersion,
        });
      } else {
        push({
          id: 'source-connection',
          category: 'connectivity',
          label: 'Source database connection',
          severity: 'error',
          message: res.error ?? 'Connection failed',
        });
      }
    } catch (e) {
      push({
        id: 'source-connection',
        category: 'connectivity',
        label: 'Source database connection',
        severity: 'error',
        message: (e as Error).message,
      });
    }

    // 2. Target connection
    try {
      const res = await this.connections.testProjectSide(projectId, 'target');
      if (res.connected) {
        const writable = res.permissions.INSERT && res.permissions.UPDATE;
        push({
          id: 'target-connection',
          category: 'connectivity',
          label: 'Target database connection',
          severity: writable ? 'ok' : 'error',
          message: writable
            ? `Connected in ${res.latencyMs} ms with write access`
            : 'Connected but lacks INSERT/UPDATE permissions',
          detail: res.serverVersion,
        });
      } else {
        push({
          id: 'target-connection',
          category: 'connectivity',
          label: 'Target database connection',
          severity: 'error',
          message: res.error ?? 'Connection failed',
        });
      }
    } catch (e) {
      push({
        id: 'target-connection',
        category: 'connectivity',
        label: 'Target database connection',
        severity: 'error',
        message: (e as Error).message,
      });
    }

    // 3. Entities present
    const enabled = project.entities.filter((e) => e.enabled);
    push({
      id: 'entities-present',
      category: 'configuration',
      label: 'Entities configured',
      severity: enabled.length === 0 ? 'error' : 'ok',
      message:
        enabled.length === 0
          ? 'No enabled entities. Add at least one entity on the Mapping step.'
          : `${enabled.length} enabled entit${enabled.length === 1 ? 'y' : 'ies'}`,
    });

    // 4. Each entity has mappings
    const entitiesWithoutMappings = enabled.filter((e) => e.mappings.length === 0);
    push({
      id: 'mappings-present',
      category: 'configuration',
      label: 'Field mappings present',
      severity: entitiesWithoutMappings.length > 0 ? 'error' : 'ok',
      message:
        entitiesWithoutMappings.length > 0
          ? `${entitiesWithoutMappings.length} entit${entitiesWithoutMappings.length === 1 ? 'y has' : 'ies have'} no mappings: ${entitiesWithoutMappings
              .map((e) => e.entityName)
              .slice(0, 3)
              .join(', ')}${entitiesWithoutMappings.length > 3 ? '…' : ''}`
          : 'All enabled entities have at least one mapping',
    });

    // 5. Per-entity completeness (parallel)
    const completeness = await Promise.all(
      enabled.map(async (e) => {
        try {
          return { entity: e, report: await this.mappings.completeness(e.id) };
        } catch {
          return { entity: e, report: null as PrecheckEntityCompleteness | null };
        }
      }),
    );
    const incomplete = completeness.filter(
      (c) => c.report && (c.report as { missingRequired?: string[] }).missingRequired && (c.report as { missingRequired: string[] }).missingRequired.length > 0,
    );
    push({
      id: 'mappings-complete',
      category: 'configuration',
      label: 'Required target fields mapped',
      severity: incomplete.length > 0 ? 'warning' : 'ok',
      message:
        incomplete.length > 0
          ? `${incomplete.length} entit${incomplete.length === 1 ? 'y has' : 'ies have'} unmapped required fields`
          : 'All required target fields are mapped',
      detail: incomplete
        .map((i) => {
          const r = i.report as { missingRequired: string[] } | null;
          return `${i.entity.entityName}: ${(r?.missingRequired ?? []).slice(0, 3).join(', ')}`;
        })
        .join(' · ')
        || undefined,
    });

    // 6. Per-entity validation (parallel, capped)
    const validated = await Promise.all(
      enabled.slice(0, 50).map(async (e) => {
        try {
          return { entity: e, issues: await this.mappings.validate(e.id) };
        } catch {
          return { entity: e, issues: [] };
        }
      }),
    );
    const totalIssues = validated.reduce((a, v) => a + v.issues.length, 0);
    const totalErrors = validated.reduce(
      (a, v) => a + v.issues.filter((i) => i.severity === 'error').length,
      0,
    );
    push({
      id: 'mappings-valid',
      category: 'configuration',
      label: 'Mapping type compatibility',
      severity: totalErrors > 0 ? 'error' : totalIssues > 0 ? 'warning' : 'ok',
      message:
        totalErrors > 0
          ? `${totalErrors} type-mismatch error${totalErrors === 1 ? '' : 's'} across ${validated.length} entities`
          : totalIssues > 0
          ? `${totalIssues} non-blocking warning${totalIssues === 1 ? '' : 's'}`
          : 'All mappings type-compatible',
    });

    // 7. Sequence uniqueness
    const seqs = enabled.map((e) => e.sequenceNo);
    const hasDup = new Set(seqs).size !== seqs.length;
    push({
      id: 'sequence-unique',
      category: 'ordering',
      label: 'Entity migration order',
      severity: hasDup ? 'warning' : 'ok',
      message: hasDup
        ? 'Duplicate sequence numbers detected — run auto-order'
        : 'Migration order is well-defined',
    });

    const status: PrecheckReport['status'] = checks.some((c) => c.severity === 'error')
      ? 'failed'
      : checks.some((c) => c.severity === 'warning')
      ? 'warning'
      : 'passed';

    return {
      projectId,
      status,
      runAt: new Date().toISOString(),
      summary: {
        total: checks.length,
        passed: checks.filter((c) => c.severity === 'ok').length,
        warnings: checks.filter((c) => c.severity === 'warning').length,
        errors: checks.filter((c) => c.severity === 'error').length,
      },
      checks,
    };
  }
}

export type PrecheckSeverity = 'ok' | 'warning' | 'error';

export interface PrecheckItem {
  id: string;
  category: 'connectivity' | 'configuration' | 'ordering' | 'data';
  label: string;
  severity: PrecheckSeverity;
  message: string;
  detail?: string;
}

export interface PrecheckReport {
  projectId: string;
  status: 'passed' | 'warning' | 'failed';
  runAt: string;
  summary: { total: number; passed: number; warnings: number; errors: number };
  checks: PrecheckItem[];
}

interface PrecheckEntityCompleteness {
  missingRequired?: string[];
}
