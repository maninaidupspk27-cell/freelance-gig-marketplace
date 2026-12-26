import { Link } from 'react-router-dom';
import { Calendar, Users, ArrowRight, Paperclip } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { formatCurrency, formatDate } from '../../utils/format';

export default function GigCard({ gig }) {
  return (
    <article className="card group flex flex-col p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-elevated">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to={`/gigs/${gig.id}`}
            className="block text-base font-bold text-slate-900 transition group-hover:text-emerald-700 line-clamp-2"
          >
            {gig.title}
          </Link>
          <p className="mt-1 text-xs text-slate-500">
            Posted by <span className="font-semibold text-slate-700">{gig.client_name}</span>
          </p>
        </div>
        <StatusBadge status={gig.status} />
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-600 line-clamp-2 flex-1">
        {gig.description}
      </p>

      {Array.isArray(gig.skills) && gig.skills.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {gig.skills.slice(0, 4).map((skill) => (
            <span
              key={skill.id}
              className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              {skill.name}
            </span>
          ))}
          {gig.skills.length > 4 && (
            <span className="rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-500">
              +{gig.skills.length - 4} more
            </span>
          )}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Budget</p>
          <p className="text-lg font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(gig.budget)}
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          {gig.attachment_path && (
            <span className="inline-flex items-center gap-1" title="Has brief attachment">
              <Paperclip className="h-3.5 w-3.5" />
            </span>
          )}
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Users className="h-3.5 w-3.5" />
            {gig.bid_count ?? 0} bid{gig.bid_count === 1 ? '' : 's'}
          </span>
          {gig.deadline && (
            <span className="hidden sm:inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {formatDate(gig.deadline)}
            </span>
          )}
        </div>

        <Link
          to={`/gigs/${gig.id}`}
          className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800"
        >
          View
          <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}
