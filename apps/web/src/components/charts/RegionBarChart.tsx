import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer } from "recharts";
import { regionsBar } from "../../data/mock";
export default function RegionBarChart() {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={regionsBar} layout="vertical">
        <XAxis type="number" fontSize={10} /><YAxis type="category" dataKey="r" fontSize={10} width={90} />
        <Bar dataKey="v" fill="#f26a10" />
      </BarChart>
    </ResponsiveContainer>
  );
}
