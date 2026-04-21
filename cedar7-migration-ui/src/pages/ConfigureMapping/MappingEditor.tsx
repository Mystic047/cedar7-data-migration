import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  MenuItem,
  Select,
  TextField,
  Autocomplete,
  Tooltip,
} from '@mui/material';
import { Icon } from '@iconify/react';
import type { ColumnDef } from '@tanstack/react-table';
import { mappingsApi } from '@/api/mappings';
import { extractApiError } from '@/api/client';
import { CompletenessBar } from './CompletenessBar';
import type {
  CompletenessReport,
  MappingSuggestion,
  MigrationMapping,
  ValidationIssue,
} from '@/api/mapping.types';
import type { ColumnInfo } from '@/api/discovery.types';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { DataTable } from '@/components/ui/DataTable';
import { StatusPill } from '@/components/ui/StatusPill';

interface Props {
  entityId: string;
  entityName: string;
}

export function MappingEditor({ entityId, entityName }: Props) {
  const qc = useQueryClient();
  const [newSource, setNewSource] = useState<ColumnInfo | null>(null);
  const [newTarget, setNewTarget] = useState<ColumnInfo | null>(null);

  const transformsQ = useQuery({
    queryKey: ['mappings', 'transforms'],
    queryFn: mappingsApi.transforms,
    staleTime: 5 * 60 * 1000,
  });

  const fieldsQ = useQuery({
    queryKey: ['mappings', entityId, 'fields'],
    queryFn: () => mappingsApi.fields(entityId),
    enabled: !!entityId,
  });

  const mappingsQ = useQuery({
    queryKey: ['mappings', entityId],
    queryFn: () => mappingsApi.list(entityId),
    enabled: !!entityId,
  });

  const completenessQ = useQuery<CompletenessReport>({
    queryKey: ['mappings', entityId, 'completeness'],
    queryFn: () => mappingsApi.completeness(entityId),
    enabled: !!entityId,
  });

  const suggestQ = useQuery<MappingSuggestion[]>({
    queryKey: ['mappings', entityId, 'suggest'],
    queryFn: () => mappingsApi.autoSuggest(entityId),
    enabled: false,
  });

  const validateQ = useQuery<ValidationIssue[]>({
    queryKey: ['mappings', entityId, 'validate'],
    queryFn: () => mappingsApi.validate(entityId),
    // Auto-run whenever at least one mapping exists for the selected entity.
    // Invalidating ['mappings', entityId] on create/update/delete causes this
    // query to re-run automatically, so operators see fresh validation
    // results without clicking the Validate button.
    enabled: !!entityId && (mappingsQ.data?.length ?? 0) > 0,
    staleTime: 2_000,
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['mappings', entityId] });
  };

  const createMut = useMutation({
    mutationFn: (payload: { sourceField: string; targetField: string; transformRule?: string }) =>
      mappingsApi.create(entityId, payload),
    onSuccess: invalidateAll,
  });

  const updateMut = useMutation({
    mutationFn: ({ id, transformRule }: { id: string; transformRule: string }) =>
      mappingsApi.update(id, { transformRule }),
    onSuccess: invalidateAll,
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => mappingsApi.remove(id),
    onSuccess: invalidateAll,
  });

  const applySuggestionsMut = useMutation({
    mutationFn: async (items: MappingSuggestion[]) => {
      for (const s of items) {
        await mappingsApi.create(entityId, {
          sourceField: s.sourceField,
          targetField: s.targetField,
          transformRule: s.suggestedTransform,
        });
      }
    },
    onSuccess: invalidateAll,
  });

  const handleCreate = () => {
    if (!newSource || !newTarget) return;
    createMut.mutate(
      { sourceField: newSource.name, targetField: newTarget.name, transformRule: 'identity' },
      {
        onSuccess: () => {
          setNewSource(null);
          setNewTarget(null);
        },
      },
    );
  };

  const transforms = transformsQ.data ?? [];

  const issueByMapping = useMemo(() => {
    const map = new Map<string, ValidationIssue[]>();
    for (const i of validateQ.data ?? []) {
      const list = map.get(i.mappingId) ?? [];
      list.push(i);
      map.set(i.mappingId, list);
    }
    return map;
  }, [validateQ.data]);

  const columns = useMemo<ColumnDef<MigrationMapping>[]>(
    () => [
      {
        accessorKey: 'sourceField',
        header: 'Source',
        cell: ({ getValue }) => (
          <span className="font-mono text-sm">{getValue<string>()}</span>
        ),
      },
      {
        id: 'arrow',
        header: '',
        size: 30,
        enableSorting: false,
        cell: () => <Icon icon="mdi:arrow-right" className="text-fg-subtle" />,
      },
      {
        accessorKey: 'targetField',
        header: 'Target',
        cell: ({ getValue }) => (
          <span className="font-mono text-sm">{getValue<string>()}</span>
        ),
      },
      {
        accessorKey: 'transformRule',
        header: 'Transform',
        size: 180,
        enableSorting: false,
        cell: ({ row }) => (
          <Select
            size="small"
            value={row.original.transformRule ?? 'identity'}
            onChange={(e) => updateMut.mutate({ id: row.original.id, transformRule: e.target.value })}
            variant="standard"
            disableUnderline
            className="w-full"
          >
            {transforms.map((t) => (
              <MenuItem key={t.id} value={t.id}>
                {t.label}
              </MenuItem>
            ))}
          </Select>
        ),
      },
      {
        id: 'issues',
        header: 'Issues',
        size: 100,
        enableSorting: false,
        cell: ({ row }) => {
          const list = issueByMapping.get(row.original.id) ?? [];
          if (list.length === 0)
            return <span className="text-fg-subtle">—</span>;
          const hasError = list.some((i) => i.severity === 'error');
          return (
            <Tooltip title={list.map((i) => i.message).join(' • ')}>
              <span>
                <StatusPill tone={hasError ? 'danger' : 'warning'} withDot>
                  {list.length}
                </StatusPill>
              </span>
            </Tooltip>
          );
        },
      },
      {
        id: 'delete',
        header: '',
        size: 50,
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="danger-ghost"
            size="icon-sm"
            leftIcon="mdi:delete-outline"
            onClick={() => deleteMut.mutate(row.original.id)}
            disabled={deleteMut.isPending}
            title="Delete mapping"
          />
        ),
      },
    ],
    [transforms, issueByMapping, updateMut, deleteMut],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-fg-subtle">
            Entity
          </div>
          <h2 className="font-display text-xl font-semibold">{entityName}</h2>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon="mdi:magic"
            onClick={() => suggestQ.refetch()}
            loading={suggestQ.isFetching}
          >
            Auto-suggest
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon="mdi:shield-check-outline"
            onClick={() => validateQ.refetch()}
            loading={validateQ.isFetching}
          >
            Validate
          </Button>
        </div>
      </div>

      <CompletenessBar report={completenessQ.data} />

      {suggestQ.data && suggestQ.data.length > 0 && (
        <Card>
          <CardBody className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Icon icon="mdi:auto-fix" className="text-accent" />
                <span className="text-sm font-medium">
                  {suggestQ.data.length} suggestion{suggestQ.data.length === 1 ? '' : 's'}
                  <span className="ml-1.5 text-fg-subtle">(threshold 60%)</span>
                </span>
              </div>
              <Button
                size="sm"
                variant="primary"
                leftIcon="mdi:lightning-bolt-outline"
                onClick={() => applySuggestionsMut.mutate(suggestQ.data ?? [])}
                loading={applySuggestionsMut.isPending}
              >
                Apply all
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suggestQ.data.map((s) => {
                const tone: 'success' | 'accent' | 'neutral' =
                  s.score >= 0.85 ? 'success' : s.score >= 0.7 ? 'accent' : 'neutral';
                return (
                  <Tooltip
                    key={`${s.sourceField}->${s.targetField}`}
                    title={s.note ?? `Suggested transform: ${s.suggestedTransform}`}
                  >
                    <button
                      onClick={() =>
                        createMut.mutate({
                          sourceField: s.sourceField,
                          targetField: s.targetField,
                          transformRule: s.suggestedTransform,
                        })
                      }
                    >
                      <StatusPill tone={tone}>
                        {s.sourceField}
                        <Icon icon="mdi:arrow-right" className="text-[11px] opacity-60" />
                        {s.targetField}
                        <span className="ml-1 font-mono text-[10px] opacity-70">
                          {Math.round(s.score * 100)}%
                        </span>
                      </StatusPill>
                    </button>
                  </Tooltip>
                );
              })}
            </div>
          </CardBody>
        </Card>
      )}

      {validateQ.data && validateQ.data.length > 0 && (
        <Alert severity={validateQ.data.some((i) => i.severity === 'error') ? 'error' : 'warning'}>
          {validateQ.data.length} validation issue{validateQ.data.length === 1 ? '' : 's'}
          <ul className="mt-2 ml-4 list-disc text-sm">
            {validateQ.data.slice(0, 6).map((i, idx) => (
              <li key={idx}>
                <strong>{i.targetField}</strong>: {i.message}
              </li>
            ))}
            {validateQ.data.length > 6 && <li>and {validateQ.data.length - 6} more...</li>}
          </ul>
        </Alert>
      )}

      <Card>
        <div className="border-b border-border-subtle p-3">
          <div className="flex items-end gap-2">
            <Autocomplete
              size="small"
              className="min-w-[220px] flex-1"
              options={fieldsQ.data?.source ?? []}
              value={newSource}
              onChange={(_, v) => setNewSource(v)}
              getOptionLabel={(o) => o.name}
              isOptionEqualToValue={(a, b) => a.name === b.name}
              loading={fieldsQ.isLoading}
              renderInput={(params) => <TextField {...params} label="Source field" />}
              renderOption={(props, option) => (
                <li {...props} key={option.name}>
                  <div className="flex w-full items-center justify-between gap-3">
                    <span className="font-mono text-sm">{option.name}</span>
                    <span className="text-xs text-fg-muted">
                      {option.dataType}{option.isPrimaryKey ? ' · PK' : ''}{option.isForeignKey ? ' · FK' : ''}
                    </span>
                  </div>
                </li>
              )}
            />
            <Icon icon="mdi:arrow-right" className="mb-2 text-fg-subtle" />
            <Autocomplete
              size="small"
              className="min-w-[220px] flex-1"
              options={fieldsQ.data?.target ?? []}
              value={newTarget}
              onChange={(_, v) => setNewTarget(v)}
              getOptionLabel={(o) => o.name}
              isOptionEqualToValue={(a, b) => a.name === b.name}
              loading={fieldsQ.isLoading}
              renderInput={(params) => <TextField {...params} label="Target field" />}
              renderOption={(props, option) => (
                <li {...props} key={option.name}>
                  <div className="flex w-full items-center justify-between gap-3">
                    <span className="font-mono text-sm">{option.name}</span>
                    <span className="text-xs text-fg-muted">
                      {option.dataType}{option.nullable ? '' : ' · required'}
                    </span>
                  </div>
                </li>
              )}
            />
            <Button
              variant="primary"
              size="md"
              leftIcon="mdi:plus"
              onClick={handleCreate}
              disabled={!newSource || !newTarget}
              loading={createMut.isPending}
            >
              Add
            </Button>
          </div>
          {fieldsQ.error && (
            <Alert severity="warning" className="mt-2">
              Couldn't load field list: {extractApiError(fieldsQ.error)}
            </Alert>
          )}
          {createMut.error && (
            <Alert severity="error" className="mt-2">
              {extractApiError(createMut.error)}
            </Alert>
          )}
        </div>

        {mappingsQ.error ? (
          <div className="p-4">
            <Alert severity="error">{extractApiError(mappingsQ.error)}</Alert>
          </div>
        ) : (
          <DataTable<MigrationMapping>
            data={mappingsQ.data ?? []}
            columns={columns}
            loading={mappingsQ.isLoading}
            searchPlaceholder="Search mappings…"
            getRowId={(m) => m.id}
            className="rounded-none border-0"
          />
        )}
      </Card>
    </div>
  );
}
