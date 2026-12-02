"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { USER_ROLE_OPTIONS, USER_ROLES } from "@/lib/userRoles";

const fieldClasses =
  "min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-sky-400 focus:ring-4 focus:ring-sky-100";

export default function SignInPage() {
  const [role, setRole] = useState(USER_ROLES.ADMIN);
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const callbackUrl =
        new URLSearchParams(window.location.search).get("callbackUrl") || "/";
      const result = await signIn("credentials", {
        role,
        loginId,
        password,
        redirect: false,
        callbackUrl,
      });

      if (!result || result.error) {
        setError("The role, ID, or password is incorrect.");
        setIsSubmitting(false);
        return;
      }

      window.location.assign(result.url || "/");
    } catch {
      setError("Unable to sign in. Please try again.");
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-4">
      <section className="grid w-full max-w-md gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <p className="m-0 text-xs font-bold uppercase tracking-[0.12em] text-sky-600">
            MaxPay
          </p>
          <h1 className="mb-0 mt-2 text-2xl font-bold text-slate-900">
            Sign in to your account
          </h1>
          <p className="mb-0 mt-2 text-sm text-slate-500">
            Use your role-specific email or numeric ID.
          </p>
        </div>

        <form className="grid gap-4" onSubmit={submit}>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Role
            <select
              className={fieldClasses}
              onChange={(event) => setRole(event.target.value)}
              value={role}
            >
              {USER_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            {role === USER_ROLES.ADMIN ? "Admin email" : "Numeric ID"}
            <input
              autoComplete="username"
              className={fieldClasses}
              onChange={(event) => setLoginId(event.target.value)}
              required
              type={role === USER_ROLES.ADMIN ? "email" : "text"}
              value={loginId}
            />
          </label>
          <label className="grid gap-1.5 text-xs font-semibold text-slate-700">
            Password
            <input
              autoComplete="current-password"
              className={fieldClasses}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          {error && (
            <p
              className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              role="alert"
            >
              {error}
            </p>
          )}
          <button
            className="min-h-11 rounded-lg bg-sky-600 px-4 text-sm font-semibold text-white hover:bg-sky-700 disabled:cursor-wait disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
