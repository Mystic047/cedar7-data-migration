import { LinearProgress, Typography, Chip } from '@mui/material';
import type { CompletenessReport } from '@/api/mapping.types';

export function CompletenessBar({ report }: { report?: CompletenessReport }) {
  if (!report) return null;
  const color = report.percent >= 80 ? 'success' : report.percent >= 50 ? 'warning' : 'error';
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <Typography variant="body2" className="font-medium">
          Mapping completeness
        </Typography>
        <div className="flex items-center gap-2">
          <Typography variant="body2">
            {report.mapped}/{report.total} ({report.percent}%)
          </Typography>
          {report.missingRequired.length > 0 && (
            <Chip size="small" color="error" label={`${report.missingRequired.length} required missing`} />
          )}
        </div>
      </div>
      <LinearProgress variant="determinate" value={report.percent} color={color} className="h-2 rounded" />
    </div>
  );
}
