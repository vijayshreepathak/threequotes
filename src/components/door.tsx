"use client";
import Link from "next/link";
import { useActionState, useRef } from "react";
import { signInAction, signUpAction } from "@/app/actions";

export function SignIn({ next, demo }: { next: string; demo: { email: string; password: string } }) {
  const [state, action, busy] = useActionState(signInAction, { message: "", email: "" });
  const form = useRef<HTMLFormElement>(null);
  return (
    <>
      <form action={action} ref={form}>
        <input type="hidden" name="next" value={next} />
        <label className="field"><span>Email</span><input className="input" name="email" type="email" autoComplete="username" required defaultValue={state.email} key={state.email} /></label>
        <label className="field"><span>Password</span><input className="input" name="password" type="password" autoComplete="current-password" required /></label>
        {state.message && <p className="bad" role="alert">{state.message}</p>}
        <button className="btn" disabled={busy}>{busy ? "Signing in" : "Sign in"}</button>
      </form>
      <div className="note">
        <p>Just looking? The demo account has sample requests in it, one with sealed quotes ready to open.</p>
        <p className="small" style={{ margin: ".4rem 0 .6rem" }}>{demo.email}<br />{demo.password}</p>
        <button className="btn quiet sm" type="button" disabled={busy} onClick={() => {
          const f = form.current!;
          (f.elements.namedItem("email") as HTMLInputElement).value = demo.email;
          (f.elements.namedItem("password") as HTMLInputElement).value = demo.password;
          f.requestSubmit();
        }}>Open the demo account</button>
      </div>
      <p className="small">New here? <Link href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></p>
    </>
  );
}

export function SignUp({ next }: { next: string }) {
  const [state, action, busy] = useActionState(signUpAction, { message: "", values: {} as Record<string, string> });
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="field"><span>{label}</span><input className="input" name={name} required defaultValue={state.values[name]} key={`${name}${state.values[name] ?? ""}`} {...props} /></label>
  );
  return (
    <>
      <form action={action}>
        <input type="hidden" name="next" value={next} />
        {field("name", "Your name", { autoComplete: "name", maxLength: 80 })}
        {field("company", "Company, as vendors should see it", { autoComplete: "organization", maxLength: 80 })}
        {field("email", "Work email", { type: "email", autoComplete: "email", maxLength: 200 })}
        {field("password", "Password, at least 8 characters", { type: "password", autoComplete: "new-password", minLength: 8, maxLength: 200 })}
        {state.message && <p className="bad" role="alert">{state.message}</p>}
        <button className="btn" disabled={busy}>{busy ? "Creating account" : "Create account"}</button>
      </form>
      <p className="small">Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></p>
    </>
  );
}
