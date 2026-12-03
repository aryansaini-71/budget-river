"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { sendMagicLink, type SignInState } from "./actions";

const initialState: SignInState = { status: "idle" };

export function SignInForm() {
  // useActionState runs the server action on submit and gives back its result.
  const [state, formAction, pending] = useActionState(sendMagicLink, initialState);

  if (state.status === "sent") {
    return (
      <p role="status" className="rounded-lg bg-muted p-4">
        Check <strong>{state.email}</strong> for a sign-in link. You can close
        this page.
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm font-medium">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        // After an error React resets the form; put the typed email back.
        key={state.status === "error" ? state.email : "empty"}
        defaultValue={state.status === "error" ? state.email : ""}
        className="h-12 rounded-lg border border-input bg-background px-3 text-base"
      />
      {state.status === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <Button type="submit" size="lg" className="h-12" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </Button>
    </form>
  );
}
