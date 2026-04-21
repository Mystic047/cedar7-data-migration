import { Icon } from '@iconify/react';

type Step = { label: string; completed: boolean; active: boolean };

type StepIndicatorProps = {
  steps: Step[];
};

export function StepIndicator({ steps }: StepIndicatorProps) {
  return (
    <div className="flex items-center gap-1">
      {steps.map((step, i) => (
        <div key={step.label} className="flex items-center">
          <div
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
              step.active
                ? 'bg-green-100 text-green-800'
                : step.completed
                  ? 'bg-gray-100 text-gray-600'
                  : 'text-gray-400'
            }`}
          >
            {step.completed ? (
              <Icon icon="mdi:check-circle" className="text-green-600" />
            ) : (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-current/10 text-[10px]">
                {i + 1}
              </span>
            )}
            {step.label}
          </div>
          {i < steps.length - 1 && (
            <Icon icon="mdi:chevron-right" className="mx-1 text-gray-300" />
          )}
        </div>
      ))}
    </div>
  );
}
