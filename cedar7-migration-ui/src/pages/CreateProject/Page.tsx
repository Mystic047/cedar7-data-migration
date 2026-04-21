import { Typography, Button, Divider, Alert } from '@mui/material';
import { Icon } from '@iconify/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { projectsApi } from '@/api/projects';
import { extractApiError } from '@/api/client';
import type { CreateProjectPayload } from '@/api/types';
import { createProjectSchema, type CreateProjectFormValues } from './schema';
import { ConnectionFields, ProjectBasicsFields } from './FormFields';

function toPayload(v: CreateProjectFormValues): CreateProjectPayload {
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
    sourcePassword: s(v.sourcePassword),
    targetHost: s(v.targetHost),
    targetPort: n(v.targetPort),
    targetDatabase: s(v.targetDatabase),
    targetUsername: s(v.targetUsername),
    targetPassword: s(v.targetPassword),
  };
}

export function CreateProjectPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { register, handleSubmit, formState: { errors } } = useForm<CreateProjectFormValues>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: { targetType: 'postgres' },
  });

  const create = useMutation({
    mutationFn: (values: CreateProjectFormValues) => projectsApi.create(toPayload(values)),
    onSuccess: (project) => {
      qc.invalidateQueries({ queryKey: ['projects'] });
      navigate(`/projects/${project.id}/connections`);
    },
  });

  return (
    <form onSubmit={handleSubmit((v) => create.mutate(v))} className="flex flex-col gap-6">
      <Typography variant="h5">Create Project</Typography>

      {create.error && (
        <Alert severity="error">{extractApiError(create.error)}</Alert>
      )}

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <Typography variant="subtitle1" className="mb-4">Basics</Typography>
        <ProjectBasicsFields register={register} errors={errors} />
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <Typography variant="subtitle1" className="mb-4">Source Connection</Typography>
        <ConnectionFields side="source" register={register} errors={errors} />
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-6">
        <Typography variant="subtitle1" className="mb-4">Target Connection (Cloud Postgres)</Typography>
        <ConnectionFields side="target" register={register} errors={errors} />
      </section>

      <Divider />
      <div className="flex justify-end gap-3">
        <Button variant="text" onClick={() => navigate('/projects')}>Cancel</Button>
        <Button
          type="submit"
          variant="contained"
          disabled={create.isPending}
          startIcon={<Icon icon={create.isPending ? 'mdi:loading' : 'mdi:content-save'} />}
        >
          {create.isPending ? 'Creating...' : 'Create & Test Connection'}
        </Button>
      </div>
    </form>
  );
}
