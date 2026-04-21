import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Typography,
  Button,
  CircularProgress,
  Alert,
  Paper,
  List,
  ListItemButton,
  ListItemText,
  IconButton,
  Divider,
  Chip,
} from '@mui/material';
import { Icon } from '@iconify/react';
import { entitiesApi } from '@/api/entities';
import { extractApiError } from '@/api/client';
import type { CreateEntityPayload } from '@/api/mapping.types';
import { AddEntityDialog } from './AddEntityDialog';
import { MappingEditor } from './MappingEditor';

export function ConfigureMappingPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const entitiesQ = useQuery({
    queryKey: ['entities', id],
    queryFn: () => entitiesApi.list(id),
    enabled: !!id,
  });

  const createMut = useMutation({
    mutationFn: (payload: CreateEntityPayload) => entitiesApi.create(id, payload),
    onSuccess: (entity) => {
      qc.invalidateQueries({ queryKey: ['entities', id] });
      setSelectedId(entity.id);
    },
  });

  const removeMut = useMutation({
    mutationFn: (entityId: string) => entitiesApi.remove(entityId),
    onSuccess: (_, removedId) => {
      qc.invalidateQueries({ queryKey: ['entities', id] });
      if (selectedId === removedId) setSelectedId(null);
    },
  });

  const autoOrderMut = useMutation({
    mutationFn: () => entitiesApi.autoOrder(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['entities', id] }),
  });

  const autoDiscoverMut = useMutation({
    mutationFn: () => entitiesApi.autoDiscover(id, { matchThreshold: 0.7, skipSystemTables: true }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['entities', id] }),
  });

  const entities = entitiesQ.data ?? [];
  const selected = entities.find((e) => e.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <Typography variant="h5">Configure Mapping</Typography>
        <div className="flex gap-2">
          <Button
            variant="contained"
            onClick={() => autoDiscoverMut.mutate()}
            disabled={autoDiscoverMut.isPending}
            startIcon={<Icon icon="mdi:auto-fix" />}
          >
            Auto-discover
          </Button>
          <Button
            variant="outlined"
            onClick={() => autoOrderMut.mutate()}
            disabled={autoOrderMut.isPending || entities.length === 0}
            startIcon={<Icon icon="mdi:sort" />}
          >
            Auto-order
          </Button>
          <Button variant="text" onClick={() => navigate(`/projects/${id}/precheck`)}>
            Next: Precheck <Icon icon="mdi:arrow-right" className="ml-1" />
          </Button>
        </div>
      </div>

      {autoOrderMut.error && (
        <Alert severity="error">{extractApiError(autoOrderMut.error)}</Alert>
      )}
      {autoOrderMut.data && (
        <Alert severity={autoOrderMut.data.cycles.length > 0 ? 'warning' : 'success'}>
          Ordered {autoOrderMut.data.order.length} entities
          {autoOrderMut.data.cycles.length > 0 && ` — detected ${autoOrderMut.data.cycles.length} cycle(s)`}
          {autoOrderMut.data.orphans.length > 0 && ` — ${autoOrderMut.data.orphans.length} orphan reference(s)`}
        </Alert>
      )}

      {autoDiscoverMut.error && (
        <Alert severity="error">{extractApiError(autoDiscoverMut.error)}</Alert>
      )}
      {autoDiscoverMut.data && (
        <Alert severity={autoDiscoverMut.data.createdCount > 0 ? 'success' : 'info'}>
          Scanned {autoDiscoverMut.data.sourceScanned} source × {autoDiscoverMut.data.targetScanned} target tables —
          created <strong>{autoDiscoverMut.data.createdCount}</strong> entities, skipped {autoDiscoverMut.data.skipped.length}.
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[280px_1fr]">
        <Paper variant="outlined" className="flex flex-col">
          <div className="flex items-center justify-between border-b border-gray-200 p-3">
            <Typography variant="subtitle2">Entities ({entities.length})</Typography>
            <IconButton size="small" onClick={() => setDialogOpen(true)}>
              <Icon icon="mdi:plus" />
            </IconButton>
          </div>
          {entitiesQ.isLoading && <div className="p-4 flex justify-center"><CircularProgress size={24} /></div>}
          {entitiesQ.error && <Alert severity="error">{extractApiError(entitiesQ.error)}</Alert>}
          {!entitiesQ.isLoading && entities.length === 0 && (
            <div className="p-6 text-center text-sm text-gray-500">
              No entities yet. Add one to start mapping.
            </div>
          )}
          <List disablePadding>
            {entities.map((e, idx) => (
              <div key={e.id}>
                {idx > 0 && <Divider />}
                <ListItemButton
                  selected={e.id === selectedId}
                  onClick={() => setSelectedId(e.id)}
                >
                  <ListItemText
                    primary={
                      <div className="flex items-center gap-2">
                        <Chip size="small" label={e.sequenceNo} />
                        <span className="font-medium">{e.entityName}</span>
                      </div>
                    }
                    secondary={
                      <span className="block truncate text-xs text-gray-500">
                        {e.sourceObject} → {e.targetObject}
                      </span>
                    }
                  />
                  <IconButton
                    size="small"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      removeMut.mutate(e.id);
                    }}
                  >
                    <Icon icon="mdi:delete-outline" />
                  </IconButton>
                </ListItemButton>
              </div>
            ))}
          </List>
        </Paper>

        <div>
          {selected ? (
            <MappingEditor entityId={selected.id} entityName={selected.entityName} />
          ) : (
            <div className="flex h-full min-h-[400px] items-center justify-center rounded-lg border border-dashed border-gray-300 bg-white">
              <Typography variant="body2" className="text-gray-500">
                Select or add an entity to configure mappings
              </Typography>
            </div>
          )}
        </div>
      </div>

      <AddEntityDialog
        open={dialogOpen}
        projectId={id}
        onClose={() => setDialogOpen(false)}
        onSubmit={(payload) => createMut.mutateAsync(payload).then(() => undefined)}
        submitting={createMut.isPending}
      />
    </div>
  );
}
