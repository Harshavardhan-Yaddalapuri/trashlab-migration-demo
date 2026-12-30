"use client";

/**
 * Landing page. Shows the job itself: three rows from the sample RoutePro
 * export that are one customer, and the record they become. The rows and the
 * result are copied from sample-data/ and a real run on it. No claims about
 * go-live time or lost records, because nothing here measures them.
 *
 * No em-dashes in any user-facing text.
 */

import { useRouter } from "next/navigation";
import { CockpitHeader } from "@/components/cockpit/cockpit-header";
import { useDemoStore } from "@/components/demo/demo-store";

const ROWS = [
  ["West Removal LLC", "(734) 555-0179", "9154 Jackson Pkwy"],
  ["West Removal LLC", "+1 734 555 0179", "9154 Jackson Pkwy"],
  ["West Removal", "(734) 555-0179", "9154 jackson pkwy"],
];

export function LandingPage() {
  const router = useRouter();
  const markRunning = useDemoStore((s) => s.markRunning);

  const start = () => {
    markRunning();
    router.push("/migrate");
  };

  return (
    <div className="home">
      <CockpitHeader />
      <main>
        <div>
          <h1>Bring your old system&apos;s records into TrashLab</h1>
          <p>
            Drop in your exports. We tidy names, phones and dates, merge duplicate customers, and list what still needs
            your decision.
          </p>
          <button className="btn bright" onClick={start}>
            Add your files
          </button>
        </div>
        <section className="same" aria-label="Example from the sample data">
          <table>
            <caption>Three rows in a RoutePro export</caption>
            <tbody>
              {ROWS.map((row, i) => (
                <tr key={i}>
                  {row.map((cell) => (
                    <td key={cell}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <dl>
            <dt>One customer in TrashLab</dt>
            <dd>West Removal LLC</dd>
            <dd>(734) 555-0179, 9154 Jackson Pkwy, Pontiac</dd>
          </dl>
        </section>
      </main>
    </div>
  );
}
