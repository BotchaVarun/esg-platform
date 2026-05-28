import React, { useState, useEffect } from 'react';
import { 
  X, 
  Leaf, 
  AlertTriangle, 
  Flame, 
  Lightbulb, 
  Plane, 
  HelpCircle, 
  History, 
  Edit3, 
  CheckCircle2, 
  Lock, 
  FileText,
  MessageSquare
} from 'lucide-react';
import api from '../services/api';

interface ValidationError {
  field: string;
  error_code: string;
  message: string;
  severity: 'WARNING' | 'ERROR';
}

interface NormalizedRecord {
  id: string;
  scope: 'SCOPE_1' | 'SCOPE_2' | 'SCOPE_3';
  activity_type: string;
  original_quantity: number;
  original_unit: string;
  normalized_quantity: number;
  normalized_unit: string;
  data_date: string;
  raw_payload: any;
  source_metadata: any;
}

interface EmissionRecord {
  id: string;
  co2e_kg: number;
  status: 'INGESTED' | 'VALIDATED' | 'SUSPICIOUS' | 'FAILED' | 'APPROVED' | 'LOCKED_FOR_AUDIT';
  calculation_factors: any;
  normalized_record_detail: NormalizedRecord;
  validation_errors: ValidationError[];
}

interface ReviewAction {
  id: string;
  action_type: string;
  notes: string;
  performed_by_detail: { username: string };
  original_values: any;
  updated_values: any;
  created_at: string;
}

interface RecordDrawerProps {
  recordId: string | null;
  onClose: () => void;
  onUpdate: () => void;
}

const RecordDrawer: React.FC<RecordDrawerProps> = ({ recordId, onClose, onUpdate }) => {
  const [record, setRecord] = useState<EmissionRecord | null>(null);
  const [actions, setActions] = useState<ReviewAction[]>([]);
  const [loading, setLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  
  // Form fields for editing
  const [editQty, setEditQty] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchRecordDetails = async () => {
    if (!recordId) return;
    setLoading(true);
    try {
      const response = await api.get<EmissionRecord>(`/api/emission-records/${recordId}/`);
      setRecord(response.data);
      
      // Load review logs
      const actionsResponse = await api.get<ReviewAction[]>(`/api/review-actions/?emission_record=${recordId}`);
      setActions(actionsResponse.data);

      // Pre-fill edit form
      const norm = response.data.normalized_record_detail;
      setEditQty(String(norm.original_quantity));
      setEditUnit(norm.original_unit);
      setEditDate(norm.data_date);
    } catch (err) {
      console.error('Failed to load record details', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecordDetails();
    setIsEditing(false);
    setEditNotes('');
  }, [recordId]);

  if (!recordId) return null;

  const getScopeBadge = (scope: string) => {
    switch (scope) {
      case 'SCOPE_1':
        return <span className="inline-flex items-center gap-1 rounded bg-orange-50 px-2 py-1 text-xs font-bold text-orange-700 dark:bg-orange-950/20 dark:text-orange-400 border border-orange-200/20"><Flame className="h-3 w-3" />Scope 1 (Direct)</span>;
      case 'SCOPE_2':
        return <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950/20 dark:text-blue-400 border border-blue-200/20"><Lightbulb className="h-3 w-3" />Scope 2 (Grid)</span>;
      case 'SCOPE_3':
        return <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-2 py-1 text-xs font-bold text-purple-700 dark:bg-purple-950/20 dark:text-purple-400 border border-purple-200/20"><Plane className="h-3 w-3" />Scope 3 (Value Chain)</span>;
      default:
        return <span className="inline-flex items-center gap-1 rounded bg-slate-50 px-2 py-1 text-xs font-bold text-slate-700 dark:bg-slate-900 dark:text-slate-400"><HelpCircle className="h-3 w-3" />Unknown</span>;
    }
  };

  const getStatusBadge = (status: string) => {
    const classes: Record<string, string> = {
      INGESTED: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
      VALIDATED: 'bg-emerald-50 text-emerald-700 border border-emerald-200/20 dark:bg-emerald-950/20 dark:text-emerald-400',
      SUSPICIOUS: 'bg-amber-50 text-amber-700 border border-amber-200/20 dark:bg-amber-950/20 dark:text-amber-400',
      FAILED: 'bg-red-50 text-red-700 border border-red-200/20 dark:bg-red-950/20 dark:text-red-400',
      APPROVED: 'bg-brand-50 text-brand-700 border border-brand-200/20 dark:bg-brand-950/20 dark:text-brand-400',
      LOCKED_FOR_AUDIT: 'bg-slate-900 text-white dark:bg-white dark:text-slate-900',
    };
    return (
      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${classes[status] || 'bg-slate-100'}`}>
        {status.replace(/_/g, ' ')}
      </span>
    );
  };

  const handleApprove = async () => {
    try {
      await api.post(`/api/emission-records/${recordId}/approve/`, { notes: editNotes || 'Approved in detailed review.' });
      onUpdate();
      fetchRecordDetails();
      setEditNotes('');
    } catch (err) {
      alert('Error approving record');
    }
  };

  const handleReject = async () => {
    try {
      await api.post(`/api/emission-records/${recordId}/reject/`, { notes: editNotes || 'Flagged failed in detailed review.' });
      onUpdate();
      fetchRecordDetails();
      setEditNotes('');
    } catch (err) {
      alert('Error rejecting record');
    }
  };

  const handleLock = async () => {
    try {
      await api.post(`/api/emission-records/${recordId}/lock/`, { notes: editNotes || 'Locked for compliance audit.' });
      onUpdate();
      fetchRecordDetails();
      setEditNotes('');
    } catch (err) {
      alert('Error locking record');
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post(`/api/emission-records/${recordId}/edit/`, {
        quantity: parseFloat(editQty),
        unit: editUnit,
        date: editDate,
        notes: editNotes || 'Manual override corrections.'
      });
      setIsEditing(false);
      onUpdate();
      fetchRecordDetails();
      setEditNotes('');
    } catch (err: any) {
      alert(err.response?.data?.error || 'Error editing record');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col bg-white shadow-2xl dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800">
      
      {/* Header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-6 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <Leaf className="h-5 w-5 text-brand-600 dark:text-brand-400" />
          <div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100">Audit Record Details</h3>
            <p className="text-[10px] text-slate-400 truncate">ID: {recordId}</p>
          </div>
        </div>
        <button 
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
        </div>
      ) : record ? (
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Status and Scopes */}
          <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4 border border-slate-100 dark:bg-slate-900/50 dark:border-slate-800/30">
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Status</p>
              <div className="mt-1">{getStatusBadge(record.status)}</div>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide text-right">Scope Category</p>
              <div className="mt-1 text-right">{getScopeBadge(record.normalized_record_detail.scope)}</div>
            </div>
          </div>

          {/* Activity Data Form / Summary */}
          <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-800">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 text-sm">
                <FileText className="h-4 w-4 text-slate-400" />
                Activity Parameters
              </h4>
              {record.status !== 'LOCKED_FOR_AUDIT' && (
                <button
                  onClick={() => setIsEditing(!isEditing)}
                  className="flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Edit3 className="h-3 w-3" />
                  {isEditing ? 'Cancel Edit' : 'Modify Record'}
                </button>
              )}
            </div>

            {isEditing ? (
              <form onSubmit={handleEditSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-500">Original Quantity</label>
                    <input 
                      type="number" 
                      step="any"
                      required
                      value={editQty}
                      onChange={(e) => setEditQty(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-800 focus:outline-none focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500">Original Unit</label>
                    <input 
                      type="text" 
                      required
                      value={editUnit}
                      onChange={(e) => setEditUnit(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-800 focus:outline-none focus:border-brand-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Activity Date</label>
                  <input 
                    type="date" 
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-800 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500">Modification Comment (Required)</label>
                  <textarea
                    required
                    rows={2}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Provide compliance justification for modifying raw transaction parameters."
                    className="mt-1 block w-full rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm dark:border-slate-800 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div className="flex justify-end">
                  <button 
                    type="submit" 
                    disabled={saving}
                    className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-500 disabled:bg-brand-800"
                  >
                    {saving ? 'Saving...' : 'Recalculate & Save'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Original quantity</p>
                  <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-300">
                    {record.normalized_record_detail.original_quantity} {record.normalized_record_detail.original_unit}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Normalized quantity</p>
                  <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-300">
                    {record.normalized_record_detail.normalized_quantity} {record.normalized_record_detail.normalized_unit}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Date of activity</p>
                  <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-300">{record.normalized_record_detail.data_date}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Activity Type</p>
                  <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-300 capitalize">{record.normalized_record_detail.activity_type.replace(/_/g, ' ')}</p>
                </div>
              </div>
            )}
          </div>

          {/* Validation Warnings/Errors */}
          {record.validation_errors.length > 0 && (
            <div className="rounded-xl border border-red-100 bg-red-50/20 p-5 dark:border-red-950/20 dark:bg-red-950/5">
              <h4 className="font-bold text-red-800 dark:text-red-400 flex items-center gap-1.5 text-sm mb-3">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Validation Warnings & Suspicious Flags
              </h4>
              <ul className="space-y-2">
                {record.validation_errors.map((err, idx) => (
                  <li key={idx} className="text-xs text-red-700 dark:text-red-400 flex gap-2">
                    <span className="font-bold tracking-wider uppercase text-[9px] bg-red-100 dark:bg-red-900/40 px-1.5 py-0.5 rounded self-start">
                      {err.severity}
                    </span>
                    <span><strong>{err.field} ({err.error_code}):</strong> {err.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Emission Factors Applied */}
          <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-800">
            <h4 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 text-sm mb-4">
              <Leaf className="h-4 w-4 text-emerald-500" />
              Calculations Transparency
            </h4>
            <div className="grid grid-cols-2 gap-y-4 gap-x-6 text-sm mb-4">
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">Calculated Emissions</p>
                <p className="mt-0.5 text-lg font-bold text-brand-600 dark:text-brand-400">
                  {record.co2e_kg} kg CO2e
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-400 uppercase">Emission Factor Applied</p>
                <p className="mt-0.5 font-semibold text-slate-700 dark:text-slate-300">
                  {record.calculation_factors?.factor_value || 0} CO2e/unit
                </p>
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3.5 text-xs text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
              <p><strong>Math Formula:</strong> {record.calculation_factors?.calculation || 'N/A'}</p>
              <p className="mt-1"><strong>Database Source Factor Reference:</strong> {record.calculation_factors?.source || 'EPA Standard grid calculation 2023'}</p>
            </div>
          </div>

          {/* Audit History Timeline */}
          <div className="space-y-4">
            <h4 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 text-sm">
              <History className="h-4 w-4 text-slate-400" />
              Analyst Actions Timeline
            </h4>
            
            {actions.length === 0 ? (
              <p className="text-xs text-slate-400 italic pl-1">No review history logs available for this record.</p>
            ) : (
              <div className="relative pl-4 border-l border-slate-200 dark:border-slate-800 space-y-4 ml-2">
                {actions.map((act) => (
                  <div key={act.id} className="relative text-xs">
                    {/* Circle timeline dot */}
                    <div className="absolute -left-[20px] top-1 h-2 w-2 rounded-full bg-slate-300 dark:bg-slate-700"></div>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700 dark:text-slate-300 capitalize">
                        {act.action_type.replace(/_/g, ' ').toLowerCase()}
                      </span>
                      <span className="text-[9px] text-slate-400 font-medium">
                        {new Date(act.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-400 mt-0.5">By {act.performed_by_detail?.username || 'System'}</p>
                    {act.notes && (
                      <p className="mt-1 text-slate-500 bg-slate-50 dark:bg-slate-900/40 p-2 rounded italic">
                        "{act.notes}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Raw record payload */}
          <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-800">
            <h4 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 text-sm mb-3">
              <FileText className="h-4 w-4 text-slate-400" />
              Original Raw Payload Snapshot
            </h4>
            <pre className="overflow-x-auto rounded-lg bg-slate-950 p-4 text-xs font-mono text-emerald-400 leading-relaxed max-h-48">
              {JSON.stringify(record.normalized_record_detail.raw_payload, null, 2)}
            </pre>
          </div>

        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center text-slate-400">
          Record not found.
        </div>
      )}

      {/* Review Actions Footer Actions */}
      {!loading && record && record.status !== 'LOCKED_FOR_AUDIT' && !isEditing && (
        <div className="border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/70 space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1 mb-1">
              <MessageSquare className="h-3.5 w-3.5" />
              Workflow Notes / Remarks (Optional)
            </label>
            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="State rationale before updating workflow status."
              className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-transparent focus:outline-none focus:border-brand-500"
            />
          </div>
          <div className="flex gap-2">
            {record.status !== 'APPROVED' && (
              <>
                <button
                  onClick={handleApprove}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 py-2.5 text-xs font-bold text-white hover:bg-brand-500"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Approve Record
                </button>
                <button
                  onClick={handleReject}
                  className="rounded-lg border border-red-200 text-red-600 px-4 py-2.5 text-xs font-bold hover:bg-red-50 dark:border-red-900/30 dark:hover:bg-red-950/10"
                >
                  Reject
                </button>
              </>
            )}
            {record.status === 'APPROVED' && (
              <button
                onClick={handleLock}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <Lock className="h-4 w-4" />
                Lock for Compliance Audit
              </button>
            )}
          </div>
        </div>
      )}

    </div>
  );
};

export default RecordDrawer;
