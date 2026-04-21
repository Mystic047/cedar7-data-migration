import type { PermissionFlag, ProbeResult } from '@/api/types';
import { Icon } from '@iconify/react';

const FLAGS: PermissionFlag[] = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE'];

export function PermissionMatrix({ result }: { result: ProbeResult }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center gap-3">
        <Icon
          icon={result.connected ? 'mdi:check-circle' : 'mdi:alert-circle'}
          className={result.connected ? 'text-green-600' : 'text-red-600'}
          width={24}
        />
        <span className="font-medium">
          {result.connected ? 'Connected' : 'Connection failed'}
        </span>
        <span className="text-sm text-gray-500">({result.latencyMs} ms)</span>
      </div>

      {result.serverVersion && (
        <p className="mb-3 text-xs text-gray-500">{result.serverVersion}</p>
      )}

      {result.error && (
        <p className="mb-3 rounded bg-red-50 p-2 text-sm text-red-700">{result.error}</p>
      )}

      <div className="grid grid-cols-5 gap-2">
        {FLAGS.map((flag) => {
          const ok = result.permissions[flag];
          return (
            <div
              key={flag}
              className={`flex flex-col items-center rounded border p-3 ${
                ok ? 'border-green-300 bg-green-50' : 'border-gray-200 bg-gray-50'
              }`}
            >
              <Icon
                icon={ok ? 'mdi:check' : 'mdi:close'}
                className={ok ? 'text-green-600' : 'text-gray-400'}
                width={20}
              />
              <span className="mt-1 text-xs font-medium">{flag}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
