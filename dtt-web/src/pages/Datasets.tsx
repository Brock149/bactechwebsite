import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAdminStore, type Dataset } from '../stores/adminStore'
import { useAuthStore } from '../stores/authStore'

interface CardItem {
  id: string
  dataset_id: string
  label: string
  image_path: string | null
  emoji: string | null
  sort_order?: number
  public_url?: string
}

function cardPublicUrl(imagePath: string | null | undefined): string | undefined {
  if (!imagePath) return undefined
  return supabase.storage.from('card-images').getPublicUrl(imagePath).data.publicUrl
}

/** Center-crop to square JPEG (~400px), matching Expo image prep. */
async function prepareCardImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const sx = Math.floor((bitmap.width - side) / 2)
  const sy = Math.floor((bitmap.height - side) / 2)
  const canvas = document.createElement('canvas')
  const out = 400
  canvas.width = out
  canvas.height = out
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out)
  bitmap.close()
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode image'))),
      'image/jpeg',
      0.6,
    )
  })
}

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
          <p className="page-hint">
            Organization card libraries (photos/labels). Shared across clients in the org. Each
            client’s presets pick which dataset to play — presets are not datasets.
          </p>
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
  const fileRef = useRef<HTMLInputElement>(null)
  const replaceFileRef = useRef<HTMLInputElement>(null)
  const replaceCardIdRef = useRef<string | null>(null)
  const { datasets, selectDataset, fetchDatasets } = useAdminStore()
  const profile = useAuthStore((s) => s.profile)
  const dataset = datasets.find((d) => d.id === id)

  const [cards, setCards] = useState<CardItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [replacingCardId, setReplacingCardId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (profile?.id && datasets.length === 0) void fetchDatasets(profile.id, profile.clinic_id)
  }, [profile?.id, profile?.clinic_id, datasets.length, fetchDatasets])

  useEffect(() => {
    if (dataset) selectDataset(dataset)
  }, [dataset, selectDataset])

  const loadCards = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: cardsError } = await supabase.rpc('get_dataset_cards', {
        p_dataset_id: id,
      })
      if (cardsError) throw cardsError
      const list = (Array.isArray(data) ? data : []) as CardItem[]
      setCards(
        list.map((card) => ({
          ...card,
          public_url: cardPublicUrl(card.image_path),
        })),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setCards([])
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void loadCards()
  }, [loadCards])

  const pickAndUpload = async (file: File | null) => {
    if (!file || !id || dataset?.is_builtin) return
    setUploading(true)
    setError(null)
    try {
      const blob = await prepareCardImage(file)
      const { data: cardData, error: cardError } = await supabase.rpc('create_card', {
        p_dataset_id: id,
        p_label: '',
        p_sort_order: cards.length,
      })
      if (cardError) throw new Error(cardError.message)
      const card = cardData as CardItem
      const storagePath = `${card.id}.jpg`
      const { error: uploadError } = await supabase.storage
        .from('card-images')
        .upload(storagePath, blob, { contentType: 'image/jpeg', upsert: true })
      if (uploadError) throw new Error(uploadError.message)
      await supabase.rpc('update_card_image', { p_id: card.id, p_image_path: storagePath })
      setCards((prev) => [
        ...prev,
        {
          ...card,
          image_path: storagePath,
          public_url: cardPublicUrl(storagePath),
        },
      ])
      if (profile?.id) void fetchDatasets(profile.id, profile.clinic_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const replaceCardPhoto = async (cardId: string, file: File | null) => {
    if (!file || !cardId || dataset?.is_builtin) return
    setReplacingCardId(cardId)
    setError(null)
    try {
      const blob = await prepareCardImage(file)
      const storagePath = `${cardId}.jpg`
      const { error: uploadError } = await supabase.storage
        .from('card-images')
        .upload(storagePath, blob, { contentType: 'image/jpeg', upsert: true })
      if (uploadError) throw new Error(uploadError.message)
      const { error: updateError } = await supabase.rpc('update_card_image', {
        p_id: cardId,
        p_image_path: storagePath,
      })
      if (updateError) throw new Error(updateError.message)
      const bust = `?t=${Date.now()}`
      setCards((prev) =>
        prev.map((c) =>
          c.id === cardId
            ? {
                ...c,
                image_path: storagePath,
                public_url: `${cardPublicUrl(storagePath) ?? ''}${bust}`,
              }
            : c,
        ),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setReplacingCardId(null)
      replaceCardIdRef.current = null
      if (replaceFileRef.current) replaceFileRef.current.value = ''
    }
  }

  const startReplacePhoto = (cardId: string) => {
    replaceCardIdRef.current = cardId
    replaceFileRef.current?.click()
  }

  const updateLabel = async (cardId: string, label: string) => {
    setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, label } : c)))
    try {
      await supabase.rpc('update_card_label', { p_id: cardId, p_label: label })
    } catch {
      /* non-fatal */
    }
  }

  const deleteCard = async (card: CardItem) => {
    if (!window.confirm(`Remove "${card.label || 'this card'}" from the dataset?`)) return
    setCards((prev) => prev.filter((c) => c.id !== card.id))
    try {
      if (card.image_path) {
        await supabase.storage.from('card-images').remove([card.image_path])
      }
      await supabase.rpc('delete_card', { p_id: card.id })
      if (profile?.id) void fetchDatasets(profile.id, profile.clinic_id)
    } catch {
      void loadCards()
    }
  }

  const readOnly = !!dataset?.is_builtin

  return (
    <div>
      <p>
        <Link to="/datasets">← Datasets</Link>
      </p>
      <div className="toolbar">
        <div>
          <h1 className="page-title">{dataset?.name ?? 'Dataset'}</h1>
          <p className="page-hint">
            {readOnly
              ? 'Built-in dataset (read-only).'
              : 'Edit labels, change a photo, or delete a card.'}
          </p>
        </div>
        <span className="muted">
          {cards.length} card{cards.length !== 1 ? 's' : ''}
        </span>
      </div>

      {error && <p className="error-text">{error}</p>}

      {loading ? (
        <p className="muted">Loading cards…</p>
      ) : (
        <div className="card-grid">
          {cards.map((card) => (
            <div key={card.id} className="dataset-card">
              <div className="dataset-card-image">
                {card.public_url ? (
                  <img src={card.public_url} alt={card.label || 'Card'} />
                ) : (
                  <div className="dataset-card-placeholder">No photo</div>
                )}
              </div>
              {readOnly ? (
                <div className="dataset-card-label-ro">{card.label || '—'}</div>
              ) : (
                <>
                  <input
                    className="dataset-card-label"
                    value={card.label}
                    onChange={(e) =>
                      setCards((prev) =>
                        prev.map((c) => (c.id === card.id ? { ...c, label: e.target.value } : c)),
                      )
                    }
                    onBlur={() => void updateLabel(card.id, card.label)}
                    placeholder="Label"
                  />
                  <div className="dataset-card-actions">
                    <button
                      className="btn-link"
                      type="button"
                      disabled={replacingCardId === card.id || uploading}
                      onClick={() => startReplacePhoto(card.id)}
                    >
                      {replacingCardId === card.id ? 'Updating…' : 'Change photo'}
                    </button>
                    <button
                      className="btn-link danger-link"
                      type="button"
                      onClick={() => void deleteCard(card)}
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}

          {!readOnly && (
            <button
              type="button"
              className="dataset-card-add"
              disabled={uploading || !!replacingCardId}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? 'Uploading…' : '+ Add photo'}
            </button>
          )}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => void pickAndUpload(e.target.files?.[0] ?? null)}
      />
      <input
        ref={replaceFileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const cardId = replaceCardIdRef.current
          const file = e.target.files?.[0] ?? null
          if (cardId) void replaceCardPhoto(cardId, file)
        }}
      />
    </div>
  )
}
