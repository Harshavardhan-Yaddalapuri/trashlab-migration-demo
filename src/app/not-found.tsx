import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
      <p className="text-lg font-semibold text-slate-800">We couldn&apos;t find that page.</p>
      <p className="mt-2 text-sm text-slate-500">It may have moved, or the link might be off.</p>
      <Link
        href="/"
        className="btn mt-6"
      >
        Back to home
      </Link>
    </div>
  );
}
