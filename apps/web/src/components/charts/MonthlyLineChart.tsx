import { LineChart, Line, XAxis, YAxis, CartesianGrid, Legend, ResponsiveContainer } from "recharts";
import { monthly } from "../../data/mock";

export default function MonthlyLineChart({ series }: { series: { key: "ventes" | "verifiees" | "validees"; color: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={monthly}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="m" fontSize={10} /><YAxis fontSize={10} />
        <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
        {series.map((s) => <Line key={s.key} dataKey={s.key} stroke={s.color} type="monotone" strokeWidth={2} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}
