'use client';

import React, { useMemo } from 'react';
import type { ConsentEvent } from '../../lib/context-guard/types';

interface ConsentTimelineProps {
  events: ConsentEvent[];
}

type BadgeColor = {
  bg: string;
  text: string;
  border: string;
};

const EVENT_TYPE_COLORS: Record<ConsentEvent['eventType'], BadgeColor> = {
  shared: {
    bg: 'bg-blue-100',
    text: 'text-blue-700',
    border: 'border-blue-300',
  },
  migrated: {
    bg: 'bg-indigo-100',
    text: 'text-indigo-700',
    border: 'border-indigo-300',
  },
  deleted: {
    bg: 'bg-red-100',
    text: 'text-red-700',
    border: 'border-red-300',
  },
  redacted: {
    bg: 'bg-orange-100',
    text: 'text-orange-700',
    border: 'border-orange-300',
  },
  edited: {
    bg: 'bg-yellow-100',
    text: 'text-yellow-700',
    border: 'border-yellow-300',
  },
  consented: {
    bg: 'bg-green-100',
    text: 'text-green-700',
    border: 'border-green-300',
  },
};

const ACTOR_COLORS: Record<ConsentEvent['actorType'], BadgeColor> = {
  user: {
    bg: 'bg-violet-100',
    text: 'text-violet-700',
    border: 'border-violet-300',
  },
  system: {
    bg: 'bg-gray-100',
    text: 'text-gray-600',
    border: 'border-gray-300',
  },
};

const DIMENSION_LABELS: Record<string, string> = {
  factual_profile: 'Factual Profile',
  reasoning_style: 'Reasoning Style',
  communication_profile: 'Communication Profile',
  knowledge_graph: 'Knowledge Graph',
  emotional_fingerprint: 'Emotional Fingerprint',
};

function formatDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const time = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return { date, time };
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1).replace(/_/g, ' ');
}

function EventTypeBadge({ eventType }: { eventType: ConsentEvent['eventType'] }) {
  const colors = EVENT_TYPE_COLORS[eventType] ?? EVENT_TYPE_COLORS.consented;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${colors.bg} ${colors.text} ${colors.border}`}
    >
      {capitalize(eventType)}
    </span>
  );
}

function ActorBadge({ actorType }: { actorType: ConsentEvent['actorType'] }) {
  const colors = ACTOR_COLORS[actorType] ?? ACTOR_COLORS.system;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${colors.bg} ${colors.text} ${colors.border}`}
    >
      {capitalize(actorType)}
    </span>
  );
}

function EventDot({ eventType }: { eventType: ConsentEvent['eventType'] }) {
  const dotColors: Record<ConsentEvent['eventType'], string> = {
    shared: 'bg-blue-500',
    migrated: 'bg-indigo-500',
    deleted: 'bg-red-500',
    redacted: 'bg-orange-500',
    edited: 'bg-yellow-500',
    consented: 'bg-green-500',
  };
  const color = dotColors[eventType] ?? 'bg-gray-400';
  return (
    <div
      className={`w-3 h-3 rounded-full ${color} ring-2 ring-white shadow-sm flex-shrink-0`}
      aria-hidden="true"
    />
  );
}

function EventCard({ event, isLast }: { event: ConsentEvent; isLast: boolean }) {
  const { date, time } = formatDateTime(event.timestamp);

  return (
    <div className="flex gap-0 items-stretch">
      {/* Left: timestamp */}
      <div className="w-32 flex-shrink-0 pt-1 pr-4 text-right">
        <p className="text-xs font-semibold text-gray-700 leading-tight">{date}</p>
        <p className="text-xs text-gray-400 leading-tight mt-0.5">{time}</p>
      </div>

      {/* Center: connector */}
      <div className="flex flex-col items-center w-6 flex-shrink-0">
        <EventDot eventType={event.eventType} />
        {!isLast && (
          <div className="flex-1 w-px bg-gray-200 mt-1" aria-hidden="true" />
        )}
      </div>

      {/* Right: event card */}
      <div className={`flex-1 pl-4 ${isLast ? 'pb-0' : 'pb-6'}`}>
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-4 hover:shadow-md transition-shadow duration-150">
          {/* Header row */}
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <EventTypeBadge eventType={event.eventType} />
            <ActorBadge actorType={event.actorType} />
            {event.eventId && (
              <span className="text-xs text-gray-400 font-mono ml-auto">
                #{(event.id ?? '').slice(0, 8)}
              </span>
            )}
            {event.id && !event.eventId && (
              <span className="text-xs text-gray-400 font-mono ml-auto">
                #{event.id.slice(0, 8)}
              </span>
            )}
          </div>

          {/* Detail */}
          <p className="text-sm text-gray-800 leading-relaxed mb-2">{event.detail}</p>

          {/* Metadata chips */}
          <div className="flex flex-wrap gap-2 mt-2">
            {event.dimension && (
              <MetaChip
                label="Dimension"
                value={DIMENSION_LABELS[event.dimension] ?? capitalize(event.dimension)}
                colorClass="bg-slate-50 text-slate-600 border-slate-200"
              />
            )}
            {event.elementKey && (
              <MetaChip
                label="Element"
                value={event.elementKey}
                colorClass="bg-teal-50 text-teal-700 border-teal-200"
                mono
              />
            )}
            {event.targetModel && (
              <MetaChip
                label="Target model"
                value={event.targetModel}
                colorClass="bg-purple-50 text-purple-700 border-purple-200"
              />
            )}
            {event.elementId && (
              <MetaChip
                label="Element ID"
                value={event.elementId.slice(0, 12) + '…'}
                colorClass="bg-gray-50 text-gray-500 border-gray-200"
                mono
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MetaChip({
  label,
  value,
  colorClass,
  mono = false,
}: {
  label: string;
  value: string;
  colorClass: string;
  mono?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs ${colorClass}`}
    >
      <span className="font-medium opacity-75">{label}:</span>
      <span className={mono ? 'font-mono' : ''}>{value}</span>
    </span>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-4">
        <svg
          className="w-6 h-6 text-gray-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </div>
      <p className="text-sm font-medium text-gray-600">No consent events yet</p>
      <p className="text-xs text-gray-400 mt-1">
        Events will appear here as your context is shared, edited, or deleted.
      </p>
    </div>
  );
}

function TimelineGroupHeader({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <div className="h-px flex-1 bg-gray-100" />
      <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest whitespace-nowrap">
        {label}
      </span>
      <div className="h-px flex-1 bg-gray-100" />
    </div>
  );
}

function groupEventsByMonth(events: ConsentEvent[]): Map<string, ConsentEvent[]> {
  const groups = new Map<string, ConsentEvent[]>();
  for (const event of events) {
    const d = new Date(event.timestamp);
    const key = d.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key)!.push(event);
  }
  return groups;
}

export function ConsentTimeline({ events }: ConsentTimelineProps): JSX.Element {
  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()),
    [events]
  );

  const groupedEvents = useMemo(() => groupEventsByMonth(sortedEvents), [sortedEvents]);

  if (sortedEvents.length === 0) {
    return <EmptyState />;
  }

  return (
    <div className="w-full max-w-3xl mx-auto">
      {/* Summary bar */}
      <div className="flex items-center gap-4 mb-8 p-4 bg-gray-50 rounded-lg border border-gray-200 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">Total events:</span>
          <span className="text-sm font-semibold text-gray-800">{sortedEvents.length}</span>
        </div>
        <div className="h-4 w-px bg-gray-200 hidden sm:block" />
        {/* Event type breakdown */}
        <div className="flex flex-wrap gap-2">
          {(Object.keys(EVENT_TYPE_COLORS) as ConsentEvent['eventType'][]).map((type) => {
            const count = sortedEvents.filter((e) => e.eventType === type).length;
            if (count === 0) return null;
            const colors = EVENT_TYPE_COLORS[type];
            return (
              <span
                key={type}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${colors.bg} ${colors.text} ${colors.border}`}
              >
                {capitalize(type)} <span className="font-bold">{count}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Timeline grouped by month */}
      <div>
        {Array.from(groupedEvents.entries()).map(([monthLabel, monthEvents]) => (
          <div key={monthLabel} className="mb-8">
            <TimelineGroupHeader label={monthLabel} />
            <div>
              {monthEvents.map((event, idx) => (
                <EventCard
                  key={event.id}
                  event={event}
                  isLast={idx === monthEvents.length - 1}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="mt-4 pt-4 border-t border-gray-100 text-center">
        <p className="text-xs text-gray-400">
          Showing all {sortedEvents.length} event{sortedEvents.length !== 1 ? 's' : ''} · Sorted
          oldest to newest
        </p>
      </div>
    </div>
  );
}

export default ConsentTimeline;