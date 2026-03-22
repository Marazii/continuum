components/persona-vault/PersonaCard.tsx
import React, { useState, useCallback } from 'react';
import { Persona } from '@/types/persona';
import { IsolationIndicator } from './IsolationIndicator';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Spinner } from '@/components/ui/Spinner';
import { Modal } from '@/components/ui/Modal';
import { Card } from '@/components/ui/Card';

interface PersonaCardProps {
  persona: Persona;
  isActive: boolean;
  onActivate: (id: string) => void;
  onViewDetail: (id: string) => void;
  onDelete: (id: string) => void;
  isSwitching: boolean;
}

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);

  if (diffSecs < 60) return 'just now';
  if (diffMins < 60) return `${diffMins} minute${diffMins !== 1 ? 's' : ''} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
  if (diffDays < 7) return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
  if (diffWeeks < 4) return `${diffWeeks} week${diffWeeks !== 1 ? 's' : ''} ago`;
  if (diffMonths < 12) return `${diffMonths} month${diffMonths !== 1 ? 's' : ''} ago`;
  return `${diffYears} year${diffYears !== 1 ? 's' : ''} ago`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || name.trim() === '') return '?';
  if (parts.length === 1) {
    return parts[0].substring(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getContrastColor(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#1a1a1a' : '#ffffff';
}

// Trash icon SVG
const TrashIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
    />
  </svg>
);

// Eye icon SVG
const EyeIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
    />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
    />
  </svg>
);

// Lightning/Activate icon SVG
const ActivateIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth={2}
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M13 10V3L4 14h7v7l9-11h-7z"
    />
  </svg>
);

export const PersonaCard: React.FC<PersonaCardProps> = ({
  persona,
  isActive,
  onActivate,
  onViewDetail,
  onDelete,
  isSwitching,
}) => {
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const initials = getInitials(persona.name);
  const textColor = getContrastColor(persona.avatarColor);
  const relativeTime = formatRelativeTime(persona.lmefProfile.lastUpdated);

  const handleActivateClick = useCallback(() => {
    if (!isActive && !isSwitching) {
      onActivate(persona.id);
    }
  }, [isActive, isSwitching, onActivate, persona.id]);

  const handleViewDetailClick = useCallback(() => {
    onViewDetail(persona.id);
  }, [onViewDetail, persona.id]);

  const handleDeleteClick = useCallback(() => {
    setIsDeleteModalOpen(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    setIsDeleting(true);
    try {
      await onDelete(persona.id);
    } finally {
      setIsDeleting(false);
      setIsDeleteModalOpen(false);
    }
  }, [onDelete, persona.id]);

  const handleDeleteCancel = useCallback(() => {
    setIsDeleteModalOpen(false);
  }, []);

  const isolationStatus = persona.lmefProfile ? 'verified' : 'pending';

  return (
    <>
      <Card
        className={`
          relative flex flex-col gap-4 p-5 rounded-xl border transition-all duration-200
          ${isActive
            ? 'border-emerald-500 bg-emerald-50/30 dark:bg-emerald-900/10 shadow-md shadow-emerald-500/10'
            : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:border-gray-300 dark:hover:border-gray-600 hover:shadow-sm'
          }
        `}
      >
        {/* Top section: Avatar + Name + Active badge + Delete button */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Avatar */}
            <div
              className="flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center text-sm font-bold shadow-sm select-none"
              style={{
                backgroundColor: persona.avatarColor,
                color: textColor,
              }}
              aria-label={`Avatar for ${persona.name}`}
            >
              {initials}
            </div>

            {/* Name + Active badge */}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  className="text-base font-semibold text-gray-900 dark:text-gray-100 truncate max-w-[160px]"
                  title={persona.name}
                >
                  {persona.name}
                </h3>
                {isActive && (
                  <Badge
                    variant="success"
                    className="text-xs px-2 py-0.5 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-700 rounded-full font-medium"
                  >
                    Active
                  </Badge>
                )}
              </div>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                Created {formatRelativeTime(persona.createdAt)}
              </p>
            </div>
          </div>

          {/* Delete button */}
          <IconButton
            aria-label={`Delete persona ${persona.name}`}
            onClick={handleDeleteClick}
            disabled={isActive || isDeleting}
            title={isActive ? 'Cannot delete the active persona' : `Delete ${persona.name}`}
            className={`
              flex-shrink-0 p-1.5 rounded-lg transition-colors
              ${isActive
                ? 'text-gray-300 dark:text-gray-600 cursor-not-allowed'
                : 'text-gray-400 dark:text-gray-500 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20'
              }
            `}
          >
            <TrashIcon className="w-4 h-4" />
          </IconButton>
        </div>

        {/* LMEF Stats */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-400 dark:bg-blue-500 flex-shrink-0" />
              <span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">
                  {persona.lmefProfile.factualProfileCount.toLocaleString()}
                </span>{' '}
                facts
              </span>
            </span>
            <span className="text-gray-300 dark:text-gray-600">·</span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-violet-400 dark:bg-violet-500 flex-shrink-0" />
              <span>
                <span className="font-semibold text-gray-800 dark:text-gray-200">
                  {persona.lmefProfile.knowledgeGraphNodeCount.toLocaleString()}
                </span>{' '}
                nodes
              </span>
            </span>
          </div>

          {/* LMEF Profile completion indicators */}
          <div className="flex items-center gap-2 flex-wrap">
            <ProfileTag
              label="Reasoning"
              active={persona.lmefProfile.reasoningStyleSet}
            />
            <ProfileTag
              label="Communication"
              active={persona.lmefProfile.communicationProfileSet}
            />
            <ProfileTag
              label="Emotional"
              active={persona.lmefProfile.emotionalFingerprintSet}
            />
          </div>

          {/* Last updated */}
          <p className="text-xs text-gray-400 dark:text-gray-500">
            LMEF updated {relativeTime}
          </p>
        </div>

        {/* Isolation Indicator */}
        <div className="pt-1 border-t border-gray-100 dark:border-gray-800">
          <IsolationIndicator
            status={isolationStatus as any}
            variant="compact"
          />
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 mt-auto pt-1">
          {/* Activate button */}
          <Button
            onClick={handleActivateClick}
            disabled={isActive || isSwitching}
            variant={isActive ? 'ghost' : 'primary'}
            size="sm"
            className={`
              flex items-center gap-1.5 flex-1 justify-center font-medium transition-all
              ${isActive
                ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 cursor-default border border-emerald-200 dark:border-emerald-700'
                : 'bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white shadow-sm'
              }
            `}
            aria-label={isActive ? `${persona.name} is currently active` : `Activate ${persona.name}`}
          >
            {isSwitching && !isActive ? (
              <>
                <Spinner size="sm" className="text-white" />
                <span>Activating…</span>
              </>
            ) : isActive ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Active</span>
              </>
            ) : (
              <>
                <ActivateIcon className="w-3.5 h-3.5" />
                <span>Activate</span>
              </>
            )}
          </Button>

          {/* View details button */}
          <Button
            onClick={handleViewDetailClick}
            variant="ghost"
            size="sm"
            className="flex items-center gap-1.5 px-3 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg font-medium transition-colors"
            aria-label={`View details for ${persona.name}`}
          >
            <EyeIcon className="w-3.5 h-3.5" />
            <span>Details</span>
          </Button>
        </div>
      </Card>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleteModalOpen}
        onClose={handleDeleteCancel}
        title="Delete Persona"
        className="max-w-md"
      >
        <div className="flex flex-col gap-5">
          {/* Warning icon + message */}
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
              <svg
                className="w-5 h-5 text-red-600 dark:text-red-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                Are you sure you want to delete{' '}
                <span className="font-semibold">"{persona.name}"</span>?
              </p>
              <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
                This will permanently delete this persona and all associated LMEF profile data,
                preferences, and isolation records. This action cannot be undone.
              </p>
            </div>
          </div>

          {/* Persona preview in modal */}
          <div className="flex items-center gap-3 p-3 rounded-lg bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
              style={{
                backgroundColor: persona.avatarColor,
                color: textColor,
              }}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                {persona.name}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {persona.lmefProfile.factualProfileCount} facts · {persona.lmefProfile.knowledgeGraphNodeCount} nodes
              </p>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3">
            <Button
              onClick={handleDeleteCancel}
              variant="ghost"
              size="sm"
              disabled={isDeleting}
              className="text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg font-medium px-4"
            >
              Cancel
            </Button>
            <Button
              onClick={handleDeleteConfirm}
              variant="danger"
              size="sm"
              disabled={isDeleting}
              className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600 text-white rounded-lg font-medium px-4 shadow-sm disabled:opacity-60"
              aria-label={`Confirm deletion of ${persona.name}`}
            >
              {isDeleting ? (
                <>
                  <Spinner size="sm" className="text-white" />
                  <span>Deleting…</span>
                </>
              ) : (
                <>
                  <TrashIcon className="w-4 h-4" />
                  <span>Delete Persona</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
};

// Small helper component for LMEF profile completion tags
interface ProfileTagProps {
  label: string;
  active: boolean;
}

const ProfileTag: React.FC<ProfileTagProps> = ({ label, active }) => (
  <span
    className={`
      inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium border
      ${active
        ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800'
        : 'bg-gray-50 dark:bg-gray-800 text-gray-400 dark:text-gray-600 border-gray-200 dark:border-gray-700'
      }
    `}
    title={active ? `${label} profile is set` : `${label} profile not yet configured`}
  >
    <span
      className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
        active ? 'bg-blue-500 dark:bg-blue-400' : 'bg-gray-300 dark:bg-gray-600'
      }`}
    />
    {label}
  </span>
);

export default PersonaCard;