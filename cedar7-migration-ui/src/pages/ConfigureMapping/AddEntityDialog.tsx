import { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Autocomplete,
  Alert,
  CircularProgress,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { discoveryApi } from '@/api/discovery';
import { extractApiError } from '@/api/client';
import type { TableInfo } from '@/api/discovery.types';
import type { CreateEntityPayload } from '@/api/mapping.types';

interface Props {
  open: boolean;
  projectId: string;
  onClose: () => void;
  onSubmit: (payload: CreateEntityPayload) => Promise<void> | void;
  submitting?: boolean;
}

const fullName = (t: TableInfo) => `${t.schema}.${t.name}`;

function suggestEntityName(sourceObject: string): string {
  const [, table = ''] = sourceObject.split('.');
  const clean = table.toLowerCase().replace(/^(tbl_|tbl|tb_|t_|v_|vw_)/, '');
  return clean
    .split('_')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
}

export function AddEntityDialog({ open, projectId, onClose, onSubmit, submitting }: Props) {
  const [entityName, setEntityName] = useState('');
  const [source, setSource] = useState<TableInfo | null>(null);
  const [target, setTarget] = useState<TableInfo | null>(null);

  const sourceTablesQ = useQuery({
    queryKey: ['discovery', projectId, 'tables', 'source'],
    queryFn: () => discoveryApi.listTables(projectId, 'source'),
    enabled: open && !!projectId,
  });

  const targetTablesQ = useQuery({
    queryKey: ['discovery', projectId, 'tables', 'target'],
    queryFn: () => discoveryApi.listTables(projectId, 'target'),
    enabled: open && !!projectId,
  });

  const reset = () => {
    setEntityName('');
    setSource(null);
    setTarget(null);
  };

  const handleClose = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!entityName || !source || !target) return;
    await onSubmit({
      entityName,
      sourceObject: fullName(source),
      targetObject: fullName(target),
    });
    reset();
    onClose();
  };

  const loading = sourceTablesQ.isLoading || targetTablesQ.isLoading;
  const loadError =
    (sourceTablesQ.error && extractApiError(sourceTablesQ.error)) ||
    (targetTablesQ.error && extractApiError(targetTablesQ.error));

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>Add Entity</DialogTitle>
      <DialogContent className="flex flex-col gap-4 pt-2">
        {loading && (
          <div className="flex justify-center p-4"><CircularProgress size={24} /></div>
        )}
        {loadError && <Alert severity="error">{loadError}</Alert>}

        <Autocomplete
          options={sourceTablesQ.data ?? []}
          value={source}
          onChange={(_, v) => {
            setSource(v);
            if (v && !entityName) setEntityName(suggestEntityName(fullName(v)));
          }}
          getOptionLabel={(t) => fullName(t)}
          isOptionEqualToValue={(a, b) => a.schema === b.schema && a.name === b.name}
          renderInput={(params) => <TextField {...params} label="Source table" placeholder="Pick source table..." />}
          renderOption={(props, option) => (
            <li {...props} key={fullName(option)}>
              <div className="flex w-full items-center justify-between gap-4">
                <span className="font-mono text-sm">{fullName(option)}</span>
                <span className="text-xs text-gray-500">{option.rowCount.toLocaleString()} rows</span>
              </div>
            </li>
          )}
          disabled={submitting || loading}
        />

        <Autocomplete
          options={targetTablesQ.data ?? []}
          value={target}
          onChange={(_, v) => setTarget(v)}
          getOptionLabel={(t) => fullName(t)}
          isOptionEqualToValue={(a, b) => a.schema === b.schema && a.name === b.name}
          renderInput={(params) => <TextField {...params} label="Target table" placeholder="Pick target table..." />}
          renderOption={(props, option) => (
            <li {...props} key={fullName(option)}>
              <span className="font-mono text-sm">{fullName(option)}</span>
            </li>
          )}
          disabled={submitting || loading}
        />

        <TextField
          label="Entity name"
          placeholder="WorkOrder"
          value={entityName}
          onChange={(e) => setEntityName(e.target.value)}
          fullWidth
          helperText="Auto-filled from source table name; you can override"
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting || !entityName || !source || !target}
        >
          {submitting ? 'Adding...' : 'Add'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
