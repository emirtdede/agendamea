import React from 'react';

export interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  testId?: string;
  id?: string;
}

export const ToggleSwitch = React.memo(function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
  size = 'md',
  testId,
  id,
}: ToggleSwitchProps) {
  const isSm = size === 'sm';
  const trackClass = isSm ? 'h-[18px] w-8' : 'h-[22px] w-10';
  const thumbClass = isSm ? 'h-3 w-3' : 'h-3.5 w-3.5';
  const translateClass = checked
    ? isSm
      ? 'translate-x-4 rtl:-translate-x-4'
      : 'translate-x-[21px] rtl:-translate-x-[21px]'
    : isSm
      ? 'translate-x-[2px] rtl:-translate-x-[2px]'
      : 'translate-x-[3px] rtl:-translate-x-[3px]';

  return (
    <button
      type="button"
      id={id}
      role="switch"
      data-testid={testId}
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`ag-toggle-track relative inline-flex ${trackClass} shrink-0 cursor-pointer items-center rounded-full disabled:cursor-not-allowed disabled:opacity-45 ${
        checked ? 'app-accent-bg' : ''
      }`}
    >
      <span
        aria-hidden="true"
        data-checked={checked ? 'true' : 'false'}
        className={`ag-toggle-thumb inline-block ${thumbClass} transform rounded-full ${translateClass}`}
      />
    </button>
  );
});
