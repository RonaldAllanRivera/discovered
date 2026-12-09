import type { ReportItem } from '@/core';

export default function NeedsLookPanel({ items }: { items: ReportItem[] }) {
  if (items.length === 0) {
    return (
      <p className="px-5 py-6 text-ink sm:px-6">
        Nothing needs a look. Every row could be read and sorted.
      </p>
    );
  }

  const th = 'px-3 py-2.5 font-semibold text-ink first:pl-4 last:pr-4';
  const td = 'px-3 py-3 align-top first:pl-4 last:pr-4';

  return (
    <div className="px-5 py-5 sm:px-6">
      <p className="max-w-[46rem] text-steel">
        These rows aren&apos;t on anyone&apos;s email. Check each one in Discovered. Row numbers match the
        spreadsheet, where the header is row 1.
      </p>
      <div className="mt-4 overflow-x-auto rounded-md border border-rule">
        <table className="w-full min-w-[44rem] border-collapse text-left text-[0.95rem]">
          <thead className="border-b border-rule bg-tray">
            <tr>
              <th scope="col" className={`${th} w-16`}>Row</th>
              <th scope="col" className={th}>Candidate</th>
              <th scope="col" className={th}>Job</th>
              <th scope="col" className={th}>Status as written</th>
              <th scope="col" className={`${th} w-[38%]`}>Reason</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => {
              const extra = it.app.notes.filter((n) => !it.reason.includes(n.text));
              return (
                <tr key={`${it.app.rowNumber}-${i}`} className="border-b border-rule last:border-b-0">
                  <td className={`${td} tabular-nums text-steel`}>{it.app.rowNumber}</td>
                  <td className={`${td} font-semibold`}>
                    {it.app.name.trim() || <span className="font-normal text-steel">(blank)</span>}
                  </td>
                  <td className={td}>{it.app.job || <span className="text-steel">(blank)</span>}</td>
                  <td className={td}>{it.app.statusRaw || <span className="text-steel">(blank)</span>}</td>
                  <td className={td}>
                    {it.reason}
                    {extra.map((n) => (
                      <span key={n.text} className="mt-1 block text-sm text-steel">
                        {n.text}
                      </span>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
