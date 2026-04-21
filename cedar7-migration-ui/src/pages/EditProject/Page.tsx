import { Typography, Button, Divider, Alert, CircularProgress } from '@mui/material';
import { Icon } from '@iconify/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { projectsApi } from '@/api/projects';
import { extractApiError } from '@/api/client';
import type { UpdateProjectPayload } from '@/api/types';
import { createProjectSchema, type CreateProjectFormValues } from '@/pages/CreateProject/schema';
import { ConnectionFields, ProjectBasicsFields } from '@/pages/CreateProject/FormFields';

function toPayload(v: CreateProjectFormValues): UpdateProjectPayload {
  const s = (x?: string) => (x && x.length > 0 ? x : undefined);
  const n = (x?: string) => (x && x.length > 0 ? Number(x) : undefined);
  return {
    name: v.name,
    sourceType: v.sourceType,
    targetType: s(v.targetType) ?? 'postgres',
    sourceHost: s(v.sourceHost),
    sourcePort: n(v.sourcePort),
    sourceDatabase: s(v.sourceDatabase),
    sourceUsername: s(v.sourceUsername),
    // Only send password if the user typed a new one; otherwise omit so the
    // existing encrypted value is preserved server-side.
    sourcePassword: s(v.sourcePassword),
    targetHost: s(v.targetHost),
    targetPort: n(v.targetPort),
    targetDatabase: s(v.targetDatabase),
    targetUsername: s(v.targetUsername),
    targetPassword: s(v.targetPassword),
  };
}

export function EditProjectPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const projectQ = useQuery({
    queryKey: ['project', id],
    queryFn: () => projectsApi.get(id),
    enabled: !!id,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<CreateProjectFormValues>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: { targetType: 'postgres' },
  });

  useEffect(() => {
    const p = projectQ.data;
    if (!p) return;
    reset({
      name: p.name,
      sourceType: p.sourceType,
      targetType: p.targetType,
      sourceHost: p.sourceHost ?? '',
      sourcePort: p.sourcePort != null ? String(p.sourcePort) : '',
      sourceDatabase: p.sourceDatabase ?? '',
      sourceUsername: p.sourceUsername ?? '',
      sourcePassword: '',
      targetHost: p.targetHost ?? '',
      targetPort: p.targetPort != null ? String(p.targetPort) : '',
      targetDatabase: p.targetDatabase ?? '',
      targetUsername: p.targetUsername ?? '',
      targetPassword: '',
    });
  }, [projectQ.data, reset]);

  const update = useMutation({
    mutationFn: (values: CreateProjectFormValues) => projectsApi.update(id, toPayload(values)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      qc.invalidateQueries({ queryKey: ['project', id] });
      navigate(`/projects/${id}/connections`);
    },
  });

  if (projectQ.isLoading) {
    return (
      <div className="flex justify-center p-8"><CircularProgress /></div>
    );
  }

  if (projectQ.error || !projectQ.data) {
    return <Alert severity="error">{extractApiError(projectQ.error) || 'Project not found'}</Alert>;
  }

  return (
    <form onSubmit={handleSubmit((v) => update.mutate(v))} className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <Typography variant="h5">Edit Project</Typography>
        <Button variant="text" onClick={() => navigate(`/projects/${id}/connections`)}>
          <Icon icon="mdi:arrow-left" className="mr-1" /> Back
        </Button>
      </div>

      {update.error && (
        <Alert severity="error">{extractApiError(update.error)}</Alert>
      )}

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <Typography variant="subtitle1" className="mb-4">Basics</Typography>
        <ProjectBasicsFields register={register} errors={errors} />
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <Typography variant="subtitle1" className="mb-4">Source Connection</Typography>
        {projectQ.data.hasSourcePassword && (
          <Alert severity="info" className="mb-4">
            A password is already stored. Leave the password field empty to keep it unchanged.
          </Alert>
        )}
        <ConnectionFields side="source" register={register} errors={errors} />
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <Typography variant="subtitle1" className="mb-4">Target Connection (Cloud Postgres)</Typography>
        {projectQ.data.hasTargetPassword && (
          <Alert severity="info" className="mb-4">
            A password is already stored. Leave the password field empty to keep it unchanged.
          </Alert>
        )}
        <ConnectionFields side="target" register={register} errors={errors} />
      </section>

      <Divider />
      <div className="flex justify-end gap-3">
        <Button variant="text" onClick={() => navigate(`/projects/${id}/connections`)}>Cancel</Button>
        <Button
          type="submit"
          variant="contained"
          disabled={update.isPending}
          startIcon={<Icon icon={update.isPending ? 'mdi:loading' : 'mdi:content-save'} />}
        >
          {update.isPending ? 'Saving...' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
