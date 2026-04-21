import { TextField, MenuItem } from '@mui/material';
import type { Control, FieldErrors, UseFormRegister } from 'react-hook-form';
import type { CreateProjectFormValues } from './schema';
import { DB_DIALECTS } from '@/api/types';

interface Props {
  register: UseFormRegister<CreateProjectFormValues>;
  errors: FieldErrors<CreateProjectFormValues>;
  control: Control<CreateProjectFormValues>;
}

export function ConnectionFields({ side, register, errors }: { side: 'source' | 'target' } & Omit<Props, 'control'>) {
  const hostKey = `${side}Host` as const;
  const portKey = `${side}Port` as const;
  const dbKey = `${side}Database` as const;
  const userKey = `${side}Username` as const;
  const pwKey = `${side}Password` as const;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <TextField label="Host" size="small" {...register(hostKey)} error={!!errors[hostKey]} />
      <TextField label="Port" size="small" type="number" {...register(portKey)} error={!!errors[portKey]} />
      <TextField label="Database" size="small" {...register(dbKey)} error={!!errors[dbKey]} />
      <TextField label="Username" size="small" {...register(userKey)} error={!!errors[userKey]} />
      <TextField label="Password" size="small" type="password" className="md:col-span-2" {...register(pwKey)} />
    </div>
  );
}

export function ProjectBasicsFields({ register, errors }: Omit<Props, 'control'>) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <TextField
        label="Project name"
        size="small"
        className="md:col-span-2"
        {...register('name')}
        error={!!errors.name}
        helperText={errors.name?.message}
      />
      <TextField
        select
        label="Source type"
        size="small"
        defaultValue=""
        {...register('sourceType')}
        error={!!errors.sourceType}
      >
        {DB_DIALECTS.map((d) => (
          <MenuItem key={d} value={d}>{d.toUpperCase()}</MenuItem>
        ))}
      </TextField>
      <TextField label="Target type" size="small" value="postgres" disabled />
    </div>
  );
}
