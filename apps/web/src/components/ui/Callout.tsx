import type { ReactNode } from "react";
export default function Callout({ children, tone }: { children: ReactNode; tone?: 'blue' | 'amber' | 'green' | 'red'; }) {
  return <div className={`callout ${tone ?? ""}`}>{children}</div>;
}
