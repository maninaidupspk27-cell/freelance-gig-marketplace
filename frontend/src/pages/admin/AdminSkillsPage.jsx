import { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Trash2, Check, X } from 'lucide-react';
import { skillsApi } from '../../services/endpoints';
import { useToast } from '../../context/ToastContext';
import { PageLoader } from '../../components/ui/Loader';
import AlertBanner from '../../components/ui/AlertBanner';
import { getApiErrorMessage } from '../../utils/format';

export default function AdminSkillsPage() {
  const toast = useToast();
  const [skills, setSkills] = useState([]);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSkills = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await skillsApi.list();
      setSkills(res.data.skills || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSkills();
  }, [loadSkills]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await skillsApi.create({ name: newName.trim() });
      toast.success('Skill created!');
      setNewName('');
      await loadSkills();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleUpdate = async (id) => {
    if (!editingName.trim()) return;
    try {
      await skillsApi.update(id, { name: editingName.trim() });
      toast.success('Skill updated!');
      setEditingId(null);
      await loadSkills();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Delete skill "${name}"?`)) return;
    try {
      await skillsApi.remove(id);
      toast.success('Skill deleted.');
      await loadSkills();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Skills Catalog</h1>
        <p className="mt-1 text-sm text-slate-500">
          Add, rename, or remove skills available to clients and freelancers.
        </p>
      </div>

      <form onSubmit={handleCreate} className="card p-5 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Add new skill (e.g. Docker, TypeScript, GraphQL)..."
          className="input-field flex-1"
        />
        <button type="submit" className="btn-primary shrink-0">
          <Plus className="h-4 w-4" />
          Add Skill
        </button>
      </form>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      {loading ? (
        <PageLoader label="Loading skills..." />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Skill Name</th>
                <th className="px-5 py-3.5">Freelancers</th>
                <th className="px-5 py-3.5">Gigs</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {skills.map((skill) => (
                <tr key={skill.id}>
                  <td className="px-5 py-3.5">
                    {editingId === skill.id ? (
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="input-field max-w-xs py-1.5"
                      />
                    ) : (
                      <span className="font-semibold text-slate-900">{skill.name}</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                    {skill.freelancer_count ?? 0}
                  </td>
                  <td className="px-5 py-3.5 text-slate-600 tabular-nums">{skill.gig_count ?? 0}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      {editingId === skill.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleUpdate(skill.id)}
                            className="btn-primary py-1.5 px-2.5 text-xs"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="btn-ghost p-1.5"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(skill.id);
                              setEditingName(skill.name);
                            }}
                            className="btn-ghost p-2"
                            title="Rename skill"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(skill.id, skill.name)}
                            className="btn-ghost p-2 text-rose-600 hover:bg-rose-50"
                            title="Delete skill"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
