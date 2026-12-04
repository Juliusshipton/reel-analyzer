"use client"

import { useState } from 'react';
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export function ResetForm() {
    const [isComplete, setIsComplete] = useState(false);
    const [resetError, setResetError] = useState<string | null>(null);

    const supabase = createClient();

    const resetPassword = async (formData: FormData) => {
        const newPassword = String(formData.get("password") ?? "").trim();
        const confirmPassword = String(formData.get("confirmPassword") ?? "").trim();
    
        if (!newPassword || !confirmPassword) {
            setResetError("All fields required.");
            return;
        }
        if (newPassword !== confirmPassword) {
            setResetError("New passwords do not match.");
            return;
        }
    
        const { error } = await supabase.auth.updateUser({
            password: newPassword
        });
    
        if (error) {
            setResetError(error.message);
            return;
        }

        setIsComplete(true);
    };

    return (
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-6 space-y-1">
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                    Reset Password
                </h1>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {isComplete ? "Your password has been reset." : "Enter your new password."}
                </p>
            </div>
            {!isComplete && (
                <form
                    action={resetPassword}
                    className="space-y-4"
                >
                    <Field
                        id="password"
                        label="Password"
                        type="password"
                        autoComplete="new-password"
                    />
                    <Field
                        id="confirmPassword"
                        label="Confirm password"
                        type="password"
                        autoComplete="new-password"
                    />

                    {(resetError) && (
                        <p
                            role="alert"
                            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-400"
                        >
                            {resetError}
                        </p>
                    )}

                    <button
                        type="submit"
                        className="flex h-10 w-full items-center justify-center rounded-md bg-zinc-900 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
                    >
                        Reset Password
                    </button>
                </form>
            )}
            <p className="mt-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Don't need to reset your password?{" "}
                <Link
                    href="/"
                    className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                    Sign in
                </Link>
            </p>
        </div>
    )
};

function Field({
  id,
  label,
  ...inputProps
}: {
  id: string;
  label: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
      >
        {label}
      </label>
      <input
        id={id}
        name={id}
        required
        className="block h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50 dark:focus:border-zinc-300 dark:focus:ring-zinc-300"
        {...inputProps}
      />
    </div>
  );
}