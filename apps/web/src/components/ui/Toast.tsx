import { useEffect } from "react";
import { CheckCircle2 } from "lucide-react";
export default function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 2200); return () => clearTimeout(t); }, [onDone]);
  return <div className="toast"><CheckCircle2 size={14} style={{ verticalAlign: -2 }} /> {message}</div>;
}
