import type { ReactNode } from "react";
export default function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
      <div><h1>{title}</h1>{subtitle && <p className="sub">{subtitle}</p>}</div>
      {action}
    </div>
  );
}
