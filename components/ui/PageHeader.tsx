/** Small label over a large title; an optional control sits on the title's baseline. */
export default function PageHeader({
  label,
  title,
  right,
  titleTestId,
}: {
  label: string;
  title: string;
  right?: React.ReactNode;
  titleTestId?: string;
}) {
  return (
    <header className="flex items-end justify-between gap-3 px-1">
      <div className="min-w-0">
        <p className="label-xs">{label}</p>
        <h1 className="num mt-0.5 truncate text-[1.7rem] font-bold leading-tight tracking-tight" data-testid={titleTestId}>
          {title}
        </h1>
      </div>
      {right && <div className="shrink-0 pb-1">{right}</div>}
    </header>
  );
}
