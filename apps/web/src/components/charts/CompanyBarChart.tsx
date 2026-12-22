import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, ResponsiveContainer } from "recharts";
import { byCompany } from "../../data/mock";
export default function CompanyBarChart() {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={byCompany}>
        <CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" fontSize={10} /><YAxis fontSize={10} />
        <Legend iconSize={8} wrapperStyle={{ fontSize: 10 }} />
        <Bar dataKey="etiquetes" name="étiquetés" fill="#f26a10" /><Bar dataKey="ventes" fill="#1272c8" /><Bar dataKey="validees" name="validées" fill="#1f9a4e" />
      </BarChart>
    </ResponsiveContainer>
  );
}
