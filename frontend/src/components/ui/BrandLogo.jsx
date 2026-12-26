import { Link } from 'react-router-dom';
import { Briefcase } from 'lucide-react';

export default function BrandLogo({ dark = false, to = '/' }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 group">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm transition group-hover:bg-emerald-500">
        <Briefcase className="h-5 w-5" />
      </span>
      <div className="leading-none">
        <span className={`block text-lg font-extrabold tracking-tight ${dark ? 'text-white' : 'text-slate-900'}`}>
          Gig<span className="text-emerald-600">Forge</span>
        </span>
        <span className={`block text-[10px] font-semibold uppercase tracking-widest ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
          LG-7 Marketplace
        </span>
      </div>
    </Link>
  );
}
