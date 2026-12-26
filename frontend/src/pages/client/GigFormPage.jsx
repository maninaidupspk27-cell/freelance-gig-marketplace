import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Upload, Check } from 'lucide-react';
import { gigsApi, skillsApi } from '../../services/endpoints';
import { useToast } from '../../context/ToastContext';
import { PageLoader } from '../../components/ui/Loader';
import AlertBanner from '../../components/ui/AlertBanner';
import { getApiErrorMessage } from '../../utils/format';

export default function GigFormPage({ mode = 'create' }) {
  const { id } = useParams();
  const isEdit = mode === 'edit';
  const navigate = useNavigate();
  const toast = useToast();

  const [skills, setSkills] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    budget: '',
    deadline: '',
    skill_ids: [],
  });
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const skillsRes = await skillsApi.list();
        if (!active) return;
        setSkills(skillsRes.data.skills || []);

        if (isEdit && id) {
          const gigRes = await gigsApi.getById(id);
          const gig = gigRes.data.gig;
          if (!active) return;
          setForm({
            title: gig.title || '',
            description: gig.description || '',
            budget: String(gig.budget || ''),
            deadline: gig.deadline || '',
            skill_ids: (gig.skills || []).map((s) => s.id),
          });
        }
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
  }, [isEdit, id]);

  const toggleSkill = (skillId) => {
    setForm((prev) => ({
      ...prev,
      skill_ids: prev.skill_ids.includes(skillId)
        ? prev.skill_ids.filter((x) => x !== skillId)
        : [...prev.skill_ids, skillId],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.title.trim().length < 3) {
      setError('Title must be at least 3 characters.');
      return;
    }
    if (form.description.trim().length < 10) {
      setError('Description must be at least 10 characters.');
      return;
    }
    if (!form.budget || Number(form.budget) <= 0) {
      setError('Budget must be a positive number.');
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      budget: Number(form.budget),
      deadline: form.deadline || null,
      skill_ids: form.skill_ids,
    };

    setSubmitting(true);
    try {
      let gigId = id;
      if (isEdit) {
        await gigsApi.update(id, payload);
        toast.success('Gig updated successfully!');
      } else {
        const res = await gigsApi.create(payload);
        gigId = res.data.gig.id;
        toast.success('Gig published to the marketplace!');
      }

      if (attachmentFile && gigId) {
        try {
          await gigsApi.uploadAttachment(gigId, attachmentFile);
          toast.success('Brief attachment uploaded!');
        } catch (uploadErr) {
          toast.error(`Gig saved, but attachment failed: ${getApiErrorMessage(uploadErr)}`);
        }
      }

      navigate(`/gigs/${gigId}`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader label="Preparing gig form..." />;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link
        to="/dashboard/client/gigs"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to My Gigs
      </Link>

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          {isEdit ? 'Edit Gig Details' : 'Post a New Gig'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Describe your project clearly to attract accurate proposals from skilled freelancers.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card p-6 sm:p-8 space-y-5">
        {error && <AlertBanner type="error">{error}</AlertBanner>}

        <div>
          <label className="label-text">Gig Title</label>
          <input
            type="text"
            required
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="e.g. Build Node.js REST API with SQLite & JWT"
            className="input-field"
          />
        </div>

        <div>
          <label className="label-text">Project Description</label>
          <textarea
            rows={6}
            required
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="Outline deliverables, tech stack, expectations, and acceptance criteria..."
            className="input-field"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label-text">Budget ($ USD)</label>
            <input
              type="number"
              min="1"
              step="0.01"
              required
              value={form.budget}
              onChange={(e) => setForm((p) => ({ ...p, budget: e.target.value }))}
              placeholder="e.g. 950"
              className="input-field"
            />
          </div>
          <div>
            <label className="label-text">Deadline (optional)</label>
            <input
              type="date"
              value={form.deadline}
              onChange={(e) => setForm((p) => ({ ...p, deadline: e.target.value }))}
              className="input-field"
            />
          </div>
        </div>

        <div>
          <label className="label-text">Required Skills</label>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => {
              const selected = form.skill_ids.includes(skill.id);
              return (
                <button
                  key={skill.id}
                  type="button"
                  onClick={() => toggleSkill(skill.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                    selected
                      ? 'bg-emerald-600 text-white ring-emerald-600'
                      : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                  {skill.name}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="label-text">Optional Project Brief Attachment (max 5 MB)</label>
          <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm font-medium text-slate-600 hover:border-emerald-400 hover:bg-emerald-50/40 cursor-pointer transition">
            <Upload className="h-4 w-4 text-emerald-600" />
            {attachmentFile ? attachmentFile.name : 'Choose PDF, TXT, PNG, JPG, ZIP, DOC...'}
            <input
              type="file"
              className="hidden"
              onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
          <Link to="/dashboard/client/gigs" className="btn-secondary">
            Cancel
          </Link>
          <button type="submit" disabled={submitting} className="btn-primary px-6">
            {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Publish Gig'}
          </button>
        </div>
      </form>
    </div>
  );
}
