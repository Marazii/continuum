import React from 'react';
import type { SensitivityCategory } from '../../lib/context-guard/types';

interface SensitivityBadgeProps {
  category: SensitivityCategory;
  isSensitive: boolean;
}

const categoryConfig: Record<
  SensitivityCategory,
  { bg: string; text: string; label: string }
> = {
  none: {
    bg: 'bg-gray-100',
    text: 'text-gray-500',
    label: 'None',
  },
  health: {
    bg: 'bg-red-100',
    text: 'text-red-700',
    label: 'Health',
  },
  political_views: {
    bg: 'bg-blue-100',
    text: 'text-blue-700',
    label: 'Political Views',
  },
  relationships: {
    bg: 'bg-pink-100',
    text: 'text-pink-700',
    label: 'Relationships',
  },
  religion: {
    bg: 'bg-purple-100',
    text: 'text-purple-700',
    label: 'Religion',
  },
};

export function SensitivityBadge({
  category,
  isSensitive,
}: SensitivityBadgeProps): JSX.Element | null {
  if (!isSensitive) {
    return null;
  }

  const config = categoryConfig[category] ?? categoryConfig['none'];

  return (
    <span
      className={[
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
        config.bg,
        config.text,
      ].join(' ')}
      title={`Sensitivity: ${config.label}`}
    >
      {config.label}
    </span>
  );
}