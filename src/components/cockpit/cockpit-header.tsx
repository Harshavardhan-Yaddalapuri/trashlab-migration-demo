import Link from "next/link";

/** The one bar every screen shares: TrashLab's logo, where you are, and one action. */
export function CockpitHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="bar">
      <Link href="/">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/trashlab-logo.svg" alt="TrashLab" />
      </Link>
      <span>Migration</span>
      {children && <div>{children}</div>}
    </header>
  );
}
