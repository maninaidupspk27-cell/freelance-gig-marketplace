import { Star } from 'lucide-react';

export default function StarRating({ value = 0, onChange, size = 'sm', showValue = false }) {
  const numeric = Number(value || 0);
  const iconClass = size === 'lg' ? 'h-6 w-6' : size === 'md' ? 'h-5 w-5' : 'h-4 w-4';

  return (
    <div className="inline-flex items-center gap-1">
      <div className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= Math.round(numeric);
          if (onChange) {
            return (
              <button
                key={star}
                type="button"
                onClick={() => onChange(star)}
                className="p-0.5 transition hover:scale-110 focus:outline-none"
                aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
              >
                <Star
                  className={`${iconClass} ${
                    star <= numeric ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                  }`}
                />
              </button>
            );
          }
          return (
            <Star
              key={star}
              className={`${iconClass} ${
                filled ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
              }`}
            />
          );
        })}
      </div>
      {showValue && (
        <span className="ml-1 text-sm font-semibold text-slate-700 tabular-nums">
          {numeric > 0 ? numeric.toFixed(1) : 'New'}
        </span>
      )}
    </div>
  );
}
