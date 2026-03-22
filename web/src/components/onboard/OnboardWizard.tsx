"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Mail, Lock, Eye, EyeOff } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/lib/providers/AuthProvider";
import { fadeInUp, staggerContainer, staggerItem } from "@/lib/utils/animations";

const schema = z
  .object({
    email: z.string().email("Please enter a valid email"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

interface Props {
  onComplete: () => void;
}

export function OnboardWizard({ onComplete }: Props) {
  const { register } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setApiError("");

    const result = schema.safeParse({ email, password, confirmPassword });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        const key = issue.path[0] as string;
        fieldErrors[key] = issue.message;
      });
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    try {
      await register(email, password);
      onComplete();
    } catch (err: any) {
      setApiError(err?.message ?? "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const PasswordToggle = (
    <button
      type="button"
      tabIndex={-1}
      onClick={() => setShowPassword(!showPassword)}
      className="text-text-muted hover:text-text-secondary transition-colors"
    >
      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  );

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="flex flex-col items-center"
    >
      <motion.h1
        variants={staggerItem}
        className="text-3xl md:text-4xl font-bold gradient-text text-center mb-3"
      >
        Your AI identity starts here
      </motion.h1>
      <motion.p
        variants={staggerItem}
        className="text-text-secondary text-center max-w-md mb-10"
      >
        Create your account to build a portable, private identity that works
        across every AI model.
      </motion.p>

      <motion.form
        variants={staggerItem}
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4"
      >
        {apiError && (
          <div className="rounded-lg bg-error/10 border border-error/20 px-4 py-3 text-sm text-error">
            {apiError}
          </div>
        )}

        <Input
          label="Email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          leftIcon={<Mail className="w-4 h-4" />}
          autoFocus
        />

        <Input
          label="Password"
          type={showPassword ? "text" : "password"}
          placeholder="At least 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          leftIcon={<Lock className="w-4 h-4" />}
          rightIcon={PasswordToggle}
        />

        <Input
          label="Confirm password"
          type={showPassword ? "text" : "password"}
          placeholder="Repeat your password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={errors.confirmPassword}
          leftIcon={<Lock className="w-4 h-4" />}
        />

        <Button type="submit" loading={loading} className="w-full mt-2" size="lg">
          Create Account
        </Button>
      </motion.form>

      <motion.div variants={staggerItem} className="mt-6 flex items-center gap-3 w-full max-w-sm">
        <div className="flex-1 h-px bg-white/10" />
        <span className="text-xs text-text-muted">or</span>
        <div className="flex-1 h-px bg-white/10" />
      </motion.div>

      <motion.div variants={staggerItem} className="mt-6 w-full max-w-sm">
        <Button variant="secondary" className="w-full" size="lg">
          <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="none">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
          Continue with Google
        </Button>
      </motion.div>

      <motion.p variants={staggerItem} className="mt-8 text-xs text-text-muted text-center">
        Already have an account?{" "}
        <a href="/login" className="text-accent-blue hover:underline">
          Sign in
        </a>
      </motion.p>
    </motion.div>
  );
}
