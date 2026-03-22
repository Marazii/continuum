import React from 'react';

type EnrollmentStatus = 'enrolled' | 'pending' | 'not_enrolled';

interface EmployeeStatusBadgeProps {
  status: EnrollmentStatus;
  className?: string;
}

const STATUS_CONFIG: Record<
  EnrollmentStatus,
  { label: string; classes: string }
> = {
  enrolled: {
    label: 'Enrolled',
    classes:
      'bg-green-100 text-green-800 border border-green-200',
  },
  pending: {
    label: 'Pending',
    classes:
      'bg-yellow-100 text-yellow-800 border border-yellow-200',
  },
  not_enrolled: {
    label: 'Not Enrolled',
    classes:
      'bg-gray-100 text-gray-600 border border-gray-200',
  },
};

const EmployeeStatusBadge: React.FC<EmployeeStatusBadgeProps> = ({
  status,
  className = '',
}) => {
  const config = STATUS_CONFIG[status] ?? STATUS_CONFIG['not_enrolled'];

  return (
    <span
      className={[
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium leading-4 whitespace-nowrap select-none',
        config.classes,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={`Enrollment status: ${config.label}`}
    >
      <span
        className={[
          'inline-block w-1.5 h-1.5 rounded-full mr-1.5 flex-shrink-0',
          status === 'enrolled'
            ? 'bg-green-500'
            : status === 'pending'
            ? 'bg-yellow-500'
            : 'bg-gray-400',
        ].join(' ')}
        aria-hidden="true"
      />
      {config.label}
    </span>
  );
};

export default EmployeeStatusBadge;
export type { EnrollmentStatus, EmployeeStatusBadgeProps };