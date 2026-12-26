import { Link } from 'react-router-dom';
import { Home, Search } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-7xl font-black tracking-tight text-emerald-600 tabular-nums">404</p>
      <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold text-slate-900">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        The page you are looking for may have been moved or doesn't exist.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn-primary">
          <Home className="h-4 w-4" />
          Back Home
        </Link>
        <Link to="/gigs" className="btn-secondary">
          <Search className="h-4 w-4" />
          Browse Gigs
        </Link>
      </div>
    </div>
  );
}
