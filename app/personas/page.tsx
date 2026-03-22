'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MobileTopBar } from '@/components/MobileTopBar';

interface Persona {
  id: string;
  name: string;
  description: string;
  avatar: string;
  isActive: boolean;
  contextCount: number;
  tags: string[];
  lastUsed: string;
}

const MOCK_PERSONAS: Persona[] = [
  {
    id: '1',
    name: 'Professional',
    description: 'Work-focused persona for business communications and productivity tasks.',
    avatar: '💼',
    isActive: true,
    contextCount: 24,
    tags: ['Work', 'Business', 'Productivity'],
    lastUsed: '2 minutes ago',
  },
  {
    id: '2',
    name: 'Creative',
    description: 'Artistic and imaginative persona for creative projects and brainstorming.',
    avatar: '🎨',
    isActive: false,
    contextCount: 15,
    tags: ['Art', 'Design', 'Writing'],
    lastUsed: '3 hours ago',
  },
  {
    id: '3',
    name: 'Research',
    description: 'Analytical persona optimized for deep research and academic work.',
    avatar: '🔬',
    isActive: false,
    contextCount: 31,
    tags: ['Research', 'Academic', 'Analysis'],
    lastUsed: 'Yesterday',
  },
  {
    id: '4',
    name: 'Personal',
    description: 'Casual persona for everyday personal tasks and leisure activities.',
    avatar: '🏡',
    isActive: false,
    contextCount: 8,
    tags: ['Personal', 'Casual', 'Life'],
    lastUsed: '2 days ago',
  },
  {
    id: '5',
    name: 'Fitness',
    description: 'Health and wellness persona focused on fitness goals and nutrition.',
    avatar: '💪',
    isActive: false,
    contextCount: 12,
    tags: ['Health', 'Fitness', 'Wellness'],
    lastUsed: '1 week ago',
  },
  {
    id: '6',
    name: 'Finance',
    description: 'Financial planning persona for budgeting, investing, and money management.',
    avatar: '📊',
    isActive: false,
    contextCount: 19,
    tags: ['Finance', 'Investing', 'Budget'],
    lastUsed: '3 days ago',
  },
];

interface CreatePersonaFormData {
  name: string;
  description: string;
  avatar: string;
  tags: string;
}

const AVATAR_OPTIONS = ['💼', '🎨', '🔬', '🏡', '💪', '📊', '🎯', '🌍', '🎮', '📚', '🍳', '✈️'];

export default function PersonasPage() {
  const [personas, setPersonas] = useState<Persona[]>(MOCK_PERSONAS);
  const [activePersonaId, setActivePersonaId] = useState<string>('1');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedPersona, setSelectedPersona] = useState<Persona | null>(null);
  const [formData, setFormData] = useState<CreatePersonaFormData>({
    name: '',
    description: '',
    avatar: '🎯',
    tags: '',
  });
  const [formErrors, setFormErrors] = useState<Partial<CreatePersonaFormData>>({});
  const [isSwitching, setIsSwitching] = useState(false);

  const activePersona = personas.find((p) => p.id === activePersonaId);

  const handleSwitchPersona = async (personaId: string) => {
    if (personaId === activePersonaId) return;
    setIsSwitching(true);
    await new Promise((resolve) => setTimeout(resolve, 800));
    setActivePersonaId(personaId);
    setPersonas((prev) =>
      prev.map((p) => ({ ...p, isActive: p.id === personaId }))
    );
    setIsSwitching(false);
    setSelectedPersona(null);
  };

  const validateForm = (): boolean => {
    const errors: Partial<CreatePersonaFormData> = {};
    if (!formData.name.trim()) errors.name = 'Name is required';
    if (formData.name.trim().length > 50) errors.name = 'Name must be 50 characters or less';
    if (!formData.description.trim()) errors.description = 'Description is required';
    if (formData.description.trim().length > 200)
      errors.description = 'Description must be 200 characters or less';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleCreatePersona = () => {
    if (!validateForm()) return;
    const newPersona: Persona = {
      id: String(Date.now()),
      name: formData.name.trim(),
      description: formData.description.trim(),
      avatar: formData.avatar,
      isActive: false,
      contextCount: 0,
      tags: formData.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      lastUsed: 'Never',
    };
    setPersonas((prev) => [...prev, newPersona]);
    setFormData({ name: '', description: '', avatar: '🎯', tags: '' });
    setFormErrors({});
    setShowCreateForm(false);
  };

  const handleDeletePersona = (personaId: string) => {
    if (personaId === activePersonaId) return;
    setPersonas((prev) => prev.filter((p) => p.id !== personaId));
    setSelectedPersona(null);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <MobileTopBar title="PersonaVault" />

      {/* Desktop header */}
      <header className="hidden md:block bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">PersonaVault</h1>
              <p className="text-sm text-gray-500 mt-0.5">
                Manage and switch between your AI personas
              </p>
            </div>
            <Link
              href="/dashboard"
              className="text-sm text-indigo-600 hover:text-indigo-700 font-medium"
            >
              ← Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-8 mobile-page-body md:pt-8 md:pb-8">
        {/* Active persona banner */}
        {activePersona && (
          <div className="bg-indigo-600 rounded-xl p-4 md:p-6 mb-6 text-white">
            <div className="flex items-center gap-3 md:gap-4">
              <div className="text-3xl md:text-4xl flex-shrink-0">{activePersona.avatar}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium bg-white/20 px-2 py-0.5 rounded-full">
                    Active Persona
                  </span>
                </div>
                <h2 className="text-lg md:text-xl font-bold mt-1 truncate">{activePersona.name}</h2>
                <p className="text-sm text-indigo-100 mt-0.5 line-clamp-2">
                  {activePersona.description}
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-4 text-sm text-indigo-200">
              <span>{activePersona.contextCount} contexts</span>
              <span>·</span>
              <span>Last used {activePersona.lastUsed}</span>
            </div>
          </div>
        )}

        {/* Switching overlay */}
        {isSwitching && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center">
            <div className="bg-white rounded-2xl p-6 mx-4 w-full max-w-sm text-center shadow-xl">
              <div className="text-4xl mb-3 animate-pulse">🔄</div>
              <h3 className="text-lg font-semibold text-gray-900">Switching Persona...</h3>
              <p className="text-sm text-gray-500 mt-1">Updating your AI context profile</p>
              <div className="mt-4 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-600 rounded-full animate-[progress_0.8s_ease-in-out_forwards]" />
              </div>
            </div>
          </div>
        )}

        {/* Section header */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg md:text-xl font-semibold text-gray-900">
            Your Personas
            <span className="ml-2 text-sm font-normal text-gray-500">({personas.length})</span>
          </h2>
          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700 min-h-[44px] min-w-[44px] px-3"
          >
            <span className="text-lg leading-none">+</span>
            <span className="hidden sm:inline">New Persona</span>
          </button>
        </div>

        {/* Create persona form */}
        {showCreateForm && (
          <div className="bg-white rounded-xl border border-gray-200 p-4 md:p-6 mb-6 shadow-sm">
            <h3 className="text-base md:text-lg font-semibold text-gray-900 mb-4">
              Create New Persona
            </h3>
            <div className="space-y-4">
              {/* Avatar selector */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Avatar</label>
                <div className="flex flex-wrap gap-2">
                  {AVATAR_OPTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, avatar: emoji }))}
                      className={`text-2xl w-11 h-11 rounded-lg border-2 flex items-center justify-center transition-colors ${
                        formData.avatar === emoji
                          ? 'border-indigo-600 bg-indigo-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {/* Name field */}
              <div>
                <label
                  htmlFor="persona-name"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="persona-name"
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="e.g. Professional, Creative, Research..."
                  className={`w-full min-h-[44px] px-3 py-2 text-base border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent ${
                    formErrors.name ? 'border-red-500' : 'border-gray-300'
                  }`}
                />
                {formErrors.name && (
                  <p className="mt-1 text-xs text-red-600">{formErrors.name}</p>
                )}
              </div>

              {/* Description field */}
              <div>
                <label
                  htmlFor="persona-description"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="persona-description"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Describe what this persona is used for..."
                  rows={3}
                  className={`w-full px-3 py-2 text-base border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none ${
                    formErrors.description ? 'border-red-500' : 'border-gray-300'
                  }`}
                />
                {formErrors.description && (
                  <p className="mt-1 text-xs text-red-600">{formErrors.description}</p>
                )}
                <p className="mt-1 text-xs text-gray-400">
                  {formData.description.length}/200
                </p>
              </div>

              {/* Tags field */}
              <div>
                <label
                  htmlFor="persona-tags"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Tags{' '}
                  <span className="text-gray-400 font-normal">(comma-separated)</span>
                </label>
                <input
                  id="persona-tags"
                  type="text"
                  value={formData.tags}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, tags: e.target.value }))
                  }
                  placeholder="e.g. Work, Business, Productivity"
                  className="w-full min-h-[44px] px-3 py-2 text-base border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              {/* Form actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCreatePersona}
                  className="w-full sm:flex-1 min-h-[44px] px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 active:bg-indigo-800 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                >
                  Create Persona
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm(false);
                    setFormData({ name: '', description: '', avatar: '🎯', tags: '' });
                    setFormErrors({});
                  }}
                  className="w-full sm:flex-1 min-h-[44px] px-4 py-2 bg-white text-gray-700 text-sm font-semibold rounded-lg border border-gray-300 hover:bg-gray-50 active:bg-gray-100 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Persona cards grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {personas.map((persona) => {
            const isActive = persona.id === activePersonaId;
            const isSelected = selectedPersona?.id === persona.id;

            return (
              <div
                key={persona.id}
                className={`bg-white rounded-xl border-2 transition-all duration-200 overflow-hidden ${
                  isActive
                    ? 'border-indigo-600 shadow-md shadow-indigo-100'
                    : isSelected
                    ? 'border-gray-400 shadow-sm'
                    : 'border-gray-200 hover:border-gray-300 hover:shadow-sm'
                }`}
              >
                {/* Card header */}
                <div
                  className="p-4 cursor-pointer"
                  onClick={() =>
                    setSelectedPersona(isSelected ? null : persona)
                  }
                >
                  <div className="flex items-start gap-3">
                    <div className="text-3xl flex-shrink-0 w-12 h-12 flex items-center justify-center bg-gray-50 rounded-xl">
                      {persona.avatar}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-semibold text-gray-900 truncate">
                          {persona.name}
                        </h3>
                        {isActive && (
                          <span className="flex-shrink-0 text-xs font-medium bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                        {persona.description}
                      </p>
                    </div>
                  </div>

                  {/* Tags */}
                  {persona.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {persona.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="text-xs text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full"
                        >
                          {tag}
                        </span>
                      ))}
                      {persona.tags.length > 3 && (
                        <span className="text-xs text-gray-400">
                          +{persona.tags.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Stats */}
                  <div className="mt-3 flex items-center gap-3 text-xs text-gray-400">
                    <span>{persona.contextCount} contexts</span>
                    <span>·</span>
                    <span>{persona.lastUsed}</span>
                  </div>
                </div>

                {/* Expanded actions */}
                {isSelected && (
                  <div className="border-t border-gray-100 px-4 py-3 bg-gray-50 space-y-2">
                    {/* Switch button - full width on mobile */}
                    <button
                      onClick={() => handleSwitchPersona(persona.id)}
                      disabled={isActive || isSwitching}
                      className={`w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 ${
                        isActive
                          ? 'bg-indigo-100 text-indigo-400 cursor-not-allowed'
                          : 'bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800 focus:ring-indigo-500'
                      }`}
                    >
                      {isActive ? '✓ Currently Active' : `Switch to ${persona.name}`}
                    </button>

                    {/* Secondary actions */}
                    <div className="flex gap-2">
                      <button
                        className="flex-1 min-h-[44px] px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 active:bg-gray-100 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-400 focus:ring-offset-1"
                        onClick={() => {
                          /* TODO: open edit form */
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className={`flex-1 min-h-[44px] px-3 py-2 text-sm font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 ${
                          isActive
                            ? 'text-gray-300 bg-white border border-gray-100 cursor-not-allowed'
                            : 'text-red-600 bg-white border border-red-200 hover:bg-red-50 active:bg-red-100 focus:ring-red-400'
                        }`}
                        onClick={() =>
                          !isActive && handleDeletePersona(persona.id)
                        }
                        disabled={isActive}
                        title={isActive ? 'Cannot delete active persona' : 'Delete persona'}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Context profile view for active persona */}
        {activePersona && (
          <div className="mt-8">
            <h2 className="text-lg md:text-xl font-semibold text-gray-900 mb-4">
              Context Profile —{' '}
              <span className="text-indigo-600">{activePersona.name}</span>
            </h2>
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="divide-y divide-gray-100 overflow-y-auto max-h-80">
                {[
                  { label: 'Role', value: 'Senior Product Manager', category: 'Professional' },
                  { label: 'Industry', value: 'Technology / SaaS', category: 'Professional' },
                  { label: 'Communication Style', value: 'Direct and concise', category: 'Preferences' },
                  { label: 'Tools', value: 'Jira, Figma, Notion, Slack', category: 'Work' },
                  { label: 'Goals', value: 'Ship features, reduce churn', category: 'Objectives' },
                  { label: 'Timezone', value: 'PST (UTC-8)', category: 'Location' },
                  { label: 'Language', value: 'English (US)', category: 'Preferences' },
                  { label: 'Meeting Cadence', value: 'Weekly sprints, daily standups', category: 'Work' },
                ].map((item, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 min-h-[44px]"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">
                          {item.category}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-2 mt-0.5 flex-wrap">
                        <span className="text-sm font-medium text-gray-700">
                          {item.label}
                        </span>
                        <span className="text-sm text-gray-900">{item.value}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 bg-gray-50 border-t border-gray-100">
                <button className="w-full min-h-[44px] text-sm font-medium text-indigo-600 hover:text-indigo-700 focus:outline-none focus:underline">
                  View all {activePersona.contextCount} context items →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Empty state */}
        {personas.length === 0 && (
          <div className="text-center py-16 px-4">
            <div className="text-5xl mb-4">🎭</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No personas yet</h3>
            <p className="text-sm text-gray-500 mb-6 max-w-xs mx-auto">
              Create your first persona to start organizing your AI context profiles.
            </p>
            <button
              onClick={() => setShowCreateForm(true)}
              className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 active:bg-indigo-800 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            >
              + Create Persona
            </button>
          </div>
        )}
      </main>
    </div>
  );
}