import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  ArrowRight,
  ShieldCheck,
  FileCheck2,
  TrendingUp,
  Code2,
  Layers,
  Database,
  Sparkles,
  CheckCircle2,
  Gavel,
  Star,
} from 'lucide-react';
import { gigsApi, skillsApi } from '../services/endpoints';
import GigCard from '../components/ui/GigCard';
import { SkeletonCard } from '../components/ui/Loader';
import AlertBanner from '../components/ui/AlertBanner';
import { getApiErrorMessage } from '../utils/format';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Post a Gig or Showcase Skills',
    description:
      'Clients publish clear scopes, budgets, deadlines, and required skills. Freelancers curate verified skill tags.',
    icon: Layers,
  },
  {
    step: '02',
    title: 'Transparent Bidding & Atomic Hiring',
    description:
      'Freelancers send proposals with pricing and delivery timelines. Accepting one bid atomically creates a contract and closes rival bids.',
    icon: Gavel,
  },
  {
    step: '03',
    title: 'Milestone Deliverables & Approvals',
    description:
      'Work is split into payable milestones with secure file uploads, review cycles, and automatic contract completion.',
    icon: FileCheck2,
  },
  {
    step: '04',
    title: 'Verified Ratings & CSV Reports',
    description:
      'Both parties exchange 1–5 star feedback after completion. Freelancers and admins export streamed monthly CSV reports.',
    icon: Star,
  },
];

export default function HomePage() {
  const [search, setSearch] = useState('');
  const [gigs, setGigs] = useState([]);
  const [skills, setSkills] = useState([]);
  const [totalGigs, setTotalGigs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [gigsRes, skillsRes] = await Promise.all([
          gigsApi.list({ status: 'open', page: 1, limit: 6, sort: 'newest' }),
          skillsApi.list(),
        ]);
        if (!active) return;
        setGigs(gigsRes.data.gigs || []);
        setTotalGigs(gigsRes.data.pagination?.total || 0);
        setSkills(skillsRes.data.skills || []);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/gigs?search=${encodeURIComponent(q)}` : '/gigs');
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-slate-950 text-white">
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #10b981 0%, transparent 42%), radial-gradient(circle at 80% 70%, #0284c7 0%, transparent 38%)',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                LG-7 · Full-Stack Freelance Gig Marketplace
              </div>
              <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl leading-[1.08]">
                Hire trusted talent.
                <br />
                <span className="text-emerald-400">Ship every milestone.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Connect directly with vetted developers, designers, and engineers. Post gigs,
                review competitive bids, lock atomic contracts, exchange deliverables securely,
                and export monthly earnings reports in CSV.
              </p>

              {/* Hero Search Bar */}
              <form
                onSubmit={handleSearch}
                className="mt-8 flex flex-col sm:flex-row gap-2.5 max-w-xl rounded-2xl bg-white p-2 shadow-elevated"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search gigs (e.g. REST API, React, SQLite)..."
                    className="w-full rounded-xl bg-transparent py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
                  />
                </div>
                <button type="submit" className="btn-primary py-2.5 px-6 shrink-0">
                  Search Gigs
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  JWT & Role-Based Security
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Atomic Bid-to-Contract Locking
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Streamed CSV Reports
                </span>
              </div>
            </div>

            {/* Right Visual Showcase Card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl backdrop-blur">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                      Live Marketplace Pulse
                    </p>
                    <p className="mt-1 text-lg font-bold text-white">Real-Time Backend Data</p>
                  </div>
                  <ShieldCheck className="h-8 w-8 text-emerald-400" />
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-slate-800/70 p-4 border border-slate-700/60">
                    <p className="text-xs text-slate-400">Open Gigs</p>
                    <p className="mt-1 text-3xl font-extrabold text-white tabular-nums">
                      {loading ? '—' : totalGigs}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-800/70 p-4 border border-slate-700/60">
                    <p className="text-xs text-slate-400">Skills Listed</p>
                    <p className="mt-1 text-3xl font-extrabold text-emerald-400 tabular-nums">
                      {loading ? '—' : skills.length}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5">
                  <div className="flex items-center justify-between rounded-xl bg-slate-800/50 px-4 py-3 text-sm">
                    <span className="inline-flex items-center gap-2 text-slate-300">
                      <Code2 className="h-4 w-4 text-sky-400" />
                      REST APIs & Node.js
                    </span>
                    <span className="text-xs font-semibold text-emerald-400">Active</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-800/50 px-4 py-3 text-sm">
                    <span className="inline-flex items-center gap-2 text-slate-300">
                      <Database className="h-4 w-4 text-indigo-400" />
                      SQLite & MongoDB Ready
                    </span>
                    <span className="text-xs font-semibold text-emerald-400">Verified</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-slate-800/50 px-4 py-3 text-sm">
                    <span className="inline-flex items-center gap-2 text-slate-300">
                      <TrendingUp className="h-4 w-4 text-amber-400" />
                      CSV Earnings Streams
                    </span>
                    <span className="text-xs font-semibold text-emerald-400">Built-in</span>
                  </div>
                </div>

                <div className="mt-6 flex gap-3">
                  <Link to="/register?role=client" className="btn-primary flex-1">
                    Hire Talent
                  </Link>
                  <Link
                    to="/register?role=freelancer"
                    className="btn bg-slate-800 text-white border border-slate-700 hover:bg-slate-700 flex-1"
                  >
                    Start Freelancing
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories Section (populated from live /api/v1/skills) */}
      <section id="categories" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
              Browse by Skill
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Popular Marketplace Categories
            </h2>
          </div>
          <Link to="/gigs" className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 hover:text-emerald-800">
            Explore all gigs
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {error && (
          <div className="mt-6">
            <AlertBanner type="error" title="Backend connection issue">
              {error}
            </AlertBanner>
          </div>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {loading
            ? Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="card p-5 animate-pulse h-24 bg-white" />
              ))
            : skills.slice(0, 6).map((skill) => (
                <Link
                  key={skill.id}
                  to={`/gigs?skill=${encodeURIComponent(skill.name)}`}
                  className="card group flex items-center justify-between p-5 transition hover:border-emerald-300 hover:shadow-elevated"
                >
                  <div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition">
                      {skill.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {skill.gig_count ?? 0} gig{skill.gig_count === 1 ? '' : 's'} ·{' '}
                      {skill.freelancer_count ?? 0} freelancer{skill.freelancer_count === 1 ? '' : 's'}
                    </p>
                  </div>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </Link>
              ))}
        </div>
      </section>

      {/* Featured Open Gigs */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
              Latest Opportunities
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Featured Open Gigs
            </h2>
          </div>
          <Link to="/gigs" className="btn-secondary">
            View All Gigs
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, idx) => <SkeletonCard key={idx} />)
          ) : gigs.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 card p-10 text-center">
              <p className="text-sm font-medium text-slate-600">
                No open gigs are currently available. Start the backend server or post the first gig!
              </p>
            </div>
          ) : (
            gigs.map((gig) => <GigCard key={gig.id} gig={gig} />)
          )}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-white border-y border-slate-200/80">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
              End-to-End Workflow
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              How GigForge Works
            </h2>
            <p className="mt-3 text-sm text-slate-600 sm:text-base">
              Every action flows through real transactional REST APIs built for reliability and transparency.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-2xl font-black text-slate-200 tabular-nums">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-900 px-6 py-12 sm:px-12 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-8 text-white shadow-elevated">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Ready to launch your next project?
            </h2>
            <p className="mt-2 max-w-xl text-sm sm:text-base text-slate-300">
              Create a free Client or Freelancer account and manage bids, contracts, milestones,
              deliverables, reviews, and reports from one workspace.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 shrink-0">
            <Link to="/register" className="btn-primary px-6 py-3">
              Create Free Account
            </Link>
            <Link
              to="/login"
              className="btn bg-white/10 text-white border border-white/20 hover:bg-white/20 px-6 py-3"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
