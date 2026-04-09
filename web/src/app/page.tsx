'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import {
  ArrowRight,
  Shield,
  Zap,
  Globe,
  Brain,
  RefreshCw,
  Lock,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

/* ─── Feature Slides ────────────────────────────────────────────────── */

const SLIDES = [
  {
    tag: 'Identity',
    title: 'Your AI Identity, Portable',
    description:
      'Continuum captures everything AI models learn about you — preferences, facts, communication style — and makes it portable across every model you use.',
    icon: Brain,
    color: '#8B5CF6',
    visual: (
      <div className="relative w-full h-48 flex items-center justify-center">
        {/* Orb visualization */}
        {[120, 95, 70, 50, 32].map((size, i) => (
          <motion.div
            key={i}
            className="absolute rounded-full border"
            style={{
              width: size,
              height: size,
              borderColor: ['#3B82F6', '#8B5CF6', '#06B6D4', '#F59E0B', '#F43F5E'][i],
              opacity: 0.4 + i * 0.12,
            }}
            animate={{ rotate: i % 2 === 0 ? 360 : -360 }}
            transition={{ duration: 8 + i * 4, repeat: Infinity, ease: 'linear' }}
          />
        ))}
        <motion.div
          className="absolute w-4 h-4 rounded-full"
          style={{ background: 'linear-gradient(135deg, #3B82F6, #8B5CF6)' }}
          animate={{ scale: [1, 1.3, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
        />
      </div>
    ),
  },
  {
    tag: 'Migration',
    title: 'One-Click Migration',
    description:
      'Moving from ChatGPT to Claude? Continuum extracts your context from one model and injects it into another — automatically, using API keys. No copy-paste.',
    icon: Zap,
    color: '#3B82F6',
    visual: (
      <div className="relative w-full h-48 flex items-center justify-center gap-6">
        {/* Source model */}
        <motion.div
          className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-bold"
          style={{ background: 'rgba(16,163,127,0.15)', border: '1px solid rgba(16,163,127,0.3)' }}
          animate={{ x: [0, -4, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          G
        </motion.div>
        {/* Arrow stream */}
        <div className="flex items-center gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.div
              key={i}
              className="w-2 h-2 rounded-full bg-accent-blue"
              animate={{ opacity: [0.2, 1, 0.2], x: [0, 6, 12] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </div>
        {/* Continuum hub */}
        <motion.div
          className="w-12 h-12 rounded-full flex items-center justify-center"
          style={{ background: 'linear-gradient(135deg, #3B82F6, #8B5CF6)', boxShadow: '0 0 20px rgba(59,130,246,0.4)' }}
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 1.5, repeat: Infinity }}
        >
          <RefreshCw className="w-5 h-5 text-white" />
        </motion.div>
        {/* Arrow stream */}
        <div className="flex items-center gap-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <motion.div
              key={i}
              className="w-2 h-2 rounded-full bg-accent-violet"
              animate={{ opacity: [0.2, 1, 0.2], x: [0, 6, 12] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </div>
        {/* Target model */}
        <motion.div
          className="w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-bold"
          style={{ background: 'rgba(217,119,87,0.15)', border: '1px solid rgba(217,119,87,0.3)' }}
          animate={{ x: [0, 4, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          C
        </motion.div>
      </div>
    ),
  },
  {
    tag: 'Sync',
    title: 'Always In Sync',
    description:
      'Continuum syncs your context across all connected models every hour. Work in Claude, switch to Gemini — it already knows what you were doing.',
    icon: RefreshCw,
    color: '#06B6D4',
    visual: (
      <div className="relative w-full h-48 flex items-center justify-center">
        {/* Central hub */}
        <motion.div
          className="absolute w-14 h-14 rounded-full flex items-center justify-center z-10"
          style={{ background: 'linear-gradient(135deg, #06B6D4, #3B82F6)' }}
          animate={{ rotate: 360 }}
          transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
        >
          <RefreshCw className="w-6 h-6 text-white" />
        </motion.div>
        {/* Orbiting models */}
        {['G', 'C', 'Ge'].map((label, i) => {
          const angle = (i * 120 - 90) * (Math.PI / 180);
          const radius = 70;
          return (
            <motion.div
              key={label}
              className="absolute w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold glass"
              style={{ left: `calc(50% + ${Math.cos(angle) * radius}px - 20px)`, top: `calc(50% + ${Math.sin(angle) * radius}px - 20px)` }}
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 2, repeat: Infinity, delay: i * 0.6 }}
            >
              {label}
            </motion.div>
          );
        })}
        {/* Connection lines */}
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="absolute w-px h-12 bg-gradient-to-b from-transparent via-accent-cyan/30 to-transparent"
            style={{ transform: `rotate(${i * 120}deg)`, transformOrigin: 'center' }}
            animate={{ opacity: [0.2, 0.6, 0.2] }}
            transition={{ duration: 2, repeat: Infinity, delay: i * 0.4 }}
          />
        ))}
      </div>
    ),
  },
  {
    tag: 'Privacy',
    title: 'ContextGuard',
    description:
      'See exactly what each model knows about you. Edit, redact, or delete any data point. Full transparency and control over your AI identity.',
    icon: Shield,
    color: '#10B981',
    visual: (
      <div className="w-full h-48 flex items-center justify-center">
        <div className="space-y-2 w-64">
          {[
            { label: 'Name', value: 'Maya Arazi', source: 'ChatGPT', color: '#10A37F' },
            { label: 'Role', value: 'Founder & CEO', source: 'Claude', color: '#D97757' },
            { label: 'Stack', value: 'React, TypeScript', source: 'ChatGPT', color: '#10A37F' },
          ].map((item, i) => (
            <motion.div
              key={item.label}
              className="flex items-center justify-between px-3 py-2 rounded-lg glass"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.3, duration: 0.4 }}
            >
              <div className="flex items-center gap-2">
                <Lock className="w-3 h-3 text-success" />
                <span className="text-xs text-text-secondary">{item.label}</span>
                <span className="text-sm text-text-primary">{item.value}</span>
              </div>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: `${item.color}20`, color: item.color }}>
                {item.source}
              </span>
            </motion.div>
          ))}
        </div>
      </div>
    ),
  },
  {
    tag: 'Models',
    title: 'Every Model, One Identity',
    description:
      'Connect ChatGPT, Claude, Gemini, and more. Your preferences, work context, and communication style follow you everywhere.',
    icon: Globe,
    color: '#F59E0B',
    visual: (
      <div className="w-full h-48 flex items-center justify-center">
        <div className="flex gap-4">
          {[
            { name: 'ChatGPT', color: '#10A37F', letter: 'G' },
            { name: 'Claude', color: '#D97757', letter: 'C' },
            { name: 'Gemini', color: '#4285F4', letter: 'Ge' },
            { name: 'Perplexity', color: '#20B8CD', letter: 'P' },
          ].map((model, i) => (
            <motion.div
              key={model.name}
              className="flex flex-col items-center gap-2"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.15 }}
            >
              <motion.div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-bold"
                style={{ background: `${model.color}18`, border: `1px solid ${model.color}40` }}
                whileHover={{ scale: 1.1, boxShadow: `0 0 20px ${model.color}30` }}
              >
                {model.letter}
              </motion.div>
              <span className="text-[10px] text-text-muted">{model.name}</span>
            </motion.div>
          ))}
        </div>
      </div>
    ),
  },
];

/* ─── Landing Page ──────────────────────────────────────────────────── */

export default function LandingPage() {
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState(1);

  const goTo = useCallback((index: number) => {
    setDirection(index > current ? 1 : -1);
    setCurrent(index);
  }, [current]);

  const next = useCallback(() => {
    setDirection(1);
    setCurrent((c) => (c + 1) % SLIDES.length);
  }, []);

  const prev = useCallback(() => {
    setDirection(-1);
    setCurrent((c) => (c - 1 + SLIDES.length) % SLIDES.length);
  }, []);

  // Auto-advance every 6 seconds
  useEffect(() => {
    const timer = setInterval(next, 6000);
    return () => clearInterval(timer);
  }, [next]);

  const slide = SLIDES[current];

  const slideVariants = {
    enter: (dir: number) => ({ x: dir > 0 ? 200 : -200, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (dir: number) => ({ x: dir > 0 ? -200 : 200, opacity: 0 }),
  };

  return (
    <div className="min-h-dvh bg-navy-950 flex flex-col overflow-hidden">
      {/* Background glow */}
      <div className="fixed inset-0 pointer-events-none">
        <div
          className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full opacity-[0.07]"
          style={{ background: `radial-gradient(circle, ${slide.color}, transparent 70%)`, transition: 'background 1s ease' }}
        />
      </div>

      {/* ── Nav ─────────────────────────────────────────── */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-5 max-w-6xl mx-auto w-full">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="Continuum" className="h-9 w-auto" />
          <span className="text-lg font-semibold text-text-primary tracking-tight">Continuum</span>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="px-4 py-2 text-sm text-text-secondary hover:text-text-primary transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="px-5 py-2 text-sm font-medium rounded-xl bg-gradient-to-r from-accent-blue to-accent-violet text-white hover:opacity-90 transition-opacity"
          >
            Get started
          </Link>
        </div>
      </nav>

      {/* ── Hero ────────────────────────────────────────── */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 -mt-8">
        {/* Headline */}
        <motion.div
          className="text-center mb-10"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight mb-4">
            <span className="gradient-text">Own Your AI Identity</span>
          </h1>
          <p className="text-text-secondary text-lg sm:text-xl max-w-xl mx-auto leading-relaxed">
            Your preferences, context, and personality — portable across every AI model you use.
          </p>
        </motion.div>

        {/* ── Slide Carousel ────────────────────────────── */}
        <div className="w-full max-w-2xl mx-auto">
          <div className="glass rounded-2xl p-6 sm:p-8 relative overflow-hidden min-h-[380px] flex flex-col">
            {/* Tag + Nav */}
            <div className="flex items-center justify-between mb-4">
              <motion.span
                key={slide.tag}
                className="text-xs font-semibold px-3 py-1 rounded-full"
                style={{ background: `${slide.color}18`, color: slide.color }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                {slide.tag}
              </motion.span>
              <div className="flex items-center gap-2">
                <button onClick={prev} className="p-1.5 rounded-lg hover:bg-white/[0.06] transition-colors text-text-muted hover:text-text-primary">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button onClick={next} className="p-1.5 rounded-lg hover:bg-white/[0.06] transition-colors text-text-muted hover:text-text-primary">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Slide Content */}
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={current}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.35, ease: 'easeInOut' }}
                className="flex-1 flex flex-col"
              >
                {/* Visual */}
                {slide.visual}

                {/* Text */}
                <div className="mt-4">
                  <h2 className="text-xl sm:text-2xl font-bold text-text-primary mb-2">{slide.title}</h2>
                  <p className="text-sm sm:text-base text-text-secondary leading-relaxed">{slide.description}</p>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Progress dots */}
            <div className="flex items-center justify-center gap-2 mt-6">
              {SLIDES.map((_, i) => (
                <button
                  key={i}
                  onClick={() => goTo(i)}
                  className="relative h-1.5 rounded-full transition-all duration-300"
                  style={{ width: i === current ? 28 : 8, background: i === current ? slide.color : 'rgba(255,255,255,0.12)' }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* CTA */}
        <motion.div
          className="mt-8 flex flex-col items-center gap-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
        >
          <Link
            href="/register"
            className="group flex items-center gap-2 px-8 py-3.5 rounded-xl bg-gradient-to-r from-accent-blue to-accent-violet text-white font-medium text-base hover:opacity-90 transition-opacity"
          >
            Get Started Free
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
          <p className="text-xs text-text-muted">
            No credit card required &middot; Works with ChatGPT, Claude, Gemini
          </p>
        </motion.div>
      </main>

      {/* ── Footer ──────────────────────────────────────── */}
      <footer className="relative z-10 text-center py-6 text-xs text-text-muted">
        &copy; {new Date().getFullYear()} Continuum &middot; AI Identity Portability
      </footer>
    </div>
  );
}
