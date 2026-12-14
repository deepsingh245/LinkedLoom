/**
 * The numbers behind a chart, as a real table inside a native disclosure ("Show the numbers"), so keyboard,
 * screen-reader and browser-agent users get every value without hovering. Pair it with a chart whose summary
 * is in its accessible name.
 */
export function ChartDataTable({ caption, columns, rows, className }: {
    caption: string;
    columns: [string, ...string[]];
    rows: Array<Array<string | number>>;
    className?: string;
}) {
    return (
        <details className={`group mt-3 text-xs ${className ?? ""}`}>
            <summary className="inline-flex cursor-pointer items-center gap-1 rounded-md font-medium text-primary underline-offset-2 hover:underline">
                <span className="group-open:hidden">Show the numbers</span>
                <span className="hidden group-open:inline">Hide the numbers</span>
            </summary>
            <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[280px] text-left">
                    <caption className="sr-only">{caption}</caption>
                    <thead className="text-muted-foreground">
                        <tr className="border-b border-border">
                            {columns.map((column, index) => (
                                <th key={column} scope="col" className={`py-1.5 font-medium ${index > 0 ? "text-right" : ""}`}>{column}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {rows.map((row) => (
                            <tr key={String(row[0])}>
                                {row.map((cell, index) =>
                                    index === 0
                                        ? <th key={index} scope="row" className="py-1.5 font-normal text-foreground">{cell}</th>
                                        : <td key={index} className="py-1.5 text-right tabular-nums text-foreground">{cell}</td>,
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </details>
    );
}
