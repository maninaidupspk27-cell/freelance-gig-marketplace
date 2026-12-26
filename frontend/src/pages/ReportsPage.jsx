import { useCallback, useEffect, useState } from 'react';
import { Download, DollarSign, FileText, CheckCircle2 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { reportsApi } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';
import { PageLoader } from '../components/ui/Loader';
import AlertBanner from '../components/ui/AlertBanner';
import { formatCurrency, formatDate, getApiErrorMessage, MONTH_NAMES } from '../utils/format';

export default function ReportsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const now = new Date();

  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [projectsReport, setProjectsReport] = useState(null);
  const [earningsReport, setEarningsReport] = useState(null);
  const [yearlySummary, setYearlySummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canViewEarnings = user.role === 'freelancer' || user.role === 'admin';

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const promises = [reportsApi.monthlyProjects({ year, month })];
      if (canViewEarnings) {
        promises.push(reportsApi.monthlyEarnings({ year, month }));
        promises.push(reportsApi.yearlyEarningsSummary({ year }));
      }
      const results = await Promise.all(promises);
      setProjectsReport(results[0].data);
      if (canViewEarnings) {
        setEarningsReport(results[1].data);
        setYearlySummary(results[2].data);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [year, month, canViewEarnings]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleDownloadEarningsCsv = async () => {
    try {
      const name = await reportsApi.downloadMonthlyEarningsCsv({ year, month });
      toast.success(`Downloaded ${name}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDownloadProjectsCsv = async () => {
    try {
      const name = await reportsApi.downloadMonthlyProjectsCsv({ year, month });
      toast.success(`Downloaded ${name}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const chartData = MONTH_NAMES.map((name, idx) => {
    const match = (yearlySummary?.monthly || []).find((m) => Number(m.month) === idx + 1);
    return {
      month: name.slice(0, 3),
      earnings: match ? Number(match.total_earnings) : 0,
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Reports & Streamed CSV Exports
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live SQL aggregations and Node.js stream CSV downloads for {MONTH_NAMES[month - 1]} {year}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="input-field w-36"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="input-field w-28"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button type="button" onClick={handleDownloadProjectsCsv} className="btn-secondary">
            <Download className="h-4 w-4" />
            Projects CSV
          </button>
          {canViewEarnings && (
            <button type="button" onClick={handleDownloadEarningsCsv} className="btn-primary">
              <Download className="h-4 w-4" />
              Earnings CSV
            </button>
          )}
        </div>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      {loading ? (
        <PageLoader label="Generating reports from SQLite..." />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {canViewEarnings && (
              <StatCard
                label={`${MONTH_NAMES[month - 1]} Earnings`}
                value={formatCurrency(earningsReport?.summary?.total_earnings || 0)}
                hint={`${earningsReport?.summary?.approved_milestones || 0} approved milestones`}
                icon={DollarSign}
                accent="emerald"
              />
            )}
            {canViewEarnings && (
              <StatCard
                label={`${year} Total Earnings`}
                value={formatCurrency(yearlySummary?.summary?.total_earnings || 0)}
                hint={`${yearlySummary?.summary?.approved_milestones || 0} milestones in ${year}`}
                icon={CheckCircle2}
                accent="indigo"
              />
            )}
            <StatCard
              label="Monthly Contracts"
              value={projectsReport?.summary?.total_contracts || 0}
              hint={`${projectsReport?.summary?.completed_contracts || 0} completed`}
              icon={FileText}
              accent="sky"
            />
            <StatCard
              label="Agreed Contract Value"
              value={formatCurrency(projectsReport?.summary?.total_agreed_amount || 0)}
              hint={`${formatCurrency(projectsReport?.summary?.total_approved_amount || 0)} approved`}
              icon={DollarSign}
              accent="amber"
            />
          </div>

          {canViewEarnings && (
            <div className="card p-6">
              <h2 className="text-base font-bold text-slate-900">
                Yearly Earnings Breakdown ({year})
              </h2>
              <p className="text-xs text-slate-500 mb-4">Grouped monthly via SQL SUM() & GROUP BY</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                    <Tooltip formatter={(v) => [formatCurrency(v), 'Earnings']} />
                    <Bar dataKey="earnings" fill="#059669" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {canViewEarnings && (
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">
                  Approved Milestone Earnings ({earningsReport?.period})
                </h2>
                <button type="button" onClick={handleDownloadEarningsCsv} className="btn-secondary py-1.5 px-3 text-xs">
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
              {earningsReport?.rows?.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">
                  No approved milestone earnings recorded for {MONTH_NAMES[month - 1]} {year}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Milestone</th>
                        <th className="px-5 py-3">Gig</th>
                        <th className="px-5 py-3">Freelancer</th>
                        <th className="px-5 py-3">Client</th>
                        <th className="px-5 py-3">Approved</th>
                        <th className="px-5 py-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {earningsReport.rows.map((r) => (
                        <tr key={r.milestone_id}>
                          <td className="px-5 py-3 font-semibold text-slate-900">{r.milestone_title}</td>
                          <td className="px-5 py-3 text-slate-600">{r.gig_title}</td>
                          <td className="px-5 py-3 text-slate-600">{r.freelancer_name}</td>
                          <td className="px-5 py-3 text-slate-600">{r.client_name}</td>
                          <td className="px-5 py-3 text-xs text-slate-500">{formatDate(r.approved_at)}</td>
                          <td className="px-5 py-3 text-right font-bold text-emerald-700 tabular-nums">
                            {formatCurrency(r.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">
                Projects & Contracts Report ({projectsReport?.period})
              </h2>
              <button type="button" onClick={handleDownloadProjectsCsv} className="btn-secondary py-1.5 px-3 text-xs">
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
            {projectsReport?.rows?.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                No contracts started or completed during {MONTH_NAMES[month - 1]} {year}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Contract</th>
                      <th className="px-5 py-3">Gig</th>
                      <th className="px-5 py-3">Client</th>
                      <th className="px-5 py-3">Freelancer</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Agreed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {projectsReport.rows.map((r) => (
                      <tr key={r.contract_id}>
                        <td className="px-5 py-3 font-semibold text-slate-600">#{r.contract_id}</td>
                        <td className="px-5 py-3 font-semibold text-slate-900">{r.gig_title}</td>
                        <td className="px-5 py-3 text-slate-600">{r.client_name}</td>
                        <td className="px-5 py-3 text-slate-600">{r.freelancer_name}</td>
                        <td className="px-5 py-3">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="px-5 py-3 text-right font-bold text-slate-900 tabular-nums">
                          {formatCurrency(r.agreed_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
