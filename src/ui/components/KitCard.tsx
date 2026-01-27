/**
 * Kit Card - Displays a drum kit profile with edit/delete actions
 */

import { type DrumKit, getPluginById } from '../../database/drumKits';

// ============================================================================
// TYPES
// ============================================================================

interface KitCardProps {
  kit: DrumKit;
  isActive: boolean;
  onSelect: (kitId: string) => void;
  onEdit: (kit: DrumKit) => void;
  onDelete: (kitId: string) => void;
}

// ============================================================================
// COMPONENT
// ============================================================================

export function KitCard({ kit, isActive, onSelect, onEdit, onDelete }: KitCardProps) {
  const plugin = getPluginById(kit.pluginId);
  const createdDate = new Date(kit.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm(`Delete "${kit.name}"? This cannot be undone.`)) {
      onDelete(kit.id);
    }
  };

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    onEdit(kit);
  };

  return (
    <div
      className={`kit-card ${isActive ? 'active' : ''}`}
      onClick={() => onSelect(kit.id)}
    >
      <div className="kit-card-header">
        <div className="kit-name-row">
          <span className="kit-name">{kit.name}</span>
          {kit.isDefault && <span className="default-badge">Default</span>}
          {isActive && <span className="active-badge">Active</span>}
        </div>
        <div className="kit-actions">
          <button className="kit-action-btn edit" onClick={handleEdit} title="Edit kit">
            Edit
          </button>
          <button className="kit-action-btn delete" onClick={handleDelete} title="Delete kit">
            Delete
          </button>
        </div>
      </div>
      <div className="kit-card-body">
        <div className="kit-info">
          <span className="kit-plugin">{plugin?.name || kit.pluginName}</span>
          <span className="kit-vendor">{plugin?.vendor || ''}</span>
        </div>
        <div className="kit-meta">
          <span className="kit-created">Created {createdDate}</span>
        </div>
      </div>
      {kit.notes && (
        <div className="kit-notes">
          {kit.notes}
        </div>
      )}
    </div>
  );
}
