components/enterprise/ConfidenceScoreMeter.tsx
import React from 'react';

interface ConfidenceScoreMeterProps {
  score: number; // 0.0 – 1.0
  label?: string;
  showLabel?: boolean;
  height?: 'sm' | 'md' | 'lg';
}

function getBarColor(score: number): string {
  if (score > 0.75) {
    return 'bg-red-500';
  } else if (score >= 0.5) {
    return 'bg-yellow-400';
  } else {
    return 'bg-green-500';
  }
}

function getTextColor(score: number): string {
  if (score > 0.75) {
    return 'text-red-600';
  } else if (score >= 0.5) {
    return 'text-yellow-600';
  } else {
    return 'text-green-600';
  }
}

function getTrackColor(score: number): string {
  if (score > 0.75) {
    return 'bg-red-100';
  } else if (score >= 0.5) {
    return 'bg-yellow-100';
  } else {
    return 'bg-green-100';
  }
}

function getHeightClass(height: 'sm' | 'md' | 'lg'): string {
  switch (height) {
    case 'sm':
      return 'h-1.5';
    case 'lg':
      return 'h-4';
    case 'md':
    default:
      return 'h-2.5';
  }
}

const ConfidenceScoreMeter: React.FC<ConfidenceScoreMeterProps> = ({
  score,
  label,
  showLabel = true,
  height = 'md',
}) => {
  // Clamp score between 0 and 1
  const clampedScore = Math.min(1, Math.max(0, score));
  const percentage = Math.round(clampedScore * 100);

  const barColor = getBarColor(clampedScore);
  const textColor = getTextColor(clampedScore);
  const trackColor = getTrackColor(clampedScore);
  const heightClass = getHeightClass(height);

  const displayLabel = label ?? `${percentage}% confidence`;

  return (
    <div className="w-full" role="meter" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100} aria-label={displayLabel}>
      {showLabel && (
        <div className="flex items-center justify-between mb-1">
          <span className={`text-sm font-medium ${textColor}`}>
            {displayLabel}
          </span>
          <span className={`text-xs font-semibold tabular-nums ${textColor}`}>
            {percentage}%
          </span>
        </div>
      )}
      <div
        className={`w-full rounded-full overflow-hidden ${trackColor} ${heightClass}`}
        aria-hidden="true"
      >
        <div
          className={`${heightClass} rounded-full transition-all duration-500 ease-out ${barColor}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
};

export default ConfidenceScoreMeter;