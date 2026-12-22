interface KpiCardProps {
  label: string;
  value: string | number;
  color?: "orange" | "blue" | "green" | "red";
  tone?: "orange" | "blue" | "green" | "red";
  note?: string;
}

export default function KpiCard({
  label,
  value,
  color,
  tone,
  note,
}: KpiCardProps) {
  return (
    <div className={`card kpi ${color ?? tone ?? ""}`}>
      <div className="l">{label}</div>
      <div className="v">{value}</div>

      {note && (
        <div
          style={{
            fontSize: 10,
            color: "var(--muted)",
            marginTop: 4,
          }}
        >
          {note}
        </div>
      )}
    </div>
  );
}
