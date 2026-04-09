import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-[#050a18] px-4">
      {/* Animated gradient orb */}
      <div
        aria-hidden
        className="
          pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2
          h-[600px] w-[600px] rounded-full
          bg-[radial-gradient(circle,rgba(99,102,241,0.15)_0%,rgba(99,102,241,0.05)_40%,transparent_70%)]
          animate-pulse
        "
      />

      <div className="relative z-10 w-full max-w-md">
        {/* Logo + wordmark */}
        <div className="mb-8 flex flex-col items-center gap-3">
          <img src="/logo.png" alt="Continuum" className="h-12 w-auto" />
          <span className="text-xl font-bold tracking-tight text-white">Continuum</span>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-white/[0.06] bg-slate-900/80 p-8 shadow-2xl backdrop-blur-sm">
          {children}
        </div>
      </div>
    </div>
  );
}
