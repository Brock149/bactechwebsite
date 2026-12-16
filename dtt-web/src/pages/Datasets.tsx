import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAdminStore, type Dataset } from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

export function DatasetsPage() {
  const navigate = useNavigate()
  const profile = useAuthStore((s) => s.profile)
  const { datasets, loadingDatasets, fetchDatasets, selectDataset } = useAdminStore()
  const [modalOpen, setModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    if (profile?.id) void fetchDatasets(profile.id, profile.clinic_id)
  }, [profile?.id, profile?.clinic_id, fetchDatasets])

  useEffect(() => {
    load()
  }, [load])

  const onCreate = async (e: FormEvent) => {
    e.preventDefault()
    if (!profile?.id || !name.trim()) return
    setSaving(true)
    setError(null)
    const { data, error: createError } = await supabase.rpc('create_dataset', {
      p_name: name.trim(),
      p_profile_id: profile.id,
    })
    setSaving(false)
    if (createError) {
      setError(createError.message)
      return
    }
    if (data) {
      setModalOpen(false)
      setName('')
      load()
      selectDataset(data as Dataset)
      navigate(`/datasets/${(data as Dataset).id}`)
    }
  }

  return (
    <div>
      <div className="toolbar">
        <div>
          <h1 className="page-title">Datasets</h1>
          <p className="page-hint">Card sets used in therapy sessions.</p>
        </div>
        <button className="btn" type="button" onClick={() => setModalOpen(true)}>
          + New dataset
        </button>
      </div>

      {loadingDatasets && datasets.length === 0 ? (
        <p className="muted">Loading datasets…</p>
      ) : datasets.length === 0 ? (
        <div className="empty card">
          <h3>No datasets yet</h3>
          <p>Create a custom set of cards, or use the built-in default from client presets.</p>
        </div>
      ) : (
        <div className="list">
          {datasets.map((item) => (
            <button
              key={item.id}
              type="button"
              className="list-row"
              onClick={() => {
                selectDataset(item)
                navigate(`/datasets/${item.id}`)
              }}
            >
              <div>
                <strong>{item.name}</strong>
                <span className="muted">
                  {item.is_builtin ? 'Built-in' : 'Custom'} ·{' '}
                  {new Date(item.created_at).toLocaleDateString()}
                  {item.card_count != null ? ` · ${item.card_count} cards` : ''}
                </span>
              </div>
              <span className="muted">›</span>
            </button>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={onCreate}>
            <h2>New dataset</h2>
            <div className="field">
              <label htmlFor="dataset-name">Name</label>
              <input
                id="dataset-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Animals"
                autoFocus
              />
            </div>
            {error && <p className="error-text">{error}</p>}
            <div className="modal-actions">
              <button className="btn secondary" type="button" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button className="btn" type="submit" disabled={saving || !name.trim()}>
                {saving ? 'Creating…' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export function DatasetDetailPage() {
  const { id = '' } = useParams()
  const { datasets, datasetCards, fetchDatasetCards, selectDataset, fetchDatasets } = useAdminStore()
  const profile = useAuthStore((s) => s.profile)
  const dataset = datasets.find((d) => d.id === id)

  useEffect(() => {
    if (profile?.id && datasets.length === 0) void fetchDatasets(profile.id, profile.clinic_id)
  }, [profile?.id, profile?.clinic_id, datasets.length, fetchDatasets])

  useEffect(() => {
    if (!id) return
    if (dataset) selectDataset(dataset)
    void fetchDatasetCards(id)
  }, [id, dataset, selectDataset, fetchDatasetCards])

  return (
    <div>
      <p>
        <Link to="/datasets">← Datasets</Link>
      </p>
      <h1 className="page-title">{dataset?.name ?? 'Dataset'}</h1>
      <p className="page-hint">
        {dataset?.is_builtin
          ? 'Built-in dataset (read-only on web for now).'
          : 'Cards in this set. Adding/editing images is still TODO on web — use the mobile admin for card media.'}
      </p>

      {datasetCards.length === 0 ? (
        <div className="empty card">
          <p>No cards loaded yet.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>#</th>
                <th>Label</th>
                <th>Emoji</th>
              </tr>
            </thead>
            <tbody>
              {datasetCards.map((card) => (
                <tr key={card.id}>
                  <td>{card.sort_order}</td>
                  <td>{card.label}</td>
                  <td>{card.emoji ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
