import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { learnerPlural, learnerSingular, learnersPageHint } from '../lib/roleLabels'
import { useAdminStore } from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

export function ClientsPage() {
  const navigate = useNavigate()
  const profile = useAuthStore((s) => s.profile)
  const { clients, loadingClients, fetchClients, createClient, selectClient } = useAdminStore()
  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const plural = learnerPlural(profile?.role)
  const singular = learnerSingular(profile?.role, true)
  const singularLower = learnerSingular(profile?.role, false)

  const load = useCallback(() => {
    if (profile?.id) void fetchClients(profile.id)
  }, [profile?.id, fetchClients])

  useEffect(() => {
    load()
  }, [load])

  const filtered = clients.filter((c) =>
    c.name.toLowerCase().includes(query.trim().toLowerCase()),
  )

  const onAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (!profile?.id || !newName.trim()) return
    setSaving(true)
    setError(null)
    const { data, error: createError } = await createClient(newName.trim(), profile.id)
    setSaving(false)
    if (createError) {
      setError(createError)
      return
    }
    if (data) {
      setModalOpen(false)
      setNewName('')
      load()
      selectClient(data)
      navigate(`/clients/${data.id}`)
    }
  }

  return (
    <div>
      <div className="toolbar">
        <div>
          <h1 className="page-title">{plural}</h1>
          <p className="page-hint">{learnersPageHint(profile?.role)}</p>
        </div>
        <button className="btn" type="button" onClick={() => setModalOpen(true)}>
          + Add {singular}
        </button>
      </div>

      <div className="summary-bar">
        <div className="summary-item">
          <strong>{clients.length}</strong>
          <span>{plural}</span>
        </div>
        <div className="summary-item">
          <strong>—</strong>
          <span>Active Today</span>
        </div>
        <div className="summary-item">
          <strong>—</strong>
          <span>Sessions Week</span>
        </div>
      </div>

      {clients.length > 0 && (
        <input
          className="search-input"
          style={{ marginBottom: '1rem' }}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${plural.toLowerCase()}`}
        />
      )}

      {loadingClients && clients.length === 0 ? (
        <p className="muted">Loading {plural.toLowerCase()}…</p>
      ) : filtered.length === 0 ? (
        <div className="empty card">
          <h3>
            {query.trim()
              ? `No matching ${plural.toLowerCase()}`
              : `No ${plural.toLowerCase()} yet`}
          </h3>
          <p>
            {query.trim()
              ? `Nothing matches “${query.trim()}”.`
              : `Add your first ${singularLower}. Each one gets a profile, session history, and game settings.`}
          </p>
          {!query.trim() && (
            <button className="btn" type="button" onClick={() => setModalOpen(true)}>
              + Add Your First {singular}
            </button>
          )}
        </div>
      ) : (
        <div className="list">
          {filtered.map((client) => (
            <button
              key={client.id}
              type="button"
              className="client-card"
              onClick={() => {
                selectClient(client)
                navigate(`/clients/${client.id}`)
              }}
            >
              <div>
                <strong>{client.name}</strong>
                <span className="muted">
                  Added {new Date(client.created_at).toLocaleDateString()}
                  {profile?.role === 'parent' &&
                  client.handler_id &&
                  client.handler_id !== profile.id
                    ? ' · Clinic-owned — open to take ownership'
                    : ''}
                </span>
              </div>
              <span className="muted">Presets ›</span>
            </button>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setModalOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={onAdd}>
            <h2>Add {singularLower}</h2>
            <div className="field">
              <label htmlFor="client-name">Name</label>
              <input
                id="client-name"
                className="text-input"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={profile?.role === 'parent' ? 'Child name' : 'Client name'}
                autoFocus
              />
            </div>
            {error && <p className="error-text">{error}</p>}
            <div className="modal-actions">
              <button className="btn secondary" type="button" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button className="btn" type="submit" disabled={saving || !newName.trim()}>
                {saving ? 'Saving…' : 'Add'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
