import { Typography, Button, CircularProgress, Alert, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { Icon } from '@iconify/react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { projectsApi } from '@/api/projects';
import { connectionsApi } from '@/api/connections';
import { extractApiError } from '@/api/client';
import { PermissionMatrix } from './PermissionMatrix';

type Side = 'source' | 'target';

export function TestConnectionPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [side, setSide] = useState<Side>('source');

  const projectQ = useQuery({ queryKey: ['project', id], queryFn: () => projectsApi.get(id), enabled: !!id });
  const probe = useMutation({ mutationFn: (s: Side) => connectionsApi.probeSaved(id, s) });

  const runProbe = () => probe.mutate(side);
  const host = side === 'source' ? projectQ.data?.sourceHost : projectQ.data?.targetHost;
  const database = side === 'source' ? projectQ.data?.sourceDatabase : projectQ.data?.targetDatabase;
  const hasConfig = Boolean(host && database);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <Typography variant="h5">Test Connection</Typography>
        <div className="flex gap-2">
          <Button variant="outlined" onClick={() => navigate(`/projects/${id}/edit`)}>
            <Icon icon="mdi:pencil" className="mr-1" /> Edit
          </Button>
          <Button variant="text" onClick={() => navigate('/projects')}>
            <Icon icon="mdi:arrow-left" className="mr-1" /> Back
          </Button>
        </div>
      </div>

      {projectQ.isLoading && <CircularProgress />}

      {projectQ.data && (
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <Typography variant="subtitle1">{projectQ.data.name}</Typography>
          <p className="text-sm text-gray-500">
            {projectQ.data.sourceType.toUpperCase()} → {projectQ.data.targetType.toUpperCase()}
          </p>

          <div className="mt-4 flex items-center gap-4">
            <ToggleButtonGroup
              value={side}
              exclusive
              size="small"
              onChange={(_, v: Side | null) => v && setSide(v)}
            >
              <ToggleButton value="source">Source</ToggleButton>
              <ToggleButton value="target">Target</ToggleButton>
            </ToggleButtonGroup>

            <Button
              variant="contained"
              disabled={!hasConfig || probe.isPending}
              onClick={runProbe}
              startIcon={<Icon icon={probe.isPending ? 'mdi:loading' : 'mdi:connection'} />}
            >
              {probe.isPending ? 'Probing...' : 'Run Probe'}
            </Button>

            {!hasConfig && (
              <span className="text-sm text-gray-500">
                No {side} connection configured
              </span>
            )}
          </div>
        </div>
      )}

      {probe.error && <Alert severity="error">{extractApiError(probe.error)}</Alert>}
      {probe.data && <PermissionMatrix result={probe.data} />}

      {probe.data?.connected && (
        <div className="flex justify-end">
          <Button
            variant="contained"
            onClick={() => navigate(`/projects/${id}/discovery`)}
            endIcon={<Icon icon="mdi:arrow-right" />}
          >
            Next: Discover Source
          </Button>
        </div>
      )}
    </div>
  );
}
