components/onboarding/UploadExportForm.tsx
import React, { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fileUploadSchema } from '@/lib/onboarding/validation';
import { uploadExport } from '@/lib/onboarding/api';
import { loadOnboardingState, saveOnboardingState } from '@/lib/onboarding/storage';
import {
  SUPPORTED_FILE_TYPES,
  MAX_FILE_SIZE_MB,
  MAX_FILE_SIZE_BYTES,
} from '@/lib/onboarding/types';

interface UploadExportFormProps {
  onSuccess: (jobId: string) => void;
}

type DragState = 'idle' | 'over' | 'rejected';

interface FileValidationError {
  message: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(type: string): React.ReactNode {
  if (type === 'application/json') {
    return (
      <svg className="w-8 h-8 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    );
  }
  if (type === 'application/zip') {
    return (
      <svg className="w-8 h-8 text-yellow-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
      </svg>
    );
  }
  return (
    <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
}

export function UploadExportForm({ onSuccess }: UploadExportFormProps): JSX.Element {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragState, setDragState] = useState<DragState>('idle');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const validateFile = useCallback((file: File): string | null => {
    const result = fileUploadSchema.safeParse({ file });
    if (!result.success) {
      return result.error.errors[0]?.message ?? 'Invalid file';
    }
    return null;
  }, []);

  const handleFileSelected = useCallback((file: File) => {
    setValidationError(null);
    setUploadError(null);
    const error = validateFile(file);
    if (error) {
      setValidationError(error);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }, [validateFile]);

  const handleDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const items = Array.from(e.dataTransfer.items);
    const hasFile = items.some((item) => item.kind === 'file');
    if (hasFile) {
      setDragState('over');
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragState !== 'over') {
      setDragState('over');
    }
  }, [dragState]);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    // Only reset if leaving the drop zone itself, not a child element
    const relatedTarget = e.relatedTarget as Node | null;
    if (!e.currentTarget.contains(relatedTarget)) {
      setDragState('idle');
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragState('idle');

    const files = Array.from(e.dataTransfer.files);
    if (files.length === 0) return;

    if (files.length > 1) {
      setValidationError('Please upload only one file at a time.');
      return;
    }

    handleFileSelected(files[0]);
  }, [handleFileSelected]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    handleFileSelected(files[0]);
    // Reset input so same file can be re-selected if needed
    e.target.value = '';
  }, [handleFileSelected]);

  const handleRemoveFile = useCallback(() => {
    setSelectedFile(null);
    setValidationError(null);
    setUploadError(null);
  }, []);

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInputRef.current?.click();
    }
  }, []);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedFile) {
      setValidationError('Please select a file to upload.');
      return;
    }

    const state = loadOnboardingState();
    if (!state?.userId || !state?.token) {
      setUploadError('Session expired. Please sign in again.');
      setTimeout(() => router.push('/onboarding/signup'), 2000);
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadProgress(0);

    // Simulate progress while uploading (XHR progress is complex with fetch)
    const progressInterval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 85) {
          clearInterval(progressInterval);
          return prev;
        }
        return prev + Math.random() * 15;
      });
    }, 300);

    try {
      const result = await uploadExport(selectedFile, state.userId, state.token);
      clearInterval(progressInterval);
      setUploadProgress(100);

      saveOnboardingState({
        extractionJobId: result.jobId,
        currentStep: 'extraction-progress',
      });

      // Small delay to show 100% before navigating
      setTimeout(() => {
        onSuccess(result.jobId);
      }, 400);
    } catch (err: unknown) {
      clearInterval(progressInterval);
      setIsUploading(false);
      setUploadProgress(0);
      if (err && typeof err === 'object' && 'message' in err) {
        setUploadError((err as { message: string }).message);
      } else {
        setUploadError('Upload failed. Please try again.');
      }
    }
  }, [selectedFile, router, onSuccess]);

  const dropZoneBorderClass =
    dragState === 'over'
      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/20'
      : dragState === 'rejected'
      ? 'border-red-400 bg-red-50 dark:bg-red-950/20'
      : selectedFile
      ? 'border-green-400 bg-green-50 dark:bg-green-950/20'
      : 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:border-indigo-400 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/10';

  const acceptedTypes = SUPPORTED_FILE_TYPES.join(',');

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-gray-900 dark:text-white">
          Upload your ChatGPT export
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Export your conversation history from ChatGPT and upload it here. We'll analyze it to build your personal AI bridge profile.
        </p>
      </div>

      {/* How to export instructions */}
      <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4">
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0 mt-0.5">
            <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-blue-800 dark:text-blue-300">How to export from ChatGPT</p>
            <ol className="text-sm text-blue-700 dark:text-blue-400 space-y-0.5 list-decimal list-inside">
              <li>Go to ChatGPT → Settings → Data Controls</li>
              <li>Click <strong>"Export data"</strong> and confirm</li>
              <li>Check your email for the download link</li>
              <li>Upload the <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded text-xs">.zip</code> or <code className="bg-blue-100 dark:bg-blue-900 px-1 rounded text-xs">conversations.json</code> file here</li>
            </ol>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Drop Zone */}
        {!selectedFile ? (
          <div
            role="button"
            tabIndex={0}
            aria-label="File upload drop zone. Click or press Enter to browse files, or drag and drop a file here."
            className={`
              relative w-full rounded-xl border-2 border-dashed transition-colors duration-150 cursor-pointer
              focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2
              ${dropZoneBorderClass}
            `}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={handleBrowseClick}
            onKeyDown={handleKeyDown}
          >
            <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
              {dragState === 'over' ? (
                <>
                  <div className="w-16 h-16 rounded-full bg-indigo-100 dark:bg-indigo-900/40 flex items-center justify-center mb-4">
                    <svg className="w-8 h-8 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                  </div>
                  <p className="text-lg font-medium text-indigo-600 dark:text-indigo-400">Release to upload</p>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center mb-4">
                    <svg className="w-8 h-8 text-gray-400 dark:text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                  </div>
                  <p className="text-base font-medium text-gray-700 dark:text-gray-300">
                    Drag & drop your file here
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">or</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBrowseClick();
                    }}
                    className="mt-2 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 underline underline-offset-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded"
                  >
                    Browse files
                  </button>
                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-4">
                    Accepted formats: JSON, TXT, ZIP · Max size: {MAX_FILE_SIZE_MB}MB
                  </p>
                </>
              )}
            </div>
          </div>
        ) : (
          /* Selected File Preview */
          <div className={`rounded-xl border-2 border-dashed transition-colors duration-150 ${dropZoneBorderClass} p-4`}>
            <div className="flex items-center gap-4">
              <div className="flex-shrink-0">
                {getFileIcon(selectedFile.type)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {formatFileSize(selectedFile.size)}
                  {selectedFile.type && (
                    <span className="ml-2 capitalize">
                      · {selectedFile.type.split('/')[1]?.toUpperCase()}
                    </span>
                  )}
                </p>
              </div>
              {!isUploading && (
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  aria-label="Remove selected file"
                  className="flex-shrink-0 p-1.5 rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>

            {/* Upload Progress */}
            {isUploading && (
              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-gray-600 dark:text-gray-400">
                  <span>
                    {uploadProgress < 100 ? 'Uploading…' : 'Processing…'}
                  </span>
                  <span>{Math.round(Math.min(uploadProgress, 100))}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(Math.min(uploadProgress, 100))}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Upload progress"
                  className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden"
                >
                  <div
                    className="h-full bg-indigo-500 rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${Math.min(uploadProgress, 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Change file link (when not uploading) */}
            {!isUploading && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={handleBrowseClick}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded"
                >
                  Choose a different file
                </button>
              </div>
            )}
          </div>
        )}

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept={acceptedTypes}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
          onChange={handleInputChange}
        />

        {/* Validation Error */}
        {validationError && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 p-3"
          >
            <svg className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm text-red-700 dark:text-red-400">{validationError}</p>
          </div>
        )}

        {/* Upload Error */}
        {uploadError && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 p-3"
          >
            <svg className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className="flex-1">
              <p className="text-sm font-medium text-red-700 dark:text-red-400">Upload failed</p>
              <p className="text-sm text-red-600 dark:text-red-500 mt-0.5">{uploadError}</p>
            </div>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              aria-label="Dismiss error"
              className="flex-shrink-0 text-red-400 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-500 rounded"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {/* Accepted formats info (shown when no file selected or error) */}
        {!selectedFile && !validationError && (
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'JSON', ext: '.json', color: 'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800' },
              { label: 'ZIP', ext: '.zip', color: 'bg-yellow-50 dark:bg-yellow-950/30 text-yellow-700 dark:text-yellow-400 border-yellow-200 dark:border-yellow-800' },
              { label: 'TXT', ext: '.txt', color: 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-700' },
            ].map(({ label, ext, color }) => (
              <span
                key={ext}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${color}`}
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                {label}
              </span>
            ))}
            <span className="inline-flex items-center text-xs text-gray-400 dark:text-gray-500">
              Max {MAX_FILE_SIZE_MB}MB
            </span>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={!selectedFile || isUploading || !!validationError}
          aria-busy={isUploading}
          className={`
            w-full flex items-center justify-center gap-2 rounded-lg px-6 py-3 text-sm font-semibold
            transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2
            ${(!selectedFile || isUploading || !!validationError)
              ? 'bg-gray-100 dark:bg-gray-700 text-gray-400 dark:text-gray-500 cursor-not-allowed'
              : 'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white shadow-sm hover:shadow-md'
            }
          `}
        >
          {isUploading ? (
            <>
              <svg
                className="w-4 h-4 animate-spin"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Uploading…
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              Upload & Analyze
            </>
          )}
        </button>

        {/* Privacy note */}
        <p className="text-center text-xs text-gray-400 dark:text-gray-500">
          <svg className="w-3.5 h-3.5 inline mr-1 mb-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          Your data is encrypted in transit and never shared with third parties.
        </p>
      </form>

      {/* Skip option */}
      <div className="text-center">
        <button
          type="button"
          disabled={isUploading}
          onClick={() => {
            saveOnboardingState({ currentStep: 'extraction-progress' });
            router.push('/onboarding/extraction-progress');
          }}
          className="text-sm text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400 underline underline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded transition-colors"
        >
          Skip for now
        </button>
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
          You can upload your export later from settings.
        </p>
      </div>
    </div>
  );
}