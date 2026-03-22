"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";

interface ExportArchiveButtonProps {
  className?: string;
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token =
    localStorage.getItem("token") ||
    localStorage.getItem("auth_token") ||
    localStorage.getItem("access_token") ||
    "";
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

function Spinner() {
  return (
    <span
      className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2 align-middle"
      aria-hidden="true"
    />
  );
}

export default function ExportArchiveButton({
  className,
}: ExportArchiveButtonProps): JSX.Element {
  const [modalOpen, setModalOpen] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const firstFocusableRef = useRef<HTMLInputElement>(null);
  const downloadAnchorRef = useRef<HTMLAnchorElement>(null);

  const passphraseValid =
    passphrase.length >= 8 && passphrase === confirmPassphrase;

  const openModal = useCallback(() => {
    setPassphrase("");
    setConfirmPassphrase("");
    setError(null);
    setLoading(false);
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    if (loading) return;
    setModalOpen(false);
    setPassphrase("");
    setConfirmPassphrase("");
    setError(null);
  }, [loading]);

  // Focus trap and initial focus
  useEffect(() => {
    if (modalOpen && firstFocusableRef.current) {
      firstFocusableRef.current.focus();
    }
  }, [modalOpen]);

  // Trap focus within modal
  useEffect(() => {
    if (!modalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeModal();
        return;
      }
      if (e.key !== "Tab") return;

      const modal = modalRef.current;
      if (!modal) return;

      const focusableSelectors =
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
      const focusableElements = Array.from(
        modal.querySelectorAll<HTMLElement>(focusableSelectors)
      );

      if (focusableElements.length === 0) return;

      const firstEl = focusableElements[0];
      const lastEl = focusableElements[focusableElements.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        }
      } else {
        if (document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [modalOpen, closeModal]);

  const handleDownload = useCallback(async () => {
    if (!passphraseValid) return;

    setLoading(true);
    setError(null);

    try {
      const authHeaders = getAuthHeaders();
      const response = await fetch("/api/export/lmef", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ passphrase }),
      });

      if (!response.ok) {
        let errorMessage = `Export failed: ${response.status} ${response.statusText}`;
        try {
          const errorData = await response.json();
          if (errorData?.message || errorData?.error) {
            errorMessage = errorData.message || errorData.error;
          }
        } catch {
          // ignore JSON parse errors; use default message
        }
        throw new Error(errorMessage);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      const anchor = downloadAnchorRef.current;
      if (anchor) {
        anchor.href = objectUrl;
        anchor.download = "profile.lmef.enc";
        anchor.click();
      }

      setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
      }, 10000);

      setModalOpen(false);
      setPassphrase("");
      setConfirmPassphrase("");
      setError(null);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "An unexpected error occurred.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [passphraseValid, passphrase]);

  const passphrasesMismatch =
    confirmPassphrase.length > 0 && passphrase !== confirmPassphrase;
  const passphraseTooShort =
    passphrase.length > 0 && passphrase.length < 8;

  return (
    <>
      {/* Hidden anchor for programmatic download */}
      <a ref={downloadAnchorRef} className="hidden" aria-hidden="true" />

      <button
        type="button"
        onClick={openModal}
        aria-label="Download Encrypted Archive (.lmef.enc)"
        className={`inline-flex items-center justify-center px-4 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-medium rounded-lg shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ${
          className ?? ""
        }`}
      >
        <svg
          className="w-4 h-4 mr-2 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z"
          />
        </svg>
        Download Encrypted Archive (.lmef.enc)
      </button>

      {/* Modal overlay */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            ref={modalRef}
            className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 p-6 flex flex-col gap-5"
          >
            {/* Modal header */}
            <div className="flex items-center justify-between">
              <h2
                id="export-modal-title"
                className="text-xl font-semibold text-gray-900"
              >
                Protect Your Export
              </h2>
              <button
                type="button"
                onClick={closeModal}
                disabled={loading}
                aria-label="Close modal"
                className="text-gray-400 hover:text-gray-600 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Description */}
            <p className="text-sm text-gray-600">
              Your archive will be encrypted with this passphrase. Make sure to
              store it safely — it cannot be recovered.
            </p>

            {/* Passphrase field */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="export-passphrase"
                className="text-sm font-medium text-gray-700"
              >
                Passphrase
              </label>
              <input
                ref={firstFocusableRef}
                id="export-passphrase"
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                minLength={8}
                disabled={loading}
                placeholder="At least 8 characters"
                aria-label="Passphrase"
                aria-describedby={
                  passphraseTooShort ? "passphrase-hint" : undefined
                }
                className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed ${
                  passphraseTooShort
                    ? "border-red-400 focus:ring-red-400"
                    : "border-gray-300"
                }`}
              />
              {passphraseTooShort && (
                <p id="passphrase-hint" className="text-xs text-red-600 mt-0.5">
                  Passphrase must be at least 8 characters.
                </p>
              )}
            </div>

            {/* Confirm passphrase field */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="export-confirm-passphrase"
                className="text-sm font-medium text-gray-700"
              >
                Confirm Passphrase
              </label>
              <input
                id="export-confirm-passphrase"
                type="password"
                value={confirmPassphrase}
                onChange={(e) => setConfirmPassphrase(e.target.value)}
                minLength={8}
                disabled={loading}
                placeholder="Re-enter passphrase"
                aria-label="Confirm Passphrase"
                aria-describedby={
                  passphrasesMismatch ? "confirm-passphrase-hint" : undefined
                }
                className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed ${
                  passphrasesMismatch
                    ? "border-red-400 focus:ring-red-400"
                    : "border-gray-300"
                }`}
              />
              {passphrasesMismatch && (
                <p
                  id="confirm-passphrase-hint"
                  className="text-xs text-red-600 mt-0.5"
                >
                  Passphrases do not match.
                </p>
              )}
            </div>

            {/* Error display */}
            {error && (
              <div
                role="alert"
                className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
              >
                <span className="font-medium">Error: </span>
                {error}
              </div>
            )}

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={closeModal}
                disabled={loading}
                aria-label="Cancel and close modal"
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 active:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!passphraseValid || loading}
                aria-label="Download encrypted archive"
                className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 transition-colors"
              >
                {loading ? (
                  <>
                    <Spinner />
                    Downloading…
                  </>
                ) : (
                  <>
                    <svg
                      className="w-4 h-4 mr-1.5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                      />
                    </svg>
                    Download
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}