import Link from "next/link";

export default function AuthErrorPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">That sign-in link didn&apos;t work</h1>
      <p className="text-muted-foreground">
        It may have expired or already been used. Links work once and only for
        a short time.
      </p>
      <Link href="/sign-in" className="font-medium underline">
        Send a new link
      </Link>
    </main>
  );
}
