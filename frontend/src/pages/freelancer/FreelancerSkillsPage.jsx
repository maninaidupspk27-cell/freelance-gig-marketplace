import { useEffect, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { skillsApi } from '../../services/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { PageLoader } from '../../components/ui/Loader';
import AlertBanner from '../../components/ui/AlertBanner';
import { getApiErrorMessage } from '../../utils/format';

export default function FreelancerSkillsPage() {
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [allSkills, setAllSkills] = useState([]);
  const [mySkills, setMySkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [allRes, myRes] = await Promise.all([skillsApi.list(), skillsApi.getMySkills()]);
        if (!active) return;
        setAllSkills(allRes.data.skills || []);
        setMySkills(myRes.data.skills || []);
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

  const mySkillIds = new Set(mySkills.map((s) => s.id));

  const toggleSkill = async (skill) => {
    setSavingId(skill.id);
    try {
      let res;
      if (mySkillIds.has(skill.id)) {
        res = await skillsApi.removeMySkill(skill.id);
        toast.info(`Removed "${skill.name}" from your profile.`);
      } else {
        res = await skillsApi.addMySkills([skill.id]);
        toast.success(`Added "${skill.name}" to your profile!`);
      }
      setMySkills(res.data.skills || []);
      await refreshUser();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  if (loading) return <PageLoader label="Loading skills catalog..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Manage My Skills</h1>
        <p className="mt-1 text-sm text-slate-500">
          Select skills from the master catalog to display on your profile (`user_skills` junction table).
        </p>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      <div className="card p-6">
        <h2 className="text-sm font-bold text-slate-900">
          Your Active Skills ({mySkills.length})
        </h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {mySkills.length === 0 ? (
            <p className="text-sm text-slate-500">
              No skills selected yet. Click any skill below to add it.
            </p>
          ) : (
            mySkills.map((skill) => (
              <button
                key={skill.id}
                type="button"
                onClick={() => toggleSkill(skill)}
                disabled={savingId === skill.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-600 transition"
                title="Click to remove"
              >
                {skill.name}
                <X className="h-3.5 w-3.5" />
              </button>
            ))
          )}
        </div>
      </div>

      <div className="card p-6">
        <h2 className="text-sm font-bold text-slate-900">Available Skills Catalog</h2>
        <p className="mt-1 text-xs text-slate-500">
          Click a skill to attach or detach it immediately.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {allSkills.map((skill) => {
            const selected = mySkillIds.has(skill.id);
            return (
              <button
                key={skill.id}
                type="button"
                onClick={() => toggleSkill(skill)}
                disabled={savingId === skill.id}
                className={`flex items-center justify-between rounded-xl border p-4 text-left transition ${
                  selected
                    ? 'border-emerald-500 bg-emerald-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">{skill.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {skill.gig_count ?? 0} gigs · {skill.freelancer_count ?? 0} freelancers
                  </p>
                </div>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                    selected ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {selected ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
